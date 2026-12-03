"""Build the bundled 1910 text from the pinned TFBF USFM checkout."""
import argparse
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent.parent
USFM = (
    "GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA "
    "JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO "
    "GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV"
).split()


def parse(file):
    lines = file.read_text(encoding="utf-8-sig").splitlines()
    code = lines[0].split()[1]
    name = next(line[3:] for line in lines if line.startswith(r"\h "))
    chapters, verses = {}, None
    number = None

    def append(words):
        if verses is None or number is None:
            raise ValueError(f"Text outside a verse in {file.name}")
        words = re.sub(r"\\x .*?\\x\*", "", words)
        words = re.sub(r"\\qs\*?\s*", "", words)
        if "\\" in words:
            raise ValueError(f"Unrecognized inline marker in {file.name}: {words!r}")
        verses[number] = " ".join((verses[number] + " " + words).split())

    headings = {"id", "ide", "rem", "h", "toc1", "toc2", "toc3", "mt1", "mt2", "cl", "d", "qa", "ms1"}
    paragraphs = {"p", "m", "pi1", "q1"}
    for line in lines:
        line = line.strip()
        if not line:
            continue
        if not line.startswith("\\"):
            append(line)
            continue
        marker, _, value = line[1:].partition(" ")
        if marker == "c":
            chapter = int(value)
            if chapter in chapters:
                raise ValueError(f"Duplicate chapter in {file.name}: {chapter}")
            verses = chapters[chapter] = {}
            number = None
        elif marker == "v":
            number, _, words = value.partition(" ")
            if not number.isdecimal() or number in verses:
                raise ValueError(f"Unexpected verse number in {file.name}: {number}")
            verses[number] = ""
            append(words)
        elif marker in paragraphs and value:
            append(value)
        elif marker not in paragraphs | headings:
            raise ValueError(f"Unrecognized marker in {file.name}: {marker}")

    if any(not rows or not all(rows.values()) for rows in chapters.values()):
        raise ValueError(f"Empty verse or chapter in {file.name}")
    return code, name, chapters


def write_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("usfm", type=Path, help="USFM directory from the documented source commit")
    source = parser.parse_args().usfm
    books = {code: (name, chapters) for code, name, chapters in map(parse, source.glob("*.usfm"))}
    if set(books) != set(USFM):
        raise ValueError("USFM source does not contain the expected 66 books")
    if sum(len(chapters) for _, chapters in books.values()) != 1189:
        raise ValueError("Unexpected chapter count")
    if sum(len(verses) for _, chapters in books.values() for verses in chapters.values()) != 31098:
        raise ValueError("Unexpected verse count")

    output = ROOT / "public" / "bible" / "malayalam-1910"
    output.mkdir(parents=True, exist_ok=True)
    for code, (_, chapters) in books.items():
        write_json(output / f"{code}.json", chapters)
    write_json(ROOT / "src/daily/malayalam1910Books.json", [
        {"code": code, "name": books[code][0], "chapters": list(books[code][1])} for code in USFM
    ])


if __name__ == "__main__":
    main()
