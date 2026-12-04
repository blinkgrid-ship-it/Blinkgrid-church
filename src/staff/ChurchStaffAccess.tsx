import { useEffect, useState, type FormEvent } from "react";
import { liveRequest, writeLive } from "../api/live";
import { useUI } from "../Platform";
import { Notice } from "../ui/Notice";

type StaffEntry = { userId: string; email: string; since: string };

export function ChurchStaffAccess({ churchId }: { churchId: string }) {
  const { t } = useUI();
  const path = `/admin/churches/${encodeURIComponent(churchId)}/staff`;
  const [rows, setRows] = useState<StaffEntry[] | null>(null);
  const [revision, setRevision] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setLoadError(false);
    liveRequest<{ items: StaffEntry[] }>(path, { method: "GET", signal: controller.signal }, true)
      .then(({ items }) => { if (!controller.signal.aborted) setRows(items); })
      .catch(() => { if (!controller.signal.aborted) setLoadError(true); });
    return () => controller.abort();
  }, [path, revision]);

  async function change(method: "POST" | "DELETE", userId?: string) {
    if (busy) return;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const result = await writeLive<{ changed: boolean }>(userId ? `${path}/${encodeURIComponent(userId)}` : path, method,
        method === "POST" ? { email: email.trim() } : {});
      if (method === "POST") setEmail("");
      setStatus(!result.changed ? "churchStaffUnchanged" : method === "POST" ? "churchStaffGranted" : "churchStaffRevoked");
      setRows(null);
      setRevision(current => current + 1);
    } catch (failure) {
      const code = (failure as { code?: string }).code;
      setError(code === "STAFF_ACCOUNT_REQUIRED" ? "churchStaffAccountRequired"
        : code === "STAFF_EMAIL_UNCONFIRMED" ? "churchStaffEmailUnconfirmed" : "churchStaffFailed");
    } finally {
      setBusy(false);
    }
  }

  function grant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void change("POST");
  }

  return (
    <section className="os-church-status-panel" aria-labelledby="church-staff-access">
      <h2 id="church-staff-access">{t("admin:churchStaffHeading")}</h2>
      <p className="os-field-hint">{t("admin:churchStaffHint")}</p>
      <form className="os-church-form" onSubmit={grant}>
        <label className="os-field">
          {t("admin:churchStaffEmail")}
          <input type="email" autoComplete="off" maxLength={254} required value={email} onChange={event => setEmail(event.target.value)} />
        </label>
        <button className="os-primary" disabled={busy}>{t("admin:churchStaffGrant")}</button>
      </form>
      {status && <p role="status">{t(`admin:${status}`)}</p>}
      {error && <Notice tone="error"><p role="alert">{t(`admin:${error}`)}</p></Notice>}
      {loadError ? (
        <Notice tone="error">
          <p>{t("admin:churchStaffLoadFailed")}</p>
          <button type="button" onClick={() => setRevision(current => current + 1)}>{t("admin:churchReadersRetry")}</button>
        </Notice>
      ) : !rows ? <p role="status">{t("common:loading")}</p> : rows.length ? (
        <ul className="os-church-staff-list">
          {rows.map(row => (
            <li key={row.userId}>
              <span>{row.email}</span>
              <button type="button" disabled={busy} aria-label={t("admin:churchStaffRevokeEmail", { email: row.email })}
                onClick={() => void change("DELETE", row.userId)}>{t("admin:churchStaffRevoke")}</button>
            </li>
          ))}
        </ul>
      ) : <p className="os-field-hint">{t("admin:churchStaffEmpty")}</p>}
    </section>
  );
}
