import catalog from "./data/players.json" with { type: "json" };

export type LeagueId =
  | "ipl"
  | "bbl"
  | "sa20"
  | "hun"
  | "cpl"
  | "il20"
  | "mlc"
  | "lpl"
  | "bpl";

export type PlayerRole =
  | "Batter"
  | "Bowler"
  | "All-rounder"
  | "WK-Batter";

export type PlayerTier = "Icon" | "Legend" | "Platinum" | "Gold" | "Silver";

export type Franchise = {
  id: string;
  n: string;
  s: string;
  bg: string;
  tc: string;
};

export type LeagueRules = {
  minSquad: number;
  maxSquad: number;
  maxForeign: number;
  minUncapped: number;
};

export type Player = {
  id: string;
  name: string;
  role: PlayerRole;
  c: string;
  team: string | null;
  tier: PlayerTier;
  bp: number;
  value: number;
  capped: boolean;
  stats: string;
  statsList: string[];
  photo: string | null;
  isCustom?: boolean;
};

export type League = {
  id: LeagueId;
  name: string;
  full: string;
  flag: string;
  franchises: Franchise[];
  homeFlags: string[];
  rules: LeagueRules;
  players: Player[];
};

export type AuctionStyle = "duel" | "open";
export type AuctionStatus = "lobby" | "live" | "completed" | "cancelled";

export type TeamSettings = {
  name: string;
  franchiseId: string;
  accent: string;
  secondary: string;
};

export type RoomSettings = {
  leagueId: LeagueId;
  purse: number;
  timerSeconds: number;
  teamCount: number;
  auctionStyle: AuctionStyle;
  maxMembers: number;
  botFill: boolean;
};

export type SquadPlayer = Player & {
  boughtFor: number;
  source: "auction" | "retention";
};

export type Team = {
  id: string;
  name: string;
  franchiseId: string;
  shortName: string;
  accent: string;
  secondary: string;
  purse: number;
  spent: number;
  minimumPurseReserve: number;
  maximumBid: number;
  isBot: boolean;
  botPersonality: "aggressive" | "balanced" | "frugal";
  members: string[];
  memberNames: Record<string, string>;
  squad: SquadPlayer[];
};

export type PublicPlayer = Omit<Player, "photo"> & {
  photo: string | null;
};

export type AuctionEvent = {
  id: string;
  type:
    | "room-created"
    | "member-joined"
    | "team-renamed"
    | "auction-started"
    | "bid"
    | "player-sold"
    | "player-unsold"
    | "player-nominated"
    | "admin-action"
    | "room-cancelled"
    | "auction-finished";
  message: string;
  createdAt: number;
  tone?: "neutral" | "success" | "warning" | "danger" | "gold";
};

export type SoldCelebration = {
  playerId: string;
  playerName: string;
  photo: string | null;
  teamId: string;
  teamName: string;
  franchiseName: string;
  accent: string;
  secondary: string;
  price: number;
  soldAt: number;
};

export type CurrentPool = {
  name: string;
  total: number;
  players: PublicPlayer[];
};

export type TeamResult = {
  teamId: string;
  teamName: string;
  franchiseName: string;
  accent: string;
  score: number;
  squadSize: number;
  spent: number;
  jointWinner: boolean;
  eligible: boolean;
  ineligibilityReasons: string[];
  players: Array<{
    id: string;
    name: string;
    role: PlayerRole;
    boughtFor: number;
    points: number;
  }>;
};

export type PublicRoom = {
  id: string;
  code: string;
  status: AuctionStatus;
  settings: RoomSettings;
  createdAt: number;
  startedAt: number | null;
  completedAt: number | null;
  cancelledAt: number | null;
  currentPlayer: PublicPlayer | null;
  currentBid: number;
  leaderTeamId: string | null;
  activeTeamIds: string[];
  droppedTeamIds: string[];
  lastBidClientId: string | null;
  lastBidderName: string | null;
  endsAt: number | null;
  paused: boolean;
  inUnsoldRound: boolean;
  queueRemaining: number;
  soldCount: number;
  unsoldCount: number;
  teams: Team[];
  currentPool: CurrentPool | null;
  soldCelebration: SoldCelebration | null;
  lastEvent: AuctionEvent | null;
  events: AuctionEvent[];
  result: TeamResult[] | null;
};

