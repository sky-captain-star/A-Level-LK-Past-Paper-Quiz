import fs from "node:fs";
import path from "node:path";

const base = (process.env.BASE_URL || "https://sky-captain-star.github.io/A-Level-LK-Past-Paper-Quiz").replace(/\/+$/, "");
const qDir = path.resolve("questions");
const manifestPath = path.join(qDir, "manifest.json");

if (!fs.existsSync(manifestPath)) {
  throw new Error("Missing questions/manifest.json");
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const files = Array.isArray(manifest) ? manifest : (manifest.files || []);
const groups = new Map();

for (const fname of files) {
  const filePath = path.join(qDir, fname);
  if (!fs.existsSync(filePath)) continue;
  const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
  const items = Array.isArray(raw) ? raw : (raw.questions || []);
  for (const q of items) {
    const opts = q.options || [];
    if (q.type === "written" || opts.length === 0) continue;
    const key = `${q.year ?? "Unknown"}||${q.subject ?? "General"}`;
    groups.set(key, (groups.get(key) || 0) + 1);
  }
}

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[c]));

const entries = [...groups.entries()]
  .map(([key, count]) => {
    const [year, subject] = key.split("||");
    const qs = new URLSearchParams({ type: "mcq", year, subject, autostart: "1" }).toString();
    return {
      label: `Do ${year} ${subject} MCQs (${count})`,
      rel: `./index.html?${qs}`,
      abs: `${base}/index.html?${qs}`,
    };
  })
  .sort((a, b) => b.label.localeCompare(a.label, undefined, { numeric: true }));

const links = entries.map((e) => `  <li><a href="${esc(e.rel)}">${esc(e.label)}</a></li>`).join("\n");
const block = `<section class="panel" style="margin-top:16px"><h2>Indexed Past Paper Sets</h2><ul>\n${links}\n</ul></section>`;

const presetsPath = path.resolve("presets.html");
const html = fs.readFileSync(presetsPath, "utf8");
const next = html.replace(
  /<!-- SEO_PRESETS_START -->[\s\S]*?<!-- SEO_PRESETS_END -->/,
  `<!-- SEO_PRESETS_START -->\n${block}\n<!-- SEO_PRESETS_END -->`
);
if (next === html) {
  throw new Error("Missing SEO_PRESETS_START/END markers in presets.html");
}
fs.writeFileSync(presetsPath, next, "utf8");

const xml = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  `  <url><loc>${esc(base)}/presets.html</loc></url>`,
  ...entries.map((e) => `  <url><loc>${esc(e.abs)}</loc></url>`),
  "</urlset>",
  "",
].join("\n");

fs.writeFileSync(path.resolve("sitemap.xml"), xml, "utf8");
