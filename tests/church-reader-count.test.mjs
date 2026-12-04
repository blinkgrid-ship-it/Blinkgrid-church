import test from "node:test";
import assert from "node:assert/strict";
import { takeTurn, forgetThisPage, readerDeviceId, sendReaderCount, addStandInCount, standInCounts, lastDays, fillDays, totalOf } from "../src/church/readerCount.ts";
import { localDate } from "../src/church/planToday.ts";

// The reader count of a church (T-167, contract Part 8): once per browser per day on the site, and the days list on the staff screen.
const memory = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), m };
};
const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };

test("a browser is counted once for an address on a day, and again the next day", () => {
  forgetThisPage();
  const s = memory();
  assert.equal(takeTurn(s, "church.example.org", "2026-11-21"), true);
  assert.equal(takeTurn(s, "church.example.org", "2026-11-21"), false);
  forgetThisPage(); // the site was opened again the same day: the phone remembers
  assert.equal(takeTurn(s, "church.example.org", "2026-11-21"), false);
  assert.equal(takeTurn(s, "church.example.org", "2026-11-22"), true);
  assert.equal(takeTurn(s, "other.example.org", "2026-11-22"), true); // another address is its own count
  forgetThisPage();
  assert.equal(takeTurn(s, "church.example.org", "2026-11-22"), false);
  assert.equal(takeTurn(s, "other.example.org", "2026-11-22"), false);
});

test("without storage (private window) a browser is still counted once while the site stays open", () => {
  forgetThisPage();
  assert.equal(takeTurn(broken, "church.example.org", "2026-11-21"), true);
  assert.equal(takeTurn(broken, "church.example.org", "2026-11-21"), false);
  forgetThisPage();
  const s = memory();
  s.setItem("blinkgrid-church.church.counted.v2", "not json");
  assert.equal(takeTurn(s, "church.example.org", "2026-11-21"), true); // a damaged note is not a reason to lose the count
  forgetThisPage();
  assert.equal(takeTurn(s, "church.example.org", "2026-11-21"), false);
});

test("the daily marker tracks the church and date", () => {
  forgetThisPage();
  const s = memory();
  takeTurn(s, "church.example.org", "2026-11-21");
  assert.deepEqual(JSON.parse(s.getItem("blinkgrid-church.church.counted.v2")), { "church.example.org": "2026-11-21" });
});

test("the browser ID stays stable and does not depend on the network", () => {
  const first = memory();
  const second = memory();
  const id = readerDeviceId(first);
  assert.match(id, /^[A-Za-z0-9_-]{8,64}$/);
  assert.equal(readerDeviceId(first), id);
  assert.notEqual(readerDeviceId(second), id);
  assert.equal(readerDeviceId(broken), undefined);
});

test("concurrent opens coalesce and a failed request does not mark the day counted", async () => {
  forgetThisPage();
  const storage = memory();
  const church = "church.example.org";
  const day = "2026-12-05";
  let sends = 0;
  let finish;
  const first = sendReaderCount(storage, church, day, () => {
    sends++;
    return new Promise(resolve => { finish = resolve; });
  });
  const second = sendReaderCount(storage, church, day, async () => (++sends, true));
  assert.equal(sends, 1);
  finish(false);
  await Promise.all([first, second]);
  await sendReaderCount(storage, church, day, async () => (++sends, true));
  forgetThisPage();
  await sendReaderCount(storage, church, day, async () => (++sends, true));
  assert.equal(sends, 2);
});

test("Dubai and New York report different dates and advance at their own midnight", () => {
  const now = new Date("2026-12-05T04:00:00Z");
  assert.equal(lastDays(7, localDate(now, "Asia/Dubai")).at(-1), "2026-12-05");
  assert.equal(lastDays(30, localDate(now, "America/New_York")).at(-1), "2026-12-04");
  for (const [zone, before, after] of [
    ["Asia/Dubai", "2026-12-04T19:59:59Z", "2026-12-04T20:00:00Z"],
    ["America/New_York", "2026-12-05T04:59:59Z", "2026-12-05T05:00:00Z"],
  ]) {
    forgetThisPage();
    const storage = memory();
    assert.equal(takeTurn(storage, zone, localDate(new Date(before), zone)), true);
    assert.equal(takeTurn(storage, zone, localDate(new Date(before), zone)), false);
    assert.equal(takeTurn(storage, zone, localDate(new Date(after), zone)), true);
  }
  assert.equal(localDate(new Date("2026-07-05T04:00:00Z"), "America/New_York"), "2026-07-05");
});

test("the last days: oldest first, today last, month ends handled", () => {
  assert.deepEqual(lastDays(3, "2026-11-21"), ["2026-11-19", "2026-11-20", "2026-11-21"]);
  assert.deepEqual(lastDays(3, "2026-12-01"), ["2026-11-29", "2026-11-30", "2026-12-01"]);
  assert.equal(lastDays(30, "2026-11-21").length, 30);
  assert.equal(lastDays(30, "2026-11-21")[0], "2026-10-23");
});

test("days with no row show 0, newest first; rows that are not usable are left out", () => {
  const days = lastDays(3, "2026-11-21");
  assert.deepEqual(fillDays([{ date: "2026-11-20", count: 14 }], days), [
    { date: "2026-11-21", count: 0 },
    { date: "2026-11-20", count: 14 },
    { date: "2026-11-19", count: 0 },
  ]);
  const messy = [{ date: "2026-11-21", count: 2 }, { date: "2026-11-21", count: 3 }, { date: "2026-11-01", count: 9 }, { date: "2026-11-20", count: -1 }, { date: "2026-11-20", count: 1.5 }, { date: "2026-11-19", count: "7" }, null, "x"];
  assert.deepEqual(fillDays(messy, days).map((r) => r.count), [5, 0, 0]);
  assert.deepEqual(fillDays(undefined, days).map((r) => r.count), [0, 0, 0]);
  assert.equal(totalOf(fillDays(messy, days)), 5);
});

test("the stand-in adds the counts of all of a church's addresses, for the days asked", () => {
  const s = memory();
  addStandInCount(s, "church.example.org", "2026-11-20");
  addStandInCount(s, "church.example.org", "2026-11-20");
  addStandInCount(s, "www.church.example.org", "2026-11-20");
  addStandInCount(s, "church.example.org", "2026-11-21");
  addStandInCount(s, "other.example.org", "2026-11-21");
  const days = lastDays(2, "2026-11-21");
  assert.deepEqual(standInCounts(s, ["church.example.org", "www.church.example.org"], days), [{ date: "2026-11-20", count: 3 }, { date: "2026-11-21", count: 1 }]);
  assert.deepEqual(standInCounts(s, ["nobody.example.org"], days), []);
  assert.deepEqual(standInCounts(memory(), ["church.example.org"], days), []);
});
