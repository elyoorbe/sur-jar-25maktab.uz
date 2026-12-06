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

function randomAlphaNum(length: number): string {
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
  secretSuffix = ''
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
  const entropy = randomAlphaNum(6);
  return {
    password: `${firstNameInitial}${lastNameInitial}-${entropy}${cleanSuffix}`,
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
      secretSuffix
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
