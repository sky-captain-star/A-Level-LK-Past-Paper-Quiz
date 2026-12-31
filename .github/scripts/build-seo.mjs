import fs from "node:fs";
import path from "node:path";

const base = (process.env.BASE_URL || "https://sky-captain-star.github.io/A-Level-LK-Past-Paper-Quiz").replace(/\/+$/, "");
const mode = (process.env.PRESET_MODE || "all").toLowerCase(); // "all" | "paper" | "lesson" | "subtopic"
const qDir = path.resolve("questions");
const manifestPath = path.join(qDir, "manifest.json");

if (!fs.existsSync(manifestPath)) {
  throw new Error("Missing questions/manifest.json");
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const files = Array.isArray(manifest) ? manifest : (manifest.files || []);

const paperMap = new Map();
const lessonMap = new Map();
const subtopicMap = new Map();

const clean = (v) => String(v ?? "").trim();
const addCount = (map, key, meta) => {
  const prev = map.get(key);
  if (prev) prev.count += 1;
  else map.set(key, { ...meta, count: 1 });
};

for (const fname of files) {
  const filePath = path.join(qDir, fname);
  if (!fs.existsSync(filePath)) continue;
  const raw = JSON.parse(fs.readFileSync(filePath, "utf8"));
  const items = Array.isArray(raw) ? raw : (raw.questions || []);

  for (const q of items) {
    const opts = q.options || [];
    if (q.type === "written" || opts.length === 0) continue;

    const subject = clean(q.subject) || "General";
    const year = clean(q.year);
    const lesson = clean(q.lesson);
    const subpart = clean(q.subtopic ?? q.subpart);

    if (year) {
      addCount(paperMap, `paper||${year}||${subject}`, { kind: "paper", year, subject });
    }
    if (lesson) {
      addCount(lessonMap, `lesson||${lesson}||${subject}`, { kind: "lesson", lesson, subject });
    }
    if (lesson && subpart) {
      addCount(subtopicMap, `subtopic||${lesson}||${subpart}||${subject}`, { kind: "subtopic", lesson, subpart, subject });
    }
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

const entries = [];

if (mode === "all" || mode === "paper") {
  for (const g of paperMap.values()) {
    const qs = new URLSearchParams({ type: "mcq", year: g.year, subject: g.subject, autostart: "1" }).toString();
    entries.push({
      group: "Year + Subject",
      label: `Do ${g.year} ${g.subject} MCQs (${g.count})`,
      rel: `./index.html?${qs}`,
      abs: `${base}/index.html?${qs}`,
    });
  }
}

if (mode === "all" || mode === "lesson") {
  for (const g of lessonMap.values()) {
    const qs = new URLSearchParams({ type: "mcq", lesson: g.lesson, subject: g.subject, autostart: "1" }).toString();
    entries.push({
      group: "Lesson + Subject",
      label: `Do ${g.lesson} — ${g.subject} MCQs (${g.count})`,
      rel: `./index.html?${qs}`,
      abs: `${base}/index.html?${qs}`,
    });
  }
}

if (mode === "all" || mode === "subtopic") {
  for (const g of subtopicMap.values()) {
    const qs = new URLSearchParams({
      type: "mcq",
      lesson: g.lesson,
      subtopic: g.subpart,
      subject: g.subject,
      autostart: "1",
    }).toString();
    entries.push({
      group: "Lesson + Subpart + Subject",
      label: `Do ${g.lesson} / ${g.subpart} — ${g.subject} MCQs (${g.count})`,
      rel: `./index.html?${qs}`,
      abs: `${base}/index.html?${qs}`,
    });
  }
}

entries.sort((a, b) => a.group.localeCompare(b.group) || b.label.localeCompare(a.label, undefined, { numeric: true }));

const links = entries.map((e) => `  <li><a href="${esc(e.rel)}">${esc(e.label)}</a></li>`).join("\n");
const block = entries.length
  ? `<section class="panel" style="margin-top:16px"><h2>Indexed Past Paper Sets</h2><ul>\n${links}\n</ul></section>`
  : `<section class="panel" style="margin-top:16px"><h2>Indexed Past Paper Sets</h2><p class="muted">No preset sets matched.</p></section>`;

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
