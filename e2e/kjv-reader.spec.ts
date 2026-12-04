import { expect, test, type Page } from "@playwright/test";
import { CANON } from "../src/daily/universal";

const readerPath = "/en/daily/read/genesis/1";
const databaseCatalog = CANON.map((slug) => ({ slug, name: slug === "genesis" ? "Genesis" : slug, chapters: [1] }));
const bollsCatalog = [{ bookid: 1, name: "Genesis", chapters: 1 }];
const localText = "In the beginning God created the heaven and the earth.";
const fallbackText = "Bolls chapter text.";

type Options = {
  databaseBooks?: "ok" | "down" | "incomplete";
  databaseChapter?: "ok" | "down" | "empty" | "hang";
  bolls?: "ok" | "down";
  edition?: string;
  verseText?: string;
  attribution?: string;
};

async function mockBibleSources(page: Page, options: Options) {
  const requests: string[] = [];
  await page.route("https://kjv-test.supabase.invalid/rest/v1/rpc/**", (route) => {
    expect(route.request().headers().apikey).toBe("test-publishable-key");
    const url = new URL(route.request().url());
    expect(url.searchParams.get("edition")).toBe(options.edition ?? "kjv");
    if (url.pathname.endsWith("church_daily_books")) {
      requests.push("database books");
      if (options.databaseBooks === "down") return route.fulfill({ status: 503 });
      return route.fulfill({ json: options.databaseBooks === "incomplete" ? databaseCatalog.slice(1) : databaseCatalog });
    }
    requests.push("database chapter");
    expect(url.searchParams.get("book_slug")).toBe("genesis");
    expect(url.searchParams.get("chapter_number")).toBe("1");
    if (options.databaseChapter === "hang") return;
    if (options.databaseChapter === "down") return route.fulfill({ status: 503 });
    return route.fulfill({ json: options.databaseChapter === "empty" ? [] : [
      { verse: 1, text: options.verseText ?? (options.edition ? "A verse from the selected edition." : localText),
        edition_name: options.attribution ?? (options.edition ? "Another English Bible" : "King James Version") },
    ] });
  });
  await page.route("https://bolls.life/**", (route) => {
    const books = new URL(route.request().url()).pathname === "/get-books/KJV/";
    requests.push(books ? "bolls books" : "bolls chapter");
    if (options.bolls === "down") return route.fulfill({ status: 503 });
    return route.fulfill({ json: books ? bollsCatalog : [{ verse: 1, text: fallbackText }] });
  });
  return requests;
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("blinkgrid-church.welcome.v1", "1");
    localStorage.setItem("blinkgrid-church.daily.pause-skipped.v1", "1");
  });
});

test("reads an uncached KJV chapter from the database with Bolls offline", async ({ page }) => {
  const requests = await mockBibleSources(page, { bolls: "down" });
  await page.goto(readerPath);
  await expect(page.locator("[data-verse='1']")).toContainText(localText);
  await expect(page.locator(".dl-attribution")).toContainText("eBible.org");
  expect(requests).toEqual(["database books", "database chapter"]);
});

test("uses Bolls for an incomplete database catalog and missing chapter", async ({ page }) => {
  const requests = await mockBibleSources(page, { databaseBooks: "incomplete", databaseChapter: "empty" });
  await page.goto(readerPath);
  await expect(page.locator("[data-verse='1']")).toContainText(fallbackText);
  await expect(page.locator(".dl-attribution")).toContainText("bolls.life");
  expect(requests).toEqual(["database books", "bolls books", "database chapter", "bolls chapter"]);
});

test("opens the cached chapter after both live sources fail", async ({ page }) => {
  const options: Options = {};
  const requests = await mockBibleSources(page, options);
  await page.goto(readerPath);
  await expect(page.locator("[data-verse='1']")).toContainText(localText);
  options.databaseBooks = options.databaseChapter = options.bolls = "down";
  requests.length = 0;
  await page.reload();
  await expect(page.locator("[data-verse='1']")).toContainText(localText);
  await expect(page.locator(".dl-attribution")).toContainText("eBible.org");
  expect(requests).toEqual(["database books", "bolls books", "database chapter", "bolls chapter"]);
});

