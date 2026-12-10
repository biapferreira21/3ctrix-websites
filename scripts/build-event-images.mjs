import sharp from "sharp";
import fs from "node:fs/promises";
import { createHash } from "node:crypto";
const events = JSON.parse(
  await fs.readFile("public/events/catalogue.json", "utf8"),
);
const folder = "public/events/og";
await fs.mkdir(folder, { recursive: true });
const escape = (s) =>
  String(s || "").replace(
    /[<>&"']/g,
    (c) =>
      ({
        "<": "&lt;",
        ">": "&gt;",
        "&": "&amp;",
        '"': "&quot;",
        "'": "&apos;",
      })[c],
  );
const wrap = (s) => {
  const lines = [];
  let line = "";
  for (const word of s.split(/\s+/)) {
    if (line.length + word.length > 40 && line) {
      lines.push(line);
      line = "";
    }
    line += (line ? " " : "") + word;
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
};
let hashes = {};
try {
  hashes = JSON.parse(
    await fs.readFile("src/content/events/og-hashes.json", "utf8"),
  );
} catch {}
let cursor = 0;
const worker = async () => {
  while (cursor < events.length) {
    const e = events[cursor++],
      file = folder + "/" + e.slug + ".webp";
    const lines = wrap(e.name),
      date = e.start
        ? `${e.start}${e.end !== e.start ? " — " + e.end : ""}`
        : "Dates to be announced";
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="#f7f6f0"/><rect x="0" width="18" height="630" fill="#1e543a"/><circle cx="1110" cy="72" r="120" fill="#d7cdf6"/><text x="70" y="85" font-family="sans-serif" font-size="28" fill="#1e543a">3C Trix / Events</text><text x="70" y="158" font-family="sans-serif" font-size="22" fill="#535d4d">${escape(e.topics.join(" · "))}</text>${lines.map((l, i) => `<text x="70" y="${250 + i * 66}" font-family="sans-serif" font-weight="bold" font-size="54" fill="#123626">${escape(l)}</text>`).join("")}<text x="70" y="510" font-family="sans-serif" font-size="26" fill="#123626">${escape([e.city, e.countryCode ? e.country : ""].filter(Boolean).join(", ") || "Location TBA")}</text><text x="70" y="558" font-family="sans-serif" font-size="24" fill="#535d4d">${escape(date)}</text><text x="980" y="585" font-family="sans-serif" font-size="18" fill="#1e543a">3ctrix.com</text></svg>`;
    const hash = createHash("sha256").update(svg).digest("hex");
    if (hashes[e.slug] === hash) continue;
    await sharp(Buffer.from(svg)).webp({ quality: 78, effort: 4 }).toFile(file);
    hashes[e.slug] = hash;
  }
};
await Promise.all(Array.from({ length: 4 }, worker));
// Re-encode the existing site image; keep its content and aspect ratio.
const original = await fs.readFile("public/og.png");
const metadata = await sharp(original).metadata();
if (original.length >= 300000) {
  const output = await sharp(original)
    .resize({ width: 1200, withoutEnlargement: true })
    .png({ palette: true, colours: 128, dither: 0.5, compressionLevel: 9 })
    .toBuffer();
  if (output.length >= 300000)
    throw Error("Site OG image still exceeds 300 KB");
  await fs.writeFile("public/og.png", output);
  console.log("Site OG image:", output.length, "bytes");
}
await fs.writeFile(
  "src/content/events/og-hashes.json",
  JSON.stringify(hashes) + "\n",
);
console.log("Event OG images:", events.length);
