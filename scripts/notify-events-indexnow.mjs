import fs from "node:fs/promises";
const key =
  process.env.INDEXNOW_KEY?.trim() ||
  (await fs.readFile(".indexnow-key", "utf8")).trim();
if (!/^[a-f0-9]{32,64}$/.test(key)) throw Error("Invalid IndexNow key");
const keyLocation = `https://3ctrix.com/indexnow-${key}.txt`;
const sitemap = await fetch("https://3ctrix.com/sitemap.xml", {
  cache: "no-store",
});
if (!sitemap.ok) throw Error("Published sitemap unavailable");
const xml = await sitemap.text();
const urlList = [
  ...new Set(
    [...xml.matchAll(/<loc>(.*?)<\/loc>/g)]
      .map((m) => m[1].replaceAll("&amp;", "&"))
      .filter((u) => new URL(u).origin === "https://3ctrix.com"),
  ),
];
if (!urlList.length || urlList.length > 10000)
  throw Error("Check sitemap URL count");
if (!process.argv.includes("--submit")) {
  console.log(JSON.stringify({ mode: "dry-run", urls: urlList.length }));
  process.exit(0);
}
const verification = await fetch(keyLocation);
if (!verification.ok || (await verification.text()).trim() !== key)
  throw Error("Publish the verification asset before notifying search engines");
const r = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: "3ctrix.com", key, keyLocation, urlList }),
  signal: AbortSignal.timeout(30000),
});
console.log(
  JSON.stringify({
    status: r.status,
    urls: urlList.length,
    accepted: r.status === 200 || r.status === 202,
  }),
);
if (![200, 202].includes(r.status)) process.exitCode = 1;