export type ViewerState = {
  clientId: string;
  isAdmin: boolean;
  teamId: string | null;
};

export type ServerRoom = PublicRoom & {
  adminClientId: string;
  queue: string[];
  unsoldPlayerIds: string[];
  secretScores: Record<string, number>;
  scoringSeed: string;
  eventLog: AuctionEvent[];
  bidHistory: Array<{
    teamId: string;
    price: number;
    createdAt: number;
  }>;
  nextActionAt: number | null;
  timer: ReturnType<typeof setTimeout> | null;
  narrativeTimer: ReturnType<typeof setTimeout> | null;
  botTimers: Array<ReturnType<typeof setTimeout>>;
  idlePaused: boolean;
};

export const auctionCatalog = catalog as {
  generatedAt: string;
  source: string;
  leagues: League[];
};

export const leagues = auctionCatalog.leagues;

export function getLeague(id: LeagueId): League {
  return leagues.find((league) => league.id === id) ?? leagues[0];
}

export function getPlayer(leagueId: LeagueId, playerId: string): Player {
  const player = getLeague(leagueId).players.find((item) => item.id === playerId);
  if (!player) throw new Error(`Unknown player ${playerId}`);
  return player;
}

export function nextBidIncrement(price: number): number {
  if (price < 1) return 0.1;
  if (price < 15) return 0.25;
  return 0.5;
}

export function nextBid(room: Pick<PublicRoom, "currentBid" | "leaderTeamId">): number {
  if (!room.leaderTeamId) return roundCurrency(room.currentBid);
  return roundCurrency(room.currentBid + nextBidIncrement(room.currentBid));
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function roleGroup(role: PlayerRole): "Batsman" | "Bowlers" | "All Rounders" {
  if (role === "Bowler") return "Bowlers";
  if (role === "All-rounder") return "All Rounders";
  return "Batsman";
}

export const auctionPoolOrder = [
  "Icon Pool",
  "Batsman - 1",
  "All Rounders - 1",
  "Bowlers - 1",
  "Batsman - 2",
  "All Rounders - 2",
  "Bowlers - 2",
  "Uncapped Batsman - 1",
  "Uncapped Allrounders - 1",
  "Uncapped Bowlers - 1",
] as const;

const poolCategoryCache = new Map<LeagueId, Map<string, string>>();

function assignPoolCategories(leagueId: LeagueId): Map<string, string> {
  const cached = poolCategoryCache.get(leagueId);
  if (cached) return cached;

  const league = getLeague(leagueId);
  const categories = new Map<string, string>();
  const capped: Record<
    "Batsman" | "All Rounders" | "Bowlers",
    Array<{ id: string; value: number }>
  > = {
    Batsman: [],
    "All Rounders": [],
    Bowlers: [],
  };

  for (const player of league.players) {
    if (player.tier === "Icon") {
      categories.set(player.id, "Icon Pool");
      continue;
    }
    const foreign = !league.homeFlags.includes(player.c);
    if (!foreign && !player.capped) {
      const group = roleGroup(player.role);
      categories.set(
        player.id,
        group === "Batsman"
          ? "Uncapped Batsman - 1"
          : group === "All Rounders"
            ? "Uncapped Allrounders - 1"
            : "Uncapped Bowlers - 1",
      );
      continue;
    }
    capped[roleGroup(player.role)].push({
      id: player.id,
      value: player.value,
    });
  }

  for (const group of ["Batsman", "All Rounders", "Bowlers"] as const) {
    const players = capped[group].sort((a, b) => b.value - a.value);
    const split = Math.ceil(players.length / 2);
    players.forEach((player, index) => {
      categories.set(player.id, `${group} - ${index < split ? 1 : 2}`);
    });
  }

  poolCategoryCache.set(leagueId, categories);
  return categories;
}

export function poolCategory(leagueId: LeagueId, player: Player): string {
  return assignPoolCategories(leagueId).get(player.id) ?? "Batsman - 2";
}

export function buildAuctionQueue(
  leagueId: LeagueId,
  random: () => number = Math.random,
): string[] {
  const seen = new Set<string>();
  const grouped = new Map<string, Player[]>();
  for (const category of auctionPoolOrder) grouped.set(category, []);

  for (const player of getLeague(leagueId).players) {
    const key = player.name.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    grouped.get(poolCategory(leagueId, player))?.push(player);
  }

  const queue: string[] = [];
  for (const category of auctionPoolOrder) {
    const players = grouped.get(category) ?? [];
    for (let index = players.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(random() * (index + 1));
      [players[index], players[swapIndex]] = [
        players[swapIndex],
        players[index],
      ];
    }
    queue.push(...players.map((player) => player.id));
  }
  return queue;
}

function numericStat(player: Player, key: string, fallback: number): number {
  const entry = player.statsList.find((stat) =>
    stat.toLowerCase().startsWith(key.toLowerCase()),
  );
  if (!entry) return fallback;
  const value = Number.parseFloat(entry.split(":")[1] ?? "");
  return Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, value));
}

