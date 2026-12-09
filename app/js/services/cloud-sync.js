/**
 * Firebase Cloud Sync Service (`app/js/services/cloud-sync.js`)
 * Manages Firebase Authentication (Google Sign-In) and real-time Cloud Firestore synchronization
 * against the v2 `store` and `storage` (`nursing_progress_v2`).
 */

import { FIREBASE_CONFIG, SCHEMA_VERSION } from '../config.js';
import { mergeCloudAndLocalProgress, normalizeLastCompletedExam } from '../domain/sync-merge.js';

const FIREBASE_CDN_BASE = 'https://www.gstatic.com/firebasejs/11.0.2';

/**
 * Dynamically imports the Firebase v11 modular SDK from the official gstatic CDN in browser environments.
 */
async function loadFirebaseFromCdn() {
  const [appMod, authMod, firestoreMod] = await Promise.all([
    import(`${FIREBASE_CDN_BASE}/firebase-app.js`),
    import(`${FIREBASE_CDN_BASE}/firebase-auth.js`),
    import(`${FIREBASE_CDN_BASE}/firebase-firestore.js`),
  ]);
  return {
    initializeApp: appMod.initializeApp,
    getAuth: authMod.getAuth,
    signInWithPopup: authMod.signInWithPopup,
    signInWithRedirect: authMod.signInWithRedirect,
    getRedirectResult: authMod.getRedirectResult,
    browserPopupRedirectResolver: authMod.browserPopupRedirectResolver,
    signOut: authMod.signOut,
    GoogleAuthProvider: authMod.GoogleAuthProvider,
    onAuthStateChanged: authMod.onAuthStateChanged,
    getFirestore: firestoreMod.getFirestore,
    collection: firestoreMod.collection,
    doc: firestoreMod.doc,
    addDoc: firestoreMod.addDoc,
    getDoc: firestoreMod.getDoc,
    getDocs: firestoreMod.getDocs,
    setDoc: firestoreMod.setDoc,
    updateDoc: firestoreMod.updateDoc,
    deleteDoc: firestoreMod.deleteDoc,
    query: firestoreMod.query,
    where: firestoreMod.where,
    orderBy: firestoreMod.orderBy,
    limit: firestoreMod.limit,
    onSnapshot: firestoreMod.onSnapshot,
  };
}

