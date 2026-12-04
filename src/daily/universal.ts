const API = "https://bolls.life";
export const HOSTED_KJV = "kjv";
export const LEGACY_KJV = "bolls-kjv";
export const KJV_ATTRIBUTION = { en: "King James Version (1769). Text from eBible.org and CrossWire." };
const CACHE_PREFIX = "blinkgrid-church.daily.universal";
const BOOKS_CACHE_PREFIX = `${CACHE_PREFIX}.books.`;
const NETWORK_TIMEOUT_MS = 4_000;

function supabaseConnection(url?: string, key?: string) {
  const base = url?.trim().replace(/\/+$/, "");
  const publishableKey = key?.trim();
  return base && publishableKey ? { url: base, key: publishableKey } : null;
}

const bibleDatabase = typeof window === "undefined" ? null
  : supabaseConnection(import.meta.env.VITE_DAILY_BIBLE_SUPABASE_URL, import.meta.env.VITE_DAILY_BIBLE_SUPABASE_PUBLISHABLE_KEY)
    ?? supabaseConnection(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);

export type UniversalText = { bolls: string; languageTag: string; attribution: Record<string, string>; licenceConfirmed: boolean };

export const UNIVERSAL: Record<string, UniversalText> = {
  [LEGACY_KJV]: {
    bolls: "KJV",
    languageTag: "en",
    licenceConfirmed: true,
    attribution: {
      en: "King James Version (public domain). Text from bolls.life.",
      ml: "കിങ് ജെയിംസ് പതിപ്പ് (പൊതുസഞ്ചയം). പാഠം bolls.life-ൽ നിന്ന്.",
      hi: "किंग जेम्स संस्करण (सार्वजनिक डोमेन)। पाठ bolls.life से।",
    },
  },
  "bolls-mov": {
    bolls: "MOV",
    languageTag: "ml",
    licenceConfirmed: false,
    attribution: {
      en: "Malayalam Sathyavedapusthakam, Old Version. Text from bolls.life.",
      ml: "സത്യവേദപുസ്തകം, പഴയ പതിപ്പ് (മലയാളം). പാഠം bolls.life-ൽ നിന്ന്.",
      hi: "मलयालम सत्यवेदपुस्तकम्, पुराना संस्करण। पाठ bolls.life से।",
    },
  },
  "bolls-hiov": {
    bolls: "HIOV",
    languageTag: "hi",
    licenceConfirmed: false,
    attribution: {
      en: "Hindi Old Version, re-edited (Bible Society of India). Text from bolls.life.",
      ml: "ഹിന്ദി പഴയ പതിപ്പ്, പുനഃപരിശോധിച്ചത് (ബൈബിൾ സൊസൈറ്റി ഓഫ് ഇന്ത്യ). പാഠം bolls.life-ൽ നിന്ന്.",
      hi: "हिन्दी पुराना संस्करण, पुनः संपादित (भारतीय बाइबल सोसाइटी)। पाठ bolls.life से।",
    },
  },
};

const fallbackFor = (edition: string): UniversalText | undefined =>
  Object.hasOwn(UNIVERSAL, edition) ? UNIVERSAL[edition] : undefined;

const cacheEdition = (edition: string) => edition === HOSTED_KJV ? LEGACY_KJV : edition;
const hostedEdition = (edition: string) => edition === LEGACY_KJV ? HOSTED_KJV : edition;

// The 66 books in the order the service numbers them (1 to 66), with the slugs the rest of OriginalScript uses.
export const CANON = [
  "genesis", "exodus", "leviticus", "numbers", "deuteronomy", "joshua", "judges", "ruth", "1-samuel", "2-samuel", "1-kings", "2-kings",
  "1-chronicles", "2-chronicles", "ezra", "nehemiah", "esther", "job", "psalms", "proverbs", "ecclesiastes", "song-of-songs", "isaiah",
  "jeremiah", "lamentations", "ezekiel", "daniel", "hosea", "joel", "amos", "obadiah", "jonah", "micah", "nahum", "habakkuk",
  "zephaniah", "haggai", "zechariah", "malachi", "matthew", "mark", "luke", "john", "acts", "romans", "1-corinthians", "2-corinthians",
  "galatians", "ephesians", "philippians", "colossians", "1-thessalonians", "2-thessalonians", "1-timothy", "2-timothy", "titus",
  "philemon", "hebrews", "james", "1-peter", "2-peter", "1-john", "2-john", "3-john", "jude", "revelation",
] as const;

export type UniversalBook = { slug: string; bookCode: string; name: Record<string, string>; chapters: number[] };
export type UniversalVerse = { verseId: string; verseLabel: string; text: string; notes?: string[] };
export type UniversalChapter = { verses: UniversalVerse[]; direction: "ltr"; attribution: Record<string, string>; languageTag: string; studyAvailable: false };

