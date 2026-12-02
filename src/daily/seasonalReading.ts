import { getVerseOfTheDay } from "./helloao/verseOfTheDay.ts";
import { CANON } from "./universal.ts";
import type { Reading } from "./plans.ts";

const USFM = (
  "GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA " +
  "JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO " +
  "GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV"
).split(" ");
const slugs = new Map(USFM.map((code, index) => [code, CANON[index]]));

export function seasonalReading(date: string): Reading | undefined {
  const verse = getVerseOfTheDay(date, { seed: "blinkgrid" });
  const book = verse && slugs.get(verse.book);
  if (!verse || !book) return undefined;
  return {
    book,
    chapter: verse.chapter,
    verses: [verse.verse, verse.endVerse ?? verse.verse],
  };
}

export type VerseRange = [start: number, end: number];

export function passageRange(value: string | null): VerseRange | undefined {
  const match = /^([1-9]\d*)(?:-([1-9]\d*))?$/.exec(value ?? "");
  if (!match) return undefined;
  const start = Number(match[1]);
  const end = Number(match[2] ?? match[1]);
  if (
    Number.isSafeInteger(start) &&
    Number.isSafeInteger(end) &&
    start <= end &&
    end - start < 3
  )
    return [start, end];
}

export const verseRangeLabel = ([start, end]: VerseRange) =>
  start === end ? String(start) : `${start}-${end}`;

export function passageVerses<T extends { verseLabel: string; text: string }>(
  verses: T[],
  [start, end]: VerseRange,
): T[] {
  const result: T[] = [];
  for (let number = start; number <= end; number++) {
    const verse = verses.find(
      (entry) => entry.verseLabel === String(number) && entry.text.trim(),
    );
    if (!verse) return [];
    result.push(verse);
  }
  return result;
}
