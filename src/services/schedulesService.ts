import { SCHEDULE_DAY_KEYS } from '../data/schoolData';
import { ClassScheduleRecord, ScheduleDayKey } from '../types/school';
import { apiFetch, refreshPortalSnapshot, subscribePortalSnapshot } from './d1Client';

function sanitizeLessonList(raw: unknown, maxPeriods: number): string[] {
  const source = Array.isArray(raw) ? raw : [];
  const count = Math.max(1, Math.min(8, maxPeriods));
  return Array.from({ length: count }, (_, idx) => {
    const val = source[idx];
    return typeof val === 'string' ? val.trim().slice(0, 80) : '';
  });
}

function sanitizeTimes(raw: unknown): string[] {
  const fallback = ['08:30', '09:25', '10:30', '11:25', '13:00', '13:55'];
  if (!Array.isArray(raw) || raw.length === 0) return fallback.slice(0, 6);
  const cleaned = raw
    .slice(0, 8)
    .map((item, idx) =>
      typeof item === 'string' && item.trim()
        ? item.trim().slice(0, 20)
        : fallback[idx] || `${idx + 1}-dars`
    );
  return cleaned.length > 0 ? cleaned : fallback.slice(0, 6);
}

function mapDocToSchedule(
  classId: string,
  data: Record<string, unknown>
): ClassScheduleRecord {
  const times = sanitizeTimes(data.times);
  const rawDays =
    data.days && typeof data.days === 'object'
      ? (data.days as Record<string, unknown>)
      : {};

  const days: Record<ScheduleDayKey, string[]> = {
    du: sanitizeLessonList(rawDays.du, times.length),
    se: sanitizeLessonList(rawDays.se, times.length),
    ch: sanitizeLessonList(rawDays.ch, times.length),
    pa: sanitizeLessonList(rawDays.pa, times.length),
    ju: sanitizeLessonList(rawDays.ju, times.length),
    sh: sanitizeLessonList(rawDays.sh, times.length),
  };

  return {
    classId,
    shift: data.shift === '2' ? '2' : '1',
    times,
    days,
    note: typeof data.note === 'string' ? data.note.trim().slice(0, 300) : '',
    isPersisted: true,
    updatedAt: data.updatedAt,
    updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
  };
}

export function subscribeSchedules(
  onUpdate: (schedules: Map<string, ClassScheduleRecord>) => void,
  onError?: (err: Error) => void
): () => void {
  return subscribePortalSnapshot(
    (snapshot) => {
      const map = new Map<string, ClassScheduleRecord>();
      snapshot.schedules.forEach((row) => {
        const classId = typeof row.classId === 'string' ? row.classId : '';
        if (!classId) return;
        map.set(classId, mapDocToSchedule(classId, row));
      });
      onUpdate(map);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

export async function saveScheduleToFirestore(
  schedule: ClassScheduleRecord,
  _uid: string
): Promise<void> {
  const cleanClassId = schedule.classId.trim().slice(0, 16);
  if (!/^[a-zA-Z0-9_-]{2,16}$/.test(cleanClassId)) {
    throw new Error('Sinf identifikatori noto‘g‘ri');
  }

  const times = sanitizeTimes(schedule.times);
  const days: Record<ScheduleDayKey, string[]> = {
    du: [],
    se: [],
    ch: [],
    pa: [],
    ju: [],
    sh: [],
  };

  SCHEDULE_DAY_KEYS.forEach((key) => {
    days[key] = sanitizeLessonList(schedule.days[key], times.length);
  });

  await apiFetch(`/api/schedules/${encodeURIComponent(cleanClassId)}`, {
    method: 'PUT',
    body: JSON.stringify({
      shift: schedule.shift === '2' ? '2' : '1',
      times,
      days,
      note: (schedule.note || '').trim().slice(0, 300),
    }),
  });
  await refreshPortalSnapshot().catch(() => undefined);
}

export async function deleteScheduleFromFirestore(classId: string): Promise<void> {
  const cleanClassId = classId.trim();
  await apiFetch(`/api/schedules/${encodeURIComponent(cleanClassId)}`, {
    method: 'DELETE',
  });
  await refreshPortalSnapshot().catch(() => undefined);
}
