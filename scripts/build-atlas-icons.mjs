import fs from "node:fs/promises";
import sharp from "sharp";
// Match the canonical logo selected by src/config/brand.ts, not the legacy SVG.
const source = await fs.readFile("public/3ctrix-logo-refined.png");
await fs.mkdir("public/events/app", { recursive: true });
const png = { compressionLevel: 9, palette: true, colours: 128, dither: 0.2 };
for (const size of [192, 512])
  await sharp(source)
    .resize(size, size)
    .png(png)
    .toFile(`public/events/app/atlas-${size}.png`);
const inset = await sharp(source).resize(384, 384).png().toBuffer();
await sharp({
  create: { width: 512, height: 512, channels: 4, background: "#f8f6f0" },
})
  .composite([{ input: inset, left: 64, top: 64 }])
  .png(png)
  .toFile("public/events/app/atlas-maskable-512.png");
await fs.copyFile(
  "public/events/app/atlas-512.png",
  "plugins/3ctrix-atlas/assets/logo.png",
);
console.log("Built Atlas install icons from the existing studio logo.");
