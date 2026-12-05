import cors from "@fastify/cors";
import type {
  AuctionStyle,
  LeagueId,
  PublicRoom,
  RoomSettings,
  ServerRoom,
  ViewerState,
} from "@auction/game-core";
import Fastify from "fastify";
import { Server } from "socket.io";
import { AuctionEngine } from "./engine.js";
import { createRoomRepository } from "./storage.js";

const port = Number(process.env.PORT ?? 4001);
const webOrigin = process.env.WEB_ORIGIN ?? "http://localhost:3000";
const idlePauseDelayMs = 12_000;

type Ack<T> = (result: { ok: true; data: T } | { ok: false; error: string }) => void;

const app = Fastify({ logger: true });
await app.register(cors, {
  origin: [webOrigin, "http://127.0.0.1:3000"],
  credentials: true,
});

app.get("/", async () => ({
  ok: true,
  service: "auction-realtime",
  socketPath: "/socket.io",
  health: "/health",
}));

const engine = new AuctionEngine();
const repository = createRoomRepository();

app.get("/health", async () => {
  await repository.healthCheck();
  return {
    ok: true,
    service: "auction-realtime",
    persistence: repository.mode,
    database: "not-required",
    timestamp: Date.now(),
  };
});

const io = new Server(app.server, {
  path: "/socket.io",
  cors: {
    origin: [webOrigin, "http://127.0.0.1:3000"],
    credentials: true,
  },
});

function roomChannel(code: string) {
  return `auction:${code.toUpperCase()}`;
}

function getClientId(socketAuth: unknown): string {
  if (
    socketAuth &&
    typeof socketAuth === "object" &&
    "clientId" in socketAuth &&
    typeof socketAuth.clientId === "string"
  ) {
    return socketAuth.clientId;
  }
  throw new Error("Missing participant session.");
}

function emitRoom(room: ServerRoom) {
  const announcedSaleAt = saleAnnouncements.get(room.id);
  if (
    room.soldCelebration &&
    announcedSaleAt !== room.soldCelebration.soldAt
  ) {
    saleAnnouncements.set(room.id, room.soldCelebration.soldAt);
    io.to(roomChannel(room.code)).emit("auction:sold", {
      roomId: room.id,
      sale: room.soldCelebration,
    });
  }
  io.to(roomChannel(room.code)).emit("room:state", {
    room: engine.snapshot(room),
  });
}

const saleAnnouncements = new Map<string, number>();
const idleTimers = new Map<string, ReturnType<typeof setTimeout>>();
engine.subscribe(emitRoom);

async function pauseRoomIfEmpty(code: string) {
  const sockets = await io.in(roomChannel(code)).fetchSockets();
  if (sockets.length > 0) return;
  const room = engine.getRoomByCode(code);
  if (room) engine.pauseForIdle(room);
}

function scheduleIdlePause(code: string) {
  const normalizedCode = code.toUpperCase();
  const currentTimer = idleTimers.get(normalizedCode);
  if (currentTimer) clearTimeout(currentTimer);
  idleTimers.set(
    normalizedCode,
    setTimeout(() => {
      idleTimers.delete(normalizedCode);
      void pauseRoomIfEmpty(normalizedCode);
    }, idlePauseDelayMs),
  );
}

function activateRoom(code: string): ServerRoom | null {
  const normalizedCode = code.toUpperCase();
  const currentTimer = idleTimers.get(normalizedCode);
  if (currentTimer) clearTimeout(currentTimer);
  idleTimers.delete(normalizedCode);

  const room = engine.getRoomByCode(normalizedCode);
  if (room) engine.resumeFromIdle(room);
  return room;
}

