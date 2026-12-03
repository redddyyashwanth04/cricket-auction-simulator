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

function settings(maxMembers, teamCount = 3) {
  return {
    leagueId: "ipl",
    purse: 120,
    timerSeconds: 30,
    teamCount,
    auctionStyle: "open",
    maxMembers,
    botFill: true,
  };
}

const admin = await connect("coowner-admin");
const teammate = await connect("coowner-teammate");
const rival = await connect("coowner-rival");

const created = await emit(admin, "room:create", {
  name: "Admin",
  teamName: "Shared XI",
  settings: settings(2),
});
const code = created.room.code;

await emit(teammate, "room:join", { code, name: "Teammate" });
const shared = await emit(teammate, "team:claim", {
  code,
  teamId: created.room.teams[0].id,
  name: "Teammate",
});
const renamed = await emit(teammate, "team:rename", {
  code,
  teamId: created.room.teams[0].id,
  name: "Teammate XI",
});
if (renamed.room.teams[0].name !== "Teammate XI") {
  throw new Error("A non-host team member could not rename their franchise");
}

await emit(rival, "room:join", { code, name: "Rival" });
await emit(rival, "team:claim", {
  code,
  teamId: created.room.teams[1].id,
  name: "Rival",
});

await emit(admin, "auction:start", { code });
await emit(admin, "auction:bid", { code });

let blockedTeammateBid = false;
try {
  await emit(teammate, "auction:bid", { code });
} catch (error) {
  blockedTeammateBid = /highest bid/i.test(error.message);
}
if (!blockedTeammateBid) {
  throw new Error("A co-manager was able to bid while their franchise was leading");
}

await emit(rival, "auction:bid", { code });
const reopened = await emit(teammate, "auction:bid", { code });
if (reopened.room.leaderTeamId !== shared.viewer.teamId) {
  throw new Error("Co-manager bid did not reopen after a rival raised");
}

const capacityAdmin = await connect("capacity-admin");
const capacityGuest = await connect("capacity-guest");
const capacityRoom = await emit(capacityAdmin, "room:create", {
  name: "Capacity Admin",
  teamName: "Solo XI",
  settings: settings(1, 2),
});
await emit(capacityGuest, "room:join", {
  code: capacityRoom.room.code,
  name: "Capacity Guest",
});

let soloSeatBlocked = false;
try {
  await emit(capacityGuest, "team:claim", {
    code: capacityRoom.room.code,
    teamId: capacityRoom.room.teams[0].id,
    name: "Capacity Guest",
  });
} catch (error) {
  soloSeatBlocked = /already full/i.test(error.message);
}
if (!soloSeatBlocked) {
  throw new Error("Two managers were able to claim a one-manager franchise");
}

console.log(
  JSON.stringify(
    {
      sharedFranchiseCapacity: 2,
      nonHostCanRenameTeam: true,
      duplicateBidBlocked: blockedTeammateBid,
      bidReopenedAfterRival: true,
      soloFranchiseSecondManagerBlocked: soloSeatBlocked,
    },
    null,
    2,
  ),
);

for (const socket of [admin, teammate, rival, capacityAdmin, capacityGuest]) {
  socket.disconnect();
}
