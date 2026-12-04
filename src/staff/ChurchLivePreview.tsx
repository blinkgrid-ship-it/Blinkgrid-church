import { useId, useState, type CSSProperties } from "react";
import { BookOpen, HandHeart, Menu } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useUI } from "../Platform";
import { givingForCountry, parseGiving } from "../church/parse";
import { normalizeAddress, type ChurchInput } from "./churchEdits";

export function ChurchLivePreview({ form }: { form: ChurchInput }) {
  const { t } = useUI();
  const { t: reader } = useTranslation(["daily", "common"], { lng: form.defaultLanguage });
  const [dark, setDark] = useState(false);
  const heading = useId();
  const name = form.name[form.defaultLanguage]?.trim() || form.name.en?.trim() || Object.values(form.name).find((value) => value?.trim())?.trim() || reader("daily:title");
  const address = normalizeAddress(form.addresses[0] ?? "");
  const accent = form.colors[dark ? "accentDark" : "accent"]?.trim();
  const colors = accent && /^#[0-9a-f]{6}$/i.test(accent) ? ({ "--preview-accent": accent } as CSSProperties) : undefined;
  const giving = givingForCountry(parseGiving(form.giving), form.country);

  return (
    <aside className="os-church-preview" aria-labelledby={heading}>
      <div className="os-church-preview-controls">
        <h2 id={heading}>{t("admin:churchLivePreview")}</h2>
        <label className="os-check">
          <input type="checkbox" checked={dark} onChange={(event) => setDark(event.target.checked)} />
          {t("admin:churchPreviewDark")}
        </label>
      </div>
      <p className="os-field-hint">{t("admin:churchPreviewDraft")}</p>
      <div className="os-church-preview-page" data-preview-theme={dark ? "dark" : "light"} style={colors} lang={form.defaultLanguage}>
        <div className="os-church-preview-brand">
          <BookOpen size={20} aria-hidden="true" />
          <strong>{name}</strong>
        </div>
        <div className="os-church-preview-body">
          <h3>{reader("daily:title")}</h3>
          <p>{reader("daily:tagline")}</p>
          {address && <p className="os-church-preview-address">{address}</p>}
        </div>
        <div className="os-church-preview-nav">
          <span className="os-church-preview-current"><BookOpen size={17} aria-hidden="true" />{reader("daily:title")}</span>
          {giving && <span><HandHeart size={17} aria-hidden="true" />{reader("common:giving")}</span>}
          <span><Menu size={17} aria-hidden="true" />{reader("common:more")}</span>
        </div>
      </div>
    </aside>
  );
}
