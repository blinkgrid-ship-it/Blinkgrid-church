import { useEffect, useRef, useState } from "react";
import { ArrowLeft, BookOpen, Share2 } from "lucide-react";
import { Row, useUI } from "../Platform";
import { Notice } from "../ui/Notice";
import { ncBookName } from "../nc/names";
import { dailyChapter, type DailyBook } from "./source";
import { dailyEdition } from "./config";
import { passageVerses, verseRangeLabel } from "./seasonalReading";
import { bookName as canonicalBookName } from "../staff/churchPlanRules";
import { readingPath, type Reading } from "./plans";
import { getPlans, planTitle } from "./activePlans";
import { localDate } from "../church/planToday";
import { churchSettings, isDefaultChurch } from "../church/settings";
import { readChosen, saveChosen, todayKey, type ChosenPlan } from "./planStore";
import { assignmentDay, assignmentPath, completionKey, currentPlanDay } from "./readingAssignments";
import { ReadingCompletion } from "./ReadingCompletion";
import { drawCard, shareCard, type CardLines } from "./shareCard";
import { testChurchHost } from "../church/churchStore";
import { withLanguage } from "../lang/urlLanguage";
import "./daily.css";

/** A plain date (yyyy-mm-dd) in the reader's language, the same day everywhere. */
function dateText(day: string, language: string): string {
  try {
    return new Date(`${day}T00:00:00Z`).toLocaleDateString(language, {
      dateStyle: "long",
      timeZone: "UTC",
    });
  } catch {
    return day;
  }
}

