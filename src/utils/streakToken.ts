/**
 * Utility for generating and verifying signed, expiring streak restoration tokens.
 */

const SECRET_SALT = 'flashle_speed_force_token_salt_2026';
const USED_TOKENS_STORAGE_KEY = 'flashle_used_streak_tokens';

// Simple deterministic hash function for generating token signatures
function createHash(str: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${part1}${part2}`;
}

export function computeStreakSignature(streak: number, exp: number, win: boolean): string {
  const payload = `${streak}:${exp}:${win ? 1 : 0}:${SECRET_SALT}`;
  return createHash(payload);
}

export interface TokenVerificationResult {
  valid: boolean;
  reason?: 'expired' | 'invalid_signature' | 'already_used';
}

export interface ParsedStreakToken extends TokenVerificationResult {
  streak: number;
  hasWin: boolean;
  sig: string;
}

function readUsedTokens(): string[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(USED_TOKENS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

export function isTokenAlreadyUsed(sig: string): boolean {
  return readUsedTokens().includes(sig);
}

export function markTokenAsUsed(sig: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const list = readUsedTokens();
    if (!list.includes(sig)) {
      list.push(sig);
      localStorage.setItem(USED_TOKENS_STORAGE_KEY, JSON.stringify(list));
    }
  } catch {
    // Ignore storage errors
  }
}

export function verifyStreakToken(
  streak: number,
  exp: number,
  win: boolean,
  sig: string
): TokenVerificationResult {
  if (!Number.isInteger(streak) || streak < 0 || !Number.isFinite(exp)) {
    return { valid: false, reason: 'invalid_signature' };
  }

  const expectedSig = computeStreakSignature(streak, exp, win);
  if (sig !== expectedSig) {
    return { valid: false, reason: 'invalid_signature' };
  }

  if (Date.now() > exp) {
    return { valid: false, reason: 'expired' };
  }

  if (isTokenAlreadyUsed(sig)) {
    return { valid: false, reason: 'already_used' };
  }

  return { valid: true };
}

export function parseStreakTokenFromSearch(search: string): ParsedStreakToken | null {
  const params = new URLSearchParams(search);
  const streakStr = params.get('streak');
  const expStr = params.get('exp');
  const sig = params.get('sig');

  if (!streakStr || !expStr || !sig) return null;
  if (!/^\d+$/.test(streakStr) || !/^\d+$/.test(expStr)) return null;

  const winParam = params.get('win');
  const hasWin = winParam === '' || winParam === '1' || winParam === 'true';

  const streakVal = Number.parseInt(streakStr, 10);
  const expVal = Number.parseInt(expStr, 10);
  if (!Number.isSafeInteger(streakVal) || streakVal < 0 || !Number.isSafeInteger(expVal)) {
    return null;
  }

  const verification = verifyStreakToken(streakVal, expVal, hasWin, sig);
  return {
    streak: streakVal,
    hasWin,
    sig,
    ...verification,
  };
}

export function generateStreakLink(
  streak: number,
  win: boolean = false,
  hoursValid: number = 48,
  baseUrl: string = 'https://flashle-game.vercel.app'
): string {
  const exp = Date.now() + hoursValid * 60 * 60 * 1000;
  const sig = computeStreakSignature(streak, exp, win);
  const winParam = win ? '&win=1' : '';
  return `${baseUrl}/?streak=${streak}&exp=${exp}&sig=${sig}${winParam}`;
}
