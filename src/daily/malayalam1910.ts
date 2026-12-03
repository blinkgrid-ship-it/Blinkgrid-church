import manifest from "./malayalam1910Books.json";
import { CANON, type UniversalBook, type UniversalChapter } from "./universal";

export const MALAYALAM_1910 = "malayalam-1910";
export const isMalayalam1910 = (edition: string) => edition === MALAYALAM_1910 || edition === "bolls-mov";

const books = manifest.map<UniversalBook>(({ code, name, chapters }, index) => ({
  slug: CANON[index], bookCode: code, name: { ml: name }, chapters,
}));

export const malayalam1910Books = () => books;

export async function malayalam1910Chapter(slug: string, chapter: number, signal?: AbortSignal): Promise<UniversalChapter> {
  const book = books.find((entry) => entry.slug === slug);
  if (!book?.chapters.includes(chapter)) throw new Error("Unknown chapter");
  const response = await fetch(`/bible/malayalam-1910/${book.bookCode}.json`, { signal });
  if (!response.ok) throw new Error(`The Malayalam 1910 text answered ${response.status}`);
  const chapters: Record<string, Record<string, string>> = await response.json();
  const rows = chapters[chapter];
  if (!rows || !Object.keys(rows).length) throw new Error("The Malayalam 1910 chapter is missing");
  return {
    verses: Object.entries(rows).map(([verseLabel, text]) => ({ verseId: `${slug}-${chapter}-${verseLabel}`, verseLabel, text })),
    direction: "ltr",
    languageTag: "ml",
    studyAvailable: false,
    attribution: {
      en: "Sathyavedapusthakam (1910), public domain. Digital transcription by The Free Bible Foundation.",
      ml: "സത്യവേദപുസ്തകം (1910), പൊതുസഞ്ചയം. ഡിജിറ്റൽ പാഠം: ദി ഫ്രീ ബൈബിൾ ഫൗണ്ടേഷൻ.",
      hi: "सत्यवेदपुस्तकम् (1910), सार्वजनिक डोमेन। डिजिटल पाठ: द फ्री बाइबल फाउंडेशन।",
    },
  };
}
