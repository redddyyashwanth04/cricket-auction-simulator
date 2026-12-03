"use client";

import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  CircleDollarSign,
  LockKeyhole,
  Radio,
  Sparkles,
  Swords,
  Timer,
  Users,
  UsersRound,
} from "lucide-react";
import type { LeagueId } from "@auction/game-core";
import type {
  CreateRoomPayload,
  LeagueSummary,
} from "@/lib/types";
import { BrandMark } from "./brand-mark";

const pursePresets = [80, 100, 120, 150, 200];

export function CreateRoomScreen({
  leagues,
  initialName,
  loading,
  onBack,
  onCreate,
}: {
  leagues: LeagueSummary[];
  initialName: string;
  loading: boolean;
  onBack: () => void;
  onCreate: (payload: CreateRoomPayload) => Promise<void>;
}) {
  const [name, setName] = useState(initialName);
  const [leagueId, setLeagueId] = useState<LeagueId>("ipl");
  const [purse, setPurse] = useState(120);
  const [timerSeconds, setTimerSeconds] = useState(15);
  const [teamCount, setTeamCount] = useState(10);
  const [maxMembers, setMaxMembers] = useState(1);
  const [auctionStyle, setAuctionStyle] = useState<"duel" | "open">("duel");
  const [botFill, setBotFill] = useState(true);
  const [franchiseIndex, setFranchiseIndex] = useState(0);

  const league = leagues.find((item) => item.id === leagueId) ?? leagues[0];
  const franchise = league.franchises[franchiseIndex] ?? league.franchises[0];
  const [teamName, setTeamName] = useState(`${franchise.s} Commanders`);

  const effectiveTeamCount = Math.min(teamCount, league.franchises.length);
  const teamNamePreview = useMemo(
    () => teamName.trim() || `${franchise.s} Commanders`,
    [franchise.s, teamName],
  );

  function changeLeague(nextId: LeagueId) {
    const nextLeague = leagues.find((item) => item.id === nextId) ?? leagues[0];
    setLeagueId(nextId);
    setFranchiseIndex(0);
    setTeamCount(nextLeague.franchises.length);
    setTeamName(`${nextLeague.franchises[0]?.s ?? "NEW"} Commanders`);
  }

  function changeFranchise(index: number) {
    setFranchiseIndex(index);
    setTeamName(`${league.franchises[index].s} Commanders`);
  }

  async function submit() {
    if (!name.trim()) return;
    await onCreate({
      name: name.trim(),
      teamName: teamNamePreview,
      franchiseId: franchise.id,
      settings: {
        leagueId,
        purse,
        timerSeconds,
        teamCount: effectiveTeamCount,
        auctionStyle,
        maxMembers,
        botFill,
      },
    });
  }

  return (
    <main className="form-shell">
      <div className="form-topbar">
        <BrandMark compact />
        <button className="back-link" onClick={onBack}>
          <ArrowLeft size={15} />
          Back to arena
        </button>
      </div>

      <div className="wizard-progress">
        <span className="active">01</span>
        <i />
        <span className="active">02</span>
        <i />
        <span className="active">03</span>
        <small>Room setup</small>
      </div>

      <section className="setup-grid">
        <div className="setup-main">
          <div className="setup-heading">
            <div className="eyebrow">
              <Radio size={14} />
              ADMINISTRATOR SETUP
            </div>
            <h1>Build your auction room.</h1>
            <p>
              Set the stage, choose your league, and take your seat at the
              table. You can manage the room and play at the same time.
            </p>
          </div>

          <div className="setup-card">
            <div className="field-grid two">
              <label className="field">
                <span>Your manager name</span>
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Your name"
                />
              </label>
              <label className="field">
                <span>Your team name</span>
                <input
                  value={teamName}
                  onChange={(event) => setTeamName(event.target.value)}
                  placeholder="Team name"
                />
              </label>
            </div>

            <div className="field">
              <span>
                <Users size={14} />
                Managers per franchise
              </span>
              <div className="coowner-capacity">
                {[1, 2, 3].map((capacity) => (
                  <button
                    type="button"
                    key={capacity}
                    className={maxMembers === capacity ? "selected" : ""}
                    onClick={() => setMaxMembers(capacity)}
                  >
                    <strong>{capacity}</strong>
                    <span>
                      {capacity === 1
                        ? "Solo manager"
                        : `${capacity} shared managers`}
                    </span>
                  </button>
                ))}
              </div>
              <small className="field-hint">
                Shared managers can see the room together, but only one can
                place the team&apos;s current bid.
              </small>
            </div>

            <div className="field">
              <span>League</span>
              <div className="league-picker">
                {leagues.map((item) => (
                  <button
                    key={item.id}
                    className={leagueId === item.id ? "selected" : ""}
                    onClick={() => changeLeague(item.id)}
                    type="button"
                  >
                    <b>{item.flag}</b>
                    <span>{item.name}</span>
                    <small>{item.playerCount} players</small>
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <span>Your franchise</span>
              <div className="franchise-picker">
                {league.franchises.map((item, index) => (
                  <button
                    key={item.id}
                    type="button"
                    className={franchiseIndex === index ? "selected" : ""}
                    onClick={() => changeFranchise(index)}
                    style={
                      {
                        "--team-accent": item.bg,
                        "--team-text": item.tc,
                      } as React.CSSProperties
                    }
                  >
                    <i>{item.s}</i>
                    <span>{item.n}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="field-grid two">
              <div className="field">
                <span>
                  <CircleDollarSign size={14} />
                  Auction purse
                </span>
                <div className="preset-row">
                  {pursePresets.map((amount) => (
                    <button
                      type="button"
                      key={amount}
                      className={purse === amount ? "selected" : ""}
                      onClick={() => setPurse(amount)}
                    >
                      ₹{amount}
                    </button>
                  ))}
                </div>
                <div className="range-field">
                  <input
                    type="range"
                    min="20"
                    max="300"
                    step="5"
                    value={purse}
                    onChange={(event) => setPurse(Number(event.target.value))}
                  />
                  <strong>₹{purse} Cr</strong>
                </div>
              </div>

              <div className="field">
                <span>
                  <Timer size={14} />
                  Shot clock
                </span>
                <div className="range-field prominent">
                  <input
                    type="range"
                    min="8"
                    max="30"
                    step="1"
                    value={timerSeconds}
                    onChange={(event) =>
                      setTimerSeconds(Number(event.target.value))
                    }
                  />
                  <strong>{timerSeconds}s</strong>
                </div>
                <small className="field-hint">
                  A late bid resets the full clock.
                </small>
              </div>
            </div>

            <div className="field-grid two">
              <div className="field">
                <span>
                  <Users size={14} />
                  Franchises
                </span>
                <div className="range-field">
                  <input
                    type="range"
                    min="2"
                    max={league.franchises.length}
                    value={effectiveTeamCount}
                    onChange={(event) =>
                      setTeamCount(Number(event.target.value))
                    }
                  />
                  <strong>{effectiveTeamCount}</strong>
                </div>
              </div>
            </div>

            <div className="field">
              <span>
                <Sparkles size={14} />
                Auction bidding mode
              </span>
              <div className="bidding-mode-grid">
                <button
                  type="button"
                  className={`bidding-mode-card${auctionStyle === "duel" ? " selected" : ""}`}
                  onClick={() => setAuctionStyle("duel")}
                >
                  <span className="mode-icon">
                    <Swords size={21} />
                  </span>
                  <span className="mode-copy">
                    <strong>Two-way duel</strong>
                    <small>
                      Only two teams can hold the bidding ring. A new team may
                      enter when one of them passes.
                    </small>
                  </span>
                  <i className="mode-radio" />
                </button>
                <button
                  type="button"
                  className={`bidding-mode-card${auctionStyle === "open" ? " selected" : ""}`}
                  onClick={() => setAuctionStyle("open")}
                >
                  <span className="mode-icon">
                    <UsersRound size={21} />
                  </span>
                  <span className="mode-copy">
                    <strong>Open floor</strong>
                    <small>
                      Every eligible franchise can bid at any time. Best for
                      fast auctions with larger groups.
                    </small>
                  </span>
                  <i className="mode-radio" />
                </button>
              </div>
            </div>

            <button
              type="button"
              className={`toggle-row ${botFill ? "on" : ""}`}
              onClick={() => setBotFill((current) => !current)}
            >
              <span className="toggle-icon">
                <Bot size={17} />
              </span>
              <span>
                <strong>Fill open teams with AI</strong>
                <small>Humans can reclaim an AI team before the auction.</small>
              </span>
              <i className="toggle-switch" />
            </button>
          </div>
        </div>

        <aside className="setup-preview">
          <div className="preview-kicker">ROOM PREVIEW</div>
          <div
            className="preview-team-card"
            style={
              {
                "--team-accent": franchise.bg,
                "--team-text": franchise.tc,
              } as React.CSSProperties
            }
          >
            <div className="preview-team-stripe" />
            <div className="preview-crest">{franchise.s}</div>
            <div>
              <small>{league.full}</small>
              <h2>{teamNamePreview}</h2>
              <p>{name || "Your manager name"}</p>
            </div>
          </div>
          <div className="preview-detail-list">
            <div>
              <span>Purse</span>
              <strong>₹{purse} Cr</strong>
            </div>
            <div>
              <span>Shot clock</span>
              <strong>{timerSeconds} sec</strong>
            </div>
            <div>
              <span>Teams</span>
              <strong>{effectiveTeamCount} franchises</strong>
            </div>
            <div>
              <span>Managers / team</span>
              <strong>{maxMembers}</strong>
            </div>
            <div>
              <span>Mode</span>
              <strong>
                {auctionStyle === "duel" ? "Two-way duel" : "Open floor"}
              </strong>
            </div>
          </div>
          <div className="sealed-score-note">
            <span className="sealed-score-icon">
              <LockKeyhole size={16} />
            </span>
            <div>
              <strong>Hidden points are sealed</strong>
              <p>
                Every new room creates a fresh player valuation. Nobody sees
                scores until the auction ends.
              </p>
            </div>
          </div>
          <button
            className="button button-gold button-lg full-width"
            onClick={submit}
            disabled={loading || !name.trim()}
          >
            {loading ? "Opening room..." : "Open auction room"}
            <ArrowRight size={18} />
          </button>
        </aside>
      </section>
    </main>
  );
}