/** The translators' margin notes the service sends as <sup>…</sup>, taken out of the verse so they can be shown apart (words are kept as sent). */
export function splitNotes(raw: string): { text: string; notes: string[] } {
  const notes: string[] = [];
  const rest = raw.replace(/<sup>([\s\S]*?)<\/sup>/gi, (_m, note: string) => {
    const n = cleanVerse(note);
    if (n) notes.push(n);
    return " ";
  });
  return { text: cleanVerse(rest), notes };
}

/** Plain words only: the service sends its own markup (Strong's numbers, line breaks) inside the verse. */
export function cleanVerse(raw: string): string {
  return raw
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<S>[^<]*<\/S>/gi, "")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .trim();
}

// A chapter read once stays on this phone, so it still opens if the service is down or the phone is offline.
const KEEP = 60;
const INDEX = "blinkgrid-church.daily.universal.index";
function remember(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    const index: string[] = JSON.parse(localStorage.getItem(INDEX) ?? "[]").filter((k: string) => k !== key && !k.startsWith(BOOKS_CACHE_PREFIX));
    // Reading cached chapters also requires their catalog.
    if (!key.startsWith(BOOKS_CACHE_PREFIX)) index.push(key);
    while (index.length > KEEP) localStorage.removeItem(index.shift() as string);
    localStorage.setItem(INDEX, JSON.stringify(index));
  } catch {
    /* storage full or blocked: reading still works without the keepsake */
  }
}
function recall<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

async function getJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`The Bible service answered ${res.status}`);
  return (await res.json()) as T;
}

function networkSignal(signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(NETWORK_TIMEOUT_MS);
  if (!signal) return timeout;
  if (signal.aborted) return signal;
  if ("any" in AbortSignal) return AbortSignal.any([signal, timeout]);
  const controller = new AbortController();
  const abort = (event: Event) => controller.abort((event.target as AbortSignal).reason);
  for (const source of [signal, timeout]) {
    source.addEventListener("abort", abort, { once: true, signal: controller.signal });
  }
  return controller.signal;
}

function databaseJson<T>(database: { url: string; key: string }, rpc: string, params: Record<string, string> = {}, signal?: AbortSignal): Promise<T> {
  const url = new URL(`${database.url}/rest/v1/rpc/${rpc}`);
  url.search = new URLSearchParams(params).toString();
  return getJson<T>(url.toString(), {
    headers: { apikey: database.key },
    signal: networkSignal(signal),
  });
}

async function readAndRemember<T>(key: string, sources: (() => Promise<T>)[], signal?: AbortSignal): Promise<T> {
  let failure: unknown;
  for (const read of sources) {
    if (signal?.aborted) throw signal.reason;
    try {
      const result = await read();
      if (signal?.aborted) throw signal.reason;
      remember(key, result);
      return result;
    } catch (error) {
      if (signal?.aborted) throw signal.reason;
      failure = error;
    }
  }
  const cached = recall<T>(key);
  if (cached !== null) return cached;
  throw failure ?? new Error("Bible text is unavailable");
}

function bookFor(slug: string, name: string, chapters: number, languageTag: string): UniversalBook {
  return {
    slug,
    bookCode: slug.toUpperCase(),
    name: { [languageTag]: name },
    chapters: Array.from({ length: chapters }, (_, i) => i + 1),
  };
}

