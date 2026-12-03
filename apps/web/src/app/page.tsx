import { leagues } from "@auction/game-core";
import { AuctionExperience } from "@/components/auction-experience";
import type { LeagueSummary } from "@/lib/types";

export default function Home() {
  const leagueSummaries: LeagueSummary[] = leagues.map((league) => ({
    id: league.id,
    name: league.name,
    full: league.full,
    flag: league.flag,
    homeFlags: league.homeFlags,
    rules: league.rules,
    franchises: league.franchises,
    playerCount: league.players.length,
  }));

  return <AuctionExperience leagues={leagueSummaries} />;
}
