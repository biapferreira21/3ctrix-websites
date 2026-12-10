import fs from "node:fs/promises";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import path from "node:path";
import {
  calculateEventIndex,
  eligibleIndexMetrics,
} from "../src/lib/event-index.mjs";
const root = process.cwd(),
  file = path.join(root, "public/events/catalogue.json");
const events = JSON.parse(await fs.readFile(file, "utf8"));
const today = new Date().toISOString().slice(0, 10);
// Build-only source data is never read by application routes or copied to assets.
const audienceFile = "src/content/events/social-audience.json";
let audience = {};
try {
  audience = JSON.parse(await fs.readFile(audienceFile, "utf8"));
} catch {}
for (const e of events) {
  if ("followers" in e || e.metrics.some((m) => m.type === "linkedin"))
    audience[e.id] = {
      followers: e.followers ?? null,
      metrics: e.metrics.filter((m) => m.type === "linkedin"),
    };
  const stored = audience[e.id];
  if (stored) {
    e.followers = stored.followers;
    e.metrics = [
      ...e.metrics.filter((m) => m.type !== "linkedin"),
      ...stored.metrics,
    ];
  }
}

let history = {};
try {
  history = JSON.parse(
    await fs.readFile("src/content/events/record-history.json", "utf8"),
  );
} catch {}
const fold = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const slug = (s) =>
  fold(s)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const cities = {
  "New York City": "New York",
  Amesterdão: "Amsterdam",
  Munique: "Munich",
  Lisboa: "Lisbon",
  Londres: "London",
  "Nova Iorque": "New York",
  Hanôver: "Hanover",
  Hannover: "Hanover",
  Marraquexe: "Marrakesh",
  Marrakech: "Marrakesh",
  Copenhaga: "Copenhagen",
  Estocolmo: "Stockholm",
  Genebra: "Geneva",
  Varsóvia: "Warsaw",
  Viena: "Vienna",
  Praga: "Prague",
  Atenas: "Athens",
  Pequim: "Beijing",
  Xangai: "Shanghai",
  Zurique: "Zurich",
  Zürich: "Zurich",
  Hamburgo: "Hamburg",
  Bucareste: "Bucharest",
  Belgrado: "Belgrade",
  Joanesburgo: "Johannesburg",
  "Cidade do Cabo": "Cape Town",
  "Cidade do México": "Mexico City",
  Roma: "Rome",
  "Sao Paulo": "São Paulo",
  Antwerpen: "Antwerp",
  København: "Copenhagen",
  Wien: "Vienna",
  Praha: "Prague",
  Bucureşti: "Bucharest",
  Köln: "Cologne",
  Milano: "Milan",
  München: "Munich",
};
const translations = {
  "Conferência regional / competição": "Regional conference / competition",
  "Hackathon / Competição": "Hackathon / Competition",
  "Escola de verão/inverno": "Summer/Winter school",
  "Formação / Webinar": "Training / Webinar",
  "OK (aberto em browser)": "OK (opened in browser)",
  "Lista fornecida (PDF)": "Event listing",
  "Lista curada (verificada no site)":
    "Curated listing (official website checked)",
  "Por anunciar": "TBA",
  "Por confirmar": "To be confirmed",
};
const translate = (s) => {
  let v = String(s || "");
  for (const [a, b] of Object.entries(translations)) v = v.replaceAll(a, b);
  return v.replaceAll("(edição 2026)", "(2026 edition)");
};
const acronyms = new Set(
  "IEEE ACM GITEX CES AWS AI ML NLP LLM XR VR AR IoT IOT GDG GHI IFIP SIGIR SIGGRAPH SIGKDD GLOBECOM ASIACRYPT EUROCRYPT INDOCRYPT FOSDEM ICLR ICCV CVPR ICML NeurIPS IETF USENIX SCADA NASA API SQL GPU USA UK UAE EMEA APAC IFA RSA SXSW MWC WWDC ISE IBC COMPUTEX ITEXPO HICSS ACSAC APSEC RTSS ACCV WACV VMCAI PEPM POPL CIDR AAMAS AISTATS AAAI".split(
    " ",
  ),
);
const words = new Set(
  "BEYOND NODES PUSH BLOCK INDIA SERBIA TÜRKIYE THE A AN AND OF IN FOR ON AT WITH FROM TO CON CONFERENCE SUMMIT SHOW FEST FESTIVAL DAYS DAY WEEK WORLD GLOBAL EUROPE ASIA AFRICA NORTH SOUTH EAST WEST MIDDLE AMERICA AMERICAS AMERICAN INTERNATIONAL TECH TECHMAS DEVFEST DATA CLOUD SOFTWARE FINANCE FINANCIAL SECURITY CYBER ROBOTICS AUTOMATION INNOVATION ANNUAL FAIR EXPO EXHIBITION HACKATHON FORUM CONGRESS SYMPOSIUM SYMPOSIA MEETING WORKSHOP DUBAI SOWETO BERLIN LONDON PARIS TOKYO RIYADH ABU DHABI NGENIX ICEBREAKER HUMAN HUMANE INCURSION TECHSUPERSHOW WORLDEF COMEUP".split(
    " ",
  ),
);
function nameCase(name, kind) {
  return name
    .replace(/\bUSA\b|\bUsa\b/g, "USA")
    .replace(/\p{Lu}[\p{Lu}\p{N}-]+/gu, (word) => {
      if (acronyms.has(word) || /^\d/.test(word)) return word;
      if (words.has(word)) return word.charAt(0) + word.slice(1).toLowerCase();
      if (kind === "Academic conference" || word.length <= 6) return word;
      return word.charAt(0) + word.slice(1).toLowerCase();
    });
}
const privateFile = path.join(
  root,
  "src/content/events/internal-verification.json",
);
let internals = {};
try {
  internals = JSON.parse(await fs.readFile(privateFile, "utf8"));
} catch {}
const regionByCountry = JSON.parse(
  await fs.readFile("src/content/events/country-regions.json", "utf8"),
);
const middleEast = new Set(
  "AE SA QA BH KW OM IL JO LB PS SY IQ IR YE TR".split(" "),
);
for (const e of events) {
  const before = JSON.stringify(e),
    oldName = e.name,
    oldCity = e.city;
  const privateNotes = {};
  for (const k of ["notes", "originalNotes", "originalDateNote"])
    if (e[k]) privateNotes[k] = e[k];
  if (Object.keys(privateNotes).length)
    internals[e.id] = { ...internals[e.id], ...privateNotes };
  delete e.originalNotes;
  delete e.originalDateNote;
  e.notes = "";
  e.kind = translate(e.kind);
  e.source = translate(e.source);
  e.linkStatus = translate(e.linkStatus);
  e.alsoListed = translate(e.alsoListed);
  for (const p of e.provenance || []) p.source = translate(p.source);
  e.city = (cities[e.city] || e.city).replace(
    /,\s*(CA|NV|NY|TX|FL|WA|MA|IL|CO|GA|AZ|UT|NC|SC|PA|OH)\b.*$/,
    "",
  );
  e.city = translate(e.city);
  e.country = translate(e.country) || "TBA";
  if (e.country === "To be announced") e.country = "TBA";
  if (e.country === "Serbia and Montenegro") {
    e.country = "Serbia";
    e.countryCode = "RS";
  }
  e.name = nameCase(e.name, e.kind)
    .replace("edições regionais", "regional editions")
    .replace(/\s*\/2[6-9]\b/g, "");
  if (e.start)
    e.name = e.name
      .replace(/\b20(?:2\d|3\d)\b/g, (year, index) => {
        const prev = e.name[index - 1],
          next = e.name[index + 4];
        return /[A-Za-z]/.test(prev || "") || /[A-Za-z]/.test(next || "")
          ? year
          : year === e.start.slice(0, 4)
            ? year
            : "";
      })
      .replace(/\s{2,}/g, " ")
      .replace(/\s*\/\s*(?=\s|$)/g, " ")
      .trim();
  // Remove editorial copy; historical attendance remains an explicitly dated metric.
  e.description = translate(e.description)
    .replace(
      /\s*Historical attendance is shown separately from the next edition['’]s dates\./gi,
      "",
    )
    .replace(/\bUsa\b/g, "USA");
  for (const [a, b] of [
    [oldCity, e.city],
    [oldName, e.name],
  ])
    if (a && a !== b) e.description = translate(e.description).replaceAll(a, b);
  e.aliases = [
    ...new Set([
      ...(e.aliases || []),
      ...(oldCity !== e.city ? [oldCity] : []),
      ...(oldName !== e.name ? [oldName] : []),
    ]),
  ].filter(Boolean);
  const statusNotes = {
    confirmed: "Dates confirmed on the official event website.",
    provisional: "Provisional dates. Check with the organiser before booking.",
    unverified: "Dates still need confirmation.",
    tba: "Dates to be announced.",
  };
  if (
    /Confirmada|Extraída|Corrigida|Indicada|Por anunciar|original verification|original listing/i.test(
      e.dateNote,
    )
  )
    e.dateNote = statusNotes[e.dateStatus];
  e.reviewStatus = e.origin === "workbook" ? "reviewed" : "needs-review";
  e.region = middleEast.has(e.countryCode)
    ? "Middle East"
    : {
        EU: "Europe",
        NA: "Americas",
        SA: "Americas",
        AS: "Asia",
        AF: "Africa",
        OC: "Oceania",
      }[regionByCountry[e.countryCode]] || "";
  if (before !== JSON.stringify(e) || !e.updatedAt) e.updatedAt = today;
}
// Reuse a series' measured audience once, on its next dated edition.
const series = new Map();
for (const e of events) {
  delete e.sharedSeriesWith;
  const source =
    e.metrics.find((m) => m.scope === "series" && m.type === "linkedin")
      ?.source || "";
  if (source) {
    const key = source.replace(/\/$/, "").toLowerCase();
    if (!series.has(key)) series.set(key, []);
    series.get(key).push(e);
  }
}
for (const list of series.values())
  if (list.length > 1) {
    list.sort(
      (a, b) =>
        (a.start && (!a.end || a.end >= today) ? 0 : 1) -
          (b.start && (!b.end || b.end >= today) ? 0 : 1) ||
        (a.start || "9999").localeCompare(b.start || "9999"),
    );
    for (const e of list.slice(1)) e.sharedSeriesWith = list[0].id;
  }
const bases = new Map();
for (const e of events) {
  const year = e.start.slice(0, 4);
  let base = slug(e.name);
  if (year && !new RegExp(`(^|-)${year}($|-)`).test(base)) base += "-" + year;
  if (!bases.has(base)) bases.set(base, []);
  bases.get(base).push(e);
}
const used = new Set();
for (const [base, list] of bases)
  for (const e of list) {
    let value = base;
    if (list.length > 1)
      value += "-" + (slug(e.city) || e.countryCode.toLowerCase() || "global");
    if (used.has(value)) value += "-" + slug(e.id);
    e.slug = history[e.id]?.slug || e.slug || value;
    used.add(e.slug);
  }
for (const e of events) {
  e.reachIndex = {
    ...calculateEventIndex(
      eligibleIndexMetrics(e.metrics, !!e.sharedSeriesWith),
    ),
    version: 2,
  };
  delete e.followers;
  e.metrics = e.metrics.filter((m) => m.type !== "linkedin");
}
await fs.writeFile(audienceFile, JSON.stringify(audience) + "\n");
// Restoring private inputs and reassigning series keys must not change public
// property order or modification dates on an otherwise unchanged rebuild.
for (let i = 0; i < events.length; i++)
  events[i] = Object.fromEntries(
    Object.entries(events[i]).sort(([a], [b]) => a.localeCompare(b)),
  );
for (const e of events) {
  const { updatedAt, ...content } = e;
  const hash = crypto
    .createHash("sha256")
    .update(JSON.stringify(content))
    .digest("hex");
  e.updatedAt = history[e.id]?.hash === hash ? history[e.id].updatedAt : today;
  history[e.id] = { hash, updatedAt: e.updatedAt, slug: e.slug };
}
await fs.writeFile(
  "src/content/events/record-history.json",
  JSON.stringify(history) + "\n",
);
await fs.writeFile(privateFile, JSON.stringify(internals, null, 2) + "\n");
await fs.writeFile(file, JSON.stringify(events) + "\n");
const metaPath = path.join(root, "src/content/events/catalogue-meta.json"),
  meta = JSON.parse(await fs.readFile(metaPath, "utf8"));
meta.updatedAt = events
  .map((e) => e.updatedAt)
  .sort()
  .at(-1);
meta.sha256 = crypto
  .createHash("sha256")
  .update(await fs.readFile(file))
  .digest("hex");
await fs.writeFile(metaPath, JSON.stringify(meta, null, 2) + "\n");
const routes = {};
for (const [route, source] of Object.entries({
  "/": "src/app/page.tsx",
  "/research": "src/app/research/page.tsx",
  "/automations": "src/app/automations/page.tsx",
  "/about": "src/app/about/page.tsx",
  "/cv": "src/app/cv/page.tsx",
  "/politica-de-privacidade": "src/app/politica-de-privacidade/page.tsx",
  "/termos-e-condicoes": "src/app/termos-e-condicoes/page.tsx",
}))
  try {
    routes[route] = execFileSync(
      "git",
      ["log", "-1", "--format=%cI", "--", source],
      { encoding: "utf8" },
    )
      .trim()
      .slice(0, 10);
  } catch {}
const changedPrivacy = execFileSync(
  "git",
  ["status", "--porcelain", "--", "src/app/politica-de-privacidade/page.tsx"],
  { encoding: "utf8" },
).trim();
if (changedPrivacy)
  routes["/politica-de-privacidade"] = (
    await fs.stat("src/app/politica-de-privacidade/page.tsx")
  ).mtime
    .toISOString()
    .slice(0, 10);
await fs.writeFile(
  path.join(root, "src/content/events/route-lastmod.json"),
  JSON.stringify(routes, null, 2) + "\n",
);
console.log(
  `Prepared ${events.length} public records; operational notes retained outside the public catalogue.`,
);
