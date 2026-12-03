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
const settled = await emit(admin, "admin:end", { code });
const serialized = JSON.stringify(settled);

if (serialized.includes("secretScores") || serialized.includes("scoringSeed")) {
  throw new Error("A secret scoring field leaked into public room state");
}
if (!settled.room.result?.length) throw new Error("Final result was not calculated");
if (settled.room.result.every((team) => team.score === 0)) {
  throw new Error("Winning squad did not reveal hidden points");
}

console.log(
  JSON.stringify(
    {
      room: code,
      status: settled.room.status,
      sold: settled.room.soldCount,
      leader: settled.room.result[0].teamName,
      score: settled.room.result[0].score,
      secretScoringLeaked: false,
    },
    null,
    2,
  ),
);

admin.disconnect();
rival.disconnect();
