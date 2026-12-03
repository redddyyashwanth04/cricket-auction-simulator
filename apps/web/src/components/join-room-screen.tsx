"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, KeyRound, Radio } from "lucide-react";
import { BrandMark } from "./brand-mark";

export function JoinRoomScreen({
  initialName,
  initialCode,
  loading,
  onBack,
  onJoin,
}: {
  initialName: string;
  initialCode?: string;
  loading: boolean;
  onBack: () => void;
  onJoin: (code: string, name: string) => Promise<void>;
}) {
  const [code, setCode] = useState(initialCode ?? "");
  const [name, setName] = useState(initialName);

  return (
    <main className="join-shell">
      <div className="form-topbar">
        <BrandMark compact />
        <button className="back-link" onClick={onBack}>
          <ArrowLeft size={15} /> Back to arena
        </button>
      </div>
      <section className="join-panel">
        <div className="join-visual">
          <div className="join-ring join-ring-one" />
          <div className="join-ring join-ring-two" />
          <div className="join-center">
            <KeyRound size={34} />
          </div>
          <span className="join-live-dot" />
        </div>
        <div className="eyebrow">
          <Radio size={14} /> JOIN A LIVE TABLE
        </div>
        <h1>Your seat is waiting.</h1>
        <p>
          Enter the room code shared by the administrator, then choose an open
          franchise.
        </p>
        <label className="field">
          <span>Your manager name</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Your name"
          />
        </label>
        <label className="field room-code-field">
          <span>Room code</span>
          <input
            value={code}
            onChange={(event) =>
              setCode(event.target.value.toUpperCase().replace(/\s/g, ""))
            }
            maxLength={7}
            placeholder="GA5XK2"
          />
        </label>
        <button
          className="button button-gold button-lg full-width"
          disabled={loading || code.length < 5 || !name.trim()}
          onClick={() => onJoin(code.trim().toUpperCase(), name.trim())}
        >
          {loading ? "Joining room..." : "Enter the auction room"}
          <ArrowRight size={18} />
        </button>
        <small className="secure-note">
          Your room state is delivered over an authoritative WebSocket.
        </small>
      </section>
    </main>
  );
}
