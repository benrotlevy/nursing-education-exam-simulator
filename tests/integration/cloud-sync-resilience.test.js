import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, createInitialState } from '../../app/js/core/store.js';
import { createStorageAdapter } from '../../app/js/core/storage.js';
import { createCloudSyncService } from '../../app/js/services/cloud-sync.js';
import { STORAGE_KEYS } from '../../app/js/config.js';

/**
 * In-memory Storage fixture for testing localStorage persistence.
 */
function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
  };
}

/**
 * Deterministic fake timer clock to verify debounce scheduling and timer cleanup without real delays.
 */
function createFakeClock() {
  let currentTime = 0;
  let nextTimerId = 1;
  const activeTimers = new Map();
  const clearedTimerIds = [];

  const setTimeoutFn = (fn, delay = 0) => {
    const id = nextTimerId++;
    activeTimers.set(id, { fn, triggerAt: currentTime + delay });
    return id;
  };

  const clearTimeoutFn = (id) => {
    clearedTimerIds.push(id);
    activeTimers.delete(id);
  };

  const advanceTimers = async (ms) => {
    currentTime += ms;
    const ready = [];
    for (const [id, timer] of activeTimers.entries()) {
      if (timer.triggerAt <= currentTime) {
        ready.push({ id, fn: timer.fn, triggerAt: timer.triggerAt });
        activeTimers.delete(id);
      }
    }
    ready.sort((a, b) => a.triggerAt - b.triggerAt);
    for (const timer of ready) {
      await timer.fn();
    }
  };

  return {
    setTimeoutFn,
    clearTimeoutFn,
    advanceTimers,
    getActiveTimers: () => new Map(activeTimers),
    getActiveTimerCount: () => activeTimers.size,
    getClearedTimerIds: () => [...clearedTimerIds],
    getCurrentTime: () => currentTime,
  };
}

/**
 * Configurable mock Firebase SDK supporting network error simulation and listener tracking.
 */
function createFakeFirebaseSdk({ initialDocData = null, setDocError = null } = {}) {
  let authCallback = null;
  let snapshotCallback = null;
  let storedDoc = initialDocData;
  let currentSetDocError = setDocError;
  const setDocCalls = [];
  let snapshotUnsubscribeCalled = false;

  const authInstance = {
    currentUser: null,
  };

  const sdk = {
    initializeApp: () => ({ name: 'test-app' }),
    getAuth: () => authInstance,
    getFirestore: () => ({ name: 'test-db' }),
    GoogleAuthProvider: class {
      setCustomParameters() {}
    },
    onAuthStateChanged: (_auth, cb) => {
      authCallback = cb;
      return () => {
        authCallback = null;
      };
    },
    signInWithPopup: async () => {
      const user = {
        uid: 'nurse-resilience-123',
        email: 'nurse-resilience@hospital.org',
        displayName: 'אחות מוסמכת בדיקות',
        photoURL: 'https://lh3.googleusercontent.com/a/resilience.png',
      };
      authInstance.currentUser = user;
      if (authCallback) {
        await authCallback(user);
      }
      return { user };
    },
    signOut: async () => {
      authInstance.currentUser = null;
      if (authCallback) {
        await authCallback(null);
      }
    },
    doc: (_db, collection, id) => ({ path: `${collection}/${id}` }),
    getDoc: async () => ({
      exists: () => Boolean(storedDoc),
      data: () => storedDoc,
    }),
    setDoc: async (ref, data, options) => {
      if (currentSetDocError) {
        throw currentSetDocError;
      }
      storedDoc = { ...(storedDoc || {}), ...data };
      setDocCalls.push({ ref, data, options });
    },
    onSnapshot: (_ref, cb) => {
      snapshotCallback = cb;
      return () => {
        snapshotUnsubscribeCalled = true;
        snapshotCallback = null;
      };
    },
    setSetDocError: (err) => {
      currentSetDocError = err;
    },
    triggerSnapshot: (data) => {
      storedDoc = data;
      if (snapshotCallback) {
        snapshotCallback({
          exists: () => Boolean(data),
          data: () => data,
        });
      }
    },
    isSnapshotActive: () => Boolean(snapshotCallback),
    isSnapshotUnsubscribed: () => snapshotUnsubscribeCalled,
    getSetDocCalls: () => setDocCalls,
  };

  return sdk;
}

