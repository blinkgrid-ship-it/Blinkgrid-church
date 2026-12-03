// Where the Daily Bible reads its text from. The edition code a language (or a church) is set to decides it:
// Malayalam 1910 is bundled. Other built-in editions use Bolls or the OriginalScript API.
import { isMalayalam1910, malayalam1910Books, malayalam1910Chapter } from "./malayalam1910";
import { chapterPath, getChapter, getEditions } from "../api/live";
import { isUniversal, universalBooks, universalChapter, type UniversalBook, type UniversalChapter } from "./universal";

export type DailyBook = UniversalBook;
export type DailyChapter = UniversalChapter | (Awaited<ReturnType<typeof getChapter>> & { languageTag?: string });

export async function dailyBooks(edition: string, signal?: AbortSignal): Promise<DailyBook[]> {
  if (isMalayalam1910(edition)) return malayalam1910Books();
  if (isUniversal(edition)) return universalBooks(edition);
  const editions = await getEditions(signal);
  return (editions.find((e) => e.code === edition)?.books ?? []).map((b) => ({ slug: b.slug, bookCode: b.bookCode, name: b.name, chapters: b.chapters }));
}

export function dailyChapter(edition: string, slug: string, chapter: number, signal?: AbortSignal): Promise<DailyChapter> {
  if (isMalayalam1910(edition)) return malayalam1910Chapter(slug, chapter, signal);
  return isUniversal(edition) ? universalChapter(edition, slug, chapter, signal) : getChapter(chapterPath(edition, slug, chapter), signal);
}
