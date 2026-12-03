import { promises as fs, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { lt, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import type { StoredRoom } from "./engine.js";
import { auctionRooms } from "./db/schema.js";

export type RoomRepository = {
  mode: "postgres" | "json";
  loadAll(): Promise<StoredRoom[]>;
  save(room: StoredRoom): Promise<void>;
  healthCheck(): Promise<void>;
};

const moduleDirectory = path.dirname(fileURLToPath(import.meta.url));

function postgresConnectionOptions(databaseUrl: string) {
  const parsed = new URL(databaseUrl);
  const requiresSsl =
    parsed.searchParams.has("sslmode") ||
    (!parsed.hostname.includes("localhost") &&
      parsed.hostname !== "127.0.0.1");

  if (!requiresSsl) {
    return { connectionString: databaseUrl };
  }

  const certificatePath =
    process.env.DATABASE_CA_CERT_PATH ??
    path.join(moduleDirectory, "..", "certs", "prod-ca-2021.crt");
  const certificate =
    process.env.DATABASE_CA_CERT?.replaceAll("\\n", "\n") ??
    readFileSync(certificatePath, "utf8");

  if (!certificate.includes("BEGIN CERTIFICATE")) {
    throw new Error(
      `Supabase CA certificate is missing or invalid at ${certificatePath}`,
    );
  }

  parsed.searchParams.delete("sslmode");
  return {
    connectionString: parsed.toString(),
    ssl: {
      ca: certificate,
      rejectUnauthorized: true,
    },
  };
}

export function storedRoom(
  room: StoredRoom & {
    timer?: unknown;
    narrativeTimer?: unknown;
    botTimers?: unknown;
  },
): StoredRoom {
  const {
    timer: _timer,
    narrativeTimer: _narrativeTimer,
    botTimers: _botTimers,
    ...stored
  } = room;
  return stored;
}

class JsonRoomRepository implements RoomRepository {
  readonly mode = "json" as const;
  private writeQueue = Promise.resolve();

  constructor(private readonly filePath: string) {}

  async loadAll(): Promise<StoredRoom[]> {
    try {
      return JSON.parse(await fs.readFile(this.filePath, "utf8")) as StoredRoom[];
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
  }

  async save(room: StoredRoom): Promise<void> {
    this.writeQueue = this.writeQueue.then(async () => {
      const rooms = await this.loadAll();
      const next = rooms.filter((item) => item.id !== room.id);
      next.push(room);
      await fs.mkdir(path.dirname(this.filePath), { recursive: true });
      const temporary = `${this.filePath}.tmp`;
      await fs.writeFile(temporary, JSON.stringify(next, null, 2));
      await fs.rename(temporary, this.filePath);
    });
    await this.writeQueue;
  }

  async healthCheck(): Promise<void> {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
  }
}

class PostgresRoomRepository implements RoomRepository {
  readonly mode = "postgres" as const;
  private readonly pool: Pool;
  private readonly db;

  constructor(databaseUrl: string) {
    this.pool = new Pool({
      ...postgresConnectionOptions(databaseUrl),
      max: 10,
      idleTimeoutMillis: 15_000,
    });
    this.db = drizzle(this.pool);
  }

  async loadAll(): Promise<StoredRoom[]> {
    const rows = await this.db.select().from(auctionRooms);
    return rows.map((row) => row.state as StoredRoom);
  }

  async save(room: StoredRoom): Promise<void> {
    await this.db
      .insert(auctionRooms)
      .values({
        id: room.id,
        code: room.code,
        state: room,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: auctionRooms.id,
        set: {
          code: room.code,
          state: room,
          updatedAt: new Date(),
        },
      });
  }

  async healthCheck(): Promise<void> {
    await this.db.execute(sql`select 1`);
  }

  async cleanStaleRooms(days = 30) {
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    await this.db
      .delete(auctionRooms)
      .where(lt(auctionRooms.updatedAt, cutoff));
  }
}

export function createRoomRepository(filePath: string): RoomRepository {
  if (process.env.DATABASE_URL) {
    return new PostgresRoomRepository(process.env.DATABASE_URL);
  }
  return new JsonRoomRepository(filePath);
}
