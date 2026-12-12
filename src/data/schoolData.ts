import {
  ClassItem,
  ClassLetter,
  ClassScheduleRecord,
  CoordinatorItem,
  Lang,
  ScheduleDayKey,
  TeacherRecord,
} from '../types/school';
import { TEACHER_PHOTOS } from './teacherPhotos';
import { formatTr, ruPlural, translate } from './translations';

export const GROUP_GRADIENTS: Record<string, string> = {
  'grp.bosh': 'linear-gradient(135deg,#C98A00,#5C2A0B)',
  'grp.aniq': 'linear-gradient(135deg,#2547F5,#101C46)',
  'grp.till': 'linear-gradient(135deg,#F2593B,#7A1F3C)',
  'grp.tab': 'linear-gradient(135deg,#0E9F78,#0A3A4A)',
  'grp.gum': 'linear-gradient(135deg,#6F4BFF,#1E1B5B)',
  'grp.san': 'linear-gradient(135deg,#D6336C,#4A1342)',
};

export const STAFF_GRADIENTS: string[] = [
  GROUP_GRADIENTS['grp.aniq'],
  GROUP_GRADIENTS['grp.till'],
  GROUP_GRADIENTS['grp.tab'],
  GROUP_GRADIENTS['grp.gum'],
  GROUP_GRADIENTS['grp.san'],
  GROUP_GRADIENTS['grp.bosh'],
];

export const CO_GRADIENTS: string[] = [
  GROUP_GRADIENTS['grp.aniq'],
  GROUP_GRADIENTS['grp.till'],
  GROUP_GRADIENTS['grp.tab'],
];

export const SUBJECT_GROUPS = [
  'grp.bosh',
  'grp.aniq',
  'grp.till',
  'grp.tab',
  'grp.gum',
  'grp.san',
] as const;

export const SUBJECT_OPTIONS = [
  'sub.teacher',
  'sub.direktor',
  'sub.bosh',
  'sub.mat',
  'sub.matc',
  'sub.alg',
  'sub.fiz',
  'sub.inf',
  'sub.dast',
  'sub.rob',
  'sub.ona',
  'sub.eng',
  'sub.bio',
  'sub.kim',
  'sub.geo',
  'sub.tar',
  'sub.huq',
  'sub.tas',
  'sub.mus',
  'sub.jis',
  'sub.shax',
] as const;

export const CLASS_LETTERS_BY_GRADE: Record<number, readonly ClassLetter[]> = {
  1: ['A', 'B', 'V', 'G'],
  2: ['A', 'B', 'V', 'G', 'D'],
  3: ['A', 'B', 'V', 'G'],
  4: ['A', 'B', 'V', 'G'],
  5: ['A', 'B', 'V'],
  6: ['A', 'B', 'V', 'G'],
  7: ['A', 'B', 'V', 'G'],
  8: ['A', 'B', 'V'],
  9: ['A', 'B', 'V'],
  10: ['A', 'B'],
  11: ['A', 'B', 'V'],
};

const LETTER_OFFSET: Record<ClassLetter, number> = {
  A: 0,
  B: 1,
  V: 2,
  G: 3,
  D: 4,
};

export const ALL_CLASS_IDS: string[] = Array.from({ length: 11 }, (_, idx) => {
  const g = idx + 1;
  const letters = CLASS_LETTERS_BY_GRADE[g] || (['A', 'B', 'V'] as const);
  return letters.map((L) => `${g}-${L}`);
}).flat();

export function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('');
}

export function buildTeacherId(index: number): string {
  return `t-${String(index + 1).padStart(3, '0')}`;
}