describe('app/js/services/cloud-sync.js — Cloud Sync Resilience, Debouncing & Teardown (SYNC-04..06)', () => {
  describe('SYNC-04: Offline Network Disconnect & Push Error Resilience', () => {
    it('catches network timeout/rejection gracefully without unhandled rejection and preserves local store & localStorage progress [SYNC-04]', async () => {
      const localStorage = createMemoryStorage();
      const sessionStorage = createMemoryStorage();
      const store = createStore(createInitialState());
      const storage = createStorageAdapter({ localStorage, sessionStorage });

      // Seed local store and localStorage with active user progress
      const initialMistakes = new Set(['q_local_1']);
      const initialTimestamps = { q_local_1: { updatedAt: 1000, removed: false } };
      const initialStats = {
        totalAnswered: 10,
        totalCorrect: 8,
        examsCompleted: 1,
        lastResetAt: 0,
        categoryStats: {},
      };

      store.setState({
        mistakes: initialMistakes,
        mistakeTimestamps: initialTimestamps,
        userStats: initialStats,
        savedExams: [],
      });

      storage.saveProgress({
        mistakes: initialMistakes,
        mistakeTimestamps: initialTimestamps,
        userStats: initialStats,
        savedExams: [],
      });

      // Configure fake Firebase SDK whose setDoc rejects with a simulated NetworkError / Timeout
      const simulatedError = new Error('NetworkError: Connection timed out after 10000ms');
      simulatedError.code = 'unavailable';
      const fakeSdk = createFakeFirebaseSdk({ setDocError: simulatedError });

      const cloudSync = createCloudSyncService({
        firebaseSdk: fakeSdk,
        store,
        storage,
        debounceMs: 5,
      });

      await cloudSync.init();
      await cloudSync.signIn();

      // Invoke cloud push
      const pushFn =
        typeof cloudSync.syncPush === 'function' ? cloudSync.syncPush : cloudSync.pushNow;
      let pushResult;
      let unhandledException = null;

      try {
        pushResult = await pushFn();
      } catch (err) {
        unhandledException = err;
      }

      // Assert error is handled gracefully without unhandled rejections
      assert.equal(
        unhandledException,
        null,
        'Push error must be handled gracefully without throwing unhandled exceptions'
      );
      assert.equal(pushResult, false, 'Push operation must resolve to false on network failure');

      // Assert local store state remains uncorrupted and intact
      const currentState = store.getState();
      assert.equal(
        currentState.mistakes.has('q_local_1'),
        true,
        'Local mistakes must remain in store'
      );
      assert.equal(
        currentState.userStats.totalAnswered,
        10,
        'Local userStats.totalAnswered must remain intact'
      );
      assert.equal(
        currentState.userStats.totalCorrect,
        8,
        'Local userStats.totalCorrect must remain intact'
      );

      // Assert localStorage progress remains uncorrupted and parseable
      const persistedRaw = localStorage.getItem(STORAGE_KEYS.PROGRESS);
      assert.ok(persistedRaw, 'Progress key must still exist in localStorage');
      const persisted = JSON.parse(persistedRaw);
      assert.equal(persisted.schemaVersion, 2);
      assert.ok(persisted.mistakes.includes('q_local_1'));
      assert.equal(persisted.userStats.totalAnswered, 10);
      assert.equal(persisted.userStats.totalCorrect, 8);
    });

    it('transitions auth.syncStatus indicator to "offline" or "error" when cloud push fails [SYNC-04]', async () => {
      const localStorage = createMemoryStorage();
      const sessionStorage = createMemoryStorage();
      const store = createStore(createInitialState());
      const storage = createStorageAdapter({ localStorage, sessionStorage });

      const simulatedError = new Error('NetworkError: Offline disconnect');
      simulatedError.code = 'unavailable';
      const fakeSdk = createFakeFirebaseSdk({ setDocError: simulatedError });

      const cloudSync = createCloudSyncService({
        firebaseSdk: fakeSdk,
        store,
        storage,
        debounceMs: 5,
      });

      await cloudSync.init();
      await cloudSync.signIn();

      // Upon sign-in, initial status is expected to be 'synced'
      assert.equal(
        store.getState().auth?.syncStatus,
        'synced',
        'Initial auth.syncStatus must be synced after sign-in'
      );

      // Attempt push while network is offline
      const pushFn =
        typeof cloudSync.syncPush === 'function' ? cloudSync.syncPush : cloudSync.pushNow;
      await pushFn();

      // Per 06-STATE-AND-PERSISTENCE.md & STPR SYNC-04, syncStatus should transition away from 'synced' to 'offline' or 'error'
      const finalStatus = store.getState().auth?.syncStatus;
      assert.ok(
        finalStatus === 'offline' || finalStatus === 'error',
        `Expected auth.syncStatus to transition to 'offline' or 'error' on push failure, but was '${finalStatus}'`
      );
    });

    it('flushes pending changes automatically when window "online" event fires [SYNC-04]', async () => {
      const localStorage = createMemoryStorage();
      const sessionStorage = createMemoryStorage();
      const store = createStore(createInitialState());
      const storage = createStorageAdapter({ localStorage, sessionStorage });
      const fakeSdk = createFakeFirebaseSdk();
      const listeners = new Map();
      const fakeWindow = {
        addEventListener: (event, handler) => {
          listeners.set(event, handler);
        },
      };

      const cloudSync = createCloudSyncService({
        firebaseSdk: fakeSdk,
        store,
        storage,
        window: fakeWindow,
        debounceMs: 5,
      });

      await cloudSync.init();
      await cloudSync.signIn();

      // Clear calls from initial sign in
      const callsBefore = fakeSdk.getSetDocCalls().length;

      // Mutate local state
      store.setState({
        mistakes: new Set(['q_offline_1']),
        mistakeTimestamps: { q_offline_1: { updatedAt: Date.now(), removed: false } },
      });

      // Trigger 'online' event handler
      const onlineHandler = listeners.get('online');
      assert.ok(onlineHandler, 'Expected "online" event listener to be registered');
      onlineHandler();

      // Wait for debounced push
      await new Promise((r) => setTimeout(r, 20));

      const callsAfter = fakeSdk.getSetDocCalls().length;
      assert.ok(callsAfter > callsBefore, 'Expected cloud push to occur after coming online');
    });

    it('exposes cloudSync.syncPush method per SYNC-04 specification [SYNC-04]', async () => {
      const localStorage = createMemoryStorage();
      const sessionStorage = createMemoryStorage();
      const store = createStore(createInitialState());
      const storage = createStorageAdapter({ localStorage, sessionStorage });
      const fakeSdk = createFakeFirebaseSdk();

      const cloudSync = createCloudSyncService({
        firebaseSdk: fakeSdk,
        store,
        storage,
      });

      assert.equal(
        typeof cloudSync.syncPush,
        'function',
        'Expected cloudSync to expose syncPush method matching SYNC-04 specification contract'
      );
    });
  });

  describe('SYNC-05: Rapid State Change Debounce & Coalescing', () => {
    it('coalesces 10 consecutive mutations in under 200ms into a single setDoc call with the latest payload after 1000ms [SYNC-05]', async () => {
      const localStorage = createMemoryStorage();
      const sessionStorage = createMemoryStorage();
      const store = createStore(createInitialState());
      const storage = createStorageAdapter({ localStorage, sessionStorage });
      const fakeSdk = createFakeFirebaseSdk();
      const fakeClock = createFakeClock();

      const cloudSync = createCloudSyncService({
        firebaseSdk: fakeSdk,
        store,
        storage,
        debounceMs: 600,
        setTimeoutFn: fakeClock.setTimeoutFn,
        clearTimeoutFn: fakeClock.clearTimeoutFn,
      });

      await cloudSync.init();
      await cloudSync.signIn();

      // Clear any initial writes from sign-in
      fakeSdk.getSetDocCalls().length = 0;

      // Trigger 10 consecutive store mutations in under 200ms (10 mutations * 15ms = 150ms < 200ms)
      for (let i = 1; i <= 10; i++) {
        store.setState({
          mistakes: new Set([`q_${i}`]),
          mistakeTimestamps: { [`q_${i}`]: { updatedAt: 1000 + i, removed: false } },
          userStats: {
            totalAnswered: i,
            totalCorrect: i,
            examsCompleted: 0,
            lastResetAt: 0,
            categoryStats: {},
          },
        });
        cloudSync.schedulePush();
        await fakeClock.advanceTimers(15);
      }

      // Assert setDoc was NOT called during the rapid sequence (< 600ms debounce)
      assert.equal(
        fakeSdk.getSetDocCalls().length,
        0,
        'setDoc must not be called before debounce interval expires'
      );

      // Advance fake timers past 1000ms
      await fakeClock.advanceTimers(1000);

      // Assert setDoc was called exactly once
      const calls = fakeSdk.getSetDocCalls();
      assert.equal(
        calls.length,
        1,
        'setDoc must be called exactly once for 10 coalesced rapid updates'
      );

      // Assert the write payload contains the coalesced latest (10th) state
      const pushedPayload = calls[0].data;
      assert.deepEqual(
        new Set(pushedPayload.mistakes),
        new Set(['q_10']),
        'Pushed payload must contain the latest coalesced mistakes set'
      );
      assert.equal(
        pushedPayload.userStats.totalAnswered,
        10,
        'Pushed payload must reflect the latest coalesced userStats.totalAnswered'
      );
      assert.equal(
        pushedPayload.userStats.totalCorrect,
        10,
        'Pushed payload must reflect the latest coalesced userStats.totalCorrect'
      );
    });

    it('does not execute remote network writes before debounce interval elapses [SYNC-05]', async () => {
      const localStorage = createMemoryStorage();
      const sessionStorage = createMemoryStorage();
      const store = createStore(createInitialState());
      const storage = createStorageAdapter({ localStorage, sessionStorage });
      const fakeSdk = createFakeFirebaseSdk();
      const fakeClock = createFakeClock();

      const cloudSync = createCloudSyncService({
        firebaseSdk: fakeSdk,
        store,
        storage,
        debounceMs: 600,
        setTimeoutFn: fakeClock.setTimeoutFn,
        clearTimeoutFn: fakeClock.clearTimeoutFn,
      });

      await cloudSync.init();
      await cloudSync.signIn();
      fakeSdk.getSetDocCalls().length = 0;

      // Mutation 1 at t=0
      store.setState({ mistakes: new Set(['q_a']) });
      cloudSync.schedulePush();

      // Advance 300ms (< 600ms)
      await fakeClock.advanceTimers(300);
      assert.equal(fakeSdk.getSetDocCalls().length, 0);

      // Mutation 2 at t=300 (resets debounce timer)
      store.setState({ mistakes: new Set(['q_b']) });
      cloudSync.schedulePush();

      // Advance another 400ms (t=700, but only 400ms since Mutation 2, so < 600ms from Mutation 2)
      await fakeClock.advanceTimers(400);
      assert.equal(fakeSdk.getSetDocCalls().length, 0);

      // Advance 250ms more (650ms since Mutation 2 > 600ms debounce)
      await fakeClock.advanceTimers(250);
      assert.equal(fakeSdk.getSetDocCalls().length, 1);
      assert.deepEqual(fakeSdk.getSetDocCalls()[0].data.mistakes, ['q_b']);
    });
  });

  describe('SYNC-06: Auth Sign-Out Listener Teardown & Timer Cleanup', () => {
    it('unsubscribes onSnapshot real-time listener on auth signOut and blocks subsequent remote pushes [SYNC-06]', async () => {
      const localStorage = createMemoryStorage();
      const sessionStorage = createMemoryStorage();
      const store = createStore(createInitialState());
      const storage = createStorageAdapter({ localStorage, sessionStorage });
      const fakeSdk = createFakeFirebaseSdk();
      const fakeClock = createFakeClock();

      const cloudSync = createCloudSyncService({
        firebaseSdk: fakeSdk,
        store,
        storage,
        debounceMs: 600,
        setTimeoutFn: fakeClock.setTimeoutFn,
        clearTimeoutFn: fakeClock.clearTimeoutFn,
      });

      await cloudSync.init();
      await cloudSync.signIn();

      // Assert onSnapshot listener is active while authenticated
      assert.equal(
        fakeSdk.isSnapshotActive(),
        true,
        'Firestore onSnapshot listener must be active after sign-in'
      );

      // Trigger auth sign-out
      const signedOut = await cloudSync.signOut();
      assert.equal(signedOut, true, 'signOut must resolve to true');

      // Assert onSnapshot listener unsubscribe function was invoked
      assert.equal(
        fakeSdk.isSnapshotUnsubscribed(),
        true,
        'Snapshot listener unsubscribe function must be invoked on signOut'
      );
      assert.equal(
        fakeSdk.isSnapshotActive(),
        false,
        'Snapshot listener must be deactivated after signOut'
      );
      assert.equal(cloudSync.getAuthUser(), null, 'Current auth user must be null after signOut');

      // Subsequent store mutation and push schedule must NOT trigger remote writes
      fakeSdk.getSetDocCalls().length = 0;
      store.setState({
        mistakes: new Set(['q_after_signout']),
        mistakeTimestamps: { q_after_signout: { updatedAt: 9999, removed: false } },
      });
      cloudSync.schedulePush();

      await fakeClock.advanceTimers(2000);
      assert.equal(
        fakeSdk.getSetDocCalls().length,
        0,
        'Subsequent store mutations after sign-out must not trigger remote pushes'
      );

      // Local progress must remain preserved in store
      assert.equal(store.getState().mistakes.has('q_after_signout'), true);
    });

    it('cancels pending push debounce timer via clearTimeout on auth signOut [SYNC-06]', async () => {
      const localStorage = createMemoryStorage();
      const sessionStorage = createMemoryStorage();
      const store = createStore(createInitialState());
      const storage = createStorageAdapter({ localStorage, sessionStorage });
      const fakeSdk = createFakeFirebaseSdk();
      const fakeClock = createFakeClock();

      const cloudSync = createCloudSyncService({
        firebaseSdk: fakeSdk,
        store,
        storage,
        debounceMs: 600,
        setTimeoutFn: fakeClock.setTimeoutFn,
        clearTimeoutFn: fakeClock.clearTimeoutFn,
      });

      await cloudSync.init();
      await cloudSync.signIn();

      // Trigger a state change and schedule push (creates a pending timer)
      store.setState({ mistakes: new Set(['q_pending_push']) });
      cloudSync.schedulePush();

      // Assert timer is currently pending
      assert.equal(
        fakeClock.getActiveTimerCount(),
        1,
        'A push debounce timer should be pending before signOut'
      );
      const pendingTimerId = Array.from(fakeClock.getActiveTimers().keys())[0];

      // Trigger auth signOut()
      await cloudSync.signOut();

      // Assert the pending push timer was cancelled via clearTimeout
      const clearedIds = fakeClock.getClearedTimerIds();
      assert.ok(
        clearedIds.includes(pendingTimerId),
        `Pending push timer ID (${pendingTimerId}) must be cancelled via clearTimeout on signOut, but was not in [${clearedIds}]`
      );
      assert.equal(
        fakeClock.getActiveTimerCount(),
        0,
        'No orphaned debounce timers should remain active after signOut'
      );
    });

    it('pushes merged offline progress to Firestore after sign-in when cloud doc already exists [SYNC-04]', async () => {
      const localStorage = createMemoryStorage();
      const sessionStorage = createMemoryStorage();
      const store = createStore(createInitialState());
      const storage = createStorageAdapter({ localStorage, sessionStorage });

      // Cloud already has 5 mistakes
      const initialCloudDoc = {
        schemaVersion: 2,
        email: 'nurse-offline@hospital.org',
        displayName: 'אחות',
        mistakes: ['q1', 'q2', 'q3', 'q4', 'q5'],
        mistakeTimestamps: {
          q1: { updatedAt: 1000, removed: false },
          q2: { updatedAt: 1000, removed: false },
          q3: { updatedAt: 1000, removed: false },
          q4: { updatedAt: 1000, removed: false },
          q5: { updatedAt: 1000, removed: false },
        },
        userStats: {
          totalAnswered: 5,
          totalCorrect: 0,
          examsCompleted: 0,
          lastResetAt: 0,
          categoryStats: {},
        },
        savedExams: [],
        updatedAt: new Date(1000).toISOString(),
      };

      const fakeSdk = createFakeFirebaseSdk({ initialDocData: initialCloudDoc });
      const cloudSync = createCloudSyncService({
        firebaseSdk: fakeSdk,
        store,
        storage,
        debounceMs: 5,
      });

      // User has 1 offline mistake before sign-in (total 6 when merged)
      store.setState({
        mistakes: new Set(['q6_offline']),
        mistakeTimestamps: { q6_offline: { updatedAt: 2000, removed: false } },
      });

      await cloudSync.init();
      await cloudSync.signIn();

      // Wait for debounced push triggered on sign-in
      await new Promise((r) => setTimeout(r, 30));

      const setDocCalls = fakeSdk.getSetDocCalls();
      assert.ok(setDocCalls.length > 0, 'Expected cloud push to occur after sign-in');
      const lastCall = setDocCalls[setDocCalls.length - 1];
      assert.ok(
        lastCall.data.mistakes.includes('q6_offline'),
        'Expected merged offline mistake "q6_offline" to be pushed to Firestore'
      );
      assert.equal(
        lastCall.data.mistakes.length,
        6,
        'Expected all 6 mistakes to be pushed to Firestore'
      );
    });

    it('does not resurrect an exam released offline when logging in to an existing cloud account [SYNC-01, SYNC-04]', async () => {
      const localStorage = createMemoryStorage();
      const sessionStorage = createMemoryStorage();
      const store = createStore(createInitialState());
      const storage = createStorageAdapter({ localStorage, sessionStorage });

      // Cloud document currently has 1 saved exam
      const initialCloudDoc = {
        schemaVersion: 2,
        email: 'nurse-saved-test@hospital.org',
        displayName: 'אחות בדיקות',
        mistakes: [],
        mistakeTimestamps: {},
        userStats: {
          totalAnswered: 0,
          totalCorrect: 0,
          examsCompleted: 0,
          lastResetAt: 0,
          categoryStats: {},
        },
        savedExams: [
          {
            id: 'saved_offline_target',
            sourceName: 'שחזור מבחן ממשלתי 2023',
            title: 'שחזור מבחן ממשלתי 2023',
            questionCount: 100,
            questionIds: ['q1', 'q2'],
            savedAt: new Date(1000).toISOString(),
            status: 'READY',
            score: null,
            completedAt: null,
          },
        ],
        updatedAt: new Date(1000).toISOString(),
      };

      const fakeSdk = createFakeFirebaseSdk({ initialDocData: initialCloudDoc });
      const cloudSync = createCloudSyncService({
        firebaseSdk: fakeSdk,
        store,
        storage,
        debounceMs: 5,
      });

      // User was offline and released this exam at timestamp 2000 (after savedAt=1000)
      store.setState({
        savedExams: [],
        releasedSavedExams: {
          saved_offline_target: 2000,
          'שחזור מבחן ממשלתי 2023': 2000,
        },
      });

      await cloudSync.init();
      await cloudSync.signIn();

      // Wait for debounced push triggered on sign-in
      await new Promise((r) => setTimeout(r, 30));

      // Assert local store does NOT resurrect the saved exam
      const currentState = store.getState();
      assert.equal(
        currentState.savedExams.length,
        0,
        'Expected savedExams to remain 0 after sign-in (not resurrected)'
      );

      // Assert cloud doc was updated with the empty savedExams list
      const setDocCalls = fakeSdk.getSetDocCalls();
      assert.ok(setDocCalls.length > 0, 'Expected cloud push to occur after sign-in');
      const lastCall = setDocCalls[setDocCalls.length - 1];
      assert.deepStrictEqual(
        lastCall.data.savedExams,
        [],
        'Expected cloud document savedExams to be empty after offline release merge'
      );
      assert.deepStrictEqual(
        lastCall.data.releasedSavedExams,
        {
          saved_offline_target: 2000,
          'שחזור מבחן ממשלתי 2023': 2000,
        },
        'Expected cloud push to persist releasedSavedExams tombstones for other devices'
      );
    });

    it('synchronizes saved exam removal from Smartphone to Laptop without resurrection on refresh [SYNC-04]', async () => {
      const slot = {
        id: 'saved_5000',
        sourceName: 'שחזור מבחן מרכזי 2025',
        title: 'שחזור מבחן מרכזי 2025',
        questionCount: 50,
        questionIds: ['q1', 'q2'],
        savedAt: new Date(5000).toISOString(),
        status: 'READY',
        score: null,
        completedAt: null,
      };

      // Laptop currently has the saved exam locally and in the initial cloud snapshot
      const laptopStore = createStore({
        ...createInitialState(),
        savedExams: [slot],
        releasedSavedExams: {},
      });
      const laptopStorage = createStorageAdapter({
        localStorage: createMemoryStorage(),
        sessionStorage: createMemoryStorage(),
      });

      const fakeSdk = createFakeFirebaseSdk({
        initialDocData: {
          schemaVersion: 2,
          mistakes: [],
          mistakeTimestamps: {},
          userStats: {
            totalAnswered: 0,
            totalCorrect: 0,
            examsCompleted: 0,
            lastResetAt: 0,
            categoryStats: {},
          },
          savedExams: [slot],
          releasedSavedExams: {},
          updatedAt: new Date(5000).toISOString(),
        },
      });

      const laptopSync = createCloudSyncService({
        firebaseSdk: fakeSdk,
        store: laptopStore,
        storage: laptopStorage,
        debounceMs: 5,
      });

      await laptopSync.init();
      await laptopSync.signIn();
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(laptopStore.getState().savedExams.length, 1);

      // Smartphone releases the saved exam and pushes updated cloud doc with tombstone
      fakeSdk.triggerSnapshot({
        schemaVersion: 2,
        mistakes: [],
        mistakeTimestamps: {},
        userStats: {
          totalAnswered: 0,
          totalCorrect: 0,
          examsCompleted: 0,
          lastResetAt: 0,
          categoryStats: {},
        },
        savedExams: [],
        releasedSavedExams: {
          saved_5000: 6000,
          'שחזור מבחן מרכזי 2025': 6000,
        },
        updatedAt: new Date(6000).toISOString(),
      });

      assert.equal(
        laptopStore.getState().savedExams.length,
        0,
        'Expected Laptop savedExams to become empty when Smartphone pushes release tombstone'
      );
      assert.equal(
        laptopStorage.loadProgress().savedExams.length,
        0,
        'Expected Laptop localStorage savedExams to clear after remote release tombstone'
      );
      assert.equal(
        laptopStorage.loadProgress().releasedSavedExams.saved_5000,
        6000,
        'Expected Laptop localStorage to store remote release tombstone'
      );
    });

    it('shows user error indications when resetCloudData, signOut, or getRedirectResult fails', async () => {
      const localStorage = createMemoryStorage();
      const sessionStorage = createMemoryStorage();
      const store = createStore(createInitialState());
      const storage = createStorageAdapter({ localStorage, sessionStorage });
      const toastMessages = [];
      const reportedErrors = [];

      const fakeSdk = createFakeFirebaseSdk();
      fakeSdk.getRedirectResult = async () => {
        throw new Error('Redirect token expired');
      };
      fakeSdk.signOut = async () => {
        throw new Error('Sign-out network failure');
      };

      const cloudSync = createCloudSyncService({
        firebaseSdk: fakeSdk,
        store,
        storage,
        toast: { showToast: (msg) => toastMessages.push(msg) },
        notifyError: (msg) => reportedErrors.push(msg),
        debounceMs: 5,
      });

      await cloudSync.init();
      assert.equal(
        reportedErrors.some((msg) => msg.includes('שגיאה בהשלמת ההתחברות')),
        true
      );

      await cloudSync.signIn();

      fakeSdk.setSetDocError(
        Object.assign(new Error('Offline reset error'), { code: 'unavailable' })
      );
      const resetOk = await cloudSync.resetCloudData();
      assert.equal(resetOk, false);
      assert.equal(store.getState().auth.syncStatus, 'offline');
      assert.equal(
        toastMessages.some((msg) => msg.includes('הסנכרון לענן נכשל')),
        true
      );

      const signOutOk = await cloudSync.signOut();
      assert.equal(signOutOk, false);
      assert.equal(
        reportedErrors.some((msg) => msg.includes('שגיאה בהתנתקות מחשבון הענן')),
        true
      );
    });

    it('blocks cloud pushes until initial Firestore hydration succeeds (prevents fresh device overwrite on getDoc failure)', async () => {
      const localStorage = createMemoryStorage();
      const sessionStorage = createMemoryStorage();
      const store = createStore(createInitialState());
      const storage = createStorageAdapter({ localStorage, sessionStorage });
      const clock = createFakeClock();
      const listeners = new Map();
      const fakeWindow = {
        addEventListener: (event, handler) => listeners.set(event, handler),
      };

      const cloudDoc = {
        schemaVersion: 2,
        mistakes: ['q_cloud_mistake'],
        mistakeTimestamps: { q_cloud_mistake: { updatedAt: 2000, removed: false } },
        userStats: {
          totalAnswered: 120,
          totalCorrect: 100,
          examsCompleted: 3,
          lastResetAt: 0,
          categoryStats: { 'אתיקה, חוק ובטיחות המטופל': { correct: 30, total: 35 } },
          domainStats: {},
          clusterStats: {},
          questionAttempts: { q_001: 4 },
        },
        savedExams: [],
      };

      const fakeSdk = createFakeFirebaseSdk({ initialDocData: cloudDoc });
      let getDocCalls = 0;
      let shouldFailGetDoc = true;
      fakeSdk.getDoc = async () => {
        getDocCalls += 1;
        if (shouldFailGetDoc) {
          const err = new Error('Simulated getDoc timeout');
          err.code = 'unavailable';
          throw err;
        }
        return {
          exists: () => true,
          data: () => cloudDoc,
        };
      };

      const cloudSync = createCloudSyncService({
        firebaseSdk: fakeSdk,
        store,
        storage,
        debounceMs: 10,
        setTimeoutFn: clock.setTimeoutFn,
        clearTimeoutFn: clock.clearTimeoutFn,
        window: fakeWindow,
      });

      await cloudSync.init();
      await cloudSync.signIn();

      assert.equal(cloudSync.isHydrated(), false, 'Must remain unhydrated after failed getDoc');
      assert.equal(fakeSdk.getSetDocCalls().length, 0, 'Must perform zero pushes while unhydrated');

      // Fresh device answers 1 question locally while unhydrated
      store.setState({
        userStats: {
          ...store.getState().userStats,
          totalAnswered: 1,
          totalCorrect: 1,
          questionAttempts: { q_002: 1 },
        },
      });
      cloudSync.schedulePush();
      const immediatePushOk = await cloudSync.pushNow();
      await clock.advanceTimers(50);

      assert.equal(
        immediatePushOk,
        false,
        'pushNow must refuse to overwrite cloud before hydration'
      );
      assert.equal(cloudSync.hasPendingPush(), true, 'Must remember queued push until hydrated');
      assert.equal(fakeSdk.getSetDocCalls().length, 0, 'Still zero setDoc calls while unhydrated');

      // When onSnapshot delivers real cloud doc, hydrate + merge + flush queued local progress
      fakeSdk.triggerSnapshot(cloudDoc);
      assert.equal(cloudSync.isHydrated(), true, 'Snapshot delivery marks client hydrated');
      assert.equal(store.getState().userStats.totalAnswered, 120);
      assert.equal(store.getState().userStats.questionAttempts.q_001, 4);
      assert.equal(store.getState().userStats.questionAttempts.q_002, 1);

      await clock.advanceTimers(20);
      const setDocCalls = fakeSdk.getSetDocCalls();
      assert.equal(setDocCalls.length, 1, 'Flushes exactly once after hydration succeeds');
      assert.equal(setDocCalls[0].data.userStats.totalAnswered, 120);
      assert.equal(setDocCalls[0].data.userStats.questionAttempts.q_001, 4);
      assert.equal(setDocCalls[0].data.userStats.questionAttempts.q_002, 1);

      // Verify window "online" retries getDoc when unhydrated after reset/blip and resetCloudData clears nested maps cleanly
      shouldFailGetDoc = false;
      const beforeGetDoc = getDocCalls;
      fakeSdk.triggerSnapshot(cloudDoc);
      assert.equal(getDocCalls, beforeGetDoc);

      await cloudSync.resetCloudData();
      const resetCall = fakeSdk.getSetDocCalls().at(-1);
      assert.equal(
        resetCall.options,
        undefined,
        'resetCloudData must replace document without merge:true so nested maps are cleared'
      );

      // Also test online recovery from unhydrated state
      cloudSync.unbindSession();
      const store2 = createStore(createInitialState());
      const sync2 = createCloudSyncService({
        firebaseSdk: fakeSdk,
        store: store2,
        storage,
        debounceMs: 10,
        setTimeoutFn: clock.setTimeoutFn,
        clearTimeoutFn: clock.clearTimeoutFn,
        window: fakeWindow,
      });
      shouldFailGetDoc = true;
      await sync2.init();
      await sync2.signIn();
      assert.equal(sync2.isHydrated(), false);

      shouldFailGetDoc = false;
      const onlineHandler = listeners.get('online');
      assert.equal(typeof onlineHandler, 'function');
      await onlineHandler();
      assert.equal(sync2.isHydrated(), true);
      assert.equal(store2.getState().userStats.totalAnswered, 120);
    });
  });
});
