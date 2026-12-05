"use client";

import {
  ArrowRight,
  BadgeIndianRupee,
  Heart,
  Radio,
  ShieldCheck,
  Sparkles,
  TimerReset,
  Trophy,
  Users,
  Zap,
} from "lucide-react";
import type { LeagueSummary } from "@/lib/types";
import { BrandMark } from "./brand-mark";
import { CreatorSupport } from "./creator-support";

export function WelcomeScreen({
  leagues,
  connected,
  onCreate,
  onJoin,
}: {
  leagues: LeagueSummary[];
  connected: boolean;
  onCreate: () => void;
  onJoin: () => void;
}) {
  const playerCount = leagues.reduce(
    (total, league) => total + league.playerCount,
    0,
  );

  return (
    <main className="landing-shell">
      <div className="landing-glow landing-glow-left" />
      <div className="landing-glow landing-glow-right" />
      <nav className="landing-nav">
        <BrandMark />
        <div className="landing-nav-actions">
          <span className={`connection-pill ${connected ? "online" : ""}`}>
            <Radio size={13} />
            {connected ? "LIVE SERVER" : "CONNECTING"}
          </span>
          <a
            className="nav-creator"
            href="https://razorpay.me/@marideyashwanthreddy"
            target="_blank"
            rel="noopener noreferrer"
          >
            <span>Y</span>
            <strong>Back Yashwanth</strong>
            <Heart size={15} fill="currentColor" />
          </a>
          <button className="nav-ghost" onClick={onJoin}>
            Join room
          </button>
          <button className="nav-primary" onClick={onCreate}>
            Host auction <ArrowRight size={15} />
          </button>
        </div>
      </nav>

      <section className="hero-grid">
        <div className="hero-copy">
          <div className="eyebrow">
            <Sparkles size={14} />
            THE NEXT BID CHANGES EVERYTHING
          </div>
          <h1>
            Own the room.
            <span> Build the squad.</span>
          </h1>
          <p>
            Nine leagues. One live auction floor. Every player carries a hidden
            value—and only the smartest squad survives the final gavel.
          </p>
          <div className="hero-actions">
            <button className="button button-gold button-lg" onClick={onCreate}>
              Create auction room
              <ArrowRight size={18} />
            </button>
            <button className="button button-glass button-lg" onClick={onJoin}>
              Join with room code
            </button>
          </div>
          <div className="hero-trust">
            <span>
              <ShieldCheck size={15} /> Server-authoritative bids
            </span>
            <span>
              <Zap size={15} /> Realtime floor
            </span>
            <span>
              <Trophy size={15} /> Hidden points
            </span>
          </div>
        </div>

        <div className="hero-showpiece">
          <div className="stadium-beam" />
          <div className="auction-holo-card">
            <div className="holo-topline">
              <span className="live-tag">
                <i />
                AUCTION LIVE
              </span>
              <span className="mono">POT 07</span>
            </div>
            <div className="holo-player">
              <div className="holo-number">07</div>
              <div className="holo-silhouette">
                <span className="holo-head" />
                <span className="holo-body" />
                <span className="holo-bat" />
              </div>
            </div>
            <div className="holo-name">THE NEXT ICON</div>
            <div className="holo-meta">HIDDEN VALUE · LIVE BIDDING</div>
            <div className="holo-bid-row">
              <div>
                <small>OPENING BID</small>
                <strong>₹2.00 CR</strong>
              </div>
              <div className="holo-timer">
                <TimerReset size={18} />
                <span>00:15</span>
              </div>
            </div>
            <div className="holo-scan" />
          </div>
          <div className="floating-chip floating-chip-a">
            <Users size={15} />
            <span>
              <b>10</b> war rooms
            </span>
          </div>
          <div className="floating-chip floating-chip-b">
            <BadgeIndianRupee size={15} />
            <span>
              <b>₹120</b> purse
            </span>
          </div>
          <div className="floating-chip floating-chip-c">
            <ShieldCheck size={15} />
            <span>Score sealed</span>
          </div>
        </div>
      </section>

      <CreatorSupport variant="home" />

      <section className="landing-stats">
        <div>
          <strong>{leagues.length}</strong>
          <span>Global leagues</span>
        </div>
        <div>
          <strong>{playerCount.toLocaleString("en-IN")}</strong>
          <span>Players in catalog</span>
        </div>
        <div>
          <strong>&lt;150ms</strong>
          <span>Realtime target</span>
        </div>
        <div>
          <strong>100%</strong>
          <span>Hidden until final</span>
        </div>
      </section>

      <section className="league-marquee-section">
        <div className="section-kicker">
          <span>THE WORLD&apos;S BIGGEST T20 LEAGUES</span>
          <i />
        </div>
        <div className="league-marquee">
          {[...leagues, ...leagues].map((league, index) => (
            <div className="league-marquee-item" key={`${league.id}-${index}`}>
              <span>{league.flag}</span>
              <strong>{league.name}</strong>
              <small>{league.playerCount} players</small>
            </div>
          ))}
        </div>
      </section>

      <footer className="landing-footer">
        <span>
          An independent cricket auction project by <strong>Yashwanth</strong>
        </span>
        <a
          href="https://razorpay.me/@marideyashwanthreddy"
          target="_blank"
          rel="noopener noreferrer"
        >
          <Heart size={15} fill="currentColor" />
          Back the creator
        </a>
      </footer>
    </main>
  );
}