export const RAW_TEACHER_NAMES: string[] = [
  'Abdimurotova Muxlisa Ravshan qizi',
  'Abdurasulova Marjona XXX',
  'Alimurodova Dilfuza Xurramovna',
  "Aliqulov Komil Ibodulla o'g'li",
  'Alisherova Durdona Ilhom qizi',
  'Allamurodova Sayyora Isirgapovna',
  'Allanazarova Asal Ismoilovna',
  'Altiboyeva Yulduz Davronovna',
  'Avazova Nafisa Bahodir qizi',
  'Azamova Zulfizar Nuriddin qizi',
  'Ashurova Sojida Maxmud qizi',
  'Baymuratova Zarifa Abdurashitovna',
  'Boboqulova Aziza Xasanovna',
  "Bozorov Xayitmurod Mamadi o'g'li",
  "Bo'tayeva Iroda Qudrat qizi",
  'Davlatova Barno Mamadmuso qizi',
  'Davlatova Komila Alisher qizi',
  'Djavliyeva Saodat Shermuxamedovna',
  'Durmanova Dildora Rustamovna',
  'Ergashova Komila Morday qizi',
  'Ergashova Zebiniso Abdurasul qizi',
  'Eshmuradova Shaxnoza XXX',
  'Garafutdinova Ruzana Yuldashevna',
  'Gulboyeva Lobar Akbar qizi',
  'Guriyeva Fazilat Fayzullayevna',
  'Ibodullayeva Sayyora Shuhratovna',
  'Ikromova Aziza Orif qizi',
  'Iskanova Shoxida Utkirovna',
  "Ismoilov Ilyos Shuxrat o'g'li",
  'Ishburiyeva Saltanat Normuxamdovna',
  "Jamg'irova Dilnoza Ikrom qizi",
  'Javliyeva Farangiz Davron qizi',
  "Jo'rayeva Xamida Ismoil qizi",
  'Jumanazarova Baxtigul Toshqulovna',
  "Jumanazarova Sabrinabonu Turg'un qizi",
  'Jumayev Xidir Xolboyevich',
  'Karimova Muqaddas Shapaatovna',
  'Karimova Odinaxon Abdullajonovna',
  'Kurbanov Baxtiyor Ishbayevich',
  "Ko'chkinova So'g'diyona Sharofiddin qizi",
  'Mahmudova Maftuna Zafar qizi',
  'Maksudova Moxichehra Rustamovna',
  'Mamadiyeva Qunduz Mamaraximovna',
  'Mamajonova Shahnoza Izzatjon qizi',
  'Mamatqulova Qunduz Mamarajab qizi',
  "Mengatova Ra'no Egamberdiyevna",
  'Mengliyeva Sadoqat Panji qizi',
  'Merganov Shuxrat XXX',
  "Mirzayev Yo'ldosh Musurmonqul o'g'li",
  'Murodova Aziza Soatmurod qizi',
  'Mustapakulova Gulbaxor Xudaynazarovna',
  'Muxammadiyeva Fatima Lakayevna',
  'Normatova Fotimaxon Faxriddin qizi',
  'Normuradova Shohista Ergash qizi',
  "Normo'minova Mohira O'tkir qizi",
  "Oltiboyev Abduraim Norto'rayevich",
  'Orolova Durdona Olim qizi',
  "Panjiyev Muxriddin Nurmuxammad o'g'li",
  "Po'latova Maftuna Nuriddin qizi",
  "Qozoqova Maxfuza Ulug'bek qizi",
  "Qulturayev Mexriddin Muxiddin o'g'li",
  'Qurbanova Gulirano Salim qizi',
  "Qurbonboyeva Oqiljon To'raboyevna",
  "Qurbonova Shoira O'rol qizi",
  'Rahmatova Saida Baxodir qizi',
  "Ro'ziyeva Ra'no Muxiddin qizi",
  'Safarova Shoira Shoniyazovna',
  'Saparova Marguba Abdunazarovna',
  'Suyunova Oygul Shoymardon qizi',
  'Suyunova Sohiba Abdushukir qizi',
  'Temirova Barchin Abdurahim qizi',
  "To'g'aymurodova Gulsanam Panji qizi",
  'Toshtemirova Zarina Botir qizi',
  'Turayeva Nasiba Xushboqovna',
  'Turdimuratova Nilufar Xolmurzayevna',
  "Tursoatova Gulxayri G'ofurovna",
  "To'raqulova Ma'rifat Safarovna",
  'Usanova Feruza Allamuratovna',
  "Xaliqova Dilbar Cho'tboyevna",
  'Xudoyberdiyeva Safargul Ishqobilovna',
  'Xudoyberdiyeva Uljamol Ibragimovna',
  'Xudoyqulova Mehriniso Mavlon qizi',
  "Xujamberdiyeva Ug'ilshod Romozon qizi",
  'Yarmatova Gulsara Usmonovna',
  'Yuldasheva Dilbar Eshonkulovna',
  "Yo'ldoshev G'ulombek Baxtiyor o'g'li",
  "O'ralova Muxlisa O'ktam qizi",
  'Shamayeva Dilnavoz Xushbakovna',
  "Sharifova Ma'mura Bahodir qizi",
  'Shoberdiyeva Dilbar Fayzullayevna',
  'Shoimova Shaxnoza Allaberdi qizi',
  "Shoydullayeva E'tibor Sirojiddin qizi",
  'Choriyeva Dildora Mengboyevna',
  'Chorshambiyeva Saodat Rustamovna',
  "Chorshanbiyev G'ayrat Rustamovich",
  'Kobilova Muborak Bobomurod qizi',
  'Menglimamatova Muxlisa Ikrom qizi',
  "Ro'ziyeva Marjona Ixtiyor qizi",
  'Esanova Shahrizoda Quvondiq qizi',
  'Islamova Shohida',
  "Shoberdiyev Abdumo'min",
  'Gokul Mukunda',
];

