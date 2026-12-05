import type { StoredRoom } from "./engine.js";

export type RoomRepository = {
  readonly mode: "memory";
  loadAll(): Promise<StoredRoom[]>;
  save(_room: StoredRoom): Promise<void>;
  healthCheck(): Promise<void>;
};

class MemoryRoomRepository implements RoomRepository {
  readonly mode = "memory" as const;

  async loadAll(): Promise<StoredRoom[]> {
    return [];
  }

  async save(_room: StoredRoom): Promise<void> {}

  async healthCheck(): Promise<void> {}
}

export function createRoomRepository(): RoomRepository {
  return new MemoryRoomRepository();
}
