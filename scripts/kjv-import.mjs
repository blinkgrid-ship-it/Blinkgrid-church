import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const [file, offsetArg, countArg] = process.argv.slice(2);
const bookAliases = {
  SOL: "SNG", EZE: "EZK", JOE: "JOL", NAH: "NAM", MAR: "MRK", JOH: "JHN",
  PHI: "PHP", JAM: "JAS", "1JO": "1JN", "2JO": "2JN", "3JO": "3JN",
};
const bookCodes = new Set(
  "GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV".split(" "),
);

if (!file) throw new Error("Usage: node scripts/kjv-import.mjs <VPL text file> [--sql | offset count]");

const verses = readFileSync(file, "utf8").replace(/^\uFEFF/, "").trimEnd().split(/\r?\n/).map((line, index) => {
  const match = /^([1-3A-Z][A-Z0-9]{2}) ([1-9]\d*):([1-9]\d*) (.+)$/u.exec(line);
  if (!match) throw new Error(`Invalid verse at line ${index + 1}`);
  const [, sourceBook, chapter, verse, text] = match;
  const book = bookAliases[sourceBook] ?? sourceBook;
  const body = text.replace(/^¶\s*/u, "").replace(/[\[\]]/gu, "").trim();
  if (!bookCodes.has(book) || Number(chapter) > 200 || Number(verse) > 999 || !body || body.length > 5000) {
    throw new Error(`Invalid reference or body at line ${index + 1}`);
  }
  return { book, chapter: Number(chapter), verse: Number(verse), body };
});

const books = new Set(verses.map(({ book }) => book));
const chapters = new Set(verses.map(({ book, chapter }) => `${book} ${chapter}`));
const references = new Set(verses.map(({ book, chapter, verse }) => `${book} ${chapter}:${verse}`));
if (books.size !== 66 || chapters.size !== 1189 || verses.length !== 31102 || references.size !== verses.length) {
  throw new Error("The download does not contain the expected KJV canon and verse count");
}

if (offsetArg === "--sql") {
  const batchSize = 600;
  console.log("begin;");
  for (let offset = 0; offset < verses.length; offset += batchSize) {
    const payload = JSON.stringify(verses.slice(offset, offset + batchSize));
    if (payload.includes("$kjv_rows$")) throw new Error("Unexpected SQL delimiter in verse text");
    console.log(`insert into church.bible_verses (edition_code, book, chapter, verse, body)
select 'kjv', book, chapter, verse, body
from jsonb_to_recordset($kjv_rows$${payload}$kjv_rows$::jsonb)
  as entry(book text, chapter smallint, verse smallint, body text)
on conflict (edition_code, book, chapter, verse) do nothing;`);
  }
  console.log("commit;");
} else if (offsetArg === undefined) {
  const sorted = verses.toSorted((a, b) =>
    (a.book < b.book ? -1 : a.book > b.book ? 1 : 0) || a.chapter - b.chapter || a.verse - b.verse,
  );
  const text = sorted.map(({ book, chapter, verse, body }) => `${book} ${chapter}:${verse} ${body}`).join("\n");
  console.log(JSON.stringify({ books: books.size, chapters: chapters.size, verses: verses.length, sha256: createHash("sha256").update(text).digest("hex") }));
} else {
  const offset = Number(offsetArg);
  const count = Number(countArg);
  if (!Number.isSafeInteger(offset) || offset < 0 || offset >= verses.length || !Number.isSafeInteger(count) || count < 1) {
    throw new Error("Give a valid offset and a positive batch size");
  }
  const rows = verses.slice(offset, offset + count);
  console.log(JSON.stringify(rows));
}
