import { mkdir, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const out = new URL("../public/images/criteriacards/", import.meta.url);
const scriptTime = (await stat(new URL(import.meta.url))).mtimeMs;
await mkdir(out, { recursive: true });

async function prepareCard(index) {
  const id = String(index).padStart(2, "0");
  const source = new URL(`../src/assets/criteriacards/TM_GameCards_CNS-${id}.png`, import.meta.url);
  const changed = Math.max(scriptTime, (await stat(source)).mtimeMs);
  for (const [size, width, quality] of [["small", 600, 88], ["full", 1042, 94]]) {
    const output = new URL(`${id}-${size}.webp`, out);
    const existing = await stat(output).catch(() => null);
    if (existing?.size && existing.mtimeMs >= changed) continue;
    await sharp(fileURLToPath(source))
      .resize({ width, withoutEnlargement: true })
      .webp({ quality, smartSubsample: true })
      .toFile(fileURLToPath(output));
  }
}

// Limit simultaneous decodes on small CI runners.
for (let i = 1; i <= 48; i += 4) {
  await Promise.all([i, i + 1, i + 2, i + 3].map(prepareCard));
}