export function createCloudSyncService({
  firebaseConfig = FIREBASE_CONFIG,
  firebaseSdk = null,
  sdkLoader = loadFirebaseFromCdn,
  store,
  storage,
  toast = null,
  notifyError = null,
  onAuthChanged = null,
  onRemoteMerged = null,
  onSyncFlash = null,
  onSyncStatusChanged = null,
  onSignInLoadingChange = null,
  resolveCloudAuthorization = null,
  debounceMs = 600,
  setTimeoutFn = globalThis.setTimeout,
  clearTimeoutFn = globalThis.clearTimeout,
  window = globalThis.window,
  navigator = globalThis.navigator,
} = {}) {
  let sdk = firebaseSdk;
  let auth = null;
  let db = null;
  let provider = null;
  let unsubscribeSnapshot = null;
  let pushDebounceTimer = null;
  let initialized = false;
  let cloudSyncAuthorized = typeof resolveCloudAuthorization !== 'function';
  let activeAuthChangePromise = null;
  let activeAuthChangeUserUid = null;
  let hasHydratedFromCloud = false;
  let hydratedUid = null;
  let pendingPushBeforeHydration = false;

  function isHydratedForCurrentUser() {
    return Boolean(
      hasHydratedFromCloud && auth?.currentUser?.uid && hydratedUid === auth.currentUser.uid
    );
  }

  function isBrowserOffline() {
    const nav = navigator || window?.navigator;
    return Boolean(nav && nav.onLine === false);
  }

  function updateSyncStatus(syncStatus, actionName = 'cloud-sync/status-changed') {
    if (store) {
      const currentAuth = store.getState().auth || {};
      store.setState(
        {
          auth: {
            ...currentAuth,
            syncStatus,
          },
        },
        actionName
      );
    }
    if (typeof onSyncStatusChanged === 'function') {
      onSyncStatusChanged(syncStatus);
    }
  }

  // Track offline/online transitions and flush pending offline mutations when restored
  if (window && typeof window.addEventListener === 'function') {
    window.addEventListener('offline', () => {
      if (auth && auth.currentUser && cloudSyncAuthorized) {
        updateSyncStatus('offline', 'cloud-sync/offline');
      }
    });
    window.addEventListener('online', () => {
      if (auth && auth.currentUser && cloudSyncAuthorized) {
        if (!isHydratedForCurrentUser()) {
          hydrateUserDoc(auth.currentUser);
        } else {
          updateSyncStatus('synced', 'cloud-sync/online');
          schedulePush();
        }
      }
    });
  }

  if (storage && toast) {
    if (typeof storage.bindToast === 'function') {
      storage.bindToast(toast);
    } else {
      storage._toast = toast;
    }
  }

  function unbindSession() {
    hasHydratedFromCloud = false;
    hydratedUid = null;
    pendingPushBeforeHydration = false;
    if (pushDebounceTimer) {
      clearTimeoutFn(pushDebounceTimer);
      pushDebounceTimer = null;
    }
    if (unsubscribeSnapshot) {
      unsubscribeSnapshot();
      unsubscribeSnapshot = null;
    }
  }

  function reportError(message) {
    if (typeof notifyError === 'function') {
      notifyError(message);
    } else if (toast) {
      toast.showToast(message);
    }
  }

  function applyRemotePayload(remote) {
    if (!remote || !store) return;
    const state = store.getState();
    const merged = mergeCloudAndLocalProgress(
      {
        mistakes: state.mistakes,
        mistakeTimestamps: state.mistakeTimestamps,
        userStats: state.userStats,
        savedExams: state.savedExams,
        releasedSavedExams: state.releasedSavedExams,
        lastCompletedExam: state.lastCompletedExam || null,
      },
      {
        ...remote,
        lastCompletedExam: normalizeLastCompletedExam(remote.lastCompletedExam),
      }
    );

    store.setState(
      {
        mistakes: merged.mistakes,
        mistakeTimestamps: merged.mistakeTimestamps,
        userStats: merged.userStats,
        savedExams: merged.savedExams,
        releasedSavedExams: merged.releasedSavedExams,
        lastCompletedExam: merged.lastCompletedExam || null,
      },
      'cloud-sync/merge-remote'
    );

    if (storage) {
      storage.saveProgress({
        mistakes: merged.mistakes,
        mistakeTimestamps: merged.mistakeTimestamps,
        savedExams: merged.savedExams,
        releasedSavedExams: merged.releasedSavedExams,
        lastCompletedExam: merged.lastCompletedExam || null,
        userStats: merged.userStats,
      });
    }

    if (typeof onRemoteMerged === 'function') {
      onRemoteMerged(merged);
    }
    if (typeof onSyncFlash === 'function') {
      onSyncFlash();
    }
  }

  async function pushNow() {
    if (pushDebounceTimer) {
      clearTimeoutFn(pushDebounceTimer);
      pushDebounceTimer = null;
    }
    if (!sdk || !auth || !auth.currentUser || !db || !store || !cloudSyncAuthorized) return false;
    if (!isHydratedForCurrentUser()) {
      pendingPushBeforeHydration = true;
      return false;
    }
    if (isBrowserOffline()) {
      updateSyncStatus('offline', 'cloud-sync/offline');
      return false;
    }
    try {
      const state = store.getState();
      const userDocRef = sdk.doc(db, 'users', auth.currentUser.uid);
      const dataToPush = {
        schemaVersion: SCHEMA_VERSION,
        email: auth.currentUser.email || '',
        displayName: auth.currentUser.displayName || '',
        mistakes: Array.from(state.mistakes || []),
        mistakeTimestamps: state.mistakeTimestamps || {},
        userStats: state.userStats,
        savedExams: (state.savedExams || []).slice(0, 3),
        releasedSavedExams: state.releasedSavedExams || {},
        lastCompletedExam: normalizeLastCompletedExam(state.lastCompletedExam),
        updatedAt: new Date().toISOString(),
      };
      await sdk.setDoc(userDocRef, dataToPush, { merge: true });
      updateSyncStatus('synced', 'cloud-sync/pushed');
      if (typeof onSyncFlash === 'function') {
        onSyncFlash();
      }
      return true;
    } catch (err) {
      console.warn('Cloud push warning:', err);
      const isOffline =
        isBrowserOffline() ||
        err?.code === 'unavailable' ||
        err?.name === 'NetworkError' ||
        String(err?.message || '')
          .toLowerCase()
          .includes('network') ||
        String(err?.message || '')
          .toLowerCase()
          .includes('offline') ||
        String(err?.message || '')
          .toLowerCase()
          .includes('timed out');
      updateSyncStatus(isOffline ? 'offline' : 'error', 'cloud-sync/push-error');
      return false;
    }
  }

  function schedulePush() {
    if (!sdk || !auth || !auth.currentUser || !cloudSyncAuthorized) return;
    if (!isHydratedForCurrentUser()) {
      pendingPushBeforeHydration = true;
      return;
    }
    if (pushDebounceTimer) {
      clearTimeoutFn(pushDebounceTimer);
    }
    pushDebounceTimer = setTimeoutFn(() => {
      pushDebounceTimer = null;
      pushNow();
    }, debounceMs);
  }

  async function resetCloudData() {
    if (!sdk || !auth || !auth.currentUser || !db || !cloudSyncAuthorized) return false;
    try {
      const state = store ? store.getState() : {};
      const userDocRef = sdk.doc(db, 'users', auth.currentUser.uid);
      await sdk.setDoc(userDocRef, {
        schemaVersion: SCHEMA_VERSION,
        email: auth.currentUser.email || '',
        displayName: auth.currentUser.displayName || '',
        mistakes: [],
        mistakeTimestamps: state.mistakeTimestamps || {},
        userStats: state.userStats || {
          totalAnswered: 0,
          totalCorrect: 0,
          examsCompleted: 0,
          categoryStats: {},
          domainStats: {},
          clusterStats: {},
          questionAttempts: {},
          lastResetAt: Date.now(),
        },
        savedExams: (state.savedExams || []).slice(0, 3),
        releasedSavedExams: state.releasedSavedExams || {},
        lastCompletedExam: null,
        updatedAt: new Date().toISOString(),
      });
      if (typeof onSyncFlash === 'function') {
        onSyncFlash();
      }
      return true;
    } catch (err) {
      console.error('Failed to reset cloud data:', err);
      updateSyncStatus(
        isBrowserOffline() || err?.code === 'unavailable' ? 'offline' : 'error',
        'cloud-sync/reset-error'
      );
      toast?.showToast('הסטטיסטיקה אופסה מקומית, אך הסנכרון לענן נכשל.');
      return false;
    }
  }

  async function hydrateUserDoc(user) {
    if (!user || !sdk || !db || !cloudSyncAuthorized) return false;
    const userDocRef = sdk.doc(db, 'users', user.uid);
    try {
      const snap = await sdk.getDoc(userDocRef);
      if (auth && auth.currentUser?.uid !== user.uid) {
        return false;
      }
      if (snap && typeof snap.exists === 'function' && snap.exists()) {
        applyRemotePayload(snap.data());
      }
      hasHydratedFromCloud = true;
      hydratedUid = user.uid;
      pendingPushBeforeHydration = false;
      if (!isBrowserOffline()) {
        updateSyncStatus('synced', 'cloud-sync/hydrated');
      }
      schedulePush();
      return true;
    } catch (err) {
      hasHydratedFromCloud = false;
      hydratedUid = null;
      console.warn('Initial Firestore getDoc failed:', err);
      updateSyncStatus(
        isBrowserOffline() || err?.code === 'unavailable' ? 'offline' : 'error',
        'cloud-sync/fetch-error'
      );
      return false;
    }
  }

  async function handleAuthUserChange(user) {
    if (!user || hydratedUid !== user.uid) {
      hasHydratedFromCloud = false;
      hydratedUid = null;
      pendingPushBeforeHydration = false;
    }
    cloudSyncAuthorized = user ? typeof resolveCloudAuthorization !== 'function' : false;
    const initialSyncStatus = user
      ? cloudSyncAuthorized
        ? isBrowserOffline()
          ? 'offline'
          : 'synced'
        : 'checking'
      : 'idle';
    if (store) {
      store.setState(
        {
          auth: {
            user: user
              ? {
                  uid: user.uid,
                  email: user.email || '',
                  displayName: user.displayName || '',
                  photoURL: user.photoURL || '',
                }
              : null,
            syncStatus: initialSyncStatus,
          },
        },
        'cloud-sync/auth-changed'
      );
    }
    if (typeof onSyncStatusChanged === 'function') {
      onSyncStatusChanged(initialSyncStatus);
    }

    if (user && typeof resolveCloudAuthorization === 'function') {
      let authDecision;
      try {
        authDecision = await resolveCloudAuthorization(user);
      } catch (err) {
        console.warn('Cloud authorization check failed:', err);
        authDecision = { allowed: false, status: 'PENDING' };
      }

      // Guard against stale async completion if user signed out/switched mid-check
      if (auth && auth.currentUser?.uid !== user.uid) {
        return;
      }

      const allowed = Boolean(
        typeof authDecision === 'boolean' ? authDecision : authDecision?.allowed
      );
      cloudSyncAuthorized = allowed;

      const resolvedStatus = allowed
        ? isBrowserOffline()
          ? 'offline'
          : 'synced'
        : authDecision?.status === 'REVOKED'
          ? 'revoked'
          : 'pending';

      updateSyncStatus(resolvedStatus, 'cloud-sync/authorization-resolved');
      if (typeof onAuthChanged === 'function') {
        onAuthChanged(user, authDecision);
      }

      if (!allowed) {
        unbindSession();
        return;
      }
    } else if (typeof onAuthChanged === 'function') {
      onAuthChanged(user);
    }

    if (user && sdk && db && cloudSyncAuthorized) {
      const userDocRef = sdk.doc(db, 'users', user.uid);
      await hydrateUserDoc(user);

      if (unsubscribeSnapshot) {
        unsubscribeSnapshot();
        unsubscribeSnapshot = null;
      }
      unsubscribeSnapshot = sdk.onSnapshot(
        userDocRef,
        (docSnap) => {
          if (!docSnap || typeof docSnap.exists !== 'function' || !docSnap.exists()) return;
          if (!isBrowserOffline()) {
            updateSyncStatus('synced', 'cloud-sync/snapshot');
          }
          const wasUnhydrated = !isHydratedForCurrentUser();
          applyRemotePayload(docSnap.data());
          hasHydratedFromCloud = true;
          hydratedUid = auth?.currentUser?.uid || user.uid;
          if (wasUnhydrated && pendingPushBeforeHydration) {
            pendingPushBeforeHydration = false;
            schedulePush();
          }
        },
        (err) => {
          console.warn('Snapshot listener error:', err);
          updateSyncStatus(
            isBrowserOffline() || err?.code === 'unavailable' ? 'offline' : 'error',
            'cloud-sync/snapshot-error'
          );
        }
      );
    } else {
      unbindSession();
    }
  }

  async function init() {
    if (initialized) return true;
    try {
      if (!sdk) {
        sdk = await sdkLoader();
      }
      const app = sdk.initializeApp(firebaseConfig);
      auth = sdk.getAuth(app);
      db = sdk.getFirestore(app);
      provider = new sdk.GoogleAuthProvider();
      if (typeof provider.setCustomParameters === 'function') {
        provider.setCustomParameters({ prompt: 'select_account' });
      }
      initialized = true;

      if (auth && typeof sdk.onAuthStateChanged === 'function') {
        sdk.onAuthStateChanged(auth, (user) => {
          const uid = user?.uid || null;
          if (uid && uid === activeAuthChangeUserUid && activeAuthChangePromise) {
            return;
          }
          activeAuthChangeUserUid = uid;
          const runPromise = handleAuthUserChange(user);
          activeAuthChangePromise = runPromise;
          runPromise.finally(() => {
            if (activeAuthChangePromise === runPromise) {
              activeAuthChangePromise = null;
            }
          });
        });
      }

      if (auth && typeof sdk.getRedirectResult === 'function') {
        try {
          const redirectRes = await sdk.getRedirectResult(auth);
          if (redirectRes?.user) {
            if (activeAuthChangePromise) {
              await activeAuthChangePromise;
            }
            toast?.showToast(
              cloudSyncAuthorized
                ? 'התחברת בהצלחה! מסנכרן עם הענן ☁️'
                : 'התחברת בהצלחה! החשבון ממתין לאישור מנהל לפתיחת המאגר המלא.'
            );
          }
        } catch (redirectErr) {
          console.warn('Redirect sign-in result notice:', redirectErr);
          reportError(
            'שגיאה בהשלמת ההתחברות: ' +
              (redirectErr?.message || redirectErr?.code || 'Unknown error')
          );
        }
      }

      return true;
    } catch (err) {
      console.warn('Firebase initialization failed:', err);
      return false;
    }
  }

  async function signIn() {
    if (!initialized) {
      await init();
    }
    if (!auth || !sdk) {
      reportError('שירותי הענן אינם זמינים כעת (למשל במצב ללא אינטרנט).');
      return false;
    }
    if (typeof onSignInLoadingChange === 'function') {
      onSignInLoadingChange(true);
    }
    try {
      await sdk.signInWithPopup(auth, provider);
      await Promise.resolve();
      if (activeAuthChangePromise) {
        await activeAuthChangePromise;
      } else if (auth?.currentUser && activeAuthChangeUserUid !== auth.currentUser.uid) {
        activeAuthChangeUserUid = auth.currentUser.uid;
        const runPromise = handleAuthUserChange(auth.currentUser);
        activeAuthChangePromise = runPromise;
        try {
          await runPromise;
        } finally {
          if (activeAuthChangePromise === runPromise) {
            activeAuthChangePromise = null;
          }
        }
      }
      toast?.showToast(
        cloudSyncAuthorized
          ? 'התחברת בהצלחה! מסנכרן עם הענן ☁️'
          : 'התחברת בהצלחה! החשבון ממתין לאישור מנהל לפתיחת המאגר המלא.'
      );
      return true;
    } catch (err) {
      console.error('Firebase Sign-in error:', err);
      if (err?.code === 'auth/popup-blocked') {
        if (typeof sdk.signInWithRedirect === 'function') {
          try {
            await sdk.signInWithRedirect(auth, provider);
            return true;
          } catch (redirectErr) {
            console.error('Firebase Redirect Sign-in fallback failed:', redirectErr);
          }
        }
        reportError(
          'הדפדפן חסם את חלון ההתחברות. אנא אשר פתיחת חלונות קופצים (Popups) בדפדפן עבור אתר זה ונסה שוב.'
        );
      } else if (err?.code === 'auth/unauthorized-domain') {
        reportError(
          'דומיין לא מאושר ב-Firebase! יש לוודא שהדומיין מופיע ב-Firebase Console תחת Authorized Domains וברשימת ה-HTTP referrers של מפתח ה-API ב-Google Cloud Console.'
        );
      } else if (err?.code !== 'auth/popup-closed-by-user') {
        reportError('שגיאה בהתחברות: ' + (err?.message || err?.code || 'Unknown error'));
      }
      return false;
    } finally {
      if (typeof onSignInLoadingChange === 'function') {
        onSignInLoadingChange(false);
      }
    }
  }

  async function signOut() {
    if (!auth || !sdk) return false;
    try {
      unbindSession();
      await sdk.signOut(auth);
      toast?.showToast('התנתקת מחשבון הענן והנתונים המקומיים נמחקו מהמכשיר.');
      return true;
    } catch (err) {
      console.error('Firebase Sign-out error:', err);
      reportError('שגיאה בהתנתקות מחשבון הענן. אנא נסה שנית.');
      return false;
    }
  }

  function getAuthUser() {
    return auth ? auth.currentUser : null;
  }

  function getFirebaseContext() {
    return { sdk, auth, db, initialized };
  }

  async function refreshAuthorization() {
    if (!auth) return false;
    await handleAuthUserChange(auth.currentUser || null);
    return cloudSyncAuthorized;
  }

  return {
    init,
    signIn,
    signOut,
    unbindSession,
    refreshAuthorization,
    isCloudSyncAuthorized: () => cloudSyncAuthorized,
    isHydrated: () => isHydratedForCurrentUser(),
    hasPendingPush: () => Boolean(pushDebounceTimer || pendingPushBeforeHydration),
    getAuthUser,
    getFirebaseContext,
    schedulePush,
    pushNow,
    syncPush: pushNow,
    resetCloudData,
    applyRemotePayload,
  };
}