export const DEFAULT_TEACHERS: TeacherRecord[] = RAW_TEACHER_NAMES.map((name, idx) => ({
  id: buildTeacherId(idx),
  order: idx,
  name,
  ini: getInitials(name),
  subj: 'sub.teacher',
  grp: '',
  exp: null,
  cat: '',
  home: '',
  classes: '',
  room: '',
  q: '',
  about: '',
  education: '',
  certificates: [],
  img: TEACHER_PHOTOS[name] || null,
  isPersisted: false,
}));

export const COORDINATORS: CoordinatorItem[] = [
  {
    name: 'Sahatmurodova Zahro',
    ini: getInitials('Sahatmurodova Zahro'),
    s: 'c1.s',
    role: 'c1.role',
    scope: 'c1.scope',
    room: '210',
    hdays: 'duju',
    htime: '08:00–16:00',
    duties: ['c1.d1', 'c1.d2', 'c1.d3'],
  },
  {
    name: 'Nurboyev Elyorbek',
    ini: getInitials('Nurboyev Elyorbek'),
    s: 'c2.s',
    role: 'c2.role',
    scope: 'c2.scope',
    room: 'lab-2',
    hdays: 'duju',
    htime: '08:30–17:00',
    duties: ['c2.d1', 'c2.d2', 'c2.d3'],
  },
  {
    name: 'Aliboyeva Shaxribonu',
    ini: getInitials('Aliboyeva Shaxribonu'),
    s: 'c3.s',
    role: 'c3.role',
    scope: 'c3.scope',
    room: 'studiya',
    hdays: 'dusha',
    htime: '09:00–17:00',
    duties: ['c3.d1', 'c3.d2', 'c3.d3'],
  },
  {
    name: "O'rolova Laylo",
    ini: getInitials("O'rolova Laylo"),
    s: 'c4.s',
    role: 'c4.role',
    scope: 'c4.scope',
    room: 'zal',
    hdays: 'dusha',
    htime: '09:00–18:00',
    duties: ['c4.d1', 'c4.d2', 'c4.d3'],
  },
  {
    name: 'Qurbonova Mastona',
    ini: getInitials('Qurbonova Mastona'),
    s: 'c5.s',
    role: 'c5.role',
    scope: 'c5.scope',
    room: '215',
    hdays: 'duju',
    htime: '10:00–18:00',
    duties: ['c5.d1', 'c5.d2', 'c5.d3'],
  },
  {
    name: 'Toshmurodov Dilshod',
    ini: getInitials('Toshmurodov Dilshod'),
    s: 'c6.s',
    role: 'c6.role',
    scope: 'c6.scope',
    room: '213',
    hdays: 'duju',
    htime: '08:30–17:00',
    duties: ['c6.d1', 'c6.d2', 'c6.d3'],
  },
  {
    name: "Toshpo'latova Dildora",
    ini: getInitials("Toshpo'latova Dildora"),
    s: 'c7.s',
    role: 'c7.role',
    scope: 'c7.scope',
    room: '112',
    hdays: 'dusha',
    htime: '09:00–17:00',
    duties: ['c7.d1', 'c7.d2', 'c7.d3'],
  },
  {
    name: 'Chorshanbiyeva Nozima',
    ini: getInitials('Chorshanbiyeva Nozima'),
    s: 'c8.s',
    role: 'c8.role',
    scope: 'c8.scope',
    room: '216',
    hdays: 'dusha',
    htime: '09:00–17:00',
    duties: ['c8.d1', 'c8.d2', 'c8.d3'],
  },
];

