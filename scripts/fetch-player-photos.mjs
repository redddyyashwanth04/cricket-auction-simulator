import fs from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const dataPath = path.join(
  root,
  "packages",
  "game-core",
  "src",
  "data",
  "players.json",
);
const outputDir = path.join(root, "apps", "web", "public", "players");
const mapPath = path.join(
  root,
  "apps",
  "web",
  "src",
  "data",
  "player-photos.json",
);

const catalog = JSON.parse(await fs.readFile(dataPath, "utf8"));
const ipl = catalog.leagues.find((league) => league.id === "ipl");
const candidates = ipl.players
  .filter((player) => player.tier === "Icon" || player.tier === "Legend")
  .sort((a, b) => b.value - a.value)
  .slice(0, 48);

await fs.mkdir(outputDir, { recursive: true });
await fs.mkdir(path.dirname(mapPath), { recursive: true });

const photos = {};
const credits = {};

for (const player of candidates) {
  const query = new URLSearchParams({
    action: "query",
    titles: `${player.name}|${player.name} (cricketer)`,
    redirects: "1",
    prop: "pageimages|info",
    inprop: "url",
    piprop: "thumbnail",
    pithumbsize: "480",
    format: "json",
    origin: "*",
  });

  try {
    const response = await fetch(`https://en.wikipedia.org/w/api.php?${query}`, {
      headers: {
        "user-agent": "TheAuctionRoom/0.1 (local development image cache)",
      },
    });
    if (!response.ok) throw new Error(`Wikipedia ${response.status}`);
    const data = await response.json();
    const page = Object.values(data.query?.pages ?? {}).find(
      (entry) => !entry.missing && entry.thumbnail?.source,
    );
    if (!page) continue;
    const imageResponse = await fetch(page.thumbnail.source, {
      headers: {
        "user-agent": "TheAuctionRoom/0.1 (local development image cache)",
      },
    });
    if (!imageResponse.ok) continue;
    const contentType = imageResponse.headers.get("content-type") ?? "image/jpeg";
    const extension = contentType.includes("png")
      ? "png"
      : contentType.includes("webp")
        ? "webp"
        : "jpg";
    const filename = `${player.id}-${player.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")}.${extension}`;
    const bytes = Buffer.from(await imageResponse.arrayBuffer());
    await fs.writeFile(path.join(outputDir, filename), bytes);
    photos[player.id] = `/players/${filename}`;
    credits[player.id] = {
      page: page.fullurl ?? `https://en.wikipedia.org/wiki/${encodeURIComponent(player.name)}`,
      image: page.thumbnail.source,
    };
    console.log(`cached ${player.name}`);
  } catch (error) {
    console.warn(`skipped ${player.name}: ${error.message}`);
  }
}

await fs.writeFile(mapPath, JSON.stringify(photos, null, 2));
await fs.writeFile(
  path.join(outputDir, "CREDITS.json"),
  JSON.stringify(credits, null, 2),
);
console.log(`Saved ${Object.keys(photos).length} player photos.`);
