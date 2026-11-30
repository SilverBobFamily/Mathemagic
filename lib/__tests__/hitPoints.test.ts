/**
 * @jest-environment node
 */
import { dayIsCurrent, hashPid, hashSaveCode, validDailyEntry, validDay, validSaveCode } from '../hitPoints';

const NOW = new Date('2026-11-30T15:00:00Z');
const entry = { day: '2026-11-30', pid: 'ABCDEFGHJKLMNPQRSTUVWXYZ', name: 'Josh B', wins: 9, losses: 2, champ: false, team: 'BOS' };

describe('hit points sync codes', () => {
  it('accepts 12 characters from the code alphabet', () => {
    expect(validSaveCode('ABCD2345WXYZ')).toBe(true);
  });
  it('rejects wrong length, lower case and non-strings', () => {
    expect(validSaveCode('ABCD2345WXY')).toBe(false);
    expect(validSaveCode('abcd2345wxyz')).toBe(false);
    expect(validSaveCode('ABCD-2345-WXYZ')).toBe(false);
    expect(validSaveCode(null)).toBe(false);
  });
  it('stores a stable hash, never the code', () => {
    const h = hashSaveCode('ABCD2345WXYZ');
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(h).toBe(hashSaveCode('ABCD2345WXYZ'));
    expect(h).not.toContain('ABCD');
    expect(hashPid('ABCD2345WXYZ')).not.toBe(h);
  });
});

describe('hit points daily leaderboard', () => {
  it('validates days', () => {
    expect(validDay('2026-11-30')).toBe(true);
    expect(validDay('2026-13-45')).toBe(false);
    expect(validDay('yesterday')).toBe(false);
  });
  it('only takes today, give or take a day', () => {
    expect(dayIsCurrent('2026-11-30', NOW)).toBe(true);
    expect(dayIsCurrent('2026-11-29', NOW)).toBe(true);
    expect(dayIsCurrent('2026-12-01', NOW)).toBe(true);
    expect(dayIsCurrent('2026-11-27', NOW)).toBe(false);
  });
  it('accepts a normal entry', () => {
    expect(validDailyEntry(entry, NOW)).toBe(true);
  });
  it('rejects impossible records and bad names', () => {
    expect(validDailyEntry({ ...entry, wins: 13 }, NOW)).toBe(false);
    expect(validDailyEntry({ ...entry, losses: -1 }, NOW)).toBe(false);
    expect(validDailyEntry({ ...entry, wins: 2.5 }, NOW)).toBe(false);
    expect(validDailyEntry({ ...entry, name: '<script>' }, NOW)).toBe(false);
    expect(validDailyEntry({ ...entry, name: 'a name that is way too long' }, NOW)).toBe(false);
    expect(validDailyEntry({ ...entry, pid: 'short' }, NOW)).toBe(false);
    expect(validDailyEntry({ ...entry, team: 'boston' }, NOW)).toBe(false);
    expect(validDailyEntry({ ...entry, champ: 'yes' }, NOW)).toBe(false);
  });
});
