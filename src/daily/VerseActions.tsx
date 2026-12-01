import { useState } from "react";
import { Bookmark, BookmarkCheck, Copy, Link2, Share2 } from "lucide-react";
import { useUI } from "../Platform";
import { shareableUrl } from "../lang/urlLanguage";
import { setVerseSaved, versePath, type SavedVerse } from "./verseBookmarks";

export function VerseActions({ verse, text, saved, onSaved }: {
  verse: SavedVerse;
  text: string;
  saved: boolean;
  onSaved: (verses: SavedVerse[]) => void;
}) {
  const { t } = useUI();
  const [status, setStatus] = useState("");
  const [manualCopy, setManualCopy] = useState(false);
  const [sharing, setSharing] = useState(false);
  const url = shareableUrl(versePath(verse), verse.language);
  const caption = `${verse.reference}\n${text}`;

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setManualCopy(false);
      setStatus(t("daily:verseLinkCopied"));
    } catch {
      setManualCopy(true);
      setStatus(t("daily:verseLinkManual"));
    }
  }

  async function shareVerse(includeText: boolean) {
    if (typeof navigator.share !== "function") {
      if (includeText) window.open(`https://wa.me/?text=${encodeURIComponent(`${caption}\n${url}`)}`, "_blank", "noopener,noreferrer");
      else await copyLink();
      return;
    }
    setSharing(true);
    setStatus("");
    setManualCopy(false);
    try {
      await navigator.share({ title: verse.reference, text: includeText ? caption : undefined, url });
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError")) await copyLink();
    } finally {
      setSharing(false);
    }
  }

  function toggleSave() {
    setManualCopy(false);
    try {
      onSaved(setVerseSaved(verse, !saved));
      setStatus(t(saved ? "daily:verseRemoved" : "daily:verseSaved"));
    } catch {
      setStatus(t("daily:verseSaveFailed"));
    }
  }

  return (
    <div className="dl-verse-actions" role="group" aria-label={t("daily:verseActions", { reference: verse.reference })}>
      <div className="dl-verse-buttons">
        <button type="button" className="os-secondary" onClick={toggleSave}>
          {saved ? <BookmarkCheck size={16} aria-hidden="true" /> : <Bookmark size={16} aria-hidden="true" />}
          {t(saved ? "daily:removeSavedVerse" : "daily:saveVerse")}
        </button>
        <button type="button" className="os-secondary" disabled={sharing} onClick={() => void shareVerse(true)}>
          <Share2 size={16} aria-hidden="true" />
          {t("daily:shareVerse")}
        </button>
        <button type="button" className="os-secondary" onClick={() => void copyLink()}>
          <Copy size={16} aria-hidden="true" />
          {t("daily:copyVerseLink")}
        </button>
        <button type="button" className="os-secondary" disabled={sharing} onClick={() => void shareVerse(false)}>
          <Link2 size={16} aria-hidden="true" />
          {t("daily:shareVerseLink")}
        </button>
      </div>
      <p className="dl-verse-status" role="status">{status}</p>
      {manualCopy && <input readOnly value={url} aria-label={t("daily:verseLink")} onFocus={(event) => event.currentTarget.select()} />}
    </div>
  );
}
