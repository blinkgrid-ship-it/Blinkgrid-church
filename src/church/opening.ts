import i18n from "../i18n";
import { languageFromPath } from "../lang/urlLanguage";
import { isTemporaryChurchFailure, type ChurchResult } from "./resolve";

export async function openTestChurch(resolve: () => Promise<ChurchResult>): Promise<ChurchResult> {
  const root = document.getElementById("root");
  if (!root) return resolve();

  const lang = languageFromPath(window.location.pathname) ?? "en";
  const name = new URLSearchParams(window.location.search).get("churchName")?.trim().slice(0, 80);
  const t = i18n.getFixedT(lang, "common");
  const opening = () => name ? t("churchOpeningNamed", { name }) : t("churchOpening");
  const screen = document.createElement("section");
  screen.className = "os-app os-church-opening";
  screen.lang = lang;
  const message = document.createElement("p");
  message.setAttribute("role", "status");
  const retry = document.createElement("button");
  retry.type = "button";
  retry.className = "os-primary";
  retry.hidden = true;
  screen.append(message, retry);

  const hint = setTimeout(() => {
    message.textContent = opening();
    root.append(screen);
  }, 600);
  void i18n.loadLanguages(lang).then(() => {
    retry.textContent = t("churchOpeningRetry");
    message.textContent = retry.hidden ? opening() : t("churchOpeningSlow");
  });

  try {
    let result = await resolve();
    while (isTemporaryChurchFailure(result)) {
      clearTimeout(hint);
      if (!screen.isConnected) root.append(screen);
      message.textContent = t("churchOpeningSlow");
      retry.textContent = t("churchOpeningRetry");
      retry.hidden = false;
      await new Promise<void>((resume) => retry.addEventListener("click", () => resume(), { once: true }));
      retry.hidden = true;
      message.textContent = opening();
      result = await resolve();
    }
    return result;
  } finally {
    clearTimeout(hint);
    screen.remove();
  }
}
