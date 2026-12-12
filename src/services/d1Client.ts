export interface PortalUser {
  uid: string;
  id: string;
  username: string;
  email: string;
  role: 'super_admin' | 'admin' | 'teacher';
  teacherId: string | null;
  displayName: string;
  mustChangePassword: boolean;
}

export interface D1AuthStatus {
  dbReady: boolean;
  adminClaimed: boolean;
  passcodeEnvConfigured: boolean;
}

export interface PortalDataSnapshot {
  teachers: Array<Record<string, unknown>>;
  persistedTeacherCount: number;
  schedules: Array<Record<string, unknown>>;
  news: Array<Record<string, unknown>>;
}

export interface AdminOverviewSnapshot {
  admissions: Array<Record<string, unknown>>;
  admins: Array<Record<string, unknown>>;
  teacherAccounts: Array<Record<string, unknown>>;
}

export class D1ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 500, code = 'API_ERROR') {
    super(message);
    this.name = 'D1ApiError';
    this.status = status;
    this.code = code;
  }
}

// Session Bearer token lives strictly in memory (never in localStorage or sessionStorage)
let memoryAuthToken: string | null = null;
let currentUser: PortalUser | null = null;
let authLoadingState = true;
let authStatusState: D1AuthStatus | null = null;

function mapApiUser(raw: Record<string, unknown> | null | undefined): PortalUser | null {
  if (!raw || typeof raw.id !== 'string') return null;
  const role =
    raw.role === 'super_admin' || raw.role === 'admin' || raw.role === 'teacher'
      ? raw.role
      : 'teacher';
  return {
    uid: raw.id,
    id: raw.id,
    username: typeof raw.username === 'string' ? raw.username : '',
    email: typeof raw.email === 'string' ? raw.email : '',
    role,
    teacherId: typeof raw.teacherId === 'string' && raw.teacherId ? raw.teacherId : null,
    displayName: typeof raw.displayName === 'string' ? raw.displayName : '',
    mustChangePassword: Boolean(raw.mustChangePassword),
  };
}

type AuthListener = (user: PortalUser | null, loading: boolean, status: D1AuthStatus | null) => void;
const authListeners = new Set<AuthListener>();

function notifyAuthListeners() {
  authListeners.forEach((listener) => {
    listener(currentUser, authLoadingState, authStatusState);
  });
}

export function getAuthSnapshot(): {
  user: PortalUser | null;
  loading: boolean;
  status: D1AuthStatus | null;
} {
  return { user: currentUser, loading: authLoadingState, status: authStatusState };
}

export function subscribeAuth(listener: AuthListener): () => void {
  authListeners.add(listener);
  listener(currentUser, authLoadingState, authStatusState);
  return () => {
    authListeners.delete(listener);
  };
}

