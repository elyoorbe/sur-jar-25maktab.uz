export type Lang = 'uz' | 'ru' | 'en';

export interface Certificate {
  id: string;
  title: string;
  issuer: string;
  date: string;
  url: string;
}

export interface TeacherRecord {
  id: string;
  order: number;
  name: string;
  ini: string;
  subj: string;
  grp: string;
  exp: number | null;
  cat: string;
  home: string;
  classes: string;
  room: string;
  q: string;
  about: string;
  education: string;
  certificates: Certificate[];
  photoUrl?: string;
  img?: string | null;
  isPersisted?: boolean;
  updatedAt?: unknown;
  updatedBy?: string;
}

export type ScheduleDayKey = 'du' | 'se' | 'ch' | 'pa' | 'ju' | 'sh';

export interface ClassScheduleRecord {
  classId: string;
  shift: '1' | '2';
  times: string[];
  days: Record<ScheduleDayKey, string[]>;
  note: string;
  isPersisted?: boolean;
  updatedAt?: unknown;
  updatedBy?: string;
}

export type ClassLetter = 'A' | 'B' | 'V' | 'G' | 'D';

export interface ClassItem {
  id: string;
  g: number;
  L: ClassLetter;
  cap: number;
  st: number;
  homeTeacherId: string | null;
  lv: 0 | 1 | 2;
  prof: string;
  n: number;
  sch: string[][];
  room: string | null;
  shift?: '1' | '2';
  times?: string[];
  scheduleNote?: string;
  hasCustomSchedule?: boolean;
}

export interface CoordinatorItem {
  name: string;
  ini: string;
  s: string;
  role: string;
  scope: string;
  room: string;
  hdays: string;
  htime: string;
  duties: string[];
}

export interface DelegatedAdminRecord {
  uid: string;
  email: string;
  addedBy: string;
  createdAt?: unknown;
}

export interface TeacherAccountRecord {
  uid: string;
  teacherId: string;
  username: string;
  authEmail: string;
  createdBy: string;
  createdAt?: unknown;
}

export type AdmissionStatus = 'new' | 'contacted' | 'accepted';

export interface AdmissionRecord {
  id: string;
  name: string;
  phone: string;
  cls: string;
  msg: string;
  lang: Lang;
  status: AdmissionStatus;
  telegramSent: boolean;
  createdAt?: unknown;
}

export type NewsCategory = 'announcement' | 'event' | 'achievement' | 'urgent';

export interface NewsItem {
  id: string;
  title: string;
  summary: string;
  content: string;
  category: NewsCategory;
  imageUrl: string;
  pinned: boolean;
  authorName: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  createdAtMillis: number;
}

export interface Maktab25Bridge {
  saveImage?: (filename: string, base64DataUrl: string) => boolean;
  showNotification?: (title: string, body: string) => boolean;
}

declare global {
  interface Window {
    Maktab25Bridge?: Maktab25Bridge;
  }
}



