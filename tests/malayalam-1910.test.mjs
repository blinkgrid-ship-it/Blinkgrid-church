import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { CANON } from "../src/daily/universal.ts";
import { passageVerses, seasonalReading } from "../src/daily/seasonalReading.ts";

const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const manifest = readJson("../src/daily/malayalam1910Books.json");
const books = new Map(manifest.map(({ code, chapters }, index) => {
  const text = readJson(`../public/bible/malayalam-1910/${code}.json`);
  assert.deepEqual(Object.keys(text).map(Number), chapters, code);
  return [CANON[index], text];
}));

test("the bundled Malayalam 1910 source has 66 books, 1,189 chapters and 31,098 numbered verses", () => {
  assert.equal(books.size, 66);
  const chapters = [...books.values()].flatMap(Object.values);
  assert.equal(chapters.length, 1189);
  const verses = chapters.flatMap(Object.values);
  assert.equal(verses.length, 31098);
  assert.ok(verses.every((text) => text.trim() && !text.includes("\\")));
  assert.match(books.get("exodus")[1][11], /ഫറവോന്നു പണിതു/u);
});

test("the 1910 edition contains every verse in the 2027 seasonal selections", () => {
  for (let day = 0; day < 365; day++) {
    const date = new Date(Date.UTC(2027, 0, day + 1)).toISOString().slice(0, 10);
    const { book, chapter, verses } = seasonalReading(date);
    const rows = Object.entries(books.get(book)[chapter]).map(([verseLabel, text]) => ({ verseLabel, text }));
    assert.equal(passageVerses(rows, verses).length, verses[1] - verses[0] + 1, date);
  }
});
