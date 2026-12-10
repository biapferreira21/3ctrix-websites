import fs from "node:fs/promises";
import path from "node:path";
const args = process.argv.slice(2),
  outputFlag = args.indexOf("--output");
const out = path.resolve(
  outputFlag >= 0 ? args[outputFlag + 1] : "/tmp/3ctrix-newsletter-drafts",
);
const drafts = JSON.parse(
  await fs.readFile("content/newsletters/drafts.json", "utf8"),
);
const catalogue = JSON.parse(
  await fs.readFile("public/events/catalogue.json", "utf8"),
);
const byId = new Map(catalogue.map((e) => [e.id, e]));
const today = new Date().toISOString().slice(0, 10),
  origin = "https://3ctrix.com";
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const fmt = (s) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(s + "T12:00:00Z"));
const shell = (title, body) =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head><body style="background:#f7f6f0;color:#173b2b;font:16px/1.7 Arial,sans-serif;margin:0;padding:24px"><main style="max-width:620px;margin:auto">${body}</main></body></html>`;
await fs.mkdir(out, { recursive: true });
for (const d of drafts) {
  if (d.validUntil && d.validUntil < today)
    throw Error(`Refresh expired draft ${d.id} before preparing it.`);
  const events = d.eventIds.map((id) => {
    const e = byId.get(id);
    if (
      !e ||
      e.reviewStatus !== "reviewed" ||
      e.dateStatus !== "confirmed" ||
      !e.start ||
      (e.end || e.start) < today
    )
      throw Error(`Review the event facts for ${id} in ${d.id}.`);
    return e;
  });
  const cards = events
    .map(
      (e) =>
        `<section style="border-top:1px solid #d6dacd;padding:18px 0"><h2 style="font-size:21px;margin:0">${esc(e.name)}</h2><p>${esc(fmt(e.start) + (e.end && e.end !== e.start ? " – " + fmt(e.end) : ""))}<br>${esc([e.city, e.country].filter(Boolean).join(", "))}</p><a style="color:#215841" href="${origin}/events/${esc(e.slug)}">Explore this event →</a></section>`,
    )
    .join("");
  const body = `<p style="font-size:13px;color:#535d4d">DRAFT PREVIEW · Not sent · Facts snapshot ${today}</p><header style="border-bottom:1px solid #d6dacd;padding-bottom:18px"><b>3C Trix / Events</b></header><span style="display:none">${esc(d.preheader)}</span><h1 style="font-size:32px;line-height:1.2">${esc(d.heading)}</h1><p>${esc(d.intro)}</p>${cards}${d.paragraphs.map((p) => `<p>${esc(p)}</p>`).join("")}<p><a style="display:inline-block;background:#215841;color:#fff;padding:12px 18px;border-radius:6px;text-decoration:none" href="${origin}${esc(d.ctaPath)}">${esc(d.cta)}</a></p><p>${esc(d.closing)}</p><p>Beatriz<br>3C Trix</p><footer style="border-top:1px solid #d6dacd;padding-top:18px;font-size:13px;color:#535d4d">You are receiving this because you confirmed your 3C Trix events newsletter subscription.<br><a style="color:inherit" href="{{unsubscribe_url}}">Unsubscribe</a> · <a style="color:inherit" href="${origin}/politica-de-privacidade">Privacy policy</a></footer>`;
  const text = [
    d.subject,
    d.heading,
    d.intro,
    ...events.map(
      (e) =>
        `${e.name}\n${fmt(e.start)}${e.end && e.end !== e.start ? " – " + fmt(e.end) : ""}\n${e.city}, ${e.country}\n${origin}/events/${e.slug}`,
    ),
    ...d.paragraphs,
    `${d.cta}: ${origin}${d.ctaPath}`,
    d.closing,
    "Beatriz\n3C Trix",
    "You confirmed your 3C Trix events newsletter subscription.\nUnsubscribe: {{unsubscribe_url}}",
  ].join("\n\n");
  await fs.writeFile(path.join(out, d.id + ".html"), shell(d.subject, body));
  await fs.writeFile(path.join(out, d.id + ".txt"), text + "\n");
}
await fs.writeFile(
  path.join(out, "index.html"),
  shell(
    "3C Trix newsletter drafts",
    `<h1>Three newsletter drafts</h1><p>English HTML and plain-text previews. No emails have been sent. Refresh official event facts before sending; replace the unsubscribe placeholder with each confirmed subscriber's individual link.</p>${drafts.map((d) => `<section><h2><a href="${esc(d.id)}.html">${esc(d.subject)}</a></h2><p>${esc(d.suggestedUse)}</p><a href="${esc(d.id)}.txt">Plain text</a></section>`).join("")}`,
  ),
);
console.log(
  `Prepared ${drafts.length} draft previews in ${out}. No recipients read; no emails sent.`,
);
