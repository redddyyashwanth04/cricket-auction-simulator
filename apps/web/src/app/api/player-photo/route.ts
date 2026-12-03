import type { NextRequest } from "next/server";

const photoCache = new Map<string, string>();

type WikipediaPage = {
  title?: string;
  missing?: boolean;
  index?: number;
  thumbnail?: { source?: string };
  extract?: string;
};

type WikipediaResponse = {
  query?: {
    pages?: Record<string, WikipediaPage>;
  };
};

function normalizedName(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\([^)]*\)/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function titleMatchesPlayer(pageTitle: string, playerName: string) {
  const title = normalizedName(pageTitle);
  const player = normalizedName(playerName);
  if (!title || !player) return false;
  if (title === player) return true;
  const titleWords = title.split(" ");
  const playerWords = player.split(" ");
  if (!titleWords.includes(playerWords.at(-1) ?? "")) return false;
  if (titleWords.includes(playerWords[0])) return true;
  if ((playerWords[0]?.length ?? 0) <= 2) {
    const initials = titleWords
      .slice(0, -1)
      .map((word) => word[0])
      .join("");
    return initials.startsWith(playerWords[0]);
  }
  return false;
}

function isCricketPage(title: string, extract: string) {
  return /\b(cricket|cricketer|batsman|batter|bowler|wicket-?keeper|all-rounder|t20|odi|test match)\b/i.test(
    `${title} ${extract}`,
  );
}

async function lookupPhoto(name: string): Promise<string | null> {
  const query = new URLSearchParams({
    action: "query",
    titles: `${name}|${name} (cricketer)`,
    redirects: "1",
    prop: "pageimages|extracts",
    exintro: "1",
    explaintext: "1",
    exsentences: "2",
    piprop: "thumbnail",
    pithumbsize: "480",
    format: "json",
    origin: "*",
  });

  const data = await fetchWikipediaJson(
    `https://en.wikipedia.org/w/api.php?${query}`,
  );
  const pages = Object.values(data.query?.pages ?? {});
  const page = pages.find(
    (item) =>
      !item.missing &&
      item.thumbnail?.source &&
      isCricketPage(item.title ?? "", item.extract ?? "") &&
      titleMatchesPlayer(item.title ?? "", name),
  );
  if (page?.thumbnail?.source) return page.thumbnail.source;

  const searchQuery = new URLSearchParams({
    action: "query",
    generator: "search",
    gsrsearch: `${name} cricketer`,
    gsrlimit: "5",
    prop: "pageimages|extracts",
    exintro: "1",
    explaintext: "1",
    exsentences: "2",
    piprop: "thumbnail",
    pithumbsize: "480",
    format: "json",
    origin: "*",
  });
  const searchData = await fetchWikipediaJson(
    `https://en.wikipedia.org/w/api.php?${searchQuery}`,
  );
  const searchPages = Object.values(searchData.query?.pages ?? {}).sort(
    (a, b) => (a.index ?? 99) - (b.index ?? 99),
  );
  const matched = searchPages.find(
    (item) =>
      item.thumbnail?.source &&
      titleMatchesPlayer(item.title ?? "", name) &&
      isCricketPage(item.title ?? "", item.extract ?? ""),
  );
  return matched?.thumbnail?.source ?? null;
}

async function fetchWikipediaJson(url: string): Promise<WikipediaResponse> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await fetch(url, {
      headers: {
        "user-agent": "TheAuctionRoom/1.0 (player portrait resolver)",
      },
      next: { revalidate: 86_400 },
    });
    if (response.ok) return (await response.json()) as WikipediaResponse;
    if (response.status !== 429 && response.status < 500) return {};
    await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)));
  }
  throw new Error("Wikipedia portrait service is temporarily unavailable");
}

export async function GET(request: NextRequest) {
  const name = request.nextUrl.searchParams.get("name")?.trim() ?? "";
  if (!name || name.length > 90) {
    return new Response("Invalid player name", { status: 400 });
  }

  let imageUrl = photoCache.get(name) ?? null;
  if (!imageUrl) {
    try {
      imageUrl = await lookupPhoto(name);
      if (imageUrl) photoCache.set(name, imageUrl);
    } catch {
      return new Response("Portrait service temporarily unavailable", {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      });
    }
  }

  if (!imageUrl) {
    return new Response("Portrait not found", {
      status: 404,
      headers: {
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      },
    });
  }

  return new Response(null, {
    status: 307,
    headers: {
      Location: imageUrl,
      "Cache-Control": "public, s-maxage=604800, stale-while-revalidate=2592000",
    },
  });
}