const bookLists = new Map<string, Promise<UniversalBook[]>>();
const hostedCatalogs = new Set<string>();
// Screens share the in-flight catalog request, which can outlast any one screen.
export function universalBooks(edition: string): Promise<UniversalBook[]> {
  const code = cacheEdition(edition);
  const text = fallbackFor(code);
  const cached = bookLists.get(code);
  if (cached) return cached;
  const key = `${BOOKS_CACHE_PREFIX}${code}`;
  const sources: (() => Promise<UniversalBook[]>)[] = [];
  const refresh = code === LEGACY_KJV || !text;
  const database = refresh ? bibleDatabase : null;
  if (database) {
    sources.push(async () => {
      const rows = await databaseJson<{ slug: string; name: string; chapters: number[] }[]>(
        database, "church_daily_books", { edition: hostedEdition(edition) },
      );
      const slugs = new Set(rows.map((row) => row.slug));
      if (!rows.length || slugs.size !== rows.length || (code === LEGACY_KJV && !CANON.every((slug) => slugs.has(slug)))) {
        throw new Error("The Bible database catalog is incomplete");
      }
      const books = rows.map((row) => {
        if (typeof row.slug !== "string" || typeof row.name !== "string" || !row.name.trim() ||
            !Array.isArray(row.chapters) || !row.chapters.length ||
            row.chapters.some((n, i) => !Number.isInteger(n) || n < 1 || n > 200 || (i > 0 && n <= row.chapters[i - 1]))) {
          throw new Error("The Bible database returned an invalid catalog");
        }
        return { slug: row.slug, bookCode: row.slug.toUpperCase(), name: { en: row.name }, chapters: row.chapters };
      });
      hostedCatalogs.add(code);
      return books;
    });
  }
  if (text) sources.push(async () => {
    const rows = await getJson<{ bookid: number; name: string; chapters: number }[]>(`${API}/get-books/${text.bolls}/`, {
      signal: refresh ? networkSignal() : undefined,
    });
    const books = rows
      .filter((r) => Number.isInteger(r.bookid) && r.bookid >= 1 && r.bookid <= CANON.length)
      .sort((a, b) => a.bookid - b.bookid)
      .map((r) => bookFor(CANON[r.bookid - 1], r.name, r.chapters, text.languageTag));
    if (refresh && !books.length) throw new Error("Bolls sent an empty KJV catalog");
    return books;
  });
  const request = readAndRemember(key, sources).then(
    (books) => {
      if (refresh) bookLists.delete(code);
      return books;
    },
    (error) => {
      bookLists.delete(code);
      throw error;
    },
  );
  bookLists.set(code, request);
  return request;
}

export function isStandaloneBible(edition: string): boolean {
  const code = cacheEdition(edition);
  return !!fallbackFor(code) || hostedCatalogs.has(code) || recall<UniversalBook[]>(`${BOOKS_CACHE_PREFIX}${code}`) !== null;
}

type CachedChapter = UniversalVerse[] | { verses: UniversalVerse[]; source: "database"; attribution?: Record<string, string> };

export async function universalChapter(edition: string, slug: string, chapter: number, signal?: AbortSignal, language = "en"): Promise<UniversalChapter> {
  const code = cacheEdition(edition);
  const text = fallbackFor(code);
  const id = CANON.indexOf(slug as (typeof CANON)[number]) + 1;
  const key = `${CACHE_PREFIX}.${code}.${slug}.${chapter}`;
  const makeVerse = (verse: number, words: string): UniversalVerse => ({
    verseId: `${slug}-${chapter}-${verse}`, verseLabel: String(verse), text: words,
  });
  const sources: (() => Promise<CachedChapter>)[] = [];
  const database = code === LEGACY_KJV || !text ? bibleDatabase : null;
  if (database) {
    sources.push(async () => {
      const params = { edition: hostedEdition(edition), book_slug: slug, chapter_number: String(chapter) };
      const rows = await databaseJson<{ verse: number; text: string; edition_name: string; source_url?: string }[]>(
        database, "church_daily_chapter", params, signal,
      );
      if (!rows.length || rows.some((row, i) => !Number.isInteger(row.verse) || row.verse < 1 ||
          (code === LEGACY_KJV ? row.verse !== i + 1 : i > 0 && row.verse <= rows[i - 1].verse) ||
          typeof row.text !== "string" || !row.text.trim())) {
        throw new Error("The Bible database did not return a valid chapter");
      }
      const { edition_name: name, source_url: sourceUrl } = rows[0];
      if (code !== LEGACY_KJV && (typeof name !== "string" || !name.trim())) {
        throw new Error("The Bible database did not identify the edition");
      }
      const attribution = code === LEGACY_KJV ? KJV_ATTRIBUTION : { en: sourceUrl ? `${name}. Source: ${sourceUrl}` : name };
      return { verses: rows.map((row) => makeVerse(row.verse, row.text)), source: "database", attribution };
    });
  }
  if (text && id > 0) sources.push(async () => {
    const rows = await getJson<{ verse: number; text: string }[]>(`${API}/get-text/${text.bolls}/${id}/${chapter}/`, {
      signal: code === LEGACY_KJV ? networkSignal(signal) : signal,
    });
    const verses = rows
      .map((r) => {
        const { text: words, notes } = splitNotes(r.text);
        return { ...makeVerse(r.verse, words), ...(notes.length ? { notes } : {}) };
      })
      .filter((v) => v.text);
    if (!verses.length) throw new Error("The Bible service sent an empty chapter");
    return verses;
  });
  const cached = await readAndRemember(key, sources, signal);
  return {
    verses: Array.isArray(cached) ? cached : cached.verses,
    direction: "ltr",
    attribution: Array.isArray(cached) ? text?.attribution ?? {} : cached.attribution ?? KJV_ATTRIBUTION,
    languageTag: text?.languageTag ?? language,
    studyAvailable: false,
  };
}
