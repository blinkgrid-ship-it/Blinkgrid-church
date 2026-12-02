import assert from "node:assert/strict";
import test from "node:test";
import { localDate } from "../src/church/planToday.ts";
import { getVerseOfTheDayHolidayDates } from "../src/daily/helloao/verseOfTheDay.ts";
import { readingPath } from "../src/daily/plans.ts";
import { passageRange, passageVerses, seasonalReading } from "../src/daily/seasonalReading.ts";
import { bookOf } from "../src/staff/churchPlanRules.ts";

const pick = (instant, zone) => seasonalReading(localDate(new Date(instant), zone));

test("seasonal picks agree across churches on the same date and roll over at church midnight", () => {
  const zones = ["Asia/Kolkata", "America/New_York", "Europe/London"];
  const ordinary = seasonalReading("2027-12-23");
  const christmasEve = seasonalReading("2027-12-24");
  for (const zone of zones) assert.deepEqual(pick("2027-12-23T12:00:00Z", zone), ordinary);
  assert.deepEqual(pick("2027-12-23T18:29:59Z", zones[0]), ordinary);
  assert.deepEqual(pick("2027-12-23T18:30:00Z", zones[0]), christmasEve);
  assert.deepEqual(pick("2027-12-24T04:59:59Z", zones[1]), ordinary);
  assert.deepEqual(pick("2027-12-24T05:00:00Z", zones[1]), christmasEve);
  assert.notDeepEqual(ordinary, christmasEve);
});

test("the shared seed gives the expected Christmas, Epiphany and Easter passages", () => {
  const expected = {
    "2027-01-06": ["matthew", 2, 2],
    "2027-03-28": ["mark", 16, 6],
    "2027-03-29": ["romans", 6, 9],
    "2027-03-30": ["1-thessalonians", 4, 14],
    "2027-03-31": ["1-corinthians", 15, 20],
    "2027-12-24": ["micah", 5, 2],
    "2027-12-25": ["matthew", 1, 23],
  };
  for (const [date, [book, chapter, verse]] of Object.entries(expected)) {
    assert.deepEqual(seasonalReading(date), { book, chapter, verses: [verse, verse] });
  }
});

test("2027 has 365 canonical seasonal references and 349 unique ordinary-day starting verses", () => {
  const holidays = getVerseOfTheDayHolidayDates();
  const ordinary = new Set();
  for (let day = 0; day < 365; day++) {
    const date = new Date(Date.UTC(2027, 0, day + 1)).toISOString().slice(0, 10);
    const reading = seasonalReading(date);
    assert.ok(reading, date);
    const { book, chapter, verses } = reading;
    assert.ok(chapter >= 1 && chapter <= bookOf(book)?.chapters, date);
    assert.deepEqual(passageRange(new URL(readingPath(reading), "https://example.org").searchParams.get("passage")), verses, date);
    const holiday = holidays.some((h) => h.dates?.includes(date) || (h.month === +date.slice(5, 7) && h.day === +date.slice(8)));
    if (holiday) continue;
    const key = JSON.stringify([book, chapter, verses[0]]);
    assert.ok(!ordinary.has(key), date);
    ordinary.add(key);
  }
  assert.equal(ordinary.size, 349);
});

test("exact passage selection requires the whole range", () => {
  const rows = [13, 14, 15, 16].map((number) => ({ verseLabel: String(number), text: "words" }));
  assert.equal(readingPath(seasonalReading("2027-03-25")), "/daily/read/john/13?passage=14-15");
  assert.deepEqual(passageVerses(rows, [14, 15]), rows.slice(1, 3));
  assert.deepEqual(passageVerses(rows.filter((v) => v.verseLabel !== "15"), [14, 15]), []);
});
