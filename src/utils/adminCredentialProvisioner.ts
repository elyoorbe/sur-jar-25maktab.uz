import { TeacherRecord } from '../types/school';
import {
  buildTeacherBaseUsername,
  extractTeacherNameParts,
  normalizeTeacherToken,
  TEACHER_AUTH_DOMAIN,
} from './teacherAuth';

export interface TeacherCredentialSpec {
  teacher: TeacherRecord;
  username: string;
  authEmail: string;
  defaultPassword: string;
  firstNameInitial: string;
  lastNameInitial: string;
}

// Exact legacy fallback password mapping provided by the school admin for 102 teachers
const LEGACY_PASSWORD_MAP: Record<string, string> = {
  'abdimurotova-muxlisa': '12345678ma',
  'abdurasulova-marjona': '12345678ma',
  'alimurodova-dilfuza': '12345678da',
  'aliqulov-komil': '12345678ka',
  'alisherova-durdona': '12345678da',
  'allamurodova-sayyora': '12345678sa',
  'allanazarova-asal': '12345678aa',
  'altiboyeva-yulduz': '12345678ya',
  'avazova-nafisa': '12345678na',
  'azamova-zulfizar': '12345678za',
  'ashurova-sojida': '12345678sa',
  'baymuratova-zarifa': '12345678zb',
  'boboqulova-aziza': '12345678ab',
  'bozorov-xayitmurod': '12345678xb',
  'botayeva-iroda': '12345678ib',
  'davlatova-barno': '12345678bd',
  'davlatova-komila': '12345678kd',
  'djavliyeva-saodat': '12345678sd',
  'durmanova-dildora': '12345678dd',
  'ergashova-komila': '12345678ke',
  'ergashova-zebiniso': '12345678ze',
  'eshmuradova-shaxnoza': '12345678se',
  'garafutdinova-ruzana': '12345678rg',
  'gulboyeva-lobar': '12345678lg',
  'guriyeva-fazilat': '12345678fg',
  'ibodullayeva-sayyora': '12345678si',
  'ikromova-aziza': '12345678ai',
  'iskanova-shoxida': '12345678si',
  'ismoilov-ilyos': '12345678ii',
  'ishburiyeva-saltanat': '12345678si',
  'jamgirova-dilnoza': '12345678dj',
  'javliyeva-farangiz': '12345678fj',
  'jorayeva-xamida': '12345678xj',
  'jumanazarova-baxtigul': '12345678bj',
  'jumanazarova-sabrinabonu': '12345678sj',
  'jumayev-xidir': '12345678xj',
  'karimova-muqaddas': '12345678mk',
  'karimova-odinaxon': '12345678ok',
  'kurbanov-baxtiyor': '12345678bk',
  'kochkinova-sogdiyona': '12345678sk',
  'mahmudova-maftuna': '12345678mm',
  'maksudova-moxichehra': '12345678mm',
  'mamadiyeva-qunduz': '12345678qm',
  'mamajonova-shahnoza': '12345678sm',
  'mamatqulova-qunduz': '12345678qm',
  'mengatova-rano': '12345678rm',
  'mengliyeva-sadoqat': '12345678sm',
  'merganov-shuxrat': '12345678sm',
  'mirzayev-yoldosh': '12345678ym',
  'murodova-aziza': '12345678am',
  'mustapakulova-gulbaxor': '12345678gm',
  'muxammadiyeva-fatima': '12345678fm',
  'normatova-fotimaxon': '12345678fn',
  'normuradova-shohista': '12345678sn',
  'normominova-mohira': '12345678mn',
  'oltiboyev-abduraim': '12345678ao',
  'orolova-durdona': '12345678do',
  'panjiyev-muxriddin': '12345678mp',
  'polatova-maftuna': '12345678mp',
  'qozoqova-maxfuza': '12345678mq',
  'qulturayev-mexriddin': '12345678mq',
  'qurbanova-gulirano': '12345678gq',
  'qurbonboyeva-oqiljon': '12345678oq',
  'qurbonova-shoira': '12345678sq',
  'rahmatova-saida': '12345678sr',
  'roziyeva-rano': '12345678rr',
  'safarova-shoira': '12345678ss',
  'saparova-marguba': '12345678ms',
  'suyunova-oygul': '12345678os',
  'suyunova-sohiba': '12345678ss',
  'temirova-barchin': '12345678bt',
  'togaymurodova-gulsanam': '12345678gt',
  'toshtemirova-zarina': '12345678zt',
  'turayeva-nasiba': '12345678nt',
  'turdimuratova-nilufar': '12345678nt',
  'tursoatova-gulxayri': '12345678gt',
  'toraqulova-marifat': '12345678mt',
  'usanova-feruza': '12345678fu',
  'xaliqova-dilbar': '12345678dx',
  'xudoyberdiyeva-safargul': '12345678sx',
  'xudoyberdiyeva-uljamol': '12345678ux',
  'xudoyqulova-mehriniso': '12345678mx',
  'xujamberdiyeva-ugilshod': '12345678ux',
  'yarmatova-gulsara': '12345678gy',
  'yuldasheva-dilbar': '12345678dy',
  'yoldoshev-gulombek': '12345678gy',
  'oralova-muxlisa': '12345678mo',
  'shamayeva-dilnavoz': '12345678ds',
  'sharifova-mamura': '12345678ms',
  'shoberdiyeva-dilbar': '12345678ds',
  'shoimova-shaxnoza': '12345678ss',
  'shoydullayeva-etibor': '12345678es',
  'choriyeva-dildora': '12345678dc',
  'chorshambiyeva-saodat': '12345678sc',
  'chorshanbiyev-gayrat': '12345678gc',
  'kobilova-muborak': '12345678mk',
  'menglimamatova-muxlisa': '12345678mm',
  'roziyeva-marjona': '12345678mr',
  'esanova-shahrizoda': '12345678se',
  'islamova-shohida': '12345678si',
  'shoberdiyev-abdumomin': '12345678as',
  'gokul-mukunda': '12345678mg',
};

