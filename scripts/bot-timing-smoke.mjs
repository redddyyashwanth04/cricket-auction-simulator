import { io } from "socket.io-client";

const socket = io(process.env.AUCTION_SERVER_URL ?? "http://localhost:4001", {
  transports: ["websocket"],
  auth: { clientId: "bot-timing-check" },
});

const connected = new Promise((resolve, reject) => {
  socket.once("connect", resolve);
  socket.once("connect_error", reject);
});
await connected;

function emit(event, payload) {
  return new Promise((resolve, reject) => {
    socket.emit(event, payload, (ack) => {
      if (ack?.ok) resolve(ack.data);
      else reject(new Error(ack?.error ?? `${event} failed`));
    });
  });
}

const created = await emit("room:create", {
  name: "Bot Timing Check",
  teamName: "Timing XI",
  settings: {
    leagueId: "ipl",
    purse: 120,
    timerSeconds: 15,
    teamCount: 3,
    auctionStyle: "open",
    maxMembers: 1,
    botFill: true,
  },
});

const startedAt = Date.now();
await emit("auction:start", { code: created.room.code });

const firstBid = await new Promise((resolve, reject) => {
  const timeout = setTimeout(
    () => reject(new Error("No bot bid arrived within 15 seconds")),
    15_500,
  );
  const onState = ({ room }) => {
    const bid = room.events
      ?.slice()
      .reverse()
      .find((event) => event.type === "bid");
    if (bid) {
      clearTimeout(timeout);
      socket.off("room:state", onState);
      resolve({
        elapsedMs: Date.now() - startedAt,
        message: bid.message,
      });
    }
  };
  socket.on("room:state", onState);
});

if (firstBid.elapsedMs < 10_000) {
  throw new Error(`Bot bid too early: ${firstBid.elapsedMs}ms`);
}

console.log(JSON.stringify(firstBid, null, 2));
socket.disconnect();
