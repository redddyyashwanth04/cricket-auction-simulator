import {
  auctionPoolOrder,
  getLeague,
  poolCategory,
  type LeagueId,
} from "@auction/game-core";
import type { NextRequest } from "next/server";

const leagueIds = new Set([
  "ipl",
  "bbl",
  "sa20",
  "hun",
  "cpl",
  "il20",
  "mlc",
  "lpl",
  "bpl",
]);

export async function GET(request: NextRequest) {
  const leagueId = request.nextUrl.searchParams.get("league") as LeagueId;
  if (!leagueIds.has(leagueId)) {
    return Response.json({ error: "Unknown league" }, { status: 400 });
  }

  const league = getLeague(leagueId);
  const pools = auctionPoolOrder.map((name) => ({
    name,
    players: league.players
      .filter((player) => poolCategory(leagueId, player) === name)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((player) => ({
        id: player.id,
        name: player.name,
        role: player.role,
        country: player.c,
        capped: player.capped,
        tier: player.tier,
        basePrice: player.bp,
        estimatedValue: player.value,
        stats: player.statsList,
      })),
  }));

  return Response.json(
    { league: league.id, pools },
    {
      headers: {
        "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800",
      },
    },
  );
}
