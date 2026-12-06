import {
  Certificate,
  DelegatedAdminRecord,
  TeacherAccountRecord,
  TeacherRecord,
} from '../types/school';
import { DEFAULT_TEACHERS, getInitials } from '../data/schoolData';
import { TEACHER_PHOTOS } from '../data/teacherPhotos';
import { normalizeSafeUrl } from '../utils/imageCompress';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  TEACHER_AUTH_DOMAIN,
} from '../utils/teacherAuth';
import {
  apiFetch,
  PortalUser,
  refreshAdminOverview,
  refreshPortalSnapshot,
  subscribeAdminOverview,
  subscribePortalSnapshot,
} from './d1Client';

export { BOOTSTRAPPED_ADMIN_EMAIL };

function sanitizeCertificates(raw: unknown): Certificate[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .slice(0, 15)
    .map((item, idx) => {
      const rawUrl = typeof item.url === 'string' ? normalizeSafeUrl(item.url).slice(0, 45000) : '';
      const rawTitle = typeof item.title === 'string' ? item.title.trim().slice(0, 200) : '';
      const rawIssuer = typeof item.issuer === 'string' ? item.issuer.trim().slice(0, 200) : '';
      const rawDate = typeof item.date === 'string' ? item.date.trim().slice(0, 40) : '';
      const fallbackTitle = rawTitle || (rawUrl || rawIssuer ? 'Sertifikat' : '');
      return {
        id: typeof item.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 64) : `cert-${idx + 1}`,
        title: fallbackTitle,
        issuer: rawIssuer,
        date: rawDate,
        url: rawUrl,
      };
    })
    .filter((cert) => cert.title.length > 0);
}

function sanitizePhotoUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed === 'none') return 'none';
  const normalized = normalizeSafeUrl(trimmed).slice(0, 45000);
  if (
    normalized.startsWith('data:image/') ||
    normalized.startsWith('https://') ||
    normalized.startsWith('http://')
  ) {
    return normalized;
  }
  return '';
}

function mapDocToTeacher(id: string, data: Record<string, unknown>, fallback?: TeacherRecord): TeacherRecord {
  const name = typeof data.name === 'string' && data.name.trim() ? data.name.trim() : fallback?.name || '';
  const photoOverride = sanitizePhotoUrl(data.photoUrl);
  const archiveImg =
    TEACHER_PHOTOS[name] ||
    (fallback?.name ? TEACHER_PHOTOS[fallback.name] : null) ||
    fallback?.img ||
    null;
  const resolvedImg = photoOverride === 'none' ? null : photoOverride || archiveImg;
  return {
    id,
    order: typeof data.order === 'number' ? data.order : fallback?.order ?? 9999,
    name,
    ini: typeof data.ini === 'string' && data.ini.trim() ? data.ini.trim() : getInitials(name),
    subj: typeof data.subj === 'string' && data.subj.trim() ? data.subj.trim() : fallback?.subj || 'sub.teacher',
    grp: typeof data.grp === 'string' ? data.grp : fallback?.grp || '',
    exp: typeof data.exp === 'number' ? data.exp : null,
    cat: typeof data.cat === 'string' ? data.cat : fallback?.cat || '',
    home: typeof data.home === 'string' ? data.home : fallback?.home || '',
    classes: typeof data.classes === 'string' ? data.classes : fallback?.classes || '',
    room: typeof data.room === 'string' ? data.room : fallback?.room || '',
    q: typeof data.q === 'string' ? data.q : fallback?.q || '',
    about: typeof data.about === 'string' ? data.about : fallback?.about || '',
    education: typeof data.education === 'string' ? data.education : fallback?.education || '',
    certificates: sanitizeCertificates(data.certificates),
    photoUrl: photoOverride,
    img: resolvedImg,
    isPersisted: true,
    updatedAt: data.updatedAt,
    updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
  };
}

export function mergeWithBaseline(persistedTeachers: Map<string, TeacherRecord>): TeacherRecord[] {
  const merged: TeacherRecord[] = DEFAULT_TEACHERS.map((base) => {
    const persisted = persistedTeachers.get(base.id);
    if (!persisted) return base;
    return persisted;
  });

  const baselineIds = new Set(DEFAULT_TEACHERS.map((t) => t.id));
  const extra: TeacherRecord[] = [];
  persistedTeachers.forEach((teacher, id) => {
    if (!baselineIds.has(id)) {
      extra.push(teacher);
    }
  });

  return [...merged, ...extra].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}

