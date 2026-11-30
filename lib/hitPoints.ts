// Hit Points (public/dice) server helpers: cloud save codes and daily leaderboard validation.
import { createHash } from 'crypto';

const CODE_RE = /^[A-Z2-9]{12}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const NAME_RE = /^[A-Za-z0-9 ._-]{1,14}$/;
const PID_RE = /^[A-Z2-9]{24}$/;
const TEAM_RE = /^[A-Z]{2,3}$/;

export const HP_SAVE_MAX_BYTES = 400_000;

export function validSaveCode(code: unknown): code is string {
  return typeof code === 'string' && CODE_RE.test(code);
}

/* only a hash of the sync code is ever stored */
export function hashSaveCode(code: string): string {
  return createHash('sha256').update('hp-save:' + code).digest('hex');
}

export function hashPid(pid: string): string {
  return createHash('sha256').update('hp-pid:' + pid).digest('hex');
}

export function validDay(day: unknown): day is string {
  return typeof day === 'string' && DAY_RE.test(day) && !Number.isNaN(Date.parse(day + 'T12:00:00Z'));
}

/* the day must be today, give or take one (time zones) */
export function dayIsCurrent(day: string, now: Date = new Date()): boolean {
  if (!validDay(day)) return false;
  return Math.abs(Date.parse(day + 'T12:00:00Z') - now.getTime()) <= 36 * 3600 * 1000;
}

export interface DailyEntry {
  day: string;
  pid: string;
  name: string;
  wins: number;
  losses: number;
  champ: boolean;
  team: string;
}

const intIn = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;

export function validDailyEntry(b: unknown, now: Date = new Date()): b is DailyEntry {
  if (!b || typeof b !== 'object') return false;
  const e = b as Record<string, unknown>;
  return typeof e.day === 'string' && dayIsCurrent(e.day, now)
    && typeof e.pid === 'string' && PID_RE.test(e.pid)
    && typeof e.name === 'string' && NAME_RE.test(e.name.trim())
    && intIn(e.wins, 0, 12) && intIn(e.losses, 0, 5)
    && typeof e.champ === 'boolean'
    && typeof e.team === 'string' && TEAM_RE.test(e.team);
}

/* the API needs the service-role key; say so plainly instead of crashing */
export function hpConfigError(): string | null {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return 'missing_supabase_url';
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return 'missing_service_role_key';
  return null;
}
