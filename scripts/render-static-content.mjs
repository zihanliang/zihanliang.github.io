import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import path from "node:path";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputDir = path.join(projectRoot, "_generated");

const imageDimensions = {
  "figures/home/zihan-liang-profile.jpg": { width: 1280, height: 1707 }
};

const resourceLinkOrder = [
  { key: "app", label: "Open tool" },
  { key: "paper", label: "Paper" },
  { key: "code", label: "Code" },
  { key: "slides", label: "Slides" },
  { key: "poster", label: "Poster" }
];

const zhResourceLinkOrder = [
  { key: "app", label: "打开工具" },
  { key: "paper", label: "论文" },
  { key: "code", label: "代码" },
  { key: "slides", label: "幻灯片" },
  { key: "poster", label: "海报" }
];

const zhPaperSectionTitles = new Map([
  ["Publications", "已发表与录用论文"],
  ["Software", "软件工具"],
  ["Manuscripts", "在审稿件"],
  ["Theses and Dissertations", "学位论文"]
]);

const zhExperienceSectionTitles = new Map([
  ["Education", "教育经历"],
  ["Teaching", "教学经历"],
  ["Industry", "行业经历"],
  ["Leadership", "领导力经历"]
]);

const MONTH_INDEX = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11
};

const emojiSequencePattern = /(\p{Extended_Pictographic}(?:\uFE0F|\uFE0E)?(?:[\u{1F3FB}-\u{1F3FF}])?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\uFE0E)?(?:[\u{1F3FB}-\u{1F3FF}])?)*)/gu;

async function readJson(relativePath) {
  const file = path.join(projectRoot, relativePath);
  return JSON.parse(await readFile(file, "utf8"));
}

