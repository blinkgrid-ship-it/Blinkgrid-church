import { BANK_FIELDS, type ChurchCountry, type ChurchSettings } from "./parse.ts";

const sampleCountries = new Map<string, ChurchCountry>([
  ["csi.newyork.org", "US"],
  ["assembly.bretheren.org", "US"],
  ["st.james.org", "US"],
  ["downeastbaptistchurch.org", "US"],
]);

export function sampleChurchGiving(settings: ChurchSettings): ChurchSettings {
  const name = (settings.names?.en ?? settings.name).trim();
  const host = settings.address.replace(/^www\./, "");
  const downEast = host === "downeastbaptistchurch.org" || /^Down East Baptist Church(?:, Wilson(?:, NC)?)?$/i.test(name);
  return {
    ...settings,
    country: settings.country ?? sampleCountries.get(host) ?? (downEast ? "US" : undefined),
    giving: downEast && (!settings.giving || settings.giving.sample) ? { link: "https://tithe.ly/give?c=947337" } : settings.giving,
    givingPreview: true,
  };
}

export function churchGivingView({ country, giving, givingPreview }: ChurchSettings) {
  const details = giving?.sample ? undefined : giving;
  const url = details?.link ? new URL(details.link) : null;
  const host = url?.hostname.replace(/\.$/, "");
  const link = host && host !== "example.org" && !host.endsWith(".example.org") ? details?.link : undefined;
  const bank = country === "IN" ? details?.bank : undefined;
  const bankRows = BANK_FIELDS.flatMap((key) => {
    const value = bank?.[key];
    return value ? [{ key, value }] : [];
  });
  const hasGiving = Boolean(link || bankRows.length);
  return { link, host, bankRows, note: hasGiving ? details?.note : undefined, showNavigation: Boolean(givingPreview || hasGiving) };
}