io.on("connection", (socket) => {
  const clientId = getClientId(socket.handshake.auth);
  const joinedRoomCodes = new Set<string>();

  async function joinRoomChannel(code: string) {
    const normalizedCode = code.toUpperCase();
    activateRoom(normalizedCode);
    await socket.join(roomChannel(normalizedCode));
    joinedRoomCodes.add(normalizedCode);
  }

  socket.on(
    "room:create",
    (
      input: {
        name: string;
        teamName?: string;
        franchiseId?: string;
        settings: RoomSettings;
      },
      ack: Ack<{ room: PublicRoom; viewer: ViewerState }>,
    ) => {
      try {
        const result = engine.createRoom({
          clientId,
          name: input.name,
          teamName: input.teamName,
          franchiseId: input.franchiseId,
          settings: input.settings,
        });
        void joinRoomChannel(result.room.code);
        ack({ ok: true, data: result });
      } catch (error) {
        ack({ ok: false, error: (error as Error).message });
      }
    },
  );

  socket.on(
    "room:join",
    (
      input: { code: string; name: string; teamId?: string },
      ack: Ack<{ room: PublicRoom; viewer: ViewerState }>,
    ) => {
      try {
        const result = engine.joinRoom(
          input.code,
          clientId,
          input.name,
          input.teamId,
        );
        void joinRoomChannel(result.room.code);
        ack({ ok: true, data: result });
      } catch (error) {
        ack({ ok: false, error: (error as Error).message });
      }
    },
  );

  socket.on(
    "team:claim",
    (
      input: { code: string; teamId: string; name: string },
      ack: Ack<{ room: PublicRoom; viewer: ViewerState }>,
    ) => {
      try {
        const room = engine.getRoomByCode(input.code);
        if (!room) throw new Error("Room not found.");
        engine.claimTeam(room, clientId, input.teamId, input.name);
        ack({
          ok: true,
          data: { room: engine.snapshot(room), viewer: engine.viewer(room, clientId) },
        });
      } catch (error) {
        ack({ ok: false, error: (error as Error).message });
      }
    },
  );

  socket.on(
    "team:rename",
    (
      input: { code: string; teamId: string; name: string },
      ack: Ack<{ room: PublicRoom; viewer: ViewerState }>,
    ) => {
      try {
        const room = engine.getRoomByCode(input.code);
        if (!room) throw new Error("Room not found.");
        engine.renameTeam(room, clientId, input.teamId, input.name);
        ack({
          ok: true,
          data: {
            room: engine.snapshot(room),
            viewer: engine.viewer(room, clientId),
          },
        });
      } catch (error) {
        ack({ ok: false, error: (error as Error).message });
      }
    },
  );

  socket.on(
    "auction:start",
    (input: { code: string }, ack: Ack<{ room: PublicRoom }>) => {
      try {
        const room = engine.getRoomByCode(input.code);
        if (!room) throw new Error("Room not found.");
        engine.startAuction(room, clientId);
        ack({ ok: true, data: { room: engine.snapshot(room) } });
      } catch (error) {
        ack({ ok: false, error: (error as Error).message });
      }
    },
  );

  socket.on(
    "auction:bid",
    (input: { code: string }, ack: Ack<{ room: PublicRoom }>) => {
      try {
        const room = engine.getRoomByCode(input.code);
        if (!room) throw new Error("Room not found.");
        engine.placeBid(room, clientId);
        ack({ ok: true, data: { room: engine.snapshot(room) } });
      } catch (error) {
        ack({ ok: false, error: (error as Error).message });
      }
    },
  );

  socket.on(
    "auction:pass",
    (input: { code: string }, ack: Ack<{ room: PublicRoom }>) => {
      try {
        const room = engine.getRoomByCode(input.code);
        if (!room) throw new Error("Room not found.");
        engine.pass(room, clientId);
        ack({ ok: true, data: { room: engine.snapshot(room) } });
      } catch (error) {
        ack({ ok: false, error: (error as Error).message });
      }
    },
  );

  socket.on(
    "room:leave",
    (input: { code: string }) => {
      const normalizedCode = input.code.toUpperCase();
      joinedRoomCodes.delete(normalizedCode);
      void Promise.resolve(
        socket.leave(roomChannel(normalizedCode)),
      ).then(() => pauseRoomIfEmpty(normalizedCode));
    },
  );

  socket.on(
    "admin:pause",
    (input: { code: string }, ack: Ack<{ room: PublicRoom }>) => {
      try {
        const room = engine.getRoomByCode(input.code);
        if (!room) throw new Error("Room not found.");
        engine.pause(room, clientId);
        ack({ ok: true, data: { room: engine.snapshot(room) } });
      } catch (error) {
        ack({ ok: false, error: (error as Error).message });
      }
    },
  );

  socket.on(
    "admin:update",
    (
      input: {
        code: string;
        timerSeconds?: number;
        purse?: number;
        auctionStyle?: AuctionStyle;
      },
      ack: Ack<{ room: PublicRoom }>,
    ) => {
      try {
        const room = engine.getRoomByCode(input.code);
        if (!room) throw new Error("Room not found.");
        engine.updateSettings(room, clientId, input);
        ack({ ok: true, data: { room: engine.snapshot(room) } });
      } catch (error) {
        ack({ ok: false, error: (error as Error).message });
      }
    },
  );

  socket.on(
    "admin:end",
    (input: { code: string }, ack: Ack<{ room: PublicRoom }>) => {
      try {
        const room = engine.getRoomByCode(input.code);
        if (!room) throw new Error("Room not found.");
        engine.endAuction(room, clientId);
        ack({ ok: true, data: { room: engine.snapshot(room) } });
      } catch (error) {
        ack({ ok: false, error: (error as Error).message });
      }
    },
  );

  socket.on(
    "admin:cancel",
    (input: { code: string }, ack: Ack<{ room: PublicRoom }>) => {
      try {
        const room = engine.getRoomByCode(input.code);
        if (!room) throw new Error("Room not found.");
        engine.cancelAuction(room, clientId);
        ack({ ok: true, data: { room: engine.snapshot(room) } });
      } catch (error) {
        ack({ ok: false, error: (error as Error).message });
      }
    },
  );

  socket.on(
    "room:sync",
    (
      input: { code: string },
      ack: Ack<{ room: PublicRoom; viewer: ViewerState }>,
    ) => {
      const room = engine.getRoomByCode(input.code);
      if (!room) {
        ack({ ok: false, error: "Room not found." });
        return;
      }
      void joinRoomChannel(room.code);
      ack({
        ok: true,
        data: { room: engine.snapshot(room), viewer: engine.viewer(room, clientId) },
      });
    },
  );

  socket.on("disconnect", () => {
    for (const code of joinedRoomCodes) scheduleIdlePause(code);
  });
});

await app.listen({ port, host: "0.0.0.0" });
app.log.info(
  `Realtime auction server listening on :${port} with in-memory rooms`,
);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, async () => {
    await app.close();
    process.exit(0);
  });
}