export const CO_ORDER = [1, 2, 0, 3, 4, 7, 6, 5];

export const TIMES = ['08:30', '09:25', '10:30', '11:25', '13:00', '13:55'];
export const DEFAULT_TIMES_SHIFT_1 = ['08:30', '09:25', '10:30', '11:25', '13:00', '13:55'];
export const DEFAULT_TIMES_SHIFT_2 = ['13:30', '14:25', '15:20', '16:15', '17:10', '18:05'];
export const SCHEDULE_DAY_KEYS: ScheduleDayKey[] = ['du', 'se', 'ch', 'pa', 'ju', 'sh'];

const POOL = {
  lo: ['ona', 'mat', 'eng', 'oqish', 'olam', 'tas', 'mus', 'jis'],
  mid: ['alg', 'ona', 'eng', 'tar', 'bio', 'fiz', 'inf', 'geo', 'jis', 'kim'],
  hi: ['mat', 'fiz', 'kim', 'bio', 'eng', 'ona', 'tar', 'huq', 'inf', 'jis'],
};

export function getDaysShort(lang: Lang, includeSaturday = false): string[] {
  const base = {
    uz: ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sha'],
    ru: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'],
    en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  }[lang];
  return includeSaturday ? base : base.slice(0, 5);
}

export function getDaysFull(lang: Lang, includeSaturday = false): string[] {
  const base = {
    uz: ['Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba'],
    ru: ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'],
    en: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  }[lang];
  return includeSaturday ? base : base.slice(0, 5);
}

export function subjectHue(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (h * 31 + s.charCodeAt(i)) % 360;
  }
  return h;
}

export function resolveSubjectText(lang: Lang, subj: string): string {
  if (!subj) return translate(lang, 'sub.teacher');
  return subj.startsWith('sub.') ? translate(lang, subj) : subj;
}

export function resolveLessonLabel(lang: Lang, rawLesson: string): string {
  const trimmed = String(rawLesson || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('sub.')) {
    const t = translate(lang, trimmed);
    return t === trimmed ? trimmed : t;
  }
  const poolKey = `sub.${trimmed}`;
  const translated = translate(lang, poolKey);
  if (translated !== poolKey) {
    return translated;
  }
  return trimmed;
}

export function formatRoom(lang: Lang, room: string): string {
  const r = String(room || '').trim();
  if (!r) return '';
  if (/^\d/.test(r)) {
    return {
      uz: `${r}-xona`,
      ru: `каб. ${r}`,
      en: `Room ${r}`,
    }[lang];
  }
  const key = `room.${r}`;
  const translated = translate(lang, key);
  return translated === key ? r : translated;
}

export function formatYears(lang: Lang, n: number): string {
  if (lang === 'ru') return `${n} ${ruPlural(n, 'год', 'года', 'лет')}`;
  return formatTr(lang, lang === 'uz' ? 'yr.uz' : 'yr.en', { n });
}