export function subscribeTeachers(
  onUpdate: (teachers: TeacherRecord[], persistedCount: number) => void,
  onError?: (err: Error) => void
): () => void {
  const baseById = new Map(DEFAULT_TEACHERS.map((t) => [t.id, t]));

  return subscribePortalSnapshot(
    (snapshot) => {
      const persistedMap = new Map<string, TeacherRecord>();
      snapshot.teachers.forEach((row) => {
        const id = typeof row.id === 'string' ? row.id : '';
        if (!id) return;
        persistedMap.set(id, mapDocToTeacher(id, row, baseById.get(id)));
      });
      onUpdate(mergeWithBaseline(persistedMap), snapshot.persistedTeacherCount);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

function buildTeacherPayload(teacher: TeacherRecord) {
  const trimmedName = teacher.name.trim().slice(0, 140);
  return {
    id: teacher.id,
    order: Number.isFinite(teacher.order) ? Math.max(0, Math.min(100000, Math.round(teacher.order))) : 0,
    name: trimmedName,
    ini: (teacher.ini || getInitials(trimmedName)).slice(0, 8),
    subj: (teacher.subj || 'sub.teacher').trim().slice(0, 120),
    grp: (teacher.grp || '').trim().slice(0, 40),
    exp: teacher.exp != null && Number.isFinite(teacher.exp) ? Math.max(0, Math.min(80, Math.round(teacher.exp))) : null,
    cat: (teacher.cat || '').trim().slice(0, 20),
    home: (teacher.home || '').trim().slice(0, 16),
    classes: (teacher.classes || '').trim().slice(0, 300),
    room: (teacher.room || '').trim().slice(0, 40),
    q: (teacher.q || '').trim().slice(0, 300),
    about: (teacher.about || '').trim().slice(0, 2000),
    education: (teacher.education || '').trim().slice(0, 300),
    certificates: sanitizeCertificates(teacher.certificates),
    photoUrl: sanitizePhotoUrl(teacher.photoUrl),
  };
}

export async function saveTeacherToFirestore(
  teacher: TeacherRecord,
  _uid: string,
  previousHomeroomOwner?: TeacherRecord | null
): Promise<void> {
  await apiFetch('/api/teachers', {
    method: 'POST',
    body: JSON.stringify({
      teacher: buildTeacherPayload(teacher),
      previousHomeroomOwnerId:
        previousHomeroomOwner && previousHomeroomOwner.id !== teacher.id
          ? previousHomeroomOwner.id
          : undefined,
    }),
  });
  await refreshPortalSnapshot().catch(() => undefined);
}

export async function deleteTeacherFromFirestore(teacherId: string): Promise<void> {
  await apiFetch(`/api/teachers/${encodeURIComponent(teacherId)}`, {
    method: 'DELETE',
  });
  await refreshPortalSnapshot().catch(() => undefined);
}

export async function syncBaselineTeachersToFirestore(
  teachers: TeacherRecord[],
  _uid: string
): Promise<number> {
  const missing = teachers.filter((t) => !t.isPersisted);
  if (missing.length === 0) return 0;

  await apiFetch('/api/teachers/seed', {
    method: 'POST',
    body: JSON.stringify({
      teachers: missing.map((t) => buildTeacherPayload(t)),
    }),
  });
  await refreshPortalSnapshot().catch(() => undefined);
  return missing.length;
}

export async function checkIsAdmin(user: PortalUser | null): Promise<boolean> {
  if (!user) return false;
  return user.role === 'super_admin' || user.role === 'admin';
}

export function createNewTeacherId(existingTeachers: TeacherRecord[]): string {
  const existingIds = new Set(existingTeachers.map((t) => t.id));
  let idx = existingTeachers.length + 1;
  while (existingIds.has(`t-${String(idx).padStart(3, '0')}`)) {
    idx++;
  }
  return `t-${String(idx).padStart(3, '0')}`;
}

export function subscribeDelegatedAdmins(
  onUpdate: (admins: DelegatedAdminRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  return subscribeAdminOverview((overview) => {
    const list: DelegatedAdminRecord[] = overview.admins.map((row) => ({
      uid: typeof row.uid === 'string' ? row.uid : '',
      email: typeof row.email === 'string' ? row.email : '',
      addedBy: typeof row.addedBy === 'string' ? row.addedBy : '',
      createdAt: row.createdAt,
    }));
    onUpdate(list);
  }, onError);
}

export async function addDelegatedAdmin(
  targetEmail: string,
  password: string
): Promise<void> {
  const cleanEmail = targetEmail.trim().toLowerCase();
  if (cleanEmail.length < 3 || cleanEmail.length > 200 || !cleanEmail.includes('@')) {
    throw new Error('Email noto‘g‘ri formatda');
  }
  if (password.length < 6) {
    throw new Error('Parol kamida 6 ta belgi bo‘lsin');
  }
  await apiFetch('/api/admins', {
    method: 'POST',
    body: JSON.stringify({ email: cleanEmail, password }),
  });
  await refreshAdminOverview().catch(() => undefined);
}

export async function removeDelegatedAdmin(targetUid: string): Promise<void> {
  await apiFetch(`/api/admins/${encodeURIComponent(targetUid)}`, {
    method: 'DELETE',
  });
  await refreshAdminOverview().catch(() => undefined);
}

export async function checkTeacherAccount(
  user: PortalUser | null
): Promise<TeacherAccountRecord | null> {
  if (!user || user.role !== 'teacher' || !user.teacherId) return null;
  return {
    uid: user.uid,
    teacherId: user.teacherId,
    username: user.username,
    authEmail: user.email,
    createdBy: '',
  };
}

export function subscribeTeacherAccounts(
  onUpdate: (accounts: TeacherAccountRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  return subscribeAdminOverview((overview) => {
    const list: TeacherAccountRecord[] = overview.teacherAccounts
      .filter((row) => typeof row.teacherId === 'string' && Boolean(row.teacherId))
      .map((row) => ({
        uid: typeof row.uid === 'string' ? row.uid : '',
        teacherId: String(row.teacherId),
        username: typeof row.username === 'string' ? row.username : '',
        authEmail: typeof row.authEmail === 'string' ? row.authEmail : '',
        createdBy: typeof row.createdBy === 'string' ? row.createdBy : '',
        createdAt: row.createdAt,
      }));
    onUpdate(list);
  }, onError);
}

export async function provisionTeacherAccount(
  teacher: TeacherRecord,
  username: string,
  defaultPassword: string,
  adminUid: string
): Promise<TeacherAccountRecord> {
  const cleanUsername = username.trim().toLowerCase().slice(0, 140);
  const res = await apiFetch<{
    ok: boolean;
    accounts?: Array<{
      uid: string;
      teacherId: string;
      username: string;
      authEmail: string;
      createdBy: string;
    }>;
  }>('/api/teacher-accounts', {
    method: 'POST',
    body: JSON.stringify({
      teacherId: teacher.id,
      username: cleanUsername,
      password: defaultPassword,
      teacher: !teacher.isPersisted ? buildTeacherPayload(teacher) : { id: teacher.id, name: teacher.name },
    }),
  });

  await Promise.all([
    refreshAdminOverview().catch(() => undefined),
    refreshPortalSnapshot().catch(() => undefined),
  ]);

  const created = res.accounts?.[0];
  return (
    created || {
      uid: `u-${teacher.id}`,
      teacherId: teacher.id,
      username: cleanUsername,
      authEmail: `${cleanUsername}@${TEACHER_AUTH_DOMAIN}`,
      createdBy: adminUid,
    }
  );
}

export async function provisionTeacherAccountsBatch(
  items: Array<{
    teacher: TeacherRecord;
    username: string;
    password: string;
  }>
): Promise<number> {
  if (items.length === 0) return 0;
  const payloadItems = items.slice(0, 8).map((item) => ({
    teacherId: item.teacher.id,
    username: item.username.trim().toLowerCase().slice(0, 140),
    password: item.password,
    teacher: !item.teacher.isPersisted
      ? buildTeacherPayload(item.teacher)
      : { id: item.teacher.id, name: item.teacher.name },
  }));

  const res = await apiFetch<{
    ok: boolean;
    accounts?: Array<Record<string, unknown>>;
  }>('/api/teacher-accounts/bulk', {
    method: 'POST',
    body: JSON.stringify({ items: payloadItems }),
  });

  return res.accounts?.length ?? payloadItems.length;
}

export async function deleteTeacherAccountLink(uid: string): Promise<void> {
  await apiFetch(`/api/teacher-accounts/${encodeURIComponent(uid)}`, {
    method: 'DELETE',
  });
  await refreshAdminOverview().catch(() => undefined);
}
