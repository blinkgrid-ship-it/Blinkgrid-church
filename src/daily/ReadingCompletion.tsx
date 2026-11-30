import { useState } from "react";
import { BookOpen, Check } from "lucide-react";
import { Row, useUI } from "../Platform";

const temporary = new Map<string, boolean>();

export function ReadingCompletion({ storageKey, passage, to }: { storageKey: string; passage: string; to?: string }) {
  const { t } = useUI();
  const [read, setRead] = useState(() => {
    const fallback = temporary.get(storageKey);
    if (fallback !== undefined) return fallback;
    try {
      return localStorage.getItem(storageKey) === "1";
    } catch {
      return false;
    }
  });

  function toggle() {
    const next = !read;
    try {
      if (next) localStorage.setItem(storageKey, "1");
      else localStorage.removeItem(storageKey);
      temporary.delete(storageKey);
    } catch {
      temporary.set(storageKey, next);
    }
    setRead(next);
  }

  const status = read ? t("daily:readingRead") : undefined;
  const action = (
    <div className="dl-completion">
      <span className="dl-completion-status" role="status">
        {!to && status && <><Check size={16} aria-hidden="true" />{status}</>}
      </span>
      <button
        type="button"
        className="os-secondary"
        aria-label={t(read ? "daily:undoReadingFor" : "daily:markReadingFor", { passage })}
        onClick={toggle}
      >
        {t(read ? "daily:undoReading" : "daily:markReading")}
      </button>
    </div>
  );
  return to ? (
    <div className="dl-assignment" data-read={read}>
      <Row to={to} title={passage} description={status} icon={read ? <Check size={22} aria-hidden="true" /> : <BookOpen size={22} />} />
      {action}
    </div>
  ) : action;
}