export function cricketDomainRating(player: Player): number {
  const runs = numericStat(player, "Runs", 300);
  const average = numericStat(player, "Avg", 24);
  const strikeRate = numericStat(player, "SR", 125);
  const wickets = numericStat(player, "Wkts", 15);
  const economy = numericStat(player, "Econ", 8.5);

  const batting =
    clamp(runs / 45, 0, 34) +
    clamp((strikeRate - 90) * 0.55, 0, 28) +
    clamp((average - 15) * 1.2, 0, 26);
  const bowling =
    clamp(wickets * 0.7, 0, 42) +
    clamp((9.5 - economy) * 13, 0, 38) +
    clamp(wickets / 4, 0, 12);
  const tierBonus: Record<PlayerTier, number> = {
    Icon: 9,
    Legend: 7,
    Platinum: 5,
    Gold: 3,
    Silver: 0,
  };

  let specialist = batting;
  if (player.role === "Bowler") specialist = bowling;
  if (player.role === "All-rounder") specialist = batting * 0.48 + bowling * 0.52;
  if (player.role === "WK-Batter") specialist = batting * 0.9 + 6;

  return Math.round(
    clamp(specialist + tierBonus[player.tier] + (player.capped ? 3 : 0), 5, 100),
  );
}

function seedHash(input: string): number {
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function seededUnit(seed: string): number {
  let value = seedHash(seed);
  value += 0x6d2b79f5;
  value = Math.imul(value ^ (value >>> 15), value | 1);
  value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
  return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
}

export function generateSecretScores(
  leagueId: LeagueId,
  scoringSeed: string,
): Record<string, number> {
  return Object.fromEntries(
    getLeague(leagueId).players.map((player) => {
      const domain = cricketDomainRating(player);
      const random = Math.round(
        seededUnit(`${scoringSeed}:${player.id}`) * 100,
      );
      return [
        player.id,
        Math.round(clamp(domain * 0.65 + random * 0.35, 1, 100)),
      ];
    }),
  );
}

export function teamScore(
  team: Team,
  secretScores: Record<string, number>,
): number {
  return team.squad.reduce(
    (total, player) => total + (secretScores[player.id] ?? 0),
    0,
  );
}

export const roleLabels: Record<PlayerRole, string> = {
  Batter: "Batter",
  Bowler: "Bowler",
  "All-rounder": "All-rounder",
  "WK-Batter": "Wicketkeeper",
};

export const roleShortLabels: Record<PlayerRole, string> = {
  Batter: "BAT",
  Bowler: "BOWL",
  "All-rounder": "AR",
  "WK-Batter": "WK",
};
