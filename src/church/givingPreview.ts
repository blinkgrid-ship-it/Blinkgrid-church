import type { ChurchSettings } from "./parse.ts";

const usPreviewHosts = new Set([
  "csi.newyork.org",
  "assembly.bretheren.org",
  "st.james.org",
  "csichurch.chicago.org",
  "kjv.covington.org",
  "kjv.ohio.org",
  "kjv.pv.org",
  "kjv.newyork.org",
  "vbc.church.org",
  "deb.church.org",
]);

export function withGivingPreview(settings: ChurchSettings): ChurchSettings {
  const address = settings.address.replace(/^www\./, "");
  if (!usPreviewHosts.has(address)) return settings;
  const country = settings.country ?? "US";
  // Preserve the published link on the legacy test record until it is configured in the API.
  if (address === "deb.church.org" && !settings.country && !settings.giving) {
    return { ...settings, country, giving: { link: "https://tithe.ly/give?c=947337" } };
  }
  return { ...settings, country, givingPreview: country === "US" };
}
