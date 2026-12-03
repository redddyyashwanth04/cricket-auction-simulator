"use client";

import { io, type Socket } from "socket.io-client";

const storageKeys = {
  clientId: "auction-pro-client-id",
  name: "auction-pro-manager-name",
};

function secureId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `guest-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function getClientId(): string {
  if (typeof window === "undefined") return "server";
  const existing = window.localStorage.getItem(storageKeys.clientId);
  if (existing) return existing;
  const created = secureId();
  window.localStorage.setItem(storageKeys.clientId, created);
  return created;
}

export function getSavedName(): string {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(storageKeys.name) ?? "";
}

export function saveName(name: string) {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(storageKeys.name, name);
  }
}

let sharedSocket: Socket | null = null;

export function getSocket(): Socket {
  if (!sharedSocket) {
    const clientId = getClientId();
    sharedSocket = io(
      process.env.NEXT_PUBLIC_REALTIME_URL ?? "http://localhost:4001",
      {
        autoConnect: false,
        transports: ["websocket"],
        auth: { clientId },
        reconnection: true,
        reconnectionDelay: 250,
        reconnectionDelayMax: 1500,
        timeout: 5000,
      },
    );
  }
  return sharedSocket;
}

export type Ack<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export function emitWithAck<T>(
  event: string,
  payload: unknown,
  timeoutMs = 5000,
): Promise<T> {
  const socket = getSocket();
  return new Promise((resolve, reject) => {
    if (!socket.connected) socket.connect();
    const timer = window.setTimeout(
      () => reject(new Error("The auction server did not respond.")),
      timeoutMs,
    );
    socket.emit(event, payload, (response: Ack<T>) => {
      window.clearTimeout(timer);
      if (response?.ok) resolve(response.data);
      else reject(new Error(response?.error ?? "Request failed."));
    });
  });
}