async function writeFragment(name, html) {
  const rawHtml = `\`\`\`{=html}\n${html.trim()}\n\`\`\`\n`;
  await writeFile(path.join(outputDir, `${name}.html`), rawHtml, "utf8");
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getImageSizeAttrs(src) {
  const size = imageDimensions[src];
  return size ? `width="${size.width}" height="${size.height}"` : "";
}

function renderTitlePart(part) {
  if (typeof part === "string") return escapeHtml(part);
  const text = escapeHtml(part?.text || "");
  if (!part?.url) return text;
  return `<a href="${escapeHtml(part.url)}" target="_blank" rel="noopener noreferrer">${text}</a>`;
}

function renderResearchTitle(entry) {
  if (Array.isArray(entry?.titleParts) && entry.titleParts.length > 0) {
    return entry.titleParts.map(renderTitlePart).join("");
  }
  const safeTitle = escapeHtml(entry?.title || "");
  if (!entry?.titleUrl) return `<span>${safeTitle}</span>`;
  return `<a href="${escapeHtml(entry.titleUrl)}" target="_blank" rel="noopener noreferrer">${safeTitle}</a>`;
}

function renderResourceLinks(entry, order = resourceLinkOrder) {
  const links = order
    .filter(({ key }) => entry?.[key])
    .map(
      ({ key, label }) => `
        <a
          class="scholar-resource-link"
          href="${escapeHtml(entry[key])}"
          target="_blank"
          rel="noopener noreferrer"
        >
          ${label}
        </a>
      `
    )
    .join("");
  return links ? `<div class="scholar-resource-links">${links}</div>` : "";
}

function renderResearchBulletList(items, level = 0) {
  if (!items || items.length === 0) return "";
  const listItems = items.map((item) => renderResearchBulletItem(item, level)).join("");
  return `<ul class="scholar-bullets level-${level}">${listItems}</ul>`;
}

function renderResearchBulletItem(item, level) {
  if (typeof item === "string") return `<li>${escapeHtml(item)}</li>`;
  const text = escapeHtml(item?.text || "");
  return `<li>${text}${renderResearchBulletList(item?.children || [], level + 1)}</li>`;
}

const SELF_NAME = "Zihan Liang";

function renderResearchAuthors(authors) {
  return escapeHtml(authors).replace(
    new RegExp(`${SELF_NAME}\\*?`),
    (name) => `<strong>${name}</strong>`
  );
}

function renderPublicationMeta(entry, years, venue) {
  const parts = [
    venue && `<strong>${renderTitlePart(venue)}</strong>`,
    years && `<span>${years}</span>`,
    entry.badge && `<span class="publication-badge">${escapeHtml(entry.badge)}</span>`,
  ].filter(Boolean);
  return parts.length ? `<p class="publication-meta">${parts.join("\n")}</p>` : "";
}

// Papers carry an explicit year and venue; projects fall back to their period.
function renderResearchEntry(entry, today, singleColumn) {
  const range = entry.year ? null : parsePeriod(entry.period, today);
  const years = entry.year ? escapeHtml(entry.year) : renderExperienceYears(range);
  const venue = entry.venueShort || (range ? entry.period : "");
  const meta = [
    entry.authors ? renderResearchAuthors(entry.authors) : "",
    entry.year && entry.period ? escapeHtml(entry.period) : ""
  ]
    .filter(Boolean)
    .join(" | ");
  const footnote = entry.footnote
    ? `<p class="scholar-footnote">${escapeHtml(entry.footnote)}</p>`
    : "";
  const resourceLinks = renderResourceLinks(entry);
  const citation = singleColumn ? renderPublicationMeta(entry, years, venue) : `
      <div class="exp-when">
        <p class="exp-years">${years}</p>
        ${venue ? `<p class="exp-period">${escapeHtml(venue)}</p>` : ""}
        ${entry.badge ? `<p class="pub-badge">${escapeHtml(entry.badge)}</p>` : ""}
      </div>`;
  return `
    <article class="exp-entry pub-entry${singleColumn ? " publication-entry" : ""}" id="${escapeHtml(entry.id || "")}">
      ${citation}
      <div class="exp-body">
        <h3 class="pub-title">${renderResearchTitle(entry)}</h3>
        ${meta ? `<p class="scholar-meta pub-meta">${meta}</p>` : ""}
        ${!singleColumn && resourceLinks ? `<div class="pub-resource-row">${resourceLinks}</div>` : ""}
        ${entry.tldr ? `<p class="pub-tldr">${escapeHtml(entry.tldr)}</p>` : ""}
        ${renderResearchBulletList(entry.bullets || [])}
        ${footnote}
      </div>
      ${singleColumn ? resourceLinks : ""}
    </article>
  `;
}

function renderResearchAssistantship(entry) {
  const institution = entry.institutionUrl
    ? { text: entry.institution, url: entry.institutionUrl }
    : entry.institution;
  const details = [
    entry.department && escapeHtml(entry.department),
    entry.lab && renderTitlePart(entry.lab),
    entry.advisor && `With ${renderTitlePart(entry.advisor)}`,
  ].filter(Boolean).join(" · ");
  return `
    <article class="exp-entry pub-entry assistantship-entry" id="${escapeHtml(entry.id || "")}">
      ${renderPublicationMeta(entry, escapeHtml(entry.period), institution)}
      <div class="assistantship-body">
        <h3 class="pub-title">${renderResearchTitle(entry)}</h3>
        ${details ? `<p class="scholar-meta">${details}</p>` : ""}
        ${entry.tldr ? `<p class="pub-tldr">${escapeHtml(entry.tldr)}</p>` : ""}
      </div>
      ${entry.logo ? `<div class="assistantship-logo"><img src="${escapeHtml(entry.logo)}" alt="" loading="lazy" decoding="async"></div>` : ""}
    </article>
  `;
}

function renderResearchSection(section, index, today) {
  const singleColumn = ["publications", "manuscripts", "theses"].includes(section.id);
  const entries = section.entries || [];
  const entriesHtml = section.id === "collaborative-projects"
    ? entries.map(renderResearchAssistantship).join("")
    : entries.map((entry) => renderResearchEntry(entry, today, singleColumn)).join("");
  return `
    <section class="exp-section" id="${escapeHtml(section.id || "")}">
      <h2 class="section-title research-section-title">
        <span class="research-section-marker" aria-hidden="true">${String(index + 1).padStart(2, "0")}</span>
        ${escapeHtml(section.title)}
      </h2>
      <div class="exp-list pub-list">
        ${entriesHtml}
      </div>
    </section>
  `;
}

function getTodayValue(date = new Date()) {
  return date.getFullYear() + (date.getMonth() + (date.getDate() - 1) / 31) / 12;
}

// Periods are written as "Aug. 2023 – May 2026"; the end month is inclusive.
function parsePeriod(period, today) {
  const matches = [...String(period || "").matchAll(/([A-Za-z]{3})[A-Za-z]*\.?\s+(\d{4})/g)];
  if (!matches.length) return null;
  const toValue = (match) => Number(match[2]) + (MONTH_INDEX[match[1].toLowerCase()] ?? 0) / 12;
  const first = matches[0];
  const last = matches[matches.length - 1];
  const ongoing = /present/i.test(period);
  return {
    start: toValue(first),
    end: ongoing ? today : toValue(last) + 1 / 12,
    startYear: Number(first[2]),
    endYear: ongoing ? null : Number(last[2])
  };
}

function renderExperienceYears(range) {
  if (!range) return "";
  if (range.endYear === null) return `${range.startYear}<span>–</span>`;
  if (range.startYear === range.endYear) return `${range.startYear}`;
  return `${range.startYear}<span>–</span>${range.endYear}`;
}

function renderExperienceDetails(details) {
  if (!details || details.length === 0) return "";
  return `<ul class="exp-details">${details.map((item) => `<li>${item}</li>`).join("")}</ul>`;
}

function renderExperienceMetrics(metrics) {
  if (!metrics || metrics.length === 0) return "";
  return `
    <dl class="exp-metrics">${metrics
      .map(
        (metric) => `
      <div class="exp-metric">
        <dt>${metric.label}</dt>
        <dd>${metric.value}</dd>
      </div>
    `
      )
      .join("")}</dl>
  `;
}

function renderExperienceHighlights(highlights) {
  if (!highlights || highlights.length === 0) return "";
  return `<ul class="exp-chips">${highlights.map((item) => `<li>${item}</li>`).join("")}</ul>`;
}

function renderExperienceMore(more) {
  if (!more || !(more.groups || []).length) return "";
  return `
    <details class="exp-more">
      <summary>${more.label || "More"}</summary>
      <div class="exp-more-groups">${more.groups
        .map(
          (group) => `
        <div class="exp-more-group">
          <p class="exp-more-label">${group.label}</p>
          <ul class="exp-more-items">${(group.items || []).map((item) => `<li>${item}</li>`).join("")}</ul>
        </div>
      `
        )
        .join("")}</div>
    </details>
  `;
}

function renderExperienceEntry(entry, today) {
  const range = parsePeriod(entry.period, today);
  const isCurrent = range && range.start <= today && (range.endYear === null || today < range.end);
  const org = entry.orgUrl
    ? `<a href="${entry.orgUrl}" target="_blank" rel="noopener noreferrer">${entry.org}</a>`
    : `<span>${entry.org}</span>`;
  return `
    <article class="exp-entry${isCurrent ? " is-current" : ""}" id="${entry.id}">
      <div class="exp-when">
        <p class="exp-years" aria-hidden="true">${renderExperienceYears(range)}</p>
        <p class="exp-period">${entry.period || ""}</p>
        ${isCurrent ? `<p class="exp-now">Now</p>` : ""}
      </div>
      <div class="exp-body">
        <h3 class="exp-org">${org}</h3>
        <p class="exp-role">${entry.role || ""}</p>
        ${renderExperienceDetails(entry.details)}
        ${renderExperienceMetrics(entry.metrics)}
        ${entry.summary ? `<p class="exp-summary">${entry.summary}</p>` : ""}
        ${renderExperienceHighlights(entry.highlights)}
        ${renderExperienceMore(entry.more)}
      </div>
    </article>
  `;
}

function renderExperienceSection(section, index, today) {
  return `
    <section class="exp-section" id="${section.id}">
      <h2 class="section-title exp-section-title">
        <span class="exp-section-index" aria-hidden="true">${String(index + 1).padStart(2, "0")}</span>
        ${section.title}
      </h2>
      <div class="exp-list">
        ${(section.entries || []).map((entry) => renderExperienceEntry(entry, today)).join("")}
      </div>
    </section>
  `;
}

function renderExperienceOverview(sections, today) {
  const rows = sections.flatMap((section) =>
    (section.entries || []).map((entry) => ({ section, entry, range: parsePeriod(entry.period, today) }))
  ).filter((row) => row.range);
  if (!rows.length) return "";

  const axisStart = Math.floor(Math.min(...rows.map((row) => row.range.start)));
  const axisEnd = Math.ceil(Math.max(...rows.map((row) => row.range.end)));
  const span = axisEnd - axisStart;
  const toPercent = (value) => `${(((value - axisStart) / span) * 100).toFixed(3)}%`;
  const showNow = today > axisStart && today < axisEnd;

  const ticks = Array.from({ length: span }, (_, i) => axisStart + i)
    .map(
      (year, i) => `
      <span class="exp-gantt-tick${i % 2 ? " is-odd" : ""}" style="left: ${toPercent(year + 0.5)}">
        ${year}
      </span>
    `
    )
    .join("");

  const groups = sections
    .map((section) => {
      const sectionRows = rows.filter((row) => row.section === section);
      if (!sectionRows.length) return "";
      return `
      <div class="exp-gantt-group exp-gantt-group--${section.id}" role="listitem">
        <a class="exp-gantt-row exp-gantt-row--heading" href="#${section.id}">
          <span class="exp-gantt-label">${section.title}</span>
          <span class="exp-gantt-track" aria-hidden="true"></span>
        </a>
        ${sectionRows
          .map(({ entry, range }) => {
            const futureStart = Math.max(range.start, Math.min(today, range.end));
            const solidWidth = ((futureStart - range.start) / (range.end - range.start)) * 100;
            return `
          <a class="exp-gantt-row" href="#${entry.id}" aria-label="${entry.org}, ${entry.period}">
            <span class="exp-gantt-label">${entry.short || entry.org}</span>
            <span class="exp-gantt-track" aria-hidden="true">
              <span class="exp-gantt-bar" style="left: ${toPercent(range.start)}; width: calc(${toPercent(range.end)} - ${toPercent(range.start)}); --solid: ${solidWidth.toFixed(2)}%"></span>
            </span>
          </a>
        `;
          })
          .join("")}
      </div>
    `;
    })
    .join("");

  return `
    <div class="exp-gantt${showNow ? " has-now" : ""}" style="--years: ${span}; --now: ${toPercent(today)}" role="list" aria-label="Timeline of experiences">
      ${groups}
      <div class="exp-gantt-axis" aria-hidden="true">
        <span class="exp-gantt-label"></span>
        <span class="exp-gantt-ticks">${ticks}${showNow ? `<span class="exp-gantt-now-label">Now</span>` : ""}</span>
      </div>
    </div>
  `;
}

const runExecFile = promisify(execFile);

// Page counts come from the PDFs themselves (Poppler's pdfinfo), so they stay
// correct whenever a note is updated. Without pdfinfo, counts are left out.
async function readPdfPageCount(relativePath) {
  try {
    const { stdout } = await runExecFile("pdfinfo", [path.join(projectRoot, relativePath)]);
    const match = stdout.match(/^Pages:\s+(\d+)/m);
    return match ? Number(match[1]) : null;
  } catch {
    return null;
  }
}

async function addNotePageCounts(data) {
  await Promise.all(
    (data.sections || []).flatMap((section) =>
      (section.items || []).map(async (note) => {
        if (note.file) note.pages = await readPdfPageCount(note.file);
      })
    )
  );
  return data;
}

function renderNoteCard(note) {
  const upcoming = note.status === "upcoming";
  const meta = upcoming
    ? `<span class="note-meta note-meta--upcoming">Coming soon</span>`
    : note.pages
      ? `<span class="note-meta">${note.pages} pp.</span>`
      : "";
  const inner = `
    <div class="note-card-top">
      <span class="note-icon" aria-hidden="true">${escapeHtml(note.icon || "§")}</span>
      ${meta}
    </div>
    <h3 class="note-subject">${note.subject}</h3>
    <p class="note-language">${note.language}${note.source && !upcoming ? `<span class="note-format">Read online</span>` : ""}</p>
  `;
  const language = escapeHtml(String(note.language || "").toLowerCase());
  const downloadPath = note.file || note.url;
  if (upcoming || !(downloadPath || note.source)) {
    return `<article class="note-card note-card--upcoming" data-language="${language}">${inner}</article>`;
  }
  // Notes with a web version (Markdown or LaTeX source) open their reader page on this site.
  return note.source
    ? `<a class="note-card note-card--reader" data-language="${language}" href="${path.posix.dirname(notePagePath(note))}/">${inner}</a>`
    : `<a class="note-card" data-language="${language}" href="${downloadPath}" target="_blank" rel="noopener noreferrer">${inner}</a>`;
}

// Each web note lives in its own folder (notes/<name>/), and its reader page is
// that folder's index.html, rendered from a stub by scripts/build-note-sources.mjs.
function notePagePath(note) {
  return `${path.posix.dirname(note.source)}/index.html`;
}

// Header shown at the top of a note's reader page. Quarto inserts it through
// scripts/note-reader.lua, so links are written relative to the reader page.
function renderNoteReaderHeader(note, sectionTitle) {
  const pageDir = path.posix.dirname(notePagePath(note));
  const relative = (target) => path.posix.relative(pageDir, target);
  const pdf = note.file ? relative(note.file) : note.url;
  const stats = [note.language, note.pages ? `${note.pages} pp. PDF` : ""].filter(Boolean).join(" · ");
  const actions = pdf
    ? `
      <div class="cv-document-actions note-reader-actions">
        <a class="cv-document-read" href="${escapeHtml(pdf)}" target="_blank" rel="noopener noreferrer">
          Open PDF <span aria-hidden="true">↗</span>
        </a>
        <a class="cv-document-download" href="${escapeHtml(pdf)}" download>
          Download PDF <span aria-hidden="true">↓</span>
        </a>
      </div>`
    : "";

  return `
<header class="note-reader-header">
  <a class="note-reader-back" href="${relative("notes.html")}"><span aria-hidden="true">←</span> Study Notes</a>
  <div class="note-reader-heading">
    <div class="note-reader-heading-text">
      ${sectionTitle ? `<p class="note-reader-kicker">${escapeHtml(sectionTitle)}</p>` : ""}
      <h1 class="section-title note-reader-title page-first-title">${note.subject}</h1>
      <p class="notes-stats">${escapeHtml(stats)}</p>
    </div>${actions}
  </div>
</header>`;
}

// Per-page data for scripts/note-reader.lua, keyed by the note folder (notes/<name>).
function buildNoteReaderPages(data) {
  const pages = {};
  for (const section of data.sections || []) {
    for (const note of section.items || []) {
      if (!note.source || note.status === "upcoming") continue;
      const subject = String(note.subject || "").replace(/<[^>]+>/g, "");
      pages[path.posix.dirname(note.source)] = {
        pagetitle: `Zihan Liang - ${subject}`,
        description: `${subject}: ${/^english$/i.test(note.language || "") ? "English" : String(note.language || "").toLowerCase()} study notes by Zihan Liang, readable online with a downloadable PDF.`,
        header: renderNoteReaderHeader(note, section.title),
        pdf: note.file ? path.posix.relative(path.posix.dirname(notePagePath(note)), note.file) : note.url
      };
    }
  }
  return pages;
}

function renderNotesSection(section) {
  return `
    <section class="note-section">
      <h2 class="section-title">${section.title}</h2>
      <div class="note-grid">
        ${(section.items || []).map(renderNoteCard).join("")}
      </div>
    </section>
  `;
}

function renderTextWithEmoji(value) {
  return escapeHtml(value).replace(emojiSequencePattern, '<span class="zh-hero-emoji">$1</span>');
}

function renderZhTitle(entry) {
  if (Array.isArray(entry?.titleParts) && entry.titleParts.length > 0) {
    return entry.titleParts.map(renderTitlePart).join("");
  }
  const title = entry?.title || "";
  if (!entry?.titleUrl) return `<span>${title}</span>`;
  return `<a href="${escapeHtml(entry.titleUrl)}" target="_blank" rel="noopener noreferrer">${title}</a>`;
}

function renderZhPaperEntry(entry) {
  const statusParts = [entry.venue, entry.status].filter(Boolean).join(" | ");
  const details = [
    entry.authors ? `<span class="zh-entry-authors">${escapeHtml(entry.authors)}</span>` : "",
    entry.period ? `<span class="zh-entry-period">${escapeHtml(entry.period)}</span>` : "",
    statusParts
      ? `<span class="zh-entry-status"><span class="zh-meta-label">录取/状态：</span>${statusParts}</span>`
      : ""
  ]
    .filter(Boolean)
    .join("");
  return `
    <article class="scholar-entry zh-list-entry zh-paper-entry">
      <div class="zh-entry-content">
        <h3 class="scholar-entry-title">${renderZhTitle(entry)}</h3>
        ${details ? `<div class="zh-entry-details">${details}</div>` : ""}
      </div>
      ${renderResourceLinks(entry, zhResourceLinkOrder)}
    </article>
  `;
}

function toZhCompactExperience(entry) {
  const org = entry.orgUrl
    ? `<a href="${escapeHtml(entry.orgUrl)}" target="_blank" rel="noopener noreferrer">${entry.org}</a>`
    : entry.org;
  return { title: [org, entry.role].filter(Boolean).join(" | "), period: entry.period };
}

function renderZhCompactEntry(entry) {
  const institution = entry?.institutionUrl
    ? { text: entry.institution, url: entry.institutionUrl }
    : entry?.institution;
  const details = [
    institution && `<span>${renderTitlePart(institution)}</span>`,
    entry?.lab && `<span>${renderTitlePart(entry.lab)}</span>`,
    entry?.period && `<span class="zh-entry-period">${escapeHtml(entry.period)}</span>`,
  ].filter(Boolean).join("");
  return `
    <article class="scholar-entry zh-list-entry zh-compact-entry">
      <div class="zh-entry-content">
        <h3 class="scholar-entry-title">${renderZhTitle(entry)}</h3>
        ${details ? `<div class="zh-entry-details">${details}</div>` : ""}
      </div>
    </article>
  `;
}

function renderTextLink(link) {
  const target = link.external ? ' target="_blank" rel="noopener noreferrer"' : "";
  return `<a class="text-link" href="${link.url}"${target}>${link.label}</a>`;
}

// A named icon (see the .contact-icon rules in style.css), or any other text,
// such as an emoji, shown as is.
function renderContactIcon(icon) {
  const value = String(icon || "").trim();
  if (/^[a-z0-9-]+$/.test(value)) {
    return `<span class="contact-icon" data-icon="${value}" aria-hidden="true"></span>`;
  }
  const text = value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<span class="contact-icon contact-icon--text" aria-hidden="true">${text || "•"}</span>`;
}

// The home page Contact section (the same markup as renderContactGrid in
// assets/js/main.js). With "intents" in data/home/contact.json, the title and
// a lead sentence share a head row laid out like Beyond Research, and two
// labeled columns sit below it: one row per reason to write, each opening a
// new email to the address of the mailto item with its subject set, and the
// profile links. Without intents, only the title and the profile links are
// shown.
function getContactEmail(contact) {
  const item = (contact.items || []).find((entry) => String(entry.url || "").startsWith("mailto:"));
  return item ? item.url.slice("mailto:".length) : "";
}

function getContactIntents(contact) {
  return getContactEmail(contact) ? contact.intents || [] : [];
}

function joinPhrases(parts) {
  if (parts.length <= 1) return parts.join("");
  if (parts.length === 2) return `${parts[0]} or ${parts[1]}`;
  return `${parts.slice(0, -1).join(", ")}, or ${parts[parts.length - 1]}`;
}

function contactGridClass(contact) {
  return getContactIntents(contact).length ? "contact-grid contact-grid--split" : "contact-grid";
}

function renderContactGrid(contact) {
  const title = `<h2 id="contact-title" class="section-title">${contact.title}</h2>`;
  const links = `<ul id="contact-links" class="contact-links">${(contact.items || [])
    .map(
      (item) => `
        <li>
          <a href="${item.url}" target="_blank" rel="noopener noreferrer">${renderContactIcon(item.icon)}<span>${item.label}</span></a>
        </li>`
    )
    .join("")}</ul>`;
  const intents = getContactIntents(contact);
  if (!intents.length) return `${title}${links}`;

  const email = getContactEmail(contact);
  const href = (intent) => `mailto:${email}?subject=${encodeURIComponent(intent.subject || intent.label)}`;
  const phrases = intents.map((intent) => `<a class="contact-phrase" href="${href(intent)}">${intent.phrase}</a>`);
  const lead = contact.lead ? `${contact.lead} ` : "";
  return `
      <div class="contact-head">
        ${title}
        <p class="contact-lead">${lead}${joinPhrases(phrases)}.</p>
      </div>
      <div class="contact-column">
        <p class="contact-label">${contact.emailLabel || "By email"}</p>
        <ul class="contact-intents">${intents
          .map(
            (intent) => `
          <li>
            <a href="${href(intent)}">
              <span class="contact-intent-label">${intent.label}</span>
              <span class="contact-intent-text">${intent.description}</span>
              <span class="contact-intent-arrow" aria-hidden="true">→</span>
            </a>
          </li>`
          )
          .join("")}</ul>
      </div>
      <div class="contact-column">
        <p class="contact-label">${contact.elsewhereLabel || "Elsewhere"}</p>
        ${links}
      </div>`;
}

function renderHome({ hero, about, news, beyond, research, contact }) {
  const nameWithChineseFont = (about.nameZh || "").replace(
    /([\u3400-\u9FFF]+)/g,
    '<span class="zh-font">$1</span>'
  );
  return `
<div class="site-shell site-shell--home">
  <section class="hero-grid" aria-label="Introduction">
    <div id="hero-text" class="hero-copy">
      <p class="hero-kicker">${about.affiliation}</p>
      <h1 class="hero-title">${hero.greeting} <span>${hero.name}</span> ${hero.tagline}</h1>
      <div class="hero-summary">
        <p class="hero-summary-meta">${nameWithChineseFont} · <a href="mailto:${about.email}">${about.email}</a></p>
        <div class="hero-summary-copy">${(about.paragraphs || []).map((paragraph) => `<p>${paragraph}</p>`).join("")}</div>
      </div>
    </div>
    <div id="hero-image-wrap" class="hero-image-wrap">
      <img src="${hero.profileImage}" alt="${hero.name}" class="hero-image" ${getImageSizeAttrs(hero.profileImage)} loading="eager" decoding="async" fetchpriority="high" />
    </div>
  </section>

  <section class="research">
    <div class="research-head">
      <p id="research-label" class="research-label">${research.label}</p>
      <p id="research-lead" class="research-lead">${research.lead}</p>
    </div>
    <div class="research-side">
      <div id="research-paragraphs" class="research-paragraphs">${research.paragraphs.map((p) => `<p>${p}</p>`).join("")}</div>
      <div id="research-links" class="text-links">${research.links.map(renderTextLink).join("")}</div>
    </div>
    <ol id="research-items" class="research-items">${research.items
      .map(
        (item) => `
      <li>
        <h3>${item.title}</h3>
        <p>${item.text}</p>
      </li>
    `
      )
      .join("")}</ol>
  </section>

  <section class="news">
    <h2 id="news-title" class="section-title">${news.title || "Recent News"}</h2>
    <div id="news-items" class="news-list" aria-label="${news.title || "Recent News"} list">${(news.items || [])
      .map(
        (item) => `
      <article class="news-item">
        <p class="news-meta">${item.date || ""}</p>
        <p class="news-text">${item.text || ""}</p>
      </article>
    `
      )
      .join("")}</div>
  </section>

  <section class="beyond">
    <div class="beyond-grid">
      <div class="beyond-head">
        <h2 id="beyond-title" class="section-title beyond-title">${beyond.title}</h2>
        <a id="beyond-link" class="text-link" href="${beyond.link.url}">${beyond.link.label}</a>
      </div>
      <ul id="beyond-items" class="beyond-items">${beyond.items
        .map(
          (item) => `
        <li>
          <h3>${item.title}</h3>
          <p>${item.description}</p>
        </li>
      `
        )
        .join("")}</ul>
    </div>
  </section>

  <section class="contact">
    <div id="contact-grid" class="${contactGridClass(contact)}">${renderContactGrid(contact)}</div>
  </section>
</div>

<script src="assets/js/main.js"></script>
<script src="assets/js/hero-photo.js"></script>`;
}

function renderResearchPage(data) {
  const today = getTodayValue();
  return `
<div class="site-shell scholar-page research-page" aria-label="Research portfolio">
  <header class="exp-header">
    <h2 id="page-first-title" class="section-title page-first-title">${escapeHtml(data.pageTitle || "Research")}</h2>
    <p id="research-intro" class="exp-intro">${data.pageIntro || ""}</p>
  </header>
  <div id="scholar-sections" class="scholar-sections exp-sections">${(data.sections || [])
    .map((section, index) => renderResearchSection(section, index, today))
    .join("")}</div>
  <p id="scholar-page-footnote" class="scholar-footnote page-footnote">${escapeHtml(data.pageFootnote || "")}</p>
</div>

<script src="assets/js/research.js"></script>`;
}

const projectLinkOrder = [
  { key: "demo", label: "Live demo" },
  { key: "app", label: "Open tool" },
  { key: "paper", label: "Paper" },
  { key: "code", label: "Code" },
  { key: "video", label: "Video" },
  { key: "slides", label: "Slides" }
];

function renderProjectImage(image, className, { eager = false } = {}) {
  if (!image?.src) return "";
  const size = image.width && image.height ? `width="${image.width}" height="${image.height}"` : "";
  const loading = eager ? `loading="eager" fetchpriority="high"` : `loading="lazy"`;
  return `<img class="${className}" src="${escapeHtml(image.src)}" alt="${escapeHtml(image.alt || "")}" ${size} ${loading} decoding="async">`;
}

function renderProjectLinks(links = {}) {
  const items = projectLinkOrder.filter(({ key }) => links[key]);
  if (items.length === 0) return "";
  return `<p class="project-card-links">${items
    .map(
      ({ key, label }) =>
        `<a href="${escapeHtml(links[key])}" target="_blank" rel="noopener noreferrer">${label}<span aria-hidden="true"> ↗</span></a>`
    )
    .join("")}</p>`;
}

function renderProjectAward(award) {
  if (!award) return "";
  const text = [award.place, award.event].filter(Boolean).map(escapeHtml).join(", ");
  return `<p class="project-card-award">${text}${award.prize ? `<span> · ${escapeHtml(award.prize)}</span>` : ""}</p>`;
}

// Name and summary introduce the interface preview. The title link covers the card.
function renderProjectCard(entry, { eager }) {
  const { main, inset } = entry.images || {};
  const href = entry.titleUrl || Object.values(entry.links || {})[0] || "";
  const title = escapeHtml(entry.title || "");
  const meta = [entry.year, entry.kind].filter(Boolean).map(escapeHtml).join('<span aria-hidden="true"> · </span>');
  return `
    <article class="project-card" id="${escapeHtml(entry.id || "")}" data-reveal>
      <div class="project-card-intro">
        ${meta ? `<p class="project-card-meta">${meta}</p>` : ""}
        <h3 class="project-card-title">${
          href
            ? `<a class="project-card-link" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${title}</a>`
            : title
        }</h3>
        ${entry.tldr ? `<p class="project-card-text">${escapeHtml(entry.tldr)}</p>` : ""}
      </div>
      <div class="project-plate${inset ? " has-inset" : ""}${main ? "" : " is-empty"}">
        ${renderProjectImage(main, "project-plate-main", { eager })}
        ${inset ? renderProjectImage(inset, "project-plate-inset", { eager }) : ""}
      </div>
      <div class="project-card-details">
        ${renderProjectAward(entry.award)}
        ${entry.with ? `<p class="project-card-with">With ${escapeHtml(entry.with)}</p>` : ""}
        ${renderProjectLinks(entry.links)}
      </div>
    </article>`;
}

// A section's optional title heads a group of cards (e.g. "Planned").
function renderProjectsPage(data) {
  const sections = (data.sections || []).filter((section) => (section.entries || []).length > 0);
  let index = 0;
  return `
<div class="site-shell projects-page" aria-label="Projects">
  <header class="exp-header projects-header">
    <h2 id="page-first-title" class="section-title page-first-title">${escapeHtml(data.pageTitle || "Projects")}</h2>
    <p class="exp-intro">${data.pageIntro || ""}</p>
  </header>
  ${sections
    .map(
      (section) => `
  <section class="projects-group" id="${escapeHtml(section.id || "")}">
    ${section.title ? `<h2 class="section-title projects-group-title">${escapeHtml(section.title)}</h2>` : ""}
    <div class="project-grid">${section.entries.map((entry) => renderProjectCard(entry, { eager: index++ < 2 })).join("")}</div>
  </section>`
    )
    .join("")}
</div>

<script src="assets/js/projects.js"></script>`;
}

function renderExperiencesPage(data) {
  const today = getTodayValue();
  const sections = data.sections || [];
  return `
<div class="site-shell scholar-page experiences-page" aria-label="Experiences">
  <header class="exp-header">
    <h2 id="page-first-title" class="section-title page-first-title">${data.pageTitle || "Experiences"}</h2>
    <p id="exp-intro" class="exp-intro">${data.pageIntro || ""}</p>
  </header>
  <section id="exp-overview" class="exp-overview" aria-label="Timeline overview">${renderExperienceOverview(sections, today)}</section>
  <div id="scholar-sections" class="scholar-sections exp-sections">${sections
    .map((section, index) => renderExperienceSection(section, index, today))
    .join("")}</div>
  <p id="scholar-page-footnote" class="scholar-footnote page-footnote">${data.pageFootnote || ""}</p>
</div>

<script src="assets/js/experiences.js"></script>`;
}

function renderNotesPage(data) {
  const notes = (data.sections || []).flatMap((section) => section.items || []);
  const published = notes.filter((note) => note.status !== "upcoming");
  const totalPages = published.reduce((sum, note) => sum + (note.pages || 0), 0);
  const allCounted = published.every((note) => note.pages);
  const stats = [
    `${published.length} sets of notes`,
    allCounted ? `${totalPages.toLocaleString("en-US")} pages` : ""
  ]
    .filter(Boolean)
    .join(" · ");
  const languages = ["English", "Bilingual"];
  const countFor = (language) => published.filter((note) => note.language === language).length;
  const filterButton = (value, label, count) =>
    `<button type="button" class="notes-filter-button" data-filter="${value}" aria-pressed="${value === "all"}">${label} <span>${count}</span></button>`;

  return `
<div class="site-shell notes-page" aria-label="Study notes">
  <header class="notes-header">
    <div class="exp-header notes-header-text">
      <h2 id="page-first-title" class="section-title notes-title page-first-title">${data.overview?.title || "Study Notes"}</h2>
      ${(data.overview?.paragraphs || []).map((p) => `<p class="exp-intro">${p}</p>`).join("")}
      <p class="notes-stats">${stats}</p>
    </div>
    <div class="notes-filter" role="group" aria-label="Filter notes by language">
      ${filterButton("all", "All", published.length)}
      ${languages.map((language) => filterButton(language.toLowerCase(), language, countFor(language))).join("")}
    </div>
  </header>

  <div id="notes-sections" class="notes-sections">${(data.sections || []).map(renderNotesSection).join("")}</div>
  ${data.overview?.footnote ? `<p class="scholar-footnote page-footnote notes-footnote">${data.overview.footnote}</p>` : ""}
</div>

<script src="assets/js/notes.js"></script>`;
}

// The Chinese counterpart of the home page's "Beyond Research" rows, from the
// "beyond" block of data/zh/home.json. Descriptions may hold links, so they
// are inserted as HTML, as on the English home page.
function renderZhBeyondItems(beyond) {
  return (beyond?.items || [])
    .map(
      (item) => `
        <li>
          <h3>${escapeHtml(item.title)}</h3>
          <p>${item.description}</p>
        </li>
      `
    )
    .join("");
}

function renderZhBeyond(beyond) {
  if (!beyond?.items?.length) return "";
  return `
  <section id="zh-beyond" class="zh-scholar-block zh-beyond">
    <h2 class="section-title">${escapeHtml(beyond.title)} <span>${escapeHtml(beyond.titleEn || "")}</span></h2>
    <ul id="zh-beyond-items" class="beyond-items">${renderZhBeyondItems(beyond)}</ul>
  </section>
`;
}

function renderZhPage({ homeHero, chineseHome, contact, research, experiences }) {
  const hero = chineseHome.hero || {};
  const about = chineseHome.about || {};
  const paperSections = (research.sections || [])
    .filter((section) => zhPaperSectionTitles.has(section.title))
    .map(
      (section) => `
        <section class="scholar-section">
          <h3 class="zh-subsection-title">${zhPaperSectionTitles.get(section.title)}</h3>
          <div class="scholar-entry-list">
            ${(section.entries || []).map(renderZhPaperEntry).join("")}
          </div>
        </section>
      `
    )
    .join("");
  const collaborativeSection = (research.sections || []).find(
    (section) => section.title === "Research Assistantships"
  );
  const experienceSections = (experiences.sections || [])
    .map(
      (section) => `
        <section class="zh-compact-section">
          <h3 class="zh-subsection-title">${zhExperienceSectionTitles.get(section.title) || escapeHtml(section.title)}</h3>
          <div class="scholar-entry-list">
            ${(section.entries || []).map((entry) => renderZhCompactEntry(toZhCompactExperience(entry))).join("")}
          </div>
        </section>
      `
    )
    .join("");
  const contactLabelMap = new Map([
    ["Email", "邮箱"],
    ["Google Scholar", "谷歌学术"],
    ["LinkedIn", "领英"],
    ["Github", "GitHub"]
  ]);
  return `
<div class="site-shell site-shell--home zh-page" aria-label="梁梓涵中文主页">
  <section class="hero-grid" aria-label="个人介绍">
    <div id="zh-hero-text" class="hero-copy">
      <p class="hero-kicker">${escapeHtml(about.affiliation)}</p>
      <h1 class="hero-title zh-hero-title">${renderTextWithEmoji(hero.greeting)}<span>${renderTextWithEmoji(hero.name)}</span>${renderTextWithEmoji(hero.tagline)}</h1>
      <div class="hero-summary">
        <p class="hero-summary-meta">${escapeHtml(about.name)} · <a href="mailto:${escapeHtml(about.email)}">${escapeHtml(about.email)}</a></p>
        <div class="hero-summary-copy">${(about.paragraphs || []).map((paragraph) => `<p>${paragraph}</p>`).join("")}</div>
      </div>
    </div>
    <div id="zh-hero-image-wrap" class="hero-image-wrap">
      <img src="${escapeHtml(homeHero.profileImage)}" alt="${escapeHtml(hero.profileImageAlt || hero.name)}" class="hero-image" ${getImageSizeAttrs(homeHero.profileImage)} loading="eager" decoding="async" fetchpriority="high" />
    </div>
  </section>

  <section class="zh-scholar-block">
    <h2 class="section-title">论文与成果 <span>Research</span></h2>
    <div id="zh-paper-sections" class="scholar-sections zh-scholar-sections">${paperSections}</div>
    <p id="zh-research-footnote" class="scholar-footnote page-footnote">${research.pageFootnote ? "* 这些作者对本工作做出了同等贡献。" : ""}</p>
  </section>

  <section class="zh-scholar-block">
    <h2 class="section-title">科研助理经历 <span>Research Assistantships</span></h2>
    <div id="zh-collaborative-projects" class="scholar-entry-list">${(collaborativeSection?.entries || [])
      .map(renderZhCompactEntry)
      .join("")}</div>
  </section>
${renderZhBeyond(chineseHome.beyond)}
  <section class="zh-scholar-block">
    <h2 class="section-title">经历 <span>Experiences</span></h2>
    <div id="zh-experience-sections" class="zh-compact-sections">${experienceSections}</div>
  </section>

  <section class="contact zh-contact">
    <div class="contact-grid">
      <h2 id="zh-contact-title" class="section-title">联系 <span>Contact</span></h2>
      <ul id="zh-contact-links" class="contact-links">${(contact.items || [])
        .map(
          (item) => `
          <li>
            <a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">${renderContactIcon(item.icon)}<span>${contactLabelMap.get(item.label) || escapeHtml(item.label)}</span></a>
          </li>
        `
        )
        .join("")}</ul>
    </div>
  </section>
</div>

<script src="assets/js/zh.js"></script>
<script src="assets/js/hero-photo.js"></script>`;
}

await mkdir(outputDir, { recursive: true });

const [hero, about, news, beyond, homeResearch, contact, research, experiences, notes, chineseHome, projects] =
  await Promise.all([
    readJson("data/home/hero.json"),
    readJson("data/home/about.json"),
    readJson("data/home/news.json"),
    readJson("data/home/beyond.json"),
    readJson("data/home/research.json"),
    readJson("data/home/contact.json"),
    readJson("data/research/sections.json"),
    readJson("data/experiences/sections.json"),
    readJson("data/notes/sections.json"),
    readJson("data/zh/home.json"),
    readJson("data/projects/sections.json")
  ]);

await addNotePageCounts(notes);

await Promise.all([
  writeFragment("index", renderHome({ hero, about, news, beyond, research: homeResearch, contact })),
  writeFragment("research", renderResearchPage(research)),
  writeFragment("projects", renderProjectsPage(projects)),
  writeFragment("experiences", renderExperiencesPage(experiences)),
  writeFragment("notes", renderNotesPage(notes)),
  writeFile(
    path.join(outputDir, "note-pages.json"),
    `${JSON.stringify(buildNoteReaderPages(notes), null, 2)}\n`,
    "utf8"
  ),
  writeFragment(
    "zh",
    renderZhPage({ homeHero: hero, chineseHome, contact, research, experiences })
  )
]);

console.log("Generated static HTML from JSON content.");
