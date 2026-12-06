import { AdmissionRecord, AdmissionStatus, Lang } from '../types/school';
import { apiFetch, refreshAdminOverview, subscribeAdminOverview } from './d1Client';

export function generateAdmissionRefId(): string {
  let num = Math.floor(1000 + Math.random() * 9000);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    num = 1000 + (arr[0] % 9000);
  }
  return `ZM-2026-${num}`;
}

export async function submitAdmissionToD1(input: {
  refId: string;
  name: string;
  phone: string;
  cls: string;
  msg: string;
  lang: Lang;
}): Promise<{ ok: boolean; refId: string; telegramSent: boolean }> {
  return apiFetch<{ ok: boolean; refId: string; telegramSent: boolean }>('/api/admissions', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function subscribeAdmissions(
  onUpdate: (admissions: AdmissionRecord[]) => void,
  onError?: (err: Error) => void
): () => void {
  return subscribeAdminOverview((overview) => {
    const list: AdmissionRecord[] = overview.admissions.map((data) => {
      const rawStatus = data.status;
      const status: AdmissionStatus =
        rawStatus === 'contacted' || rawStatus === 'accepted' ? rawStatus : 'new';
      const rawLang = data.lang;
      const lang: Lang = rawLang === 'ru' || rawLang === 'en' ? rawLang : 'uz';
      return {
        id: typeof data.id === 'string' ? data.id : '',
        name: typeof data.name === 'string' ? data.name : '',
        phone: typeof data.phone === 'string' ? data.phone : '',
        cls: typeof data.cls === 'string' ? data.cls : '',
        msg: typeof data.msg === 'string' ? data.msg : '',
        lang,
        status,
        telegramSent: Boolean(data.telegramSent),
        createdAt: data.createdAt,
      };
    });
    onUpdate(list);
  }, onError);
}

export async function updateAdmissionStatus(
  id: string,
  status: AdmissionStatus
): Promise<void> {
  await apiFetch(`/api/admissions/${encodeURIComponent(id.trim())}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
  await refreshAdminOverview().catch(() => undefined);
}

export async function deleteAdmissionRecord(id: string): Promise<void> {
  await apiFetch(`/api/admissions/${encodeURIComponent(id.trim())}`, {
    method: 'DELETE',
  });
  await refreshAdminOverview().catch(() => undefined);
}
