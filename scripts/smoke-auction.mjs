import { io } from "socket.io-client";

const url = process.env.AUCTION_SERVER_URL ?? "http://localhost:4001";

function connect(clientId) {
  return new Promise((resolve, reject) => {
    const socket = io(url, {
      transports: ["websocket"],
      auth: { clientId },
      timeout: 5000,
    });
    socket.once("connect", () => resolve(socket));
    socket.once("connect_error", reject);
  });
}

function emit(socket, event, payload) {
  return new Promise((resolve, reject) => {
    socket.emit(event, payload, (ack) => {
      if (ack?.ok) resolve(ack.data);
      else reject(new Error(ack?.error ?? `${event} failed`));
    });
  });
}

const admin = await connect("smoke-admin");
const rival = await connect("smoke-rival");

const created = await emit(admin, "room:create", {
  name: "Smoke Admin",
  teamName: "Smoke Strikers",
  franchiseId: "srh",
  settings: {
    leagueId: "ipl",
    purse: 120,
    timerSeconds: 60,
    teamCount: 3,
    auctionStyle: "duel",
    maxMembers: 2,
    botFill: true,
  },
});

const code = created.room.code;
if (created.room.teams[0].franchiseId !== "srh") {
  throw new Error("Selected franchise was not assigned to the host team");
}
if (new Set(created.room.teams.map((team) => team.franchiseId)).size !== 3) {
  throw new Error("Franchise assignment produced duplicate teams");
}
const joined = await emit(rival, "room:join", {
  code,
  name: "Smoke Rival",
});
await emit(rival, "team:claim", {
  code,
  teamId: joined.room.teams[1].id,
  name: "Smoke Rival",
});

await emit(admin, "auction:start", { code });
await new Promise((resolve) => setTimeout(resolve, 100));
const bid = await emit(admin, "auction:bid", { code });
if (!bid.room.currentPlayer) throw new Error("Player was not nominated");
const bidIncrement =
  bid.room.currentBid < 1 ? 0.1 : bid.room.currentBid < 15 ? 0.25 : 0.5;
const expectedCounterBid =
  Math.round((bid.room.currentBid + bidIncrement) * 100) / 100;
const counterBid = await emit(rival, "auction:bid", { code });
if (counterBid.room.currentBid !== expectedCounterBid) {
  throw new Error(
    `Expected the configured increment from ${bid.room.currentBid} to ${expectedCounterBid}, received ${counterBid.room.currentBid}`,
  );
}
const serialized = JSON.stringify(counterBid);
const poolNames = counterBid.room.currentPool?.players.map(
  (player) => player.name,
);
if (!poolNames?.length || !counterBid.room.currentPool) {
  throw new Error("Current auction pool was not included in public state");
}
if (
  JSON.stringify(poolNames) !==
  JSON.stringify([...poolNames].sort((a, b) => a.localeCompare(b)))
) {
  throw new Error("Current pool roster is not alphabetized");
}

if (serialized.includes("secretScores") || serialized.includes("scoringSeed")) {
  throw new Error("A secret scoring field leaked into public room state");
}

let prematureEndBlocked = false;
try {
  await emit(admin, "admin:end", { code });
} catch (error) {
  prematureEndBlocked = /cannot end until every squad has 18 players/i.test(
    error.message,
  );
}
if (!prematureEndBlocked) {
  throw new Error("Administrator ended the auction before minimum squads were built");
}
const cancelled = await emit(admin, "admin:cancel", { code });
if (
  cancelled.room.status !== "cancelled" ||
  cancelled.room.result !== null
) {
  throw new Error("Force-close did not end the room without results");
}

console.log(
  JSON.stringify(
    {
      room: code,
      status: bid.room.status,
      selectedFranchise: created.room.teams[0].franchiseId,
      currentBid: counterBid.room.currentBid,
      prematureEndBlocked,
      forceClosedWithoutResults: true,
      secretScoringLeaked: false,
    },
    null,
    2,
  ),
);

admin.disconnect();
rival.disconnect();
