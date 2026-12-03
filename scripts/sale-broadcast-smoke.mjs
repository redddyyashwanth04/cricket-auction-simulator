import { io } from "socket.io-client";

const server = process.env.AUCTION_SERVER_URL ?? "http://localhost:4001";

async function connect(clientId) {
  const socket = io(server, {
    transports: ["websocket"],
    auth: { clientId },
  });
  await new Promise((resolve, reject) => {
    socket.once("connect", resolve);
    socket.once("connect_error", reject);
  });
  return socket;
}

function emit(socket, event, payload) {
  return new Promise((resolve, reject) => {
    socket.emit(event, payload, (ack) => {
      if (ack?.ok) resolve(ack.data);
      else reject(new Error(ack?.error ?? "Request failed"));
    });
  });
}

const admin = await connect("sale-admin");
const challenger = await connect("sale-challenger");
const created = await emit(admin, "room:create", {
  name: "Sale Admin",
  teamName: "SRH Test",
  franchiseId: "srh",
  settings: {
    leagueId: "ipl",
    purse: 120,
    timerSeconds: 8,
    teamCount: 2,
    auctionStyle: "open",
    maxMembers: 1,
    botFill: false,
  },
});
const code = created.room.code;
await emit(challenger, "room:join", { code, name: "Challenger" });
await emit(challenger, "team:claim", {
  code,
  teamId: created.room.teams[1].id,
  name: "Challenger",
});

const salePromises = [admin, challenger].map(
  (socket) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("Sold announcement was not received")),
        12_000,
      );
      socket.once("auction:sold", (payload) => {
        clearTimeout(timer);
        resolve(payload);
      });
    }),
);

await emit(admin, "auction:start", { code });
await emit(admin, "auction:bid", { code });
const announcements = await Promise.all(salePromises);
for (const announcement of announcements) {
  if (!announcement.sale?.playerName) {
    throw new Error("Sold announcement did not contain player details");
  }
}

console.log(
  JSON.stringify(
    {
      participantsReceivingSale: announcements.length,
      player: announcements[0].sale.playerName,
      team: announcements[0].sale.teamName,
    },
    null,
    2,
  ),
);

admin.disconnect();
challenger.disconnect();
