import { useState } from "react";
import { ArrowLeft, BookOpen, Share2 } from "lucide-react";
import { Row, useUI } from "../Platform";
import { Notice } from "../ui/Notice";
import { ncBookName } from "../nc/names";
import type { DailyBook } from "./source";
import { readingPath, type Reading } from "./plans";
import { getPlans, planTitle } from "./activePlans";
import { churchSettings, isDefaultChurch } from "../church/settings";
import { readChosen, saveChosen, todayKey, type ChosenPlan } from "./planStore";
import { assignmentDay, assignmentPath, completionKey, currentPlanDay } from "./readingAssignments";
import { ReadingCompletion } from "./ReadingCompletion";
import { shareCard, type CardLines } from "./shareCard";
import { testChurchHost } from "../church/churchStore";
import { withLanguage } from "../lang/urlLanguage";
import "./daily.css";

/** A plain date (yyyy-mm-dd) in the reader's language, the same day everywhere. */
function dateText(day: string, language: string): string {
  try {
    return new Date(`${day}T00:00:00Z`).toLocaleDateString(language, { dateStyle: "long", timeZone: "UTC" });
  } catch {
    return day;
  }
}

/** The starter plans and "Today's reading": chosen once, kept on this phone, with a picture to share on WhatsApp Status. */
export function TodayPlan({ books }: { books: DailyBook[] }) {
  const { t, prefs } = useUI();
  const [chosen, setChosen] = useState<ChosenPlan | null>(readChosen);
  const [saved, setSaved] = useState<"" | "saved" | "failed">("");
  // A plan with a start date is the whole church's plan: the server says which day it is today, so nobody picks or starts it themselves.
  const { plan, scheduled, index, date, readings: today } = currentPlanDay(chosen);

  const bookName = (slug: string) => {
    const book = books.find((b) => b.slug === slug);
    return book ? ncBookName(book.name, prefs.language, slug) || book.bookCode : slug;
  };
  const label = (r: Reading) => `${bookName(r.book)} ${r.chapter}${r.part ? ` (${t("daily:partOf", { part: r.part[0], count: r.part[1] })})` : ""}`;
  const choose = (id: string) => {
    const next = { planId: id, start: todayKey() };
    saveChosen(next);
    setChosen(next);
    setSaved("");
  };
  const reset = () => {
    saveChosen(null);
    setChosen(null);
    setSaved("");
  };

  if (!plan || (!scheduled && !chosen))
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
  const card: CardLines = {
    heading: t("daily:todayReading"),
    readings: today?.map(label) ?? [],
    plan: planTitle(plan, t, prefs.language),
    day: t("daily:dayOf", { day: index + 1, total: plan.days.length }),
    name: churchSettings.name,
    site: churchSettings.address,
  };
  const previewBase = import.meta.env.VITE_DAILY_SHARE_URL;
  const preview = previewBase ? new URL("/daily-share", previewBase) : null;
  if (preview) {
    const destination = new URL(withLanguage("/daily", prefs.language), window.location.origin);
    const host = testChurchHost();
    if (host) destination.searchParams.set("churchHost", host);
    preview.searchParams.set("to", destination.href);
    preview.searchParams.set("heading", card.heading);
    preview.searchParams.set("name", card.name);
    preview.searchParams.set("plan", card.plan);
    preview.searchParams.set("day", card.day);
    for (const reading of card.readings) preview.searchParams.append("reading", reading);
  }
  return (
    <section className="dl-today" aria-labelledby="dl-today-title">
      {!scheduled && (
        <button type="button" className="os-secondary dl-plan-back" onClick={reset}>
          <ArrowLeft size={18} aria-hidden="true" />
          {t("common:back")}
        </button>
      )}
      <h2 id="dl-today-title">{t("daily:todayReading")}</h2>
      {today ? (
        <>
          <p className="dl-today-meta">{`${t("daily:dayOf", { day: index + 1, total: plan.days.length })} · ${planTitle(plan, t, prefs.language)}`}</p>
          {today.map((reading) => {
            const path = readingPath(reading);
            if (isDefaultChurch) {
              return <Row key={path} to={path} title={label(reading)} icon={<BookOpen size={22} />} />;
            }
            const key = completionKey(day, reading);
            return (
              <ReadingCompletion key={key} storageKey={key} passage={label(reading)} to={assignmentPath(day, reading)} />
            );
          })}
          {preview ? (
            <a className="os-primary dl-share" href={`https://wa.me/?text=${encodeURIComponent(preview.href)}`} target="_blank" rel="noopener noreferrer">
              <Share2 size={18} aria-hidden="true" />
              {t("daily:shareToday")}
            </a>
          ) : <button
            type="button"
            className="os-primary dl-share"
            onClick={async () => {
              try {
                const result = await shareCard(
                  card,
                  "todays-reading.png",
                );
                setSaved(result === "saved" ? "saved" : "");
              } catch {
                setSaved("failed");
              }
            }}
          >
            <Share2 size={18} aria-hidden="true" />
            {t("daily:shareToday")}
          </button>}
          {saved === "saved" && (
            <Notice tone="success">
              <p>{t("daily:cardSaved")}</p>
            </Notice>
          )}
          {saved === "failed" && (
            <Notice tone="error">
              <p>{t("daily:cardFailed")}</p>
            </Notice>
          )}
        </>
      ) : notStarted ? (
        <Notice tone="info">
          <p>{t("daily:planStarts", { date: dateText(scheduled.startDate, prefs.language) })}</p>
        </Notice>
      ) : (
        <Notice tone="success">
          <p>{t("daily:planFinished")}</p>
        </Notice>
      )}
      {!scheduled && (
        <button type="button" className="os-secondary dl-change" onClick={reset}>
          {t("daily:changePlan")}
        </button>
      )}
    </section>
  );
}
