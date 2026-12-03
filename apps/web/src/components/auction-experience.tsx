"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  PublicRoom,
  SoldCelebration,
  ViewerState,
} from "@auction/game-core";
import { CheckCircle2, XCircle } from "lucide-react";
import {
  emitWithAck,
  getSavedName,
  getSocket,
  saveName,
} from "@/lib/auction-client";
import type {
  CreateRoomPayload,
  LeagueSummary,
  RoomView,
} from "@/lib/types";
import { CreateRoomScreen } from "./create-room-screen";
import { JoinRoomScreen } from "./join-room-screen";
import { RoomExperience } from "./room-experience";
import { WelcomeScreen } from "./welcome-screen";

type Screen = "welcome" | "create" | "join" | "room";

type Toast = {
  message: string;
  tone: "success" | "error";
};

export function AuctionExperience({
  leagues,
}: {
  leagues: LeagueSummary[];
}) {
  const [screen, setScreen] = useState<Screen>("welcome");
  const [room, setRoom] = useState<PublicRoom | null>(null);
  const [viewer, setViewer] = useState<ViewerState | null>(null);
  const [managerName, setManagerName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [announcedSale, setAnnouncedSale] =
    useState<SoldCelebration | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const toastTimer = useRef<number | null>(null);
  const saleTimer = useRef<number | null>(null);

  const showToast = useCallback((message: string, tone: Toast["tone"]) => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    setToast({ message, tone });
    toastTimer.current = window.setTimeout(() => setToast(null), 3600);
  }, []);

  useEffect(() => {
    const hydrateTimer = window.setTimeout(() => {
      setManagerName(getSavedName());
      setConnected(socket.connected);
      const params = new URLSearchParams(window.location.search);
      const code = params.get("room");
      if (code) {
        setInviteCode(code.toUpperCase());
        setScreen("join");
      }
    }, 0);

    const socket = getSocket();
    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    const onRoomState = (payload: { room: PublicRoom }) => {
      setRoom(payload.room);
    };
    const onPlayerSold = (payload: {
      roomId: string;
      sale: SoldCelebration;
    }) => {
      if (saleTimer.current) window.clearTimeout(saleTimer.current);
      setAnnouncedSale(payload.sale);
      saleTimer.current = window.setTimeout(
        () => setAnnouncedSale(null),
        3400,
      );
      setRoom((current) =>
        current?.id === payload.roomId
          ? { ...current, soldCelebration: payload.sale }
          : current,
      );
    };
    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("room:state", onRoomState);
    socket.on("auction:sold", onPlayerSold);
    if (!socket.connected) socket.connect();

    return () => {
      window.clearTimeout(hydrateTimer);
      if (saleTimer.current) window.clearTimeout(saleTimer.current);
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("room:state", onRoomState);
      socket.off("auction:sold", onPlayerSold);
    };
  }, []);

  async function perform<T>(
    task: () => Promise<T>,
    successMessage?: string,
  ): Promise<T | null> {
    setLoading(true);
    try {
      const result = await task();
      if (successMessage) showToast(successMessage, "success");
      return result;
    } catch (error) {
      showToast((error as Error).message, "error");
      return null;
    } finally {
      setLoading(false);
    }
  }

  async function createRoom(payload: CreateRoomPayload) {
    const result = await perform(
      () =>
        emitWithAck<RoomView>("room:create", {
          name: payload.name,
          teamName: payload.teamName,
          franchiseId: payload.franchiseId,
          settings: payload.settings,
        }),
    );
    if (!result) return;
    saveName(payload.name);
    setManagerName(payload.name);
    setRoom(result.room);
    setViewer(result.viewer);
    setScreen("room");
    showToast(`Room ${result.room.code} is ready.`, "success");
  }

  async function joinRoom(code: string, name: string) {
    const result = await perform(() =>
      emitWithAck<RoomView>("room:join", {
        code,
        name,
      }),
    );
    if (!result) return;
    saveName(name);
    setManagerName(name);
    setRoom(result.room);
    setViewer(result.viewer);
    setScreen("room");
    showToast(`Joined ${result.room.code}.`, "success");
  }

  async function claimTeam(teamId: string) {
    if (!room) return;
    const result = await perform(() =>
      emitWithAck<RoomView>("team:claim", {
        code: room.code,
        teamId,
        name: managerName || "Manager",
      }),
    );
    if (!result) return;
    setRoom(result.room);
    setViewer(result.viewer);
    showToast("Your team is ready.", "success");
  }

  async function renameTeam(teamId: string, name: string) {
    if (!room) return false;
    try {
      const result = await emitWithAck<RoomView>("team:rename", {
        code: room.code,
        teamId,
        name,
      });
      setRoom(result.room);
      setViewer(result.viewer);
      showToast("Team name updated.", "success");
      return true;
    } catch (error) {
      showToast((error as Error).message, "error");
      return false;
    }
  }

  async function roomAction(event: string, successMessage?: string) {
    if (!room) return;
    const result = await perform(
      () =>
        emitWithAck<{ room: PublicRoom }>(event, {
          code: room.code,
        }),
      successMessage,
    );
    if (result?.room) setRoom(result.room);
  }

  async function updateSettings(settings: {
    timerSeconds?: number;
    purse?: number;
    auctionStyle?: "duel" | "open";
  }) {
    if (!room) return;
    const result = await perform(
      () =>
        emitWithAck<{ room: PublicRoom }>("admin:update", {
          code: room.code,
          ...settings,
        }),
      "Room settings updated.",
    );
    if (result?.room) setRoom(result.room);
  }

  function leaveRoom() {
    if (room) getSocket().emit("room:leave", { code: room.code });
    setRoom(null);
    setViewer(null);
    setScreen("welcome");
  }

  const league = room
    ? (leagues.find((item) => item.id === room.settings.leagueId) ??
      leagues[0])
    : null;

  return (
    <>
      {screen === "welcome" && (
        <WelcomeScreen
          leagues={leagues}
          connected={connected}
          onCreate={() => setScreen("create")}
          onJoin={() => setScreen("join")}
        />
      )}
      {screen === "create" && (
        <CreateRoomScreen
          leagues={leagues}
          initialName={managerName}
          loading={loading}
          onBack={() => setScreen("welcome")}
          onCreate={createRoom}
        />
      )}
      {screen === "join" && (
        <JoinRoomScreen
          initialName={managerName}
          initialCode={inviteCode}
          loading={loading}
          onBack={() => setScreen("welcome")}
          onJoin={joinRoom}
        />
      )}
      {screen === "room" && room && viewer && league && (
        <RoomExperience
          room={room}
          viewer={viewer}
          league={league}
          managerName={managerName}
          announcedSale={announcedSale}
          connected={connected}
          loading={loading}
          onLeave={leaveRoom}
          onClaimTeam={claimTeam}
          onRenameTeam={renameTeam}
          onStart={() => roomAction("auction:start", "The auction is live.")}
          onBid={() => roomAction("auction:bid")}
          onPass={() => roomAction("auction:pass")}
          onPause={() =>
            roomAction(
              "admin:pause",
              room.paused ? "Bidding resumed." : "Bidding paused.",
            )
          }
          onEnd={() =>
            roomAction("admin:end", "The auction is complete.")
          }
          onCancel={() =>
            roomAction("admin:cancel", "Room closed without declaring results.")
          }
          onUpdateSettings={updateSettings}
        />
      )}

      {toast && (
        <div className={`app-toast ${toast.tone}`}>
          {toast.tone === "success" ? (
            <CheckCircle2 size={17} />
          ) : (
            <XCircle size={17} />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </>
  );
}
