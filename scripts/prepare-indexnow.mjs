import fs from "node:fs/promises";
let key = process.env.INDEXNOW_KEY?.trim();
if (!key) {
  try {
    key = (await fs.readFile(".indexnow-key", "utf8")).trim();
  } catch {}
}
if (key) {
  if (!/^[a-f0-9]{32,64}$/.test(key))
    throw Error("Invalid IndexNow verification key");
  await fs.mkdir("public", { recursive: true });
  await fs.writeFile(`public/indexnow-${key}.txt`, key);
  console.log("IndexNow verification asset prepared.");
}
