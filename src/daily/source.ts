import { chapterPath, getChapter, getEditions } from "../api/live";
import { isStandaloneBible, universalBooks, universalChapter, type UniversalBook, type UniversalChapter } from "./universal";

export type DailyBook = UniversalBook;
export type DailyChapter = UniversalChapter | (Awaited<ReturnType<typeof getChapter>> & { languageTag?: string });

export async function dailyBooks(edition: string, signal?: AbortSignal): Promise<DailyBook[]> {
  try {
    return await universalBooks(edition);
  } catch (error) {
    if (signal?.aborted || isStandaloneBible(edition)) throw error;
  }
  const editions = await getEditions(signal);
  return (editions.find((e) => e.code === edition)?.books ?? []).map((b) => ({ slug: b.slug, bookCode: b.bookCode, name: b.name, chapters: b.chapters }));
}

export async function dailyChapter(edition: string, slug: string, chapter: number, signal?: AbortSignal, language?: string): Promise<DailyChapter> {
  try {
    return await universalChapter(edition, slug, chapter, signal, language);
  } catch (error) {
    if (signal?.aborted || isStandaloneBible(edition)) throw error;
  }
  return getChapter(chapterPath(edition, slug, chapter), signal);
}