test("falls back after a stalled database request without AbortSignal.any", async ({ page }) => {
  await page.addInitScript(() => Reflect.deleteProperty(AbortSignal, "any"));
  const requests = await mockBibleSources(page, { databaseChapter: "hang" });
  await page.goto(readerPath);
  await expect(page.locator("[data-verse='1']")).toContainText(fallbackText, { timeout: 10_000 });
  expect(requests).toEqual(["database books", "database chapter", "bolls chapter"]);
});

test("loads a newly configured English edition and uses only its own cache when offline", async ({ page }) => {
  const options: Options = { edition: "another-english-bible", bolls: "down" };
  const requests = await mockBibleSources(page, options);
  await page.goto("/en/more");
  const read = () => page.evaluate(async (edition) => {
    const modulePath = "/src/daily/source.ts";
    const { dailyBooks, dailyChapter } = await import(modulePath);
    const books = await dailyBooks(edition);
    const chapter = await dailyChapter(edition, books[0].slug, 1);
    return { text: chapter.verses[0].text, attribution: chapter.attribution.en };
  }, options.edition!);
  const expected = { text: "A verse from the selected edition.", attribution: "Another English Bible" };
  expect(await read()).toEqual(expected);
  options.databaseBooks = options.databaseChapter = "down";
  expect(await read()).toEqual(expected);
  expect(requests).toEqual(["database books", "database chapter", "database books", "database chapter"]);
});

test("staff see KJV once and can choose another approved English edition", async ({ page }) => {
  const key = "blinkgrid-church.staff-churches-preview.v1";
  await page.addInitScript((storageKey) => {
    localStorage.setItem(storageKey, JSON.stringify([{
      id: "bible-staff-test", name: { en: "Bible staff test" }, colors: {}, addresses: ["bible.test"],
      defaultLanguage: "en", status: "draft", activePlanId: null, version: 1,
      texts: { en: { editionCode: "bolls-kjv", permissionStatus: "public-domain", attribution: { en: "Text from bolls.life." } } },
    }]));
  }, key);
  await page.goto("/en/staff/bible-staff-test");
  await page.getByRole("button", { name: /^Bible text, English/ }).click();
  await expect(page.getByRole("option", { name: /King James Version/ })).toHaveCount(1);
  await page.getByRole("option", { name: /SAMPLE English text/ }).click();
  await page.getByRole("button", { name: "Save text" }).click();
  await expect(page.getByText("Bible text saved.")).toBeVisible();
  expect(await page.evaluate((storageKey) => JSON.parse(localStorage.getItem(storageKey) ?? "[]")[0].texts.en.editionCode, key)).toBe("sample-church-en");
});

for (const fixture of [
  { edition: "malayalam-1910", language: "ml", verseText: "മലയാളം", attribution: "The Free Bible Foundation · CC BY-SA 4.0" },
  { edition: "hindi-irv-2019", language: "hi", verseText: "हिंदी", attribution: "Bridge Connectivity Solutions · CC BY-SA 4.0" },
]) {
  test(`reads ${fixture.edition} with its language and attribution`, async ({ page }) => {
    const requests = await mockBibleSources(page, { ...fixture, bolls: "down" });
    await page.goto("/en/more");
    const chapter = await page.evaluate(async ({ edition, language }) => {
      const modulePath = "/src/daily/source.ts";
      const { dailyBooks, dailyChapter } = await import(modulePath);
      const books = await dailyBooks(edition);
      const data = await dailyChapter(edition, books[0].slug, 1, undefined, language);
      return { text: data.verses[0].text, language: data.languageTag, attribution: data.attribution.en };
    }, fixture);
    expect(chapter).toEqual({ text: fixture.verseText, language: fixture.language, attribution: fixture.attribution });
    expect(requests).toEqual(["database books", "database chapter"]);
  });
}
