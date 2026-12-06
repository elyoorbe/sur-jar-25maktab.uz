export const BOOTSTRAPPED_ADMIN_EMAIL = 'elyorbe900@gmail.com';
export const TEACHER_AUTH_DOMAIN = 'teacher.maktab25.uz';

const CYRILLIC_TO_LATIN: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'yo',
  ж: 'j',
  з: 'z',
  и: 'i',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'x',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'sh',
  ъ: '',
  ы: 'i',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
  ў: 'o',
  қ: 'q',
  ғ: 'g',
  ҳ: 'h',
};

export function normalizeTeacherToken(raw: string): string {
  const lower = String(raw || '').trim().toLowerCase();
  let transliterated = '';
  for (const ch of lower) {
    if (CYRILLIC_TO_LATIN[ch] !== undefined) {
      transliterated += CYRILLIC_TO_LATIN[ch];
    } else {
      transliterated += ch;
    }
  }
  const withoutApostrophes = transliterated.replace(/['’‘`ʼʻʹ"]/g, '');
  return withoutApostrophes
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function extractTeacherNameParts(fullName: string): {
  lastName: string;
  firstName: string;
} {
  const parts = String(fullName || '')
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0 && token.toUpperCase() !== 'XXX');
  if (parts.length === 0) {
    return { lastName: 'teacher', firstName: 'user' };
  }
  if (parts.length === 1) {
    return { lastName: parts[0], firstName: parts[0] };
  }
  return {
    lastName: parts[0],
    firstName: parts[1],
  };
}

export function buildTeacherBaseUsername(fullName: string): string {
  const { lastName, firstName } = extractTeacherNameParts(fullName);
  const lastSlug = normalizeTeacherToken(lastName) || 'teacher';
  const firstSlug = normalizeTeacherToken(firstName) || 'user';
  return `${lastSlug}-${firstSlug}`;
}

export function normalizeLoginSlugInput(raw: string): string {
  const trimmed = String(raw || '').trim().toLowerCase();
  if (!trimmed) return '';
  if (trimmed.includes('@')) return trimmed;
  return normalizeTeacherToken(trimmed.replace(/[._\s]+/g, '-'));
}

export function resolveLoginIdentifier(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (trimmed.toLowerCase() === 'elyor') {
    return BOOTSTRAPPED_ADMIN_EMAIL;
  }
  if (trimmed.includes('@')) {
    return trimmed.toLowerCase();
  }
  const slug = normalizeLoginSlugInput(trimmed);
  if (!slug) return '';
  return `${slug}@${TEACHER_AUTH_DOMAIN}`;
}

export function isTeacherAuthEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return email.toLowerCase().endsWith(`@${TEACHER_AUTH_DOMAIN}`);
}
