import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";

const origin = new URL(process.env.DAILY_SHARE_ORIGIN || process.env.RENDER_EXTERNAL_URL).origin;
const destinations = new Set((process.env.DAILY_SHARE_DESTINATIONS || "https://blinkgrid-church-test-site.onrender.com")
  .split(",").map((value) => new URL(value.trim()).origin));

const fonts = [
  ["Inter", "inter", "latin"],
  ["Malayalam", "noto-sans-malayalam", "malayalam"],
  ["Devanagari", "noto-sans-devanagari", "devanagari"],
].map(([family, pkg, subset]) => {
  const font = readFileSync(new URL(`../node_modules/@fontsource/${pkg}/files/${pkg}-${subset}-600-normal.woff2`, import.meta.url));
  return `@font-face{font-family:${family};src:url(data:font/woff2;base64,${font.toString("base64")})}`;
}).join("");

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

function readPost(params) {
  const destination = URL.parse(params.get("to") || "");
  if (!destination || !destinations.has(destination.origin) || destination.username || destination.password ||
      !/^\/[a-z0-9-]+\/daily$/.test(destination.pathname)) return null;
  const fields = ["heading", "name", "plan", "day"].map((key) => params.get(key)?.trim());
  const readings = params.getAll("reading").map((value) => value.trim());
  if (!readings.length || readings.length > 20 || [...fields, ...readings].some((value) => !value || value.length > 240)) return null;

  const [heading, name, plan, day] = fields;
  return { destination, heading, name, plan, day, readings };
}

function previewHtml(post, url) {
  const title = escapeHtml(post.heading);
  const description = escapeHtml(`${post.plan} · ${post.day} · ${post.readings.join(" · ")}`);
  const image = new URL(url);
  image.pathname = "/daily-share.jpg";
  const destination = escapeHtml(post.destination.href);
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<meta property="og:type" content="website">
<meta property="og:url" content="${escapeHtml(url.href)}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:image" content="${escapeHtml(image.href)}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
</head><body><a id="dashboard" href="${destination}">${title}</a>
<script>location.replace(document.getElementById("dashboard").href)</script></body></html>`;
}

let browser;
let activeRenders = 0;
async function renderImage(post) {
  browser ??= chromium.launch({ executablePath: process.env.DAILY_SHARE_CHROMIUM_PATH }).then((instance) => {
    instance.once("disconnected", () => { browser = undefined; });
    return instance;
  }).catch((error) => {
    browser = undefined;
    throw error;
  });
  const page = await (await browser).newPage({ viewport: { width: 1200, height: 630 } });
  try {
    await page.setContent(`<!doctype html><meta charset="utf-8"><style>
      ${fonts}
      *{box-sizing:border-box}
      body{margin:0;background:#f7f4ee;color:#302923;border-top:16px solid #895031;text-align:center;
        font:600 27px Inter,Malayalam,Devanagari,sans-serif;padding:38px 76px;overflow-wrap:anywhere}
      h1{font-size:65px;line-height:1.15;margin:26px 0 20px}
      p{margin:0;color:#5c5146}
      ul{list-style:none;margin:0 auto 24px;padding:0;color:#895031;font-size:40px;line-height:1.3}
      li{display:inline}
      li+li::before{content:" · "}
      main{height:522px;display:flex;align-items:center;justify-content:center}
    </style><main><article><p>${escapeHtml(post.name)}</p><h1>${escapeHtml(post.heading)}</h1>
    <ul>${post.readings.map((reading) => `<li>${escapeHtml(reading)}</li>`).join("")}</ul>
    <p>${escapeHtml(`${post.plan} · ${post.day}`)}</p></article></main>`);
    await page.evaluate(async () => {
      await document.fonts.ready;
      const article = document.querySelector("article");
      const scale = Math.min(1, 522 / article.offsetHeight);
      article.style.transform = `scale(${scale})`;
    });
    return await page.screenshot({ type: "jpeg", quality: 85, timeout: 10000 });
  } finally {
    await page.close();
  }
}

createServer(async (req, res) => {
  const url = new URL(origin);
  const incoming = URL.parse(req.url, origin);
  if (incoming?.pathname === "/health") return res.end("ok");
  if (!["GET", "HEAD"].includes(req.method)) return res.writeHead(405, { Allow: "GET, HEAD" }).end();
  if (!incoming || !["/daily-share", "/daily-share.jpg"].includes(incoming.pathname)) return res.writeHead(404).end();
  url.pathname = incoming.pathname;
  url.search = incoming.search;
  const post = readPost(url.searchParams);
  if (!post) return res.writeHead(400).end("Invalid reading share.");
  const headers = { "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex, nofollow" };
  if (url.pathname === "/daily-share") {
    return res.writeHead(200, { ...headers, "Content-Type": "text/html; charset=utf-8" })
      .end(req.method === "HEAD" ? undefined : previewHtml(post, url));
  }
  const imageHeaders = { ...headers, "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400" };
  if (req.method === "HEAD") return res.writeHead(200, imageHeaders).end();
  if (activeRenders >= 2) return res.writeHead(503, { "Retry-After": "2" }).end();
  activeRenders++;
  try {
    const image = await renderImage(post);
    res.writeHead(200, imageHeaders).end(image);
  } catch (error) {
    console.error("Daily reading preview render failed", error);
    res.writeHead(500).end();
  } finally {
    activeRenders--;
  }
}).listen(Number(process.env.PORT || 4174), "0.0.0.0");