export async function apiFetch<T = Record<string, unknown>>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers);
  if (memoryAuthToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${memoryAuthToken}`);
  }
  if (!headers.has('X-Requested-With')) {
    headers.set('X-Requested-With', 'Maktab25Portal');
  }
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(path, {
    ...init,
    credentials: init.credentials || 'same-origin',
    headers,
    cache: 'no-store',
  });

  const data = (await response.json().catch(() => null)) as
    | (Record<string, unknown> & { ok?: boolean; error?: string; code?: string })
    | null;

  if (!response.ok || data?.ok === false) {
    if (response.status === 401 && (memoryAuthToken || currentUser) && path !== '/api/auth/login') {
      memoryAuthToken = null;
      currentUser = null;
      notifyAuthListeners();
    }
    const msg =
      typeof data?.error === 'string' && data.error
        ? data.error
        : `Server xatoligi (${response.status})`;
    const code = typeof data?.code === 'string' ? data.code : 'API_ERROR';
    throw new D1ApiError(msg, response.status, code);
  }

  return (data || {}) as T;
}

export async function initAuthSession(): Promise<D1AuthStatus> {
  authLoadingState = true;
  notifyAuthListeners();
  try {
    const res = await apiFetch<{
      ok: boolean;
      dbReady?: boolean;
      adminClaimed?: boolean;
      passcodeEnvConfigured?: boolean;
      user?: Record<string, unknown> | null;
    }>('/api/auth/status');

    authStatusState = {
      dbReady: Boolean(res.dbReady ?? true),
      adminClaimed: Boolean(res.adminClaimed),
      passcodeEnvConfigured: Boolean(res.passcodeEnvConfigured),
    };
    currentUser = mapApiUser(res.user);
    return authStatusState;
  } catch {
    const fallbackStatus: D1AuthStatus = {
      dbReady: false,
      adminClaimed: true,
      passcodeEnvConfigured: false,
    };
    authStatusState = fallbackStatus;
    return fallbackStatus;
  } finally {
    authLoadingState = false;
    notifyAuthListeners();
  }
}

export async function claimInitialAdmin(password: string, email?: string): Promise<PortalUser> {
  const res = await apiFetch<{
    ok: boolean;
    token: string;
    user: Record<string, unknown>;
  }>('/api/auth/claim-admin', {
    method: 'POST',
    body: JSON.stringify({ password, email }),
  });

  memoryAuthToken = res.token;
  currentUser = mapApiUser(res.user);
  authStatusState = {
    dbReady: true,
    adminClaimed: true,
    passcodeEnvConfigured: false,
  };
  authLoadingState = false;
  notifyAuthListeners();
  if (!currentUser) {
    throw new D1ApiError('Admin yaratishda xatolik', 500, 'INVALID_USER');
  }
  return currentUser;
}

export async function loginWithD1(identifier: string, password: string): Promise<PortalUser> {
  const res = await apiFetch<{
    ok: boolean;
    token: string;
    user: Record<string, unknown>;
  }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier, password }),
  });

  memoryAuthToken = res.token;
  currentUser = mapApiUser(res.user);
  authLoadingState = false;
  notifyAuthListeners();
  if (!currentUser) {
    throw new D1ApiError('Kirishda xatolik', 500, 'INVALID_USER');
  }
  return currentUser;
}

export async function logoutFromD1(): Promise<void> {
  try {
    if (memoryAuthToken || currentUser) {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    }
  } catch {
    // always clear local session even on offline error
  } finally {
    memoryAuthToken = null;
    currentUser = null;
    notifyAuthListeners();
  }
}

export async function changeOwnPassword(newPassword: string): Promise<void> {
  await apiFetch('/api/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ newPassword }),
  });
  if (currentUser) {
    currentUser = { ...currentUser, mustChangePassword: false };
    notifyAuthListeners();
  }
}

// Shared public portal snapshot hub (coalesces /api/portal-data across teachers, schedules, news)
type PortalListener = (snapshot: PortalDataSnapshot) => void;
type ErrorListener = (err: Error) => void;

const portalSubscribers = new Map<PortalListener, ErrorListener | undefined>();
let latestPortalSnapshot: PortalDataSnapshot | null = null;
let portalFetchPromise: Promise<PortalDataSnapshot> | null = null;
let portalPollTimer: number | null = null;
let portalVisibilityBound = false;

function handlePortalVisibilityChange() {
  if (typeof document !== 'undefined' && document.visibilityState === 'visible' && portalSubscribers.size > 0) {
    void refreshPortalSnapshot();
  }
}

function startPortalPollingIfNeeded() {
  if (typeof window === 'undefined') return;
  if (portalPollTimer === null && portalSubscribers.size > 0) {
    portalPollTimer = window.setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        void refreshPortalSnapshot();
      }
    }, 25_000);
  }
  if (!portalVisibilityBound && typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handlePortalVisibilityChange);
    portalVisibilityBound = true;
  }
}

function stopPortalPollingIfEmpty() {
  if (portalSubscribers.size > 0) return;
  if (portalPollTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(portalPollTimer);
    portalPollTimer = null;
  }
  if (portalVisibilityBound && typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', handlePortalVisibilityChange);
    portalVisibilityBound = false;
  }
}

export async function refreshPortalSnapshot(): Promise<PortalDataSnapshot> {
  if (portalFetchPromise) return portalFetchPromise;
  portalFetchPromise = apiFetch<PortalDataSnapshot & { ok: boolean }>('/api/portal-data')
    .then((res) => {
      const snap: PortalDataSnapshot = {
        teachers: Array.isArray(res.teachers) ? res.teachers : [],
        persistedTeacherCount:
          typeof res.persistedTeacherCount === 'number' ? res.persistedTeacherCount : 0,
        schedules: Array.isArray(res.schedules) ? res.schedules : [],
        news: Array.isArray(res.news) ? res.news : [],
      };
      latestPortalSnapshot = snap;
      portalSubscribers.forEach((_errCb, cb) => {
        cb(snap);
      });
      return snap;
    })
    .catch((err) => {
      const wrapped = err instanceof Error ? err : new Error('Ma’lumotlarni yuklab bo‘lmadi');
      // Only propagate fatal errors if we don't have any snapshot yet, keep UI functional otherwise
      if (!latestPortalSnapshot) {
        portalSubscribers.forEach((errCb) => {
          if (errCb) errCb(wrapped);
        });
      }
      throw wrapped;
    })
    .finally(() => {
      portalFetchPromise = null;
    });

  return portalFetchPromise;
}

export function subscribePortalSnapshot(
  onUpdate: PortalListener,
  onError?: ErrorListener
): () => void {
  portalSubscribers.set(onUpdate, onError);
  startPortalPollingIfNeeded();

  if (latestPortalSnapshot) {
    onUpdate(latestPortalSnapshot);
  }
  void refreshPortalSnapshot().catch(() => {
    // handled inside refreshPortalSnapshot / fallback baseline
  });

  return () => {
    portalSubscribers.delete(onUpdate);
    stopPortalPollingIfEmpty();
  };
}

// Shared admin overview hub (admissions, delegated admins, teacherAccounts)
type OverviewListener = (snapshot: AdminOverviewSnapshot) => void;
const overviewSubscribers = new Map<OverviewListener, ErrorListener | undefined>();
let latestOverviewSnapshot: AdminOverviewSnapshot | null = null;
let overviewFetchPromise: Promise<AdminOverviewSnapshot> | null = null;

export function clearAdminOverviewCache(): void {
  latestOverviewSnapshot = null;
}

export async function refreshAdminOverview(): Promise<AdminOverviewSnapshot | null> {
  if (!memoryAuthToken && !currentUser) return null;
  if (overviewFetchPromise) return overviewFetchPromise;
  overviewFetchPromise = apiFetch<AdminOverviewSnapshot & { ok: boolean }>('/api/admin/overview')
    .then((res) => {
      const snap: AdminOverviewSnapshot = {
        admissions: Array.isArray(res.admissions) ? res.admissions : [],
        admins: Array.isArray(res.admins) ? res.admins : [],
        teacherAccounts: Array.isArray(res.teacherAccounts) ? res.teacherAccounts : [],
      };
      latestOverviewSnapshot = snap;
      overviewSubscribers.forEach((_errCb, cb) => {
        cb(snap);
      });
      return snap;
    })
    .catch((err) => {
      const wrapped = err instanceof Error ? err : new Error('Admin ma’lumotlari yuklanmadi');
      overviewSubscribers.forEach((errCb) => {
        if (errCb) errCb(wrapped);
      });
      throw wrapped;
    })
    .finally(() => {
      overviewFetchPromise = null;
    });
  return overviewFetchPromise;
}

export function subscribeAdminOverview(
  onUpdate: OverviewListener,
  onError?: ErrorListener
): () => void {
  overviewSubscribers.set(onUpdate, onError);
  if (latestOverviewSnapshot) {
    onUpdate(latestOverviewSnapshot);
  }
  void refreshAdminOverview().catch(() => {
    // handled by onError
  });

  return () => {
    overviewSubscribers.delete(onUpdate);
  };
}
