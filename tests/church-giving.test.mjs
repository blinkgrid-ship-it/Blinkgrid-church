import test from "node:test";
import assert from "node:assert/strict";
import { parseChurchSettings, parseGiving } from "../src/church/parse.ts";
import { withGivingPreview } from "../src/church/givingPreview.ts";
import { churchFromAnswer } from "../src/church/resolve.ts";

// The Giving page only SHOWS what the church gave. Nothing is trusted: a link must be https, text is short, junk is dropped and named.

test("a church's giving link and bank details are kept, trimmed", () => {
  const g = parseGiving({ link: " https://give.example.org/now ", bank: { accountName: " Grace Church ", accountNumber: "123456789", ifsc: "SBIN0000001" }, note: " Thank you. " });
  assert.deepEqual(g, { link: "https://give.example.org/now", bank: { accountName: "Grace Church", accountNumber: "123456789", ifsc: "SBIN0000001" }, note: "Thank you." });
});

test("only an https link is accepted: never javascript:, http or an address with a password", () => {
  for (const bad of ["javascript:alert(1)", "http://give.example.org", "ftp://x.org", "https://user:pw@give.example.org", "not a link", "https://" + "a".repeat(600) + ".org"]) {
    const problems = [];
    assert.equal(parseGiving({ link: bad }, problems), undefined, bad.slice(0, 30));
    assert.ok(problems.length, bad.slice(0, 30));
  }
});

test("a bad part is dropped and named, the good part stays; nothing usable gives no giving at all", () => {
  const problems = [];
  const g = parseGiving({ link: "https://give.example.org", bank: { accountNumber: "x".repeat(200), bankName: "Sample Bank", surprise: "ignored" } }, problems);
  assert.deepEqual(g, { link: "https://give.example.org", bank: { bankName: "Sample Bank" } });
  assert.match(problems.join(";"), /accountNumber/);
  assert.equal(parseGiving({ note: "only a note" }), undefined);
  assert.equal(parseGiving({}), undefined);
  assert.equal(parseGiving("text", []), undefined);
});

test("giving travels with the church settings, and is optional", () => {
  const withGiving = parseChurchSettings({ name: "X", giving: { link: "https://give.church.test" } });
  assert.equal(withGiving.settings.giving.link, "https://give.church.test");
  const without = parseChurchSettings({ name: "X" });
  assert.equal(without.settings.giving, undefined);
});

test("the server's answer may carry giving; a church without it still loads", () => {
  const answer = (extra) => ({
    contractVersion: 1,
    church: { id: "c", name: { en: "Grace" }, primaryAddress: "grace.example.org", addresses: ["grace.example.org"], defaultLanguage: "en", dailyText: { en: "bolls-kjv" }, ...extra },
  });
  const ok = churchFromAnswer(answer({ country: "IN", giving: { bank: { bankName: "Sample Bank" } } }), "grace.example.org");
  assert.equal(ok.kind, "church");
  assert.equal(ok.settings.giving.bank.bankName, "Sample Bank");
  const none = churchFromAnswer(answer({}), "grace.example.org");
  assert.equal(none.kind, "church");
  assert.equal(none.settings.giving, undefined);
});

test("the public page only receives giving fields allowed for the configured country", () => {
  const parse = (country, giving) => parseChurchSettings({ name: "X", country, giving }).settings.giving;
  const bank = { accountName: "Church", accountNumber: "100", routingNumber: "200", bankName: "Bank", branch: "Branch", ifsc: "IFSC", upi: "church@bank", iban: "AE12 0000 0000 0000 0000 000" };
  const link = "https://give.church.test";
  const upiQrUrl = "https://give.church.test/qr.png";
  assert.deepEqual(parse("IN", { bank, upiQrUrl }), { bank: { accountName: "Church", accountNumber: "100", bankName: "Bank", branch: "Branch", ifsc: "IFSC", upi: "church@bank" }, upiQrUrl });
  assert.deepEqual(parse("US", { bank, link, upiQrUrl, zellePhone: "555", chequePayee: "Church", chequeAddress: "Address" }), { link, zellePhone: "555", chequePayee: "Church", chequeAddress: "Address" });
  assert.deepEqual(parse("AE", { bank }), { bank: { accountName: "Church", iban: bank.iban, bankName: "Bank" } });
  assert.equal(parse("US", { bank }), undefined);
  assert.equal(parse(undefined, { bank }), undefined);
  assert.equal(parse("IN", { bank, sample: true }), undefined);
  assert.equal(parse("US", { link: "https://example.org/give" }), undefined);
});

test("Friday giving methods use only each region's bank fields", () => {
  const bank = { accountName: "Church", bankName: "Bank", accountNumber: "0000", sortCode: "00-00-00", bic: "TESTDE00", iban: "DE00 0000", swift: "TESTAE00" };
  const read = (country, details) => parseChurchSettings({ name: "Church", country, giving: { bank: details } }).settings.giving?.bank;
  assert.deepEqual(read("GB", bank), { accountName: "Church", sortCode: "00-00-00", accountNumber: "0000" });
  for (const country of ["DE", "FR"]) assert.deepEqual(read(country, bank), { iban: "DE00 0000", bic: "TESTDE00" });
  assert.deepEqual(read("AE", { ...bank, iban: "AE12 0000 0000 0000 0000 000" }), { accountName: "Church", bankName: "Bank", iban: "AE12 0000 0000 0000 0000 000", swift: "TESTAE00" });
  assert.equal(read("US", bank), undefined);
});

test("US test previews retain the message and Down East keeps its published link", () => {
  const preview = (address) => withGivingPreview(parseChurchSettings({ name: "Church", address }).settings);
  for (const address of ["csi.newyork.org", "assembly.bretheren.org", "st.james.org"]) {
    assert.equal(preview(address).country, "US");
    assert.equal(preview(address).givingPreview, true);
    assert.equal(preview(address).giving, undefined);
  }
  assert.equal(preview("deb.church.org").giving.link, "https://tithe.ly/give?c=947337");
});