/** The starter plans and "Today's reading": chosen once, kept on this phone, with a picture to share on WhatsApp Status. */
export function TodayPlan({ books }: { books: DailyBook[] }) {
  const { t, prefs } = useUI();
  const [chosen, setChosen] = useState<ChosenPlan | null>(readChosen);
  const [saved, setSaved] = useState<"" | "saved" | "failed">("");
  const [linkCopied, setLinkCopied] = useState(false);
  const picture = useRef<{ key: string; file: Promise<File> } | null>(null);
  // A plan with a start date is the whole church's plan: the server says which day it is today, so nobody picks or starts it themselves.
  const [now, setNow] = useState(() => new Date());
  const { plan, scheduled, index, date, readings: today } = currentPlanDay(chosen, now);
  const seasonal = plan?.type === "seasonal-daily-verse";
  const passage = seasonal ? today?.[0] : undefined;
  const edition = dailyEdition(prefs.language);
  const passagePath = passage ? readingPath(passage) : undefined;
  const passageKey = `${edition}:${passagePath}`;
  const [quote, setQuote] = useState<{
    key: string;
    text: string;
    lang?: string;
  } | null>(null);

  useEffect(() => {
    if (!seasonal) return;
    const refresh = () => {
      const instant = new Date();
      const zone = churchSettings.timeZone ?? "UTC";
      setNow((previous) => (localDate(previous, zone) === localDate(instant, zone) ? previous : instant));
    };
    const timer = window.setInterval(refresh, 1000 * 15);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [seasonal]);

  const passageBook = passage?.book;
  const passageChapter = passage?.chapter;
  const firstVerse = passage?.verses?.[0];
  const lastVerse = passage?.verses?.[1];
  useEffect(() => {
    if (!passageBook || !passageChapter || !firstVerse || !lastVerse) return;
    const controller = new AbortController();
    if (!edition) {
      setQuote({ key: passageKey, text: "" });
      return;
    }
    dailyChapter(edition, passageBook, passageChapter, controller.signal, prefs.language)
      .then((chapter) => {
        if (controller.signal.aborted) return;
        const text = passageVerses(chapter.verses, [firstVerse, lastVerse])
          .map((verse) => verse.text)
          .join(" ");
        setQuote({ key: passageKey, text, lang: chapter.languageTag });
      })
      .catch(() => {
        if (!controller.signal.aborted) setQuote({ key: passageKey, text: "" });
      });
    return () => controller.abort();
  }, [edition, passageKey, passageBook, passageChapter, firstVerse, lastVerse, prefs.language]);

  const bookName = (slug: string) => {
    const book = books.find((b) => b.slug === slug);
    return book ? ncBookName(book.name, prefs.language, slug) || book.bookCode : canonicalBookName(slug);
  };
  const label = (r: Reading) =>
    `${bookName(r.book)} ${r.chapter}${r.verses ? `:${verseRangeLabel(r.verses)}` : r.part ? ` (${t("daily:partOf", { part: r.part[0], count: r.part[1] })})` : ""}`;
  const choose = (id: string) => {
    const next = { planId: id, start: todayKey() };
    saveChosen(next);
    setChosen(next);
    setSaved("");
    setLinkCopied(false);
  };
  const reset = () => {
    saveChosen(null);
    setChosen(null);
    setSaved("");
    setLinkCopied(false);
  };

  if (!plan || (!seasonal && !scheduled && !chosen))
    return (
      <section className="dl-plans" aria-labelledby="dl-plans-title">
        <h2 id="dl-plans-title">{t("daily:choosePlan")}</h2>
        {getPlans().map((p) => (
          <button key={p.id} type="button" className="dl-plan" onClick={() => choose(p.id)}>
            <strong>{planTitle(p, t, prefs.language)}</strong>
            <span>{t("daily:planDays", { count: p.days.length })}</span>
          </button>
        ))}
      </section>
    );

  const day = assignmentDay(plan.id, date);
  const notStarted = scheduled && scheduled.today.date < scheduled.startDate;
  const heading = t(seasonal ? "daily:todayVerse" : "daily:todayReading");
  const host = testChurchHost();
  const destination = new URL(withLanguage(passagePath ?? "/daily", prefs.language), window.location.origin);
  if (host) destination.searchParams.set("churchHost", host);
  const readPath = passagePath && host ? `${passagePath}&${new URLSearchParams({ churchHost: host })}` : passagePath;
  const card: CardLines = {
    heading,
    readings: today?.map(label) ?? [],
    plan: planTitle(plan, t, prefs.language),
    day: seasonal ? dateText(date, prefs.language) : t("daily:dayOf", { day: index + 1, total: plan.days.length }),
    name: churchSettings.name,
    site: destination.href.replace(/^https?:\/\//, ""),
  };
  const caption = `${card.heading} · ${passage ? label(passage) : card.plan}\n${destination.href}`;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(caption)}`;

  function preparePicture() {
    const key = JSON.stringify(card);
    if (picture.current?.key === key) return picture.current.file;
    const file = drawCard(card).then(
      (blob) =>
        new File([blob], seasonal ? "todays-verse.png" : "todays-reading.png", {
          type: blob.type,
        }),
    );
    picture.current = { key, file };
    void file.catch(() => {
      if (picture.current?.file === file) picture.current = null;
    });
    return file;
  }
  return (
    <section className="dl-today" aria-labelledby="dl-today-title">
      {!seasonal && !scheduled && (
        <button type="button" className="os-secondary dl-plan-back" onClick={reset}>
          <ArrowLeft size={18} aria-hidden="true" />
          {t("common:back")}
        </button>
      )}
      <h2 id="dl-today-title">{heading}</h2>
      {today ? (
        <>
          {passage && readPath ? (
            <>
              <p className="dl-today-meta">{label(passage)}</p>
              {quote?.key !== passageKey ? (
                <p role="status">{t("common:loading")}</p>
              ) : quote.text ? (
                <blockquote className="dl-seasonal-quote" lang={quote.lang}>
                  {quote.text}
                </blockquote>
              ) : (
                <Notice tone="warning">
                  <p>{t("daily:notAvailable")}</p>
                </Notice>
              )}
              <Row to={readPath} title={t("daily:readSeasonalVerse")} icon={<BookOpen size={22} />} />
            </>
          ) : (
            <>
              <p className="dl-today-meta">{`${t("daily:dayOf", { day: index + 1, total: plan.days.length })} · ${planTitle(plan, t, prefs.language)}`}</p>
              {today.map((reading) => {
                const path = readingPath(reading);
                if (isDefaultChurch) {
                  return <Row key={path} to={path} title={label(reading)} icon={<BookOpen size={22} />} />;
                }
                const key = completionKey(day, reading);
                return <ReadingCompletion key={key} storageKey={key} passage={label(reading)} to={assignmentPath(day, reading)} />;
              })}
            </>
          )}
          <button
            type="button"
            className="os-primary dl-share"
            onPointerDown={() => void preparePicture()}
            onFocus={() => void preparePicture()}
            onClick={async () => {
              setLinkCopied(false);
              const copied = navigator.clipboard?.writeText(destination.href).then(
                () => true,
                () => false,
              );
              try {
                const result = await shareCard(await preparePicture(), caption, card.plan);
                setSaved(result === "saved" ? "saved" : "");
                setLinkCopied(result !== "cancelled" && !!(await copied));
              } catch {
                setSaved("failed");
              }
            }}
          >
            <Share2 size={18} aria-hidden="true" />
            {t(seasonal ? "daily:shareSeasonalVerse" : "daily:shareToday")}
          </button>
          {linkCopied && (
            <Notice tone="success">
              <p>{t("daily:shareCaptionCopied")}</p>
            </Notice>
          )}
          {saved === "saved" && (
            <Notice tone="success">
              <p>{t("daily:cardSaved")}</p>
              <p>
                <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
                  {t("daily:shareChurchLink")}
                </a>
              </p>
            </Notice>
          )}
          {saved === "failed" && (
            <Notice tone="error">
              <p>{t("daily:cardFailed")}</p>
            </Notice>
          )}
        </>
      ) : seasonal ? (
        <Notice tone="warning">
          <p>{t("daily:notAvailable")}</p>
        </Notice>
      ) : notStarted ? (
        <Notice tone="info">
          <p>
            {t("daily:planStarts", {
              date: dateText(scheduled.startDate, prefs.language),
            })}
          </p>
        </Notice>
      ) : (
        <Notice tone="success">
          <p>{t("daily:planFinished")}</p>
        </Notice>
      )}
      {!seasonal && !scheduled && (
        <button type="button" className="os-secondary dl-change" onClick={reset}>
          {t("daily:changePlan")}
        </button>
      )}
    </section>
  );
}
