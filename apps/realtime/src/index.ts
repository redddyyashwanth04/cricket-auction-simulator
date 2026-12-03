import path from "node:path";
import { fileURLToPath } from "node:url";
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

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataFile =
  process.env.AUCTION_DATA_FILE ??
  path.join(__dirname, "..", "data", "rooms.json");
const port = Number(process.env.PORT ?? 4001);
const webOrigin = process.env.WEB_ORIGIN ?? "http://localhost:3000";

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
const repository = createRoomRepository(dataFile);

app.get("/health", async (_request, reply) => {
  try {
    await repository.healthCheck();
    return {
      ok: true,
      service: "auction-realtime",
      persistence: repository.mode,
      database: repository.mode === "postgres" ? "connected" : "local",
      timestamp: Date.now(),
    };
  } catch (error) {
    app.log.error({ error }, "Database health check failed");
    return reply.code(503).send({
      ok: false,
      service: "auction-realtime",
      persistence: repository.mode,
      database: "unavailable",
      timestamp: Date.now(),
    });
  }
});

async function loadRooms() {
  try {
    engine.restore(await repository.loadAll());
  } catch (error) {
    app.log.warn({ error }, "Could not load persisted auction rooms");
  }
}

let persistenceQueue = Promise.resolve();
await loadRooms();
engine.subscribe((room) => {
  const {
    timer: _timer,
    narrativeTimer: _narrativeTimer,
    botTimers: _botTimers,
    ...stored
  } = room;
  persistenceQueue = persistenceQueue
    .then(() => repository.save(stored))
    .catch((error) => {
      app.log.error({ error }, "Could not persist auction room");
    });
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
engine.subscribe(emitRoom);

io.on("connection", (socket) => {
  const clientId = getClientId(socket.handshake.auth);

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
        void socket.join(roomChannel(result.room.code));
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
        void socket.join(roomChannel(result.room.code));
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
      void socket.leave(roomChannel(input.code));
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
      void socket.join(roomChannel(room.code));
      ack({
        ok: true,
        data: { room: engine.snapshot(room), viewer: engine.viewer(room, clientId) },
      });
    },
  );
});

await app.listen({ port, host: "0.0.0.0" });
app.log.info(
  `Realtime auction server listening on :${port} with ${repository.mode} persistence`,
);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, async () => {
    await app.close();
    process.exit(0);
  });
}
