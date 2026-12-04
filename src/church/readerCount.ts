export type ReaderDay = { date: string; count: number };
type Memory = { getItem(key: string): string | null; setItem(key: string, value: string): void };

const COUNTED = "blinkgrid-church.church.counted.v2";
const DEVICE = "blinkgrid-church.church.reader-device.v1";
const DEVICE_FORMAT = /^[A-Za-z0-9_-]{8,64}$/;
const STAND_IN = "blinkgrid-church.church-readers-preview.v1";

const thisPage = new Set<string>();

export function readerDeviceId(storage: Memory): string | undefined {
  try {
    const saved = storage.getItem(DEVICE);
    if (saved && DEVICE_FORMAT.test(saved)) return saved;
    const id = crypto.randomUUID();
    storage.setItem(DEVICE, id);
    return id;
  } catch {
    return undefined;
  }
}

function countedDays(storage: Memory): Record<string, string> {
  try {
    const parsed = JSON.parse(storage.getItem(COUNTED) ?? "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function rememberCount(storage: Memory, church: string, day: string) {
  try {
    const days = countedDays(storage);
    if (!(days[church] > day)) storage.setItem(COUNTED, JSON.stringify({ ...days, [church]: day }));
  } catch {
    // The current page still remembers the count if storage is unavailable.
  }
}

function reserveCount(storage: Memory, church: string, day: string): boolean {
  const key = `${church}|${day}`;
  if (thisPage.has(key) || countedDays(storage)[church] === day) return false;
  thisPage.add(key);
  return true;
}

export function takeTurn(storage: Memory, church: string, day: string): boolean {
  if (!reserveCount(storage, church, day)) return false;
  rememberCount(storage, church, day);
  return true;
}

export async function sendReaderCount(storage: Memory, church: string, day: string, send: () => Promise<boolean>): Promise<void> {
  if (!reserveCount(storage, church, day)) return;
  try {
    if (await send()) {
      rememberCount(storage, church, day);
      return;
    }
  } catch {
    // A failed count can be retried when the reader opens another chapter.
  }
  thisPage.delete(`${church}|${day}`);
}

/** For tests: forget this page's memory. */
export function forgetThisPage() {
  thisPage.clear();
}

type StandIn = Record<string, Record<string, number>>;
const readStandIn = (storage: Memory): StandIn => {
  try {
    const parsed = JSON.parse(storage.getItem(STAND_IN) ?? "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
};

/** The browser stand-in of `POST /church/reading-count`: adds one to this address's count for the day, in this browser only. */
export function addStandInCount(storage: Memory, host: string, day: string) {
  const all = readStandIn(storage);
  const mine = { ...(all[host] ?? {}) };
  mine[day] = (Number.isInteger(mine[day]) ? mine[day] : 0) + 1;
  try {
    storage.setItem(STAND_IN, JSON.stringify({ ...all, [host]: mine }));
  } catch {
    /* kept for this visit only */
  }
}

/** The browser stand-in of `GET /admin/churches/{id}/readers`: the counts of all the church's addresses added together, for the given days. */
export function standInCounts(storage: Memory, addresses: string[], days: string[]): ReaderDay[] {
  const all = readStandIn(storage);
  const out: ReaderDay[] = [];
  for (const date of days) {
    const count = addresses.reduce((sum, a) => sum + (Number.isInteger(all[a.toLowerCase()]?.[date]) ? all[a.toLowerCase()][date] : 0), 0);
    if (count > 0) out.push({ date, count });
  }
  return out;
}

/** The last `n` calendar dates up to `today`, oldest first. */
export function lastDays(n: number, today: string): string[] {
  const end = Date.parse(`${today}T00:00:00Z`);
  return Array.from({ length: n }, (_, i) => new Date(end - (n - 1 - i) * 86400000).toISOString().slice(0, 10));
}

/**
 * One row for every day asked for, newest first. A day the server sent no row for had no readers (contract Part 8: one row per day WITH a count),
 * so it is shown as 0. A row the screen cannot use (not a date in the asked range, a count that is not a whole number of 0 or more) is left out.
 */
export function fillDays(items: unknown, days: string[]): ReaderDay[] {
  const counts = new Map<string, number>();
  if (Array.isArray(items))
    for (const row of items) {
      const { date, count } = (row ?? {}) as Partial<ReaderDay>;
      if (typeof date === "string" && days.includes(date) && typeof count === "number" && Number.isInteger(count) && count >= 0) counts.set(date, (counts.get(date) ?? 0) + count);
    }
  return [...days].reverse().map((date) => ({ date, count: counts.get(date) ?? 0 }));
}

export const totalOf = (rows: ReaderDay[]): number => rows.reduce((sum, r) => sum + r.count, 0);
