import { useRef, useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";
import { Page, useUI } from "../Platform";
import { bankFieldsFor, churchName, type BankField } from "./parse";
import { churchSettings } from "./settings";
import "./giving.css";

const LABEL: Record<BankField, string> = {
  accountName: "common:giveAccountName",
  bankName: "common:giveBankName",
  branch: "common:giveBranch",
  accountNumber: "common:giveAccountNumber",
  ifsc: "common:giveIfsc",
  swift: "common:giveSwift",
  upi: "common:giveUpi",
  iban: "common:giveIban",
  sortCode: "common:giveSortCode",
  bic: "common:giveBic",
};

/** One bank detail with a button that copies it. Nothing is sent anywhere. */
function Detail({ label, value }: { label: string; value: string }) {
  const { t } = useUI();
  const [copied, setCopied] = useState(false);
  const text = useRef<HTMLElement>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // No clipboard in this browser: select the text so the reader can copy it by hand.
      const range = document.createRange();
      if (text.current) range.selectNodeContents(text.current);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
  }
  return (
    <div className="give-row">
      <dt>{label}</dt>
      <dd>
        <strong ref={text} className="give-value">
          {value}
        </strong>
        <button type="button" className="give-copy" onClick={() => void copy()} aria-label={t("common:giveCopyWhat", { what: label })}>
          {copied ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
          <span aria-live="polite">{copied ? t("common:giveCopied") : t("common:giveCopy")}</span>
        </button>
      </dd>
    </div>
  );
}

/**
 * The church's Giving page (Paul, 26 Nov): the church's own giving link and/or its bank details, shown as the church gave them.
 * This site takes no payment and keeps nothing: the link opens the church's own page, the bank details are copied by the reader.
 */
export function GivingPage() {
  const { t, prefs } = useUI();
  const giving = churchSettings.giving;
  const church = churchName(churchSettings, prefs.language);
  const bank = giving?.bank ?? {};
  const bankRows = bankFieldsFor(churchSettings.country).flatMap((key) => {
    const value = bank[key];
    return value ? [{ key, value }] : [];
  });
  const hasOtherWays = Boolean(bankRows.length || bank.upi || giving?.upiQrUrl || giving?.zelleEmail || giving?.zellePhone || giving?.chequePayee || giving?.chequeAddress);
  return (
    <Page title={t("common:giveHeading", { church })}>
      <blockquote className="give-verse">
        <p>{t("common:giveVerse")}</p>
        <cite>{t("common:giveVerseReference")}</cite>
      </blockquote>
      {giving?.link ? (
        <div className="give-primary">
          <a className="os-primary give-online" href={giving.link} target="_blank" rel="noopener noreferrer">
            <ExternalLink size={18} aria-hidden="true" />
            {t("common:giveOnline")}
          </a>
        </div>
      ) : churchSettings.givingPreview && (
        <div className="give-card"><p className="give-placeholder">{t("common:giveLinkPlaceholder")}</p></div>
      )}
      {!giving && !churchSettings.givingPreview && <p className="give-empty">{t("common:giveNone")}</p>}
      {giving && hasOtherWays && (
        <section className="give-methods" aria-labelledby="give-methods-title">
          <h2 id="give-methods-title">{t("common:giveOtherWaysTitle")}</h2>
      {(bank.upi || giving.upiQrUrl) && (
        <section className="give-card" aria-labelledby="give-upi-title">
          <h3 id="give-upi-title">UPI</h3>
          {bank.upi && <dl className="give-list"><Detail label={t(LABEL.upi)} value={bank.upi} /></dl>}
          {giving.upiQrUrl && <img className="give-qr" src={giving.upiQrUrl} alt={t("common:giveUpiQr")} referrerPolicy="no-referrer" />}
        </section>
      )}
      {(giving.zelleEmail || giving.zellePhone) && (
        <section className="give-card" aria-labelledby="give-zelle-title">
          <h3 id="give-zelle-title">Zelle</h3>
          <dl className="give-list">
            {giving.zelleEmail && <Detail label={t("common:giveZelleEmail")} value={giving.zelleEmail} />}
            {giving.zellePhone && <Detail label={t("common:giveZellePhone")} value={giving.zellePhone} />}
          </dl>
        </section>
      )}
      {(giving.chequePayee || giving.chequeAddress) && (
        <section className="give-card" aria-labelledby="give-cheque-title">
          <h3 id="give-cheque-title">{t("common:giveCheque")}</h3>
          <dl className="give-list">
            {giving.chequePayee && <Detail label={t("common:giveChequePayee")} value={giving.chequePayee} />}
            {giving.chequeAddress && <Detail label={t("common:giveChequeAddress")} value={giving.chequeAddress} />}
          </dl>
        </section>
      )}
      {!!bankRows.length && (
        <section className="give-card" aria-label={t("common:giveBankTitle")}>
          {churchSettings.country === "IN" && <h3>{t("common:giveBankTitle")}</h3>}
          <dl className="give-list">
            {bankRows.map(({ key, value }) => (
              <Detail key={key} label={t(LABEL[key])} value={value} />
            ))}
          </dl>
        </section>
      )}
        </section>
      )}
      {giving?.note && <p className="give-note">{giving.note}</p>}
      {(giving || churchSettings.givingPreview) && <p className="give-fine">{t("common:giveNoPayments")}</p>}
    </Page>
  );
}
