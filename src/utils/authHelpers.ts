import type { UserRole } from '../types/becall';

export const SYNTHETIC_LOGIN_DOMAIN = 'login.becall.uz';

export function normalizeLoginToEmail(rawLogin: string): string {
  const trimmed = rawLogin.trim().toLowerCase();
  if (!trimmed) {
    throw new Error('Login kiritilishi shart');
  }
  if (trimmed.includes('@')) {
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailPattern.test(trimmed)) {
      throw new Error('Email yoki login formati noto‘g‘ri');
    }
    return trimmed;
  }
  if (trimmed.length < 3 || trimmed.length > 40) {
    throw new Error('Login 3 tadan 40 tagacha belgidan iborat bo‘lishi kerak');
  }
  if (!/^[a-z0-9._-]+$/.test(trimmed)) {
    throw new Error('Login faqat lotin harflari, raqamlar va . _ - belgilaridan iborat bo‘lsin');
  }
  return `${trimmed}@${SYNTHETIC_LOGIN_DOMAIN}`;
}

export function extractLoginDisplay(email: string, loginName?: string): string {
  if (loginName && loginName.trim()) {
    return loginName.trim();
  }
  const suffix = `@${SYNTHETIC_LOGIN_DOMAIN}`;
  if (email.toLowerCase().endsWith(suffix)) {
    return email.slice(0, email.length - suffix.length);
  }
  return email;
}

export function validateDisplayName(
  rawName: string,
): { valid: true; name: string } | { valid: false; error: string } {
  const name = rawName.trim();
  if (name.length < 2 || name.length > 120) {
    return {
      valid: false,
      error: 'Ism 2 tadan 120 tagacha belgidan iborat bo‘lishi kerak',
    };
  }
  return { valid: true, name };
}

export function validateCredentialInput(params: {
  displayName: string;
  login: string;
  password: string;
  role: UserRole;
}): { valid: true; normalizedEmail: string; loginName: string } | { valid: false; error: string } {
  const nameCheck = validateDisplayName(params.displayName);
  if (!nameCheck.valid) {
    return { valid: false, error: nameCheck.error };
  }

  let normalizedEmail = '';
  try {
    normalizedEmail = normalizeLoginToEmail(params.login);
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'Login noto‘g‘ri',
    };
  }

  if (params.password.length < 6) {
    return { valid: false, error: 'Parol kamida 6 ta belgidan iborat bo‘lishi kerak' };
  }

  if (!['admin', 'logist', 'operator'].includes(params.role)) {
    return { valid: false, error: 'Rol noto‘g‘ri tanlangan' };
  }

  const loginName = extractLoginDisplay(normalizedEmail, params.login.trim().toLowerCase());
  return { valid: true, normalizedEmail, loginName };
}

export function generateSecureReadablePassword(length = 8): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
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
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

export function formatAppErrorMessage(error: unknown): string {
  const rawMsg = error instanceof Error ? error.message : String(error ?? '');
  let msg = rawMsg;

  if (rawMsg.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(rawMsg) as { error?: string; operationType?: string; path?: string };
      if (typeof parsed.error === 'string' && parsed.error.trim()) {
        msg = parsed.error;
      }
    } catch {
      // Keep raw message if not JSON
    }
  }

  const lower = msg.toLowerCase();
  const codeMatch = msg.match(/\((auth\/[^)]+)\)/);
  const code = codeMatch ? codeMatch[1] : (error as { code?: string })?.code || '';

  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Firebase Console da "Email/Password" kirish usuli yoqilmagan. Authentication -> Sign-in method bo‘limidan Email/Password ni yoqing.';
    case 'auth/email-already-in-use':
      return 'Bu login allaqachon band. Boshqa login kiriting.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Login yoki parol noto‘g‘ri.';
    case 'auth/weak-password':
      return 'Parol juda oddiy. Kamida 6 ta belgi kiriting.';
    case 'auth/too-many-requests':
      return 'Juda ko‘p urinish bo‘ldi. Biroz kutib qayta urinib ko‘ring.';
    case 'auth/popup-closed-by-user':
      return 'Google oynasi yopildi. Qayta urinib ko‘ring.';
    case 'auth/network-request-failed':
      return 'Internet aloqasida uzilish. Tarmoqni tekshirib qayta urinib ko‘ring.';
  }

  if (
    lower.includes('missing or insufficient permissions') ||
    lower.includes('permission-denied')
  ) {
    return 'Ruxsat yetarli emas. Hisobingiz rolini yoki Admin 20 ta operator bazasini yaratganini tekshiring.';
  }
  if (lower.includes('quota exceeded') || lower.includes('resource-exhausted')) {
    return 'Kunlik baza limiti tugagan. Ertangi kunni kuting yoki Firebase rejasini tekshiring.';
  }
  if (lower.includes('the client is offline') || lower.includes('unavailable')) {
    return 'Server bilan bog‘lanib bo‘lmadi. Internet aloqasini tekshiring.';
  }
  if (lower.includes('not-found') || lower.includes('no document to update')) {
    return 'Yangilanayotgan ma’lumot bazada topilmadi.';
  }

  return msg || 'Kutilmagan xatolik yuz berdi.';
}

export function mapFirebaseAuthError(error: unknown): string {
  return formatAppErrorMessage(error);
}

export async function hashDemoPassword(password: string, existingSalt?: string): Promise<string> {
  const saltBytes = new Uint8Array(8);
  if (!existingSalt) {
    globalThis.crypto.getRandomValues(saltBytes);
  }
  const salt =
    existingSalt ||
    Array.from(saltBytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  const encoded = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
  const hashHex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${salt}:${hashHex}`;
}

export async function verifyDemoPassword(password: string, storedHash: string): Promise<boolean> {
  const [salt] = storedHash.split(':');
  if (!salt) return false;
  const candidate = await hashDemoPassword(password, salt);
  return candidate === storedHash;
}
