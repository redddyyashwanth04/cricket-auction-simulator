import { randomInt, randomUUID } from "node:crypto";
import {
  buildAuctionQueue,
  generateSecretScores,
  getLeague,
  nextBid,
  poolCategory,
  roundCurrency,
  teamScore,
  type AuctionEvent,
  type AuctionStyle,
  type CurrentPool,
  type LeagueId,
  type Player,
  type PublicRoom,
  type RoomSettings,
  type ServerRoom,
  type SquadPlayer,
  type Team,
  type TeamResult,
  type ViewerState,
} from "@auction/game-core";

export type CreateRoomInput = {
  clientId: string;
  name: string;
  teamName?: string;
  franchiseId?: string;
  settings: RoomSettings;
};

export type EngineListener = (room: ServerRoom) => void;
export type StoredRoom = Omit<
  ServerRoom,
  "timer" | "narrativeTimer" | "botTimers"
>;

const teamCharacters = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];
const botNames = [
  "Skipper AI",
  "Bid Lab",
  "Boundary Bot",
  "Powerplay AI",
  "The Analyst",
  "Death Overs",
  "Strategy Desk",
  "Cover Drive AI",
  "Deep Midwicket",
  "Final Over",
];

function randomCode(): string {
  return `GA${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
}

function makeEvent(
  type: AuctionEvent["type"],
  message: string,
  tone: AuctionEvent["tone"] = "neutral",
): AuctionEvent {
  return {
    id: randomUUID(),
    type,
    message,
    tone,
    createdAt: Date.now(),
  };
}

function serializeRoom(room: ServerRoom): PublicRoom {
  return {
    id: room.id,
    code: room.code,
    status: room.status,
    settings: room.settings,
    createdAt: room.createdAt,
    startedAt: room.startedAt,
    completedAt: room.completedAt,
    cancelledAt: room.cancelledAt,
    currentPlayer: room.currentPlayer,
    currentBid: room.currentBid,
    leaderTeamId: room.leaderTeamId,
    activeTeamIds: room.activeTeamIds,
    droppedTeamIds: room.droppedTeamIds,
    lastBidClientId: room.lastBidClientId,
    lastBidderName: room.lastBidderName,
    endsAt: room.endsAt,
    paused: room.paused,
    inUnsoldRound: room.inUnsoldRound,
    queueRemaining: room.queue.length,
    soldCount: room.soldCount,
    unsoldCount: room.unsoldCount,
    teams: room.teams,
    currentPool: activePool(room),
    soldCelebration: room.soldCelebration,
    lastEvent: room.lastEvent,
    events: room.eventLog.slice(-30),
    result: room.result,
  };
}

function findTeam(room: ServerRoom, clientId: string): Team | null {
  return room.teams.find((team) => team.members.includes(clientId)) ?? null;
}

function publicPlayer(leagueId: LeagueId, playerId: string) {
  const player = getLeague(leagueId).players.find((item) => item.id === playerId);
  return player ?? null;
}

function activePool(room: ServerRoom): CurrentPool | null {
  if (!room.currentPlayer) return null;
  const league = getLeague(room.settings.leagueId);
  const current = league.players.find(
    (player) => player.id === room.currentPlayer?.id,
  );
  if (!current) return null;

  const category = room.inUnsoldRound
    ? "Unsold Pool"
    : poolCategory(room.settings.leagueId, current);
  const remainingIds = new Set<string>([current.id]);
  for (const playerId of room.queue) {
    const player = league.players.find((item) => item.id === playerId);
    if (
      player &&
      (room.inUnsoldRound ||
        poolCategory(room.settings.leagueId, player) === category)
    ) {
      remainingIds.add(player.id);
    }
  }

  const players = league.players
    .filter((player) => remainingIds.has(player.id))
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    name: category,
    total: players.length,
    players,
  };
}

function isForeign(leagueId: LeagueId, player: Player): boolean {
  return !getLeague(leagueId).homeFlags.includes(player.c);
}

function minimumSquadReserve(room: ServerRoom, squadSize: number): number {
  const rules = getLeague(room.settings.leagueId).rules;
  const remainingSlots = Math.max(0, rules.minSquad - squadSize);
  const minimumBase = Math.min(
    ...getLeague(room.settings.leagueId).players.map((player) => player.bp),
  );
  return roundCurrency(remainingSlots * minimumBase);
}

function refreshTeamBudgetLimits(room: ServerRoom) {
  for (const team of room.teams) {
    team.minimumPurseReserve = minimumSquadReserve(room, team.squad.length);
    team.maximumBid = roundCurrency(
      Math.max(0, team.purse - team.minimumPurseReserve),
    );
  }
}

export class AuctionEngine {
  private rooms = new Map<string, ServerRoom>();
  private roomByCode = new Map<string, string>();
  private listeners = new Set<EngineListener>();

  subscribe(listener: EngineListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(room: ServerRoom) {
    for (const listener of this.listeners) listener(room);
  }

  getRoomByCode(code: string): ServerRoom | null {
    const id = this.roomByCode.get(code.toUpperCase());
    return id ? this.rooms.get(id) ?? null : null;
  }

  snapshot(room: ServerRoom): PublicRoom {
    return serializeRoom(room);
  }

  viewer(room: ServerRoom, clientId: string): ViewerState {
    return {
      clientId,
      isAdmin: room.adminClientId === clientId,
      teamId: findTeam(room, clientId)?.id ?? null,
    };
  }

  createRoom(input: CreateRoomInput): {
    room: PublicRoom;
    viewer: ViewerState;
  } {
    const league = getLeague(input.settings.leagueId);
    const settings: RoomSettings = {
      leagueId: league.id,
      purse: Math.max(20, Math.min(5000, Number(input.settings.purse) || 120)),
      timerSeconds: Math.max(
        5,
        Math.min(60, Number(input.settings.timerSeconds) || 15),
      ),
      teamCount: Math.max(
        2,
        Math.min(Number(input.settings.teamCount) || 2, league.franchises.length),
      ),
      auctionStyle:
        input.settings.auctionStyle === "open" ? "open" : "duel",
      maxMembers: Math.max(
        1,
        Math.min(3, Number(input.settings.maxMembers) || 1),
      ),
      botFill: Boolean(input.settings.botFill),
    };
    const teamCount = Math.max(
      2,
      Math.min(settings.teamCount, league.franchises.length),
    );
    const preferredFranchise = league.franchises.find(
      (franchise) => franchise.id === input.franchiseId,
    );
    const franchiseOrder = preferredFranchise
      ? [
          preferredFranchise,
          ...league.franchises.filter(
            (franchise) => franchise.id !== preferredFranchise.id,
          ),
        ]
      : league.franchises;

    const teams = Array.from({ length: teamCount }, (_, index) => {
      const franchise = franchiseOrder[index];
      const isAdminTeam = index === 0;
      const isBot = settings.botFill && index > 0;
      return {
        id: `team-${index + 1}`,
        name: isAdminTeam
          ? input.teamName?.trim() ||
            `${franchise.s} Commanders`
          : isBot
            ? botNames[index % botNames.length]
            : `${franchise.s} ${teamCharacters[index]}`,
        franchiseId: franchise.id,
        shortName: franchise.s,
        accent: franchise.bg,
        secondary: franchise.tc,
        purse: settings.purse,
        spent: 0,
        minimumPurseReserve: 0,
        maximumBid: settings.purse,
        isBot,
        botPersonality: (["aggressive", "balanced", "frugal"] as const)[
          index % 3
        ],
        members: isAdminTeam ? [input.clientId] : [],
        memberNames: isAdminTeam ? { [input.clientId]: input.name } : {},
        squad: [],
      } satisfies Team;
    });

    let code = randomCode();
    while (this.roomByCode.has(code)) code = randomCode();

    const now = Date.now();
    const room: ServerRoom = {
      id: randomUUID(),
      code,
      status: "lobby",
      settings: { ...settings, teamCount },
      createdAt: now,
      startedAt: null,
      completedAt: null,
      cancelledAt: null,
      currentPlayer: null,
      currentBid: 0,
      leaderTeamId: null,
      activeTeamIds: [],
      droppedTeamIds: [],
      lastBidClientId: null,
      lastBidderName: null,
      endsAt: null,
      paused: false,
      inUnsoldRound: false,
      queueRemaining: 0,
      soldCount: 0,
      unsoldCount: 0,
      teams,
      currentPool: null,
      soldCelebration: null,
      lastEvent: null,
      events: [],
      result: null,
      adminClientId: input.clientId,
      queue: [],
      unsoldPlayerIds: [],
      secretScores: {},
      scoringSeed: "",
      eventLog: [],
      bidHistory: [],
      nextActionAt: null,
      timer: null,
      narrativeTimer: null,
      botTimers: [],
      idlePaused: false,
    };

    const created = makeEvent(
      "room-created",
      `${input.name} opened the auction room`,
      "gold",
    );
    room.eventLog.push(created);
    room.lastEvent = created;
    refreshTeamBudgetLimits(room);
    this.rooms.set(room.id, room);
    this.roomByCode.set(room.code, room.id);
    this.emit(room);
    return { room: serializeRoom(room), viewer: this.viewer(room, input.clientId) };
  }

  joinRoom(
    code: string,
    clientId: string,
    name: string,
    teamId?: string,
  ): { room: PublicRoom; viewer: ViewerState } {
    const room = this.getRoomByCode(code);
    if (!room) throw new Error("Room not found. Check the room code.");

    if (teamId) {
      this.claimTeamByCode(room, clientId, teamId);
    } else if (!findTeam(room, clientId)) {
      const existingJoin = room.eventLog.some(
        (event) =>
          event.type === "member-joined" &&
          event.message.startsWith(`${name} `),
      );
      if (!existingJoin) {
        const event = makeEvent("member-joined", `${name} joined as a spectator`);
        room.eventLog.push(event);
        room.lastEvent = event;
      }
    }

    this.emit(room);
    return { room: serializeRoom(room), viewer: this.viewer(room, clientId) };
  }

  claimTeam(
    room: ServerRoom,
    clientId: string,
    teamId: string,
    displayName = "Manager",
  ) {
    this.claimTeamByCode(room, clientId, teamId, displayName);
    this.emit(room);
  }

  renameTeam(
    room: ServerRoom,
    clientId: string,
    teamId: string,
    requestedName: string,
  ) {
    if (room.status === "completed") {
      throw new Error("The auction has already ended.");
    }
    const team = room.teams.find((item) => item.id === teamId);
    if (!team) throw new Error("Team not found.");
    if (!team.members.includes(clientId)) {
      throw new Error("Only a manager occupying this team can rename it.");
    }
    const name = requestedName.trim().replace(/\s+/g, " ").slice(0, 40);
    if (name.length < 2) {
      throw new Error("Team name must contain at least two characters.");
    }
    team.name = name;
    const event = makeEvent(
      "team-renamed",
      `${team.memberNames[clientId] ?? "A manager"} renamed the franchise to ${name}`,
      "success",
    );
    room.eventLog.push(event);
    room.lastEvent = event;
    this.emit(room);
  }

  private claimTeamByCode(
    room: ServerRoom,
    clientId: string,
    teamId: string,
    displayName = "Manager",
  ) {
    if (room.status !== "lobby") {
      throw new Error("Teams can only be claimed in the waiting room.");
    }
    if (findTeam(room, clientId)) {
      throw new Error("You already own a team in this room.");
    }
    const team = room.teams.find((item) => item.id === teamId);
    if (!team) throw new Error("That team is not available.");
    if (!team.isBot && team.members.length >= room.settings.maxMembers) {
      throw new Error("That team is already full.");
    }
    team.isBot = false;
    if (team.members.length === 0) {
      team.members.push(clientId);
    } else if (!team.members.includes(clientId)) {
      team.members.push(clientId);
    }
    team.memberNames[clientId] = displayName;
    const event = makeEvent(
      "member-joined",
      `${displayName} took control of ${team.name}`,
      "success",
    );
    room.eventLog.push(event);
    room.lastEvent = event;
  }

  startAuction(room: ServerRoom, clientId: string) {
    if (room.adminClientId !== clientId) {
      throw new Error("Only the administrator can start the auction.");
    }
    if (room.status !== "lobby") throw new Error("The auction is already live.");
    room.status = "live";
    room.startedAt = Date.now();
    room.inUnsoldRound = false;
    room.scoringSeed = randomUUID();
    room.secretScores = generateSecretScores(
      room.settings.leagueId,
      room.scoringSeed,
    );
    room.queue = buildAuctionQueue(
      room.settings.leagueId,
      () => randomInt(0, 1_000_000_000) / 1_000_000_000,
    );
    const event = makeEvent(
      "auction-started",
      "The auction floor is live. Hidden points are locked.",
      "gold",
    );
    room.eventLog.push(event);
    room.lastEvent = event;
    this.nominateNext(room);
  }

  placeBid(room: ServerRoom, clientId: string) {
    if (room.status !== "live" || room.paused || !room.currentPlayer) {
      throw new Error("Bidding is not active.");
    }
    const team = findTeam(room, clientId);
    if (!team) throw new Error("Join a team before bidding.");
    if (team.id === room.leaderTeamId) {
      throw new Error("You already hold the highest bid.");
    }
    if (
      room.settings.auctionStyle === "duel" &&
      !room.activeTeamIds.includes(team.id) &&
      room.activeTeamIds.length >= 2
    ) {
      throw new Error("The two-way bidding ring is full.");
    }
    if (team.squad.length >= getLeague(room.settings.leagueId).rules.maxSquad) {
      throw new Error("Your squad is full.");
    }
    const player = publicPlayer(room.settings.leagueId, room.currentPlayer.id);
    if (!player) throw new Error("Player is unavailable.");
    if (
      isForeign(room.settings.leagueId, player) &&
      team.squad.filter((item) =>
        isForeign(room.settings.leagueId, item),
      ).length >= getLeague(room.settings.leagueId).rules.maxForeign
    ) {
      throw new Error("Your overseas player quota is full.");
    }
    const rules = getLeague(room.settings.leagueId).rules;
    const uncappedAfterBid =
      team.squad.filter((item) => !item.capped).length +
      (player.capped ? 0 : 1);
    if (
      team.squad.length + 1 >= rules.maxSquad &&
      uncappedAfterBid < rules.minUncapped
    ) {
      throw new Error(
        `Roster blocked: keep at least ${rules.minUncapped} uncapped player slot.`,
      );
    }

    const price = nextBid(room);
    const futureSquadSize = team.squad.length + 1;
    const futureReserve = minimumSquadReserve(room, futureSquadSize);
    if (price + futureReserve > team.purse) {
      throw new Error(
        `Bid blocked: reserve ₹${futureReserve.toFixed(2)} Cr for the minimum 18-player squad.`,
      );
    }

    room.currentBid = price;
    room.leaderTeamId = team.id;
    room.lastBidClientId = clientId;
    room.lastBidderName = team.memberNames[clientId] ?? team.name;
    if (!room.activeTeamIds.includes(team.id)) {
      room.activeTeamIds.push(team.id);
    }
    room.droppedTeamIds = room.droppedTeamIds.filter((id) => id !== team.id);
    room.bidHistory.unshift({ teamId: team.id, price, createdAt: Date.now() });
    room.bidHistory = room.bidHistory.slice(0, 20);
    room.endsAt = Date.now() + room.settings.timerSeconds * 1000;
    const event = makeEvent(
      "bid",
      `${team.shortName} raised the bid to ₹${price.toFixed(2)} Cr`,
      "success",
    );
    room.eventLog.push(event);
    room.lastEvent = event;
    this.scheduleAuctionTimer(room);
    this.scheduleBotWave(room);
    this.emit(room);
  }

  pass(room: ServerRoom, clientId: string) {
    if (room.status !== "live" || !room.currentPlayer) {
      throw new Error("There is no active player.");
    }
    const team = findTeam(room, clientId);
    if (!team) throw new Error("Join a team first.");
    if (room.leaderTeamId === team.id) {
      throw new Error("The leading team cannot pass until another bid arrives.");
    }
    room.activeTeamIds = room.activeTeamIds.filter((id) => id !== team.id);
    if (!room.droppedTeamIds.includes(team.id)) {
      room.droppedTeamIds.push(team.id);
    }
    const event = makeEvent(
      "bid",
      `${team.shortName} passed on ${room.currentPlayer.name}`,
      "warning",
    );
    room.eventLog.push(event);
    room.lastEvent = event;
    this.scheduleBotWave(room);
    this.emit(room);
  }

  pause(room: ServerRoom, clientId: string) {
    this.requireAdmin(room, clientId);
    room.paused = !room.paused;
    this.clearTimers(room);
    if (room.paused) {
      room.endsAt = null;
    } else if (room.currentPlayer && room.status === "live") {
      room.endsAt = Date.now() + room.settings.timerSeconds * 1000;
      this.scheduleAuctionTimer(room);
      this.scheduleBotWave(room);
    }
    const event = makeEvent(
      "admin-action",
      room.paused ? "The administrator paused bidding" : "Bidding resumed",
      "warning",
    );
    room.eventLog.push(event);
    room.lastEvent = event;
    this.emit(room);
  }

  pauseForIdle(room: ServerRoom) {
    if (
      room.status !== "live" ||
      room.paused ||
      room.idlePaused
    ) {
      return;
    }
    this.clearTimers(room);
    room.paused = true;
    room.idlePaused = true;
    room.endsAt = null;
  }

  resumeFromIdle(room: ServerRoom) {
    if (!room.idlePaused) return;
    room.idlePaused = false;
    room.paused = false;
    if (room.status !== "live") return;

    if (room.currentPlayer) {
      room.endsAt = Date.now() + room.settings.timerSeconds * 1000;
      this.scheduleAuctionTimer(room);
      this.scheduleBotWave(room);
      this.emit(room);
      return;
    }

    this.nominateNext(room);
  }

  updateSettings(
    room: ServerRoom,
    clientId: string,
    updates: { timerSeconds?: number; purse?: number; auctionStyle?: AuctionStyle },
  ) {
    this.requireAdmin(room, clientId);
    if (updates.timerSeconds) {
      room.settings.timerSeconds = Math.max(5, Math.min(60, updates.timerSeconds));
    }
    if (typeof updates.purse === "number") {
      const purse = Math.max(20, Math.min(5000, updates.purse));
      room.settings.purse = purse;
      for (const team of room.teams) {
        team.purse = roundCurrency(Math.max(0, purse - team.spent));
      }
      refreshTeamBudgetLimits(room);
    }
    if (updates.auctionStyle) {
      room.settings.auctionStyle = updates.auctionStyle;
    }
    if (!room.paused && room.status === "live" && room.currentPlayer) {
      room.endsAt = Date.now() + room.settings.timerSeconds * 1000;
      this.scheduleAuctionTimer(room);
    }
    const event = makeEvent(
      "admin-action",
      "The administrator updated the auction settings",
      "warning",
    );
    room.eventLog.push(event);
    room.lastEvent = event;
    this.emit(room);
  }

  endAuction(room: ServerRoom, clientId: string) {
    this.requireAdmin(room, clientId);
    if (room.status === "completed") return;
    const rules = getLeague(room.settings.leagueId).rules;
    const incomplete = room.teams
      .filter((team) => team.squad.length < rules.minSquad)
      .map(
        (team) =>
          `${team.shortName} needs ${rules.minSquad - team.squad.length} more`,
      );
    if (incomplete.length) {
      throw new Error(
        `The auction cannot end until every squad has ${rules.minSquad} players. ${incomplete.join("; ")}.`,
      );
    }
    const invalidRosters = room.teams
      .map((team) => {
        const foreign = team.squad.filter((player) =>
          isForeign(room.settings.leagueId, player),
        ).length;
        const uncapped = team.squad.filter((player) => !player.capped).length;
        const reasons = [
          team.squad.length > rules.maxSquad && "squad above maximum",
          foreign > rules.maxForeign && "overseas limit exceeded",
          uncapped < rules.minUncapped && "uncapped-player rule unmet",
        ].filter(Boolean);
        return reasons.length ? `${team.shortName}: ${reasons.join(", ")}` : "";
      })
      .filter(Boolean);
    if (invalidRosters.length) {
      throw new Error(
        `The auction cannot end with invalid squads. ${invalidRosters.join("; ")}.`,
      );
    }
    if (room.status === "live" && room.currentPlayer) {
      this.finishLivePlayer(room);
    }
    this.finishAuction(room);
  }

  cancelAuction(room: ServerRoom, clientId: string) {
    this.requireAdmin(room, clientId);
    if (room.status === "cancelled") return;
    this.clearTimers(room);
    room.status = "cancelled";
    room.cancelledAt = Date.now();
    room.currentPlayer = null;
    room.endsAt = null;
    room.paused = false;
    room.result = null;
    room.soldCelebration = null;
    room.leaderTeamId = null;
    room.activeTeamIds = [];
    room.droppedTeamIds = [];
    const event = makeEvent(
      "room-cancelled",
      "Auction room force-closed by the administrator. No results declared.",
      "danger",
    );
    room.eventLog.push(event);
    room.lastEvent = event;
    this.emit(room);
  }

  private requireAdmin(room: ServerRoom, clientId: string) {
    if (room.adminClientId !== clientId) {
      throw new Error("Only the administrator can perform this action.");
    }
  }

  private clearTimers(room: ServerRoom) {
    if (room.timer) clearTimeout(room.timer);
    room.timer = null;
    if (room.narrativeTimer) clearTimeout(room.narrativeTimer);
    room.narrativeTimer = null;
    for (const timer of room.botTimers) clearTimeout(timer);
    room.botTimers = [];
  }

  private scheduleAuctionTimer(room: ServerRoom) {
    if (room.timer) clearTimeout(room.timer);
    if (!room.endsAt || room.paused || room.status !== "live") return;
    const delay = Math.max(0, room.endsAt - Date.now());
    room.timer = setTimeout(() => {
      if (
        room.status === "live" &&
        !room.paused &&
        room.currentPlayer &&
        room.endsAt &&
        Date.now() >= room.endsAt - 25
      ) {
        this.settleCurrentPlayer(room);
      }
    }, delay + 25);
  }

  private nominateNext(room: ServerRoom) {
    this.clearTimers(room);
    if (room.status !== "live") return;
    if (
      room.queue.length === 0 &&
      !room.inUnsoldRound &&
      room.unsoldPlayerIds.length > 0
    ) {
      room.inUnsoldRound = true;
      room.queue = [...room.unsoldPlayerIds];
      for (let index = room.queue.length - 1; index > 0; index -= 1) {
        const swapIndex = Math.floor(Math.random() * (index + 1));
        [room.queue[index], room.queue[swapIndex]] = [
          room.queue[swapIndex],
          room.queue[index],
        ];
      }
      const event = makeEvent(
        "player-nominated",
        "Unsold Pool opens",
        "warning",
      );
      room.eventLog.push(event);
      room.lastEvent = event;
    }
    const nextId = room.queue.shift();
    room.activeTeamIds = [];
    room.droppedTeamIds = [];
    room.leaderTeamId = null;
    room.bidHistory = [];
    room.lastBidClientId = null;
    room.lastBidderName = null;

    if (!nextId) {
      this.finishAuction(room);
      return;
    }

    const player = publicPlayer(room.settings.leagueId, nextId);
    if (!player) {
      this.nominateNext(room);
      return;
    }
    room.currentPlayer = player;
    room.currentBid = player.bp;
    room.endsAt = Date.now() + room.settings.timerSeconds * 1000;
    const event = makeEvent(
      "player-nominated",
      `${player.name} enters ${room.inUnsoldRound ? "Unsold Pool" : poolCategory(room.settings.leagueId, player)}`,
      "neutral",
    );
    room.eventLog.push(event);
    room.lastEvent = event;
    this.scheduleAuctionTimer(room);
    this.scheduleBotWave(room);
    this.emit(room);
  }

  private scheduleBotWave(room: ServerRoom) {
    for (const timer of room.botTimers) clearTimeout(timer);
    room.botTimers = [];
    if (room.paused || room.status !== "live" || !room.currentPlayer) return;
    const bots = room.teams.filter(
      (team) =>
        team.isBot &&
        team.id !== room.leaderTeamId &&
        team.squad.length < getLeague(room.settings.leagueId).rules.maxSquad &&
        (room.settings.auctionStyle === "open" ||
          room.activeTeamIds.length < 2 ||
          room.activeTeamIds.includes(team.id)),
    );

    for (const [index, bot] of bots.slice(0, 3).entries()) {
      const timerMs = room.settings.timerSeconds * 1000;
      const finalWindowDelay =
        timerMs - 4000 + index * 250 + Math.random() * 500;
      const latestSensibleBid = timerMs - 2600;
      const delay = Math.min(
        latestSensibleBid,
        Math.max(250, finalWindowDelay),
      );
      const timer = setTimeout(
        () => this.tryBotBid(room, bot.id),
        delay,
      );
      room.botTimers.push(timer);
    }
  }

  private tryBotBid(room: ServerRoom, teamId: string) {
    if (room.status !== "live" || room.paused || !room.currentPlayer) return;
    const team = room.teams.find((item) => item.id === teamId);
    if (!team?.isBot || room.leaderTeamId === team.id) return;
    if (
      room.settings.auctionStyle === "duel" &&
      !room.activeTeamIds.includes(team.id) &&
      room.activeTeamIds.length >= 2
    ) {
      return;
    }
    const candidate = getLeague(room.settings.leagueId).players.find(
      (player) => player.id === room.currentPlayer?.id,
    );
    if (!candidate) return;
    const rules = getLeague(room.settings.leagueId).rules;
    if (
      isForeign(room.settings.leagueId, candidate) &&
      team.squad.filter((player) =>
        isForeign(room.settings.leagueId, player),
      ).length >= rules.maxForeign
    ) {
      return;
    }
    const uncappedAfterBid =
      team.squad.filter((player) => !player.capped).length +
      (candidate.capped ? 0 : 1);
    if (
      team.squad.length + 1 >= rules.maxSquad &&
      uncappedAfterBid < rules.minUncapped
    ) {
      return;
    }
    const price = nextBid(room);
    const futureReserve = minimumSquadReserve(room, team.squad.length + 1);
    if (price + futureReserve > team.purse) return;
    const hiddenRating = room.secretScores[room.currentPlayer.id] ?? 50;
    const personalityMultiplier =
      team.botPersonality === "aggressive"
        ? 1.35
        : team.botPersonality === "frugal"
          ? 0.82
          : 1.05;
    const limit = Math.min(
      team.purse,
      roundCurrency(
        Math.max(
          room.currentPlayer.bp,
          room.currentPlayer.value * 0.72 +
            hiddenRating * 0.055 +
            room.currentPlayer.value * personalityMultiplier * 0.12,
        ),
      ),
    );
    if (price > limit) return;
    room.currentBid = price;
    room.leaderTeamId = team.id;
    room.lastBidClientId = null;
    room.lastBidderName = `${team.name} AI`;
    if (!room.activeTeamIds.includes(team.id)) {
      room.activeTeamIds.push(team.id);
    }
    room.endsAt = Date.now() + room.settings.timerSeconds * 1000;
    room.bidHistory.unshift({ teamId: team.id, price, createdAt: Date.now() });
    room.bidHistory = room.bidHistory.slice(0, 20);
    const event = makeEvent(
      "bid",
      `${team.shortName} AI raised the bid to ₹${price.toFixed(2)} Cr`,
      "success",
    );
    room.eventLog.push(event);
    room.lastEvent = event;
    this.scheduleAuctionTimer(room);
    this.scheduleBotWave(room);
    this.emit(room);
  }

  private settleCurrentPlayer(room: ServerRoom) {
    this.finishLivePlayer(room);
    room.currentPlayer = null;
    room.endsAt = null;
    room.leaderTeamId = null;
    room.activeTeamIds = [];
    room.droppedTeamIds = [];
    this.clearTimers(room);
    if (room.queue.length === 0) {
      this.finishAuction(room);
      return;
    }
    room.narrativeTimer = setTimeout(() => this.nominateNext(room), 3200);
    this.emit(room);
  }

  private finishLivePlayer(room: ServerRoom) {
    if (!room.currentPlayer) return;
    const player = room.currentPlayer;
    room.soldCelebration = null;
    if (!room.leaderTeamId) {
      if (!room.unsoldPlayerIds.includes(player.id)) {
        room.unsoldPlayerIds.push(player.id);
      }
      room.unsoldCount = room.unsoldPlayerIds.length;
      const event = makeEvent(
        "player-unsold",
        `${player.name} went unsold`,
        "danger",
      );
      room.eventLog.push(event);
      room.lastEvent = event;
      return;
    }
    const team = room.teams.find((item) => item.id === room.leaderTeamId);
    if (!team) return;
    const sourcePlayer = publicPlayer(room.settings.leagueId, player.id);
    if (!sourcePlayer) return;
    const squadPlayer: SquadPlayer = {
      ...sourcePlayer,
      boughtFor: room.currentBid,
      source: "auction",
    };
    team.squad.push(squadPlayer);
    team.spent = roundCurrency(team.spent + room.currentBid);
    team.purse = roundCurrency(Math.max(0, team.purse - room.currentBid));
    refreshTeamBudgetLimits(room);
    room.soldCount += 1;
    if (room.inUnsoldRound) {
      room.unsoldPlayerIds = room.unsoldPlayerIds.filter(
        (playerId) => playerId !== player.id,
      );
      room.unsoldCount = room.unsoldPlayerIds.length;
    }
    const franchise = getLeague(room.settings.leagueId).franchises.find(
      (item) => item.id === team.franchiseId,
    );
    room.soldCelebration = {
      playerId: player.id,
      playerName: player.name,
      photo: player.photo,
      teamId: team.id,
      teamName: team.name,
      franchiseName: franchise?.n ?? team.shortName,
      accent: team.accent,
      secondary: team.secondary,
      price: room.currentBid,
      soldAt: Date.now(),
    };
    const event = makeEvent(
      "player-sold",
      `${player.name} sold to ${team.name} for ₹${room.currentBid.toFixed(2)} Cr`,
      "success",
    );
    room.eventLog.push(event);
    room.lastEvent = event;
  }

  private finishAuction(room: ServerRoom) {
    this.clearTimers(room);
    room.status = "completed";
    room.completedAt = Date.now();
    room.currentPlayer = null;
    room.endsAt = null;
    room.leaderTeamId = null;
    room.activeTeamIds = [];
    room.droppedTeamIds = [];
    const rules = getLeague(room.settings.leagueId).rules;
    const scores = room.teams.map((team) => {
      const foreign = team.squad.filter((player) =>
        isForeign(room.settings.leagueId, player),
      ).length;
      const uncapped = team.squad.filter((player) => !player.capped).length;
      const ineligibilityReasons: string[] = [];
      if (team.squad.length < rules.minSquad) {
        ineligibilityReasons.push(
          `Needs ${rules.minSquad - team.squad.length} more players`,
        );
      }
      if (team.squad.length > rules.maxSquad) {
        ineligibilityReasons.push(`Exceeds ${rules.maxSquad} players`);
      }
      if (foreign > rules.maxForeign) {
        ineligibilityReasons.push(`Exceeds ${rules.maxForeign} overseas players`);
      }
      if (uncapped < rules.minUncapped) {
        ineligibilityReasons.push(
          `Needs ${rules.minUncapped - uncapped} more uncapped player`,
        );
      }
      return {
        team,
        score: teamScore(team, room.secretScores),
        ineligibilityReasons,
      };
    });
    const eligibleScores = scores
      .filter((item) => item.ineligibilityReasons.length === 0)
      .map((item) => item.score);
    const highest = Math.max(-1, ...eligibleScores);
    room.result = scores
      .map(
        ({ team, score, ineligibilityReasons }): TeamResult => ({
          teamId: team.id,
          teamName: team.name,
          franchiseName:
            getLeague(room.settings.leagueId).franchises.find(
              (franchise) => franchise.id === team.franchiseId,
            )?.n ?? team.shortName,
          accent: team.accent,
          score,
          squadSize: team.squad.length,
          spent: team.spent,
          eligible: ineligibilityReasons.length === 0,
          ineligibilityReasons,
          jointWinner:
            ineligibilityReasons.length === 0 &&
            score === highest &&
            highest >= 0,
          players: team.squad.map((player) => ({
            id: player.id,
            name: player.name,
            role: player.role,
            boughtFor: player.boughtFor,
            points: room.secretScores[player.id] ?? 0,
          })),
        }),
      )
      .sort((a, b) => b.score - a.score);
    const event = makeEvent(
      "auction-finished",
      "The final gavel has fallen. Team totals are now visible.",
      "gold",
    );
    room.eventLog.push(event);
    room.lastEvent = event;
    this.emit(room);
  }

  restore(rooms: StoredRoom[]) {
    for (const room of rooms) {
      const restored: ServerRoom = {
        ...room,
        lastBidClientId: room.lastBidClientId ?? null,
        lastBidderName: room.lastBidderName ?? null,
        inUnsoldRound: room.inUnsoldRound ?? false,
        teams: room.teams.map((team) => ({
          ...team,
          memberNames: Object.fromEntries(
            team.members.map((memberId) => [
              memberId,
              team.memberNames?.[memberId] ?? "Manager",
            ]),
          ),
        })),
        timer: null,
        narrativeTimer: null,
        botTimers: [],
        idlePaused: false,
      };
      refreshTeamBudgetLimits(restored);
      this.rooms.set(restored.id, restored);
      this.roomByCode.set(restored.code, restored.id);
      if (
        restored.status === "live" &&
        restored.currentPlayer &&
        !restored.paused
      ) {
        if (!restored.endsAt || restored.endsAt < Date.now()) {
          restored.endsAt = Date.now() + restored.settings.timerSeconds * 1000;
        }
        this.scheduleAuctionTimer(restored);
        this.scheduleBotWave(restored);
      }
    }
  }

  storageSnapshot(): StoredRoom[] {
    return [...this.rooms.values()].map(
      ({ timer: _timer, narrativeTimer: _narrative, botTimers: _bots, ...room }) =>
        room,
    );
  }
}