export function generateTeacherRandomCode(length = 6): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = new Uint8Array(length);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = '';
  for (let i = 0; i < length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

export function buildTeacherDefaultPassword(
  fullName: string,
  secretSuffix = '',
  fixedPassword?: string
): {
  password: string;
  firstNameInitial: string;
  lastNameInitial: string;
} {
  const { lastName, firstName } = extractTeacherNameParts(fullName);
  const firstSlug = normalizeTeacherToken(firstName);
  const lastSlug = normalizeTeacherToken(lastName);
  const firstNameInitial = firstSlug.charAt(0) || 'x';
  const lastNameInitial = lastSlug.charAt(0) || 'x';
  const cleanSuffix = String(secretSuffix || '').trim();

  const baseUsername = `${lastSlug}-${firstSlug}`;
  const mapped = fixedPassword || LEGACY_PASSWORD_MAP[baseUsername] || `12345678${firstNameInitial}${lastNameInitial}`;

  return {
    password: `${mapped}${cleanSuffix}`,
    firstNameInitial,
    lastNameInitial,
  };
}

export function buildTeacherCredentialsList(
  teachers: TeacherRecord[],
  secretSuffix = ''
): TeacherCredentialSpec[] {
  const usedCounts = new Map<string, number>();

  return teachers.map((teacher) => {
    const base = buildTeacherBaseUsername(teacher.name);
    const seen = usedCounts.get(base) || 0;
    usedCounts.set(base, seen + 1);
    const username = seen === 0 ? base : `${base}-${seen + 1}`;
    const authEmail = `${username}@${TEACHER_AUTH_DOMAIN}`;

    const { password, firstNameInitial, lastNameInitial } = buildTeacherDefaultPassword(
      teacher.name,
      secretSuffix,
      LEGACY_PASSWORD_MAP[username]
    );
    return {
      teacher,
      username,
      authEmail,
      defaultPassword: password,
      firstNameInitial,
      lastNameInitial,
    };
  });
}