export function formatStudents(lang: Lang, n: number): string {
  if (lang === 'ru') return `${n} ${ruPlural(n, 'ученик', 'ученика', 'учеников')}`;
  return formatTr(lang, lang === 'uz' ? 'uch.uz' : 'uch.en', { n });
}

export function buildDefaultScheduleForClass(classId: string): ClassScheduleRecord {
  const match = /^(\d{1,2})-([ABVGD])$/i.exec(classId.trim());
  const g = match ? Math.max(1, Math.min(11, Number(match[1]))) : 5;
  const rawL = match ? (match[2].toUpperCase() as ClassLetter) : 'A';
  const allowedLetters = CLASS_LETTERS_BY_GRADE[g] || (['A', 'B', 'V'] as const);
  const L: ClassLetter = allowedLetters.includes(rawL) ? rawL : allowedLetters[0];
  const b = LETTER_OFFSET[L] ?? 0;
  const lv: 0 | 1 | 2 = g <= 4 ? 0 : g <= 9 ? 1 : 2;
  const pool = POOL[lv === 0 ? 'lo' : lv === 1 ? 'mid' : 'hi'];
  const n = lv === 0 ? 4 : 6;
  const times = DEFAULT_TIMES_SHIFT_1.slice(0, n);

  const days: Record<ScheduleDayKey, string[]> = {
    du: [],
    se: [],
    ch: [],
    pa: [],
    ju: [],
    sh: [],
  };

  SCHEDULE_DAY_KEYS.forEach((dayKey, d) => {
    const row: string[] = [];
    for (let i = 0; i < n; i++) {
      if (dayKey === 'sh') {
        row.push(lv === 0 ? '' : i < 4 ? pool[(d * 3 + i * 3 + g + b) % pool.length] : '');
      } else {
        row.push(pool[(d * 3 + i * 3 + g + b) % pool.length]);
      }
    }
    days[dayKey] = row;
  });

  return {
    classId: `${g}-${L}`,
    shift: '1',
    times,
    days,
    note: '',
    isPersisted: false,
  };
}

export function buildClasses(
  teachers: TeacherRecord[],
  scheduleOverrides?: Map<string, ClassScheduleRecord>
): ClassItem[] {
  const list: ClassItem[] = [];
  for (let g = 1; g <= 11; g++) {
    const letters = CLASS_LETTERS_BY_GRADE[g] || (['A', 'B', 'V'] as const);
    for (const L of letters) {
      const id = `${g}-${L}`;
      const b = LETTER_OFFSET[L] ?? 0;
      const cap = g <= 4 ? 20 : g <= 9 ? 24 : 18;
      const st = cap - ((g * 3 + b * 2) % 5);
      const homeroomTeacher = teachers.find((t) => t.home === id) || null;
      const lv: 0 | 1 | 2 = g <= 4 ? 0 : g <= 9 ? 1 : 2;
      const prof =
        lv === 0
          ? 'prof.0'
          : lv === 1
            ? 'prof.1'
            : L === 'A'
              ? 'prof.2a'
              : L === 'B'
                ? 'prof.2b'
                : 'prof.2v';

      const baseSchedule = buildDefaultScheduleForClass(id);
      const customSchedule = scheduleOverrides?.get(id);
      const activeSchedule = customSchedule || baseSchedule;
      const n = Math.max(1, activeSchedule.times.length);
      const sch: string[][] = SCHEDULE_DAY_KEYS.map((dayKey) => {
        const lessons = activeSchedule.days[dayKey] || [];
        return Array.from({ length: n }, (_, idx) => lessons[idx] || '');
      });

      list.push({
        id,
        g,
        L,
        cap,
        st,
        homeTeacherId: homeroomTeacher ? homeroomTeacher.id : null,
        lv,
        prof,
        n,
        sch,
        room: homeroomTeacher?.room || null,
        shift: activeSchedule.shift,
        times: activeSchedule.times,
        scheduleNote: activeSchedule.note,
        hasCustomSchedule: Boolean(customSchedule),
      });
    }
  }
  return list;
}
