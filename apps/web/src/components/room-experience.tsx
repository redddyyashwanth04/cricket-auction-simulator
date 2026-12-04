"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowLeft,
  BadgeIndianRupee,
  Bot,
  Check,
  ChevronDown,
  CircleDollarSign,
  Clipboard,
  Crown,
  Gavel,
  Hand,
  HandCoins,
  Heart,
  ListTree,
  LoaderCircle as Loader,
  LockKeyhole,
  Pause,
  Play,
  Radio,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
  StopCircle,
  Timer,
  Trophy,
  UserRound,
  Users,
  Zap,
} from "lucide-react";
import type {
  CurrentPool,
  Player,
  PublicRoom,
  SoldCelebration,
  Team,
  TeamResult,
  ViewerState,
} from "@auction/game-core";
import type { LeagueSummary } from "@/lib/types";
import { BrandMark } from "./brand-mark";
import { PlayerPortrait } from "./player-portrait";
import { SoldCelebration as SoldCelebrationOverlay } from "./sold-celebration";

type Tab = "floor" | "pool" | "squads" | "feed";

const roleShort: Record<Player["role"], string> = {
  Batter: "BAT",
  Bowler: "BOWL",
  "All-rounder": "AR",
  "WK-Batter": "WK",
};
const SALE_REVEAL_MS = 3200;
const squadRoleSections: Array<{
  role: Player["role"];
  label: string;
  short: string;
}> = [
  { role: "Batter", label: "Batters", short: "BAT" },
  { role: "WK-Batter", label: "Wicketkeepers", short: "WK" },
  { role: "All-rounder", label: "All-rounders", short: "AR" },
  { role: "Bowler", label: "Bowlers", short: "BOWL" },
];

function useClock(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(timer);
  }, [active]);
  return now;
}

function formatMoney(value: number) {
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 2,
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
  }).format(value);
}

function nextBidValue(room: PublicRoom) {
  if (!room.leaderTeamId) return room.currentBid;
  const increment =
    room.currentBid < 1 ? 0.1 : room.currentBid < 15 ? 0.25 : 0.5;
  return Math.round((room.currentBid + increment) * 100) / 100;
}

function canTeamBid(
  room: PublicRoom,
  team: Team,
  nextBid: number,
  league: LeagueSummary,
) {
  if (room.status !== "live" || room.paused || !room.currentPlayer) return false;
  if (team.id === room.leaderTeamId) return false;
  if (nextBid > (team.maximumBid ?? team.purse)) return false;
  if (team.squad.length >= league.rules.maxSquad) return false;
  const currentPlayer = room.currentPlayer;
  if (!currentPlayer) return false;
  if (
    !league.homeFlags.includes(currentPlayer.c) &&
    team.squad.filter((player) => !league.homeFlags.includes(player.c)).length >=
      league.rules.maxForeign
  ) {
    return false;
  }
  if (
    team.squad.length + 1 >= league.rules.maxSquad &&
    team.squad.filter((player) => !player.capped).length +
      (currentPlayer.capped ? 0 : 1) <
      league.rules.minUncapped
  ) {
    return false;
  }
  if (
    room.settings.auctionStyle === "duel" &&
    !room.activeTeamIds.includes(team.id) &&
    room.activeTeamIds.length >= 2
  ) {
    return false;
  }
  return true;
}

export function RoomExperience({
  room,
  viewer,
  league,
  managerName,
  announcedSale,
  connected,
  loading,
  onLeave,
  onClaimTeam,
  onRenameTeam,
  onStart,
  onBid,
  onPass,
  onPause,
  onEnd,
  onCancel,
  onUpdateSettings,
}: {
  room: PublicRoom;
  viewer: ViewerState;
  league: LeagueSummary;
  managerName: string;
  announcedSale: SoldCelebration | null;
  connected: boolean;
  loading: boolean;
  onLeave: () => void;
  onClaimTeam: (teamId: string) => Promise<void>;
  onRenameTeam: (teamId: string, name: string) => Promise<boolean>;
  onStart: () => Promise<void>;
  onBid: () => Promise<void>;
  onPass: () => Promise<void>;
  onPause: () => Promise<void>;
  onEnd: () => Promise<void>;
  onCancel: () => Promise<void>;
  onUpdateSettings: (settings: {
    timerSeconds?: number;
    purse?: number;
    auctionStyle?: "duel" | "open";
  }) => Promise<void>;
}) {
  const [tab, setTab] = useState<Tab>("floor");
  const [adminOpen, setAdminOpen] = useState(false);
  const [dismissedPool, setDismissedPool] = useState<string | null>(null);
  const [settingsTimer, setSettingsTimer] = useState(room.settings.timerSeconds);
  const [settingsPurse, setSettingsPurse] = useState(room.settings.purse);
  const [settingsStyle, setSettingsStyle] = useState(room.settings.auctionStyle);
  const now = useClock(
    room.status === "live" || Boolean(room.soldCelebration),
  );
  const myTeam = room.teams.find((team) => team.id === viewer.teamId) ?? null;
  const leaderTeam =
    room.teams.find((team) => team.id === room.leaderTeamId) ?? null;
  const nextBid = nextBidValue(room);
  const timeLeft =
    room.endsAt && room.status === "live"
      ? Math.max(0, Math.ceil((room.endsAt - now) / 1000))
      : 0;
  const fallbackSale =
    room.status === "live" &&
    room.soldCelebration &&
    now - room.soldCelebration.soldAt < SALE_REVEAL_MS
      ? room.soldCelebration
      : null;
  const activeSale = announcedSale ?? fallbackSale;
  const recentBids = room.events
    .filter((event) => /raised the bid to/i.test(event.message))
    .slice(-5)
    .reverse();

  async function copyInvite() {
    const link = `${window.location.origin}?room=${encodeURIComponent(room.code)}`;
    await navigator.clipboard.writeText(link);
  }

  return (
    <main className="room-shell">
      <header className="room-topbar">
        <div className="room-brand">
          <BrandMark compact />
          <div className="creator-support">
            <span className="creator-copy">
              CREATED BY <strong>YASHWANTH</strong>
            </span>
            <a
              className="creator-support-link"
              href="https://razorpay.me/@marideyashwanthreddy"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Support Yashwanth on Razorpay"
            >
              <Heart size={14} fill="currentColor" />
              <span>Support</span>
            </a>
          </div>
        </div>
        <div className="room-identity">
          <span className="league-label">
            {league.flag} {league.name}
          </span>
          <button className="room-code" onClick={copyInvite} title="Copy invite">
            <span>{room.code}</span>
            <Clipboard size={14} />
          </button>
          <span className={`status-pill status-${room.status}`}>
            <i />
            {room.status === "lobby"
              ? "WAITING ROOM"
              : room.status === "live"
                ? room.paused
                  ? "AUCTION PAUSED"
                  : "AUCTION LIVE"
                : room.status === "completed"
                  ? "FINAL RESULT"
                  : "ROOM CLOSED"}
          </span>
        </div>
        <div className="room-user-actions">
          <span className={`connection-pill ${connected ? "online" : ""}`}>
            <Radio size={12} />
            {connected ? "LIVE" : "RECONNECTING"}
          </span>
          {viewer.isAdmin &&
            room.status !== "completed" &&
            room.status !== "cancelled" && (
            <button
              className="icon-text-button admin-button"
              onClick={() => {
                setSettingsTimer(room.settings.timerSeconds);
                setSettingsPurse(room.settings.purse);
                setSettingsStyle(room.settings.auctionStyle);
                setAdminOpen(true);
              }}
            >
              <ShieldCheck size={16} />
              Admin
            </button>
          )}
          <button className="icon-button" onClick={onLeave} title="Leave room">
            <ArrowLeft size={17} />
          </button>
        </div>
      </header>

      {room.status === "lobby" ? (
        <Lobby
          room={room}
          viewer={viewer}
          league={league}
          myTeam={myTeam}
          managerName={managerName}
          loading={loading}
          onClaimTeam={onClaimTeam}
          onRenameTeam={onRenameTeam}
          onStart={onStart}
        />
      ) : room.status === "completed" && room.result ? (
        <Results room={room} results={room.result} league={league} myTeam={myTeam} />
      ) : room.status === "cancelled" ? (
        <CancelledRoom room={room} onLeave={onLeave} />
      ) : (
        <div className="auction-page">
          <section className="auction-topline">
            <div>
              <span className="auction-mode">
                {room.settings.auctionStyle === "duel"
                  ? "TWO-WAY DUEL"
                  : "OPEN FLOOR"}
              </span>
              <h1>{league.full}</h1>
            </div>
            <div className="auction-numbers">
              <AuctionMetric
                icon={<Users size={15} />}
                label="Franchises"
                value={room.teams.length.toString()}
              />
              <AuctionMetric
                icon={<Gavel size={15} />}
                label="Sold"
                value={room.soldCount.toString()}
              />
              <AuctionMetric
                icon={<Activity size={15} />}
                label="Queue"
                value={room.queueRemaining.toString()}
              />
            </div>
          </section>

          <div className="auction-room-grid">
            <aside className="team-rail">
              <div className="rail-heading">
                <span>WAR ROOMS</span>
                <small>{room.teams.length}</small>
              </div>
              <div className="rail-list">
                {room.teams.map((team) => {
                  const previous = room.teams.find(
                    (candidate) => candidate.id === room.leaderTeamId,
                  );
                  return (
                    <TeamRailCard
                      key={team.id}
                      team={team}
                      league={league}
                      leading={team.id === room.leaderTeamId}
                      inRing={room.activeTeamIds.includes(team.id)}
                      passed={room.droppedTeamIds.includes(team.id)}
                      mine={team.id === viewer.teamId}
                      previousLeader={previous?.id ?? null}
                    />
                  );
                })}
              </div>
            </aside>

            <section className="auction-center">
              <div className="room-tabs">
                <button
                  className={tab === "floor" ? "active" : ""}
                  onClick={() => setTab("floor")}
                >
                  <Gavel size={15} /> Auction floor
                </button>
                <button
                  className={tab === "pool" ? "active" : ""}
                  onClick={() => setTab("pool")}
                >
                  <ListTree size={15} /> Pool
                </button>
                <button
                  className={tab === "squads" ? "active" : ""}
                  onClick={() => setTab("squads")}
                >
                  <Users size={15} /> Squads
                </button>
                <button
                  className={tab === "feed" ? "active" : ""}
                  onClick={() => setTab("feed")}
                >
                  <Activity size={15} /> Live feed
                </button>
              </div>

              {tab === "floor" && (
                <AuctionFloor
                  room={room}
                  league={league}
                  myTeam={myTeam}
                  viewer={viewer}
                  nextBid={nextBid}
                  timeLeft={timeLeft}
                  onBid={onBid}
                  onPass={onPass}
                  loading={loading}
                />
              )}
              {tab === "pool" && (
                <PoolExplorer
                  room={room}
                  league={league}
                  currentPlayerId={room.currentPlayer?.id ?? null}
                />
              )}
              {tab === "squads" && (
                <SquadsView
                  room={room}
                  viewer={viewer}
                  league={league}
                />
              )}
              {tab === "feed" && <FeedView room={room} />}
            </section>

            <aside className="auction-insight">
              <div className="insight-card pulse-card">
                <div className="insight-heading-row">
                  <div className="insight-title">
                    <Zap size={17} />
                    LIVE PULSE
                  </div>
                  <span className="live-bidder-count">
                    <i />
                    {room.activeTeamIds.length} bidding
                  </span>
                </div>
                <div className="leader-box">
                  <small>HIGHEST BID</small>
                  <strong>₹{formatMoney(room.currentBid)} Cr</strong>
                  <span className="leader-team-line">
                    <i
                      style={{
                        background: leaderTeam?.accent ?? "#596476",
                      }}
                    />
                    {leaderTeam?.name ?? "Awaiting opening bid"}
                  </span>
                </div>
                <div className="pulse-meter">
                  {Array.from({ length: 18 }, (_, index) => (
                    <i
                      key={index}
                      style={{
                        animationDelay: `${index * 70}ms`,
                        height: `${18 + ((index * 17) % 28)}%`,
                      }}
                    />
                  ))}
                </div>
                <div className="bid-trail">
                  {recentBids.map((event) => {
                    const match = event.message.match(
                      /^(.*?)(?:\s+AI)?\s+raised the bid to ₹([\d.]+)/i,
                    );
                    const team = match?.[1] ?? "Franchise";
                    const amount = match?.[2] ?? "0";
                    return (
                      <div className="bid-history-row" key={event.id}>
                        <i />
                        <span>{team}</span>
                        <b>₹{amount} Cr</b>
                        <time>
                          {new Date(event.createdAt).toLocaleTimeString("en-IN", {
                            minute: "2-digit",
                            second: "2-digit",
                          })}
                        </time>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="insight-card compact-feed feed-card">
                <div className="insight-heading-row">
                  <div className="insight-title">
                    <Radio size={17} />
                    FLOOR FEED
                  </div>
                  <span className="feed-live-label">LIVE</span>
                </div>
                {room.events
                  .slice(-6)
                  .reverse()
                  .map((event) => (
                    <div className="mini-event" key={event.id}>
                      <span className={`event-icon tone-${event.tone ?? "neutral"}`}>
                        {event.type === "player-sold" ? (
                          <Trophy size={13} />
                        ) : event.type === "bid" ? (
                          <Gavel size={13} />
                        ) : (
                          <Sparkles size={13} />
                        )}
                      </span>
                      <div>
                        <p>{event.message}</p>
                        <time>
                          {new Date(event.createdAt).toLocaleTimeString("en-IN", {
                            minute: "2-digit",
                            second: "2-digit",
                          })}
                        </time>
                      </div>
                    </div>
                  ))}
              </div>
            </aside>
          </div>
        </div>
      )}

      {activeSale && (
        <SoldCelebrationOverlay sale={activeSale} />
      )}

      {room.status === "live" &&
        room.currentPool &&
        dismissedPool !== room.currentPool.name && (
          <PoolSpotlight
            pool={room.currentPool}
            currentPlayerId={room.currentPlayer?.id ?? null}
            onClose={() => setDismissedPool(room.currentPool?.name ?? null)}
          />
        )}

      {adminOpen && (
        <AdminPanel
          room={room}
          timer={settingsTimer}
          purse={settingsPurse}
          styleValue={settingsStyle}
          loading={loading}
          onTimerChange={setSettingsTimer}
          onPurseChange={setSettingsPurse}
          onStyleChange={setSettingsStyle}
          onClose={() => setAdminOpen(false)}
          onPause={onPause}
          onEnd={async () => {
            await onEnd();
            setAdminOpen(false);
          }}
          onCancel={async () => {
            await onCancel();
            setAdminOpen(false);
          }}
          onApply={async () => {
            await onUpdateSettings({
              timerSeconds: settingsTimer,
              purse: settingsPurse,
              auctionStyle: settingsStyle,
            });
          }}
        />
      )}
    </main>
  );
}

function Lobby({
  room,
  viewer,
  league,
  myTeam,
  managerName,
  loading,
  onClaimTeam,
  onRenameTeam,
  onStart,
}: {
  room: PublicRoom;
  viewer: ViewerState;
  league: LeagueSummary;
  myTeam: Team | null;
  managerName: string;
  loading: boolean;
  onClaimTeam: (teamId: string) => Promise<void>;
  onRenameTeam: (teamId: string, name: string) => Promise<boolean>;
  onStart: () => Promise<void>;
}) {
  const [lobbyTab, setLobbyTab] = useState<"teams" | "invite">("teams");
  const [copied, setCopied] = useState<string | null>(null);
  const [renamingTeam, setRenamingTeam] = useState<string | null>(null);
  const [teamNameDraft, setTeamNameDraft] = useState("");
  const [renaming, setRenaming] = useState(false);
  const inviteUrl =
    typeof window === "undefined"
      ? ""
      : `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(room.code)}`;
  const inviteMessage = `Join my cricket auction room: ${room.code}${inviteUrl ? `\n${inviteUrl}` : ""}`;

  async function copyValue(value: string, key: string) {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const input = document.createElement("textarea");
      input.value = value;
      input.style.position = "fixed";
      input.style.opacity = "0";
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      input.remove();
    }
    setCopied(key);
    window.setTimeout(() => setCopied(null), 1800);
  }

  async function shareInvite() {
    if (navigator.share) {
      try {
        await navigator.share({
          title: "The Auction Room",
          text: `Join room ${room.code}`,
          url: inviteUrl,
        });
        return;
      } catch {
        // The participant cancelled the native share sheet.
      }
    }
    await copyValue(inviteMessage, "message");
  }

  return (
    <div className="lobby-page">
      <section className="lobby-hero">
        <div>
          <div className="eyebrow">
            <Radio size={14} />
            AUCTION ROOM OPEN
          </div>
          <h1>Managers, take your seats.</h1>
          <p>
            Send the room code, fill the franchise tables, and the administrator
            will open bidding when the room is ready.
          </p>
        </div>
        <div className="room-code-hero">
          <small>ROOM CODE</small>
          <strong>{room.code}</strong>
          <button
            className="button button-glass"
            onClick={() => copyValue(inviteUrl, "hero-link")}
          >
            <Clipboard size={16} />
            {copied === "hero-link" ? "Link copied" : "Copy invite link"}
          </button>
        </div>
      </section>

      <div className="lobby-tabs" role="tablist" aria-label="Room setup">
        <button
          role="tab"
          aria-selected={lobbyTab === "teams"}
          className={lobbyTab === "teams" ? "active" : ""}
          onClick={() => setLobbyTab("teams")}
        >
          <Users size={15} />
          Franchise tables
        </button>
        <button
          role="tab"
          aria-selected={lobbyTab === "invite"}
          className={lobbyTab === "invite" ? "active" : ""}
          onClick={() => setLobbyTab("invite")}
        >
          <UserRound size={15} />
          Invite &amp; join
        </button>
      </div>

      {lobbyTab === "teams" ? (
        <section className="lobby-layout">
          <div className="lobby-team-grid">
            {room.teams.map((team, index) => {
              const joinable =
                room.status === "lobby" &&
                !myTeam &&
                (team.isBot || team.members.length < room.settings.maxMembers);
              const isMine = team.id === viewer.teamId;
              return (
                <article
                  key={team.id}
                  className={`lobby-team-card${isMine ? " mine" : ""}`}
                  style={
                    {
                      "--team-accent": team.accent,
                      "--team-secondary": team.secondary,
                    } as React.CSSProperties
                  }
                >
                  <div className="lobby-team-color" />
                  <div className="lobby-team-head">
                    <div className="franchise-badge">{team.shortName}</div>
                    <div>
                      <small>
                        {team.isBot ? (
                          <>
                            <Bot size={12} /> AI CONTROLLED
                          </>
                        ) : team.members.length ? (
                          <>
                            <UserRound size={12} /> MANAGER SEATED
                          </>
                        ) : (
                          "OPEN TABLE"
                        )}
                      </small>
                      <h3>{team.name}</h3>
                    </div>
                    {isMine && <span className="you-badge">YOU</span>}
                  </div>
                  <div className="lobby-team-meta">
                    <span>
                      <CircleDollarSign size={14} /> ₹{formatMoney(team.purse)} Cr
                    </span>
                    <span>
                      <Users size={14} /> {team.members.length}/
                      {room.settings.maxMembers}
                    </span>
                  </div>
                  {team.members.length > 0 && (
                    <div className="team-manager-list">
                      {team.members.map((memberId) => (
                        <span key={memberId}>
                          <UserRound size={11} />
                          {team.memberNames?.[memberId] ?? "Manager"}
                        </span>
                      ))}
                    </div>
                  )}
                  {isMine &&
                    (renamingTeam === team.id ? (
                      <div className="team-rename-editor">
                        <input
                          className="inp"
                          value={teamNameDraft}
                          maxLength={40}
                          onChange={(event) =>
                            setTeamNameDraft(event.target.value)
                          }
                          aria-label="New team name"
                        />
                        <button
                          className="button button-gold btn-sm"
                          disabled={renaming || teamNameDraft.trim().length < 2}
                          onClick={async () => {
                            setRenaming(true);
                            const updated = await onRenameTeam(
                              team.id,
                              teamNameDraft,
                            );
                            setRenaming(false);
                            if (updated) setRenamingTeam(null);
                          }}
                        >
                          Save name
                        </button>
                        <button
                          className="button button-card btn-sm"
                          disabled={renaming}
                          onClick={() => setRenamingTeam(null)}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        className="team-rename-button"
                        onClick={() => {
                          setTeamNameDraft(team.name);
                          setRenamingTeam(team.id);
                        }}
                      >
                        ✎ Rename your team
                      </button>
                    ))}
                  {joinable ? (
                    <button
                      className="button button-card"
                      disabled={loading}
                      onClick={() => onClaimTeam(team.id)}
                    >
                      {team.isBot ? "Take over AI team" : "Join shared franchise"}
                    </button>
                  ) : (
                    <div className="lobby-team-status">
                      {isMine
                        ? "Your war room"
                        : team.members.length >= room.settings.maxMembers
                          ? "Table full"
                          : "Waiting"}
                    </div>
                  )}
                  <div className="seat-dots">
                    {Array.from({ length: room.settings.maxMembers }, (_, seat) => (
                      <i
                        className={seat < team.members.length ? "filled" : ""}
                        key={`${team.id}-seat-${seat}`}
                      />
                    ))}
                    <small>
                      {index === 0 && viewer.isAdmin && "Administrator"}
                    </small>
                  </div>
                </article>
              );
            })}
          </div>

          <aside className="lobby-side">
            <div className="lobby-admin-card">
              <div className="sealed-score-icon large">
                <LockKeyhole size={20} />
              </div>
              <h3>Hidden value locked</h3>
              <p>
                The server will create a fresh set of player points when this
                auction begins. Nobody sees them until the final gavel.
              </p>
            </div>
            <div className="lobby-facts">
              <div>
                <span>League</span>
                <strong>
                  {league.flag} {league.name}
                </strong>
              </div>
              <div>
                <span>Purse</span>
                <strong>₹{formatMoney(room.settings.purse)} Cr</strong>
              </div>
              <div>
                <span>Shot clock</span>
                <strong>{room.settings.timerSeconds} sec</strong>
              </div>
              <div>
                <span>Auction floor</span>
                <strong>
                  {room.settings.auctionStyle === "duel"
                    ? "Two-way duel"
                    : "Open floor"}
                </strong>
              </div>
              <div>
                <span>Managers / team</span>
                <strong>{room.settings.maxMembers}</strong>
              </div>
            </div>
            {viewer.isAdmin ? (
              <button
                className="button button-gold button-lg full-width"
                disabled={loading}
                onClick={onStart}
              >
                <Gavel size={18} />
                {loading ? "Opening the floor..." : "Start the auction"}
              </button>
            ) : (
              <div className="waiting-admin">
                <span className="waiting-dots">
                  <i />
                  <i />
                  <i />
                </span>
                Waiting for the administrator
              </div>
            )}
            <div className="lobby-user-line">
              <span>{managerName || "Spectator"}</span>
              <small>
                {myTeam ? `Managing ${myTeam.name}` : "Spectating this room"}
              </small>
            </div>
          </aside>
        </section>
      ) : (
        <section className="lobby-invite-layout">
          <div className="invite-share-card">
            <span className="eyebrow">
              <Radio size={14} /> INVITE MANAGERS
            </span>
            <h2>Fill the remaining franchise seats.</h2>
            <p>
              Share the room code or the direct invite link. Managers can choose
              an open franchise and share it with up to{" "}
              {room.settings.maxMembers === 1
                ? "no additional manager"
                : `${room.settings.maxMembers - 1} co-manager${room.settings.maxMembers > 2 ? "s" : ""}`}
              .
            </p>
            <div className="large-room-code">
              <div>
                <small>ROOM CODE</small>
                <strong>{room.code}</strong>
              </div>
              <button
                className="button button-glass"
                onClick={() => copyValue(room.code, "code")}
              >
                {copied === "code" ? <Check size={16} /> : <Clipboard size={16} />}
                {copied === "code" ? "Copied" : "Copy code"}
              </button>
            </div>
            <label className="invite-link-field">
              <span>DIRECT JOIN LINK</span>
              <input readOnly value={inviteUrl} />
            </label>
            <div className="invite-actions">
              <button
                className="button button-gold"
                onClick={() => copyValue(inviteUrl, "link")}
              >
                <Clipboard size={16} />
                {copied === "link" ? "Link copied" : "Copy invite link"}
              </button>
              <button className="button button-glass" onClick={shareInvite}>
                <Share2 size={16} />
                Share room
              </button>
              <button
                className="button button-glass"
                onClick={() => copyValue(inviteMessage, "message")}
              >
                <Clipboard size={16} />
                {copied === "message" ? "Message copied" : "Copy full message"}
              </button>
            </div>
          </div>
          <aside className="invite-guide">
            <div className="invite-guide-item">
              <span className="invite-guide-step">01</span>
              <div>
                <h3>Share the code</h3>
                <p>Send the code or invite link to every participant.</p>
              </div>
            </div>
            <div className="invite-guide-item">
              <span className="invite-guide-step">02</span>
              <div>
                <h3>Choose a franchise</h3>
                <p>
                  Open tables can be claimed. When capacity is greater than one,
                  another manager may join the same franchise.
                </p>
              </div>
            </div>
            <div className="invite-guide-item">
              <span className="invite-guide-step">03</span>
              <div>
                <h3>Bid as one team</h3>
                <p>
                  Co-managers can all follow the auction, but only one bid action
                  is available for the team at any moment.
                </p>
              </div>
            </div>
          </aside>
        </section>
      )}
    </div>
  );
}

function AuctionFloor({
  room,
  league,
  myTeam,
  viewer,
  nextBid,
  timeLeft,
  onBid,
  onPass,
  loading,
}: {
  room: PublicRoom;
  league: LeagueSummary;
  myTeam: Team | null;
  viewer: ViewerState;
  nextBid: number;
  timeLeft: number;
  onBid: () => Promise<void>;
  onPass: () => Promise<void>;
  loading: boolean;
}) {
  const player = room.currentPlayer;
  const progress = Math.min(
    100,
    Math.max(0, (timeLeft / room.settings.timerSeconds) * 100),
  );
  const canBid = Boolean(
    myTeam && canTeamBid(room, myTeam, nextBid, league),
  );
  const leading = Boolean(myTeam) && room.leaderTeamId === myTeam?.id;
  const teammateLeading =
    leading &&
    Boolean(room.lastBidClientId) &&
    room.lastBidClientId !== viewer.clientId;
  const myForeign = myTeam
    ? myTeam.squad.filter(
        (candidate) => !league.homeFlags.includes(candidate.c),
      ).length
    : 0;
  const myUncapped = myTeam
    ? myTeam.squad.filter((candidate) => !candidate.capped).length
    : 0;
  const previousTeam = player?.team
    ? league.franchises.find((franchise) => franchise.id === player.team)
    : null;

  if (!player) {
    return (
      <div className="waiting-next-lot">
        <span className="next-lot-orbit" />
        <Gavel size={30} />
        <h3>The auctioneer is preparing the next lot</h3>
        <p>Stay on the floor. Bidding will reopen in a moment.</p>
      </div>
    );
  }

  return (
    <div className="auction-floor">
      <div className="lot-headline">
        <div>
          <span className="lot-kicker">LOT {room.soldCount + room.unsoldCount + 1}</span>
          <h2>ON THE AUCTION BLOCK</h2>
        </div>
        <div className={`clock-ring ${timeLeft <= 5 ? "urgent" : ""}`}>
          <svg viewBox="0 0 48 48" aria-hidden="true">
            <circle cx="24" cy="24" r="21" />
            <circle
              className="clock-progress"
              cx="24"
              cy="24"
              r="21"
              pathLength="100"
              style={{
                strokeDasharray: 100,
                strokeDashoffset: 100 - progress,
              }}
            />
          </svg>
          <div>
            <strong>{timeLeft}</strong>
            <small>SEC</small>
          </div>
        </div>
      </div>

      <article
        className={`auction-player-card tier-${player.tier.toLowerCase()}`}
      >
        <div className="player-card-grid">
          <div className="portrait-stage">
            <div className="portrait-backplate">
              <span>{player.tier.toUpperCase()}</span>
            </div>
            <PlayerPortrait player={player} priority />
            <div className="country-chip">{player.c}</div>
          </div>
          <div className="player-details">
            <div className="player-top-badges">
              <span className="tier-chip">{player.tier}</span>
              <span className="role-chip">
                {roleShort[player.role]} · {player.role}
              </span>
              <span className="cap-chip">
                {player.capped ? "CAPPED" : "UNCAPPED"}
              </span>
            </div>
            <h2>{player.name}</h2>
            <div className="player-origin">
              {previousTeam ? (
                <>
                  <span
                    className="origin-dot"
                    style={{ background: previousTeam.bg }}
                  />
                  Previous: {previousTeam.n}
                </>
              ) : (
                "Independent player"
              )}
            </div>
            <div className="stat-strip">
              {player.statsList.map((stat) => (
                <div key={stat}>
                  <span>{stat.split(":")[0]}</span>
                  <strong>{stat.split(":")[1]?.trim() ?? stat}</strong>
                </div>
              ))}
            </div>
            <div className="player-price-row">
              <div>
                <small>BASE PRICE</small>
                <strong>₹{formatMoney(player.bp)} Cr</strong>
              </div>
              <div>
                <small>EST. VALUE</small>
                <strong>₹{formatMoney(player.value)} Cr</strong>
              </div>
              <div className="value-sealed">
                <LockKeyhole size={15} />
                <span>POINTS SEALED</span>
              </div>
            </div>
          </div>
        </div>
        <div className="player-card-glow" />
      </article>

      <div className="bids-board">
        <div className="current-bid">
          <span>CURRENT HIGH BID</span>
          <strong>₹{formatMoney(room.currentBid)} Cr</strong>
          <small>
            {room.leaderTeamId
              ? room.teams.find((team) => team.id === room.leaderTeamId)?.name
              : "No bid yet · opening at base price"}
          </small>
        </div>
        <div className="next-bid">
          <span>NEXT BID</span>
          <strong>₹{formatMoney(nextBid)} Cr</strong>
          <small>
            {room.leaderTeamId ? "Raise the paddle" : "Open the bidding"}
          </small>
        </div>
        <div className="bid-team-state">
          <span>YOUR TABLE</span>
          {myTeam ? (
            <>
              <strong>{myTeam.shortName}</strong>
              <small>₹{formatMoney(myTeam.purse)} Cr available</small>
            </>
          ) : (
            <>
              <strong>SPECTATOR</strong>
              <small>You are watching this room</small>
            </>
          )}
        </div>
      </div>

      {leading ? (
        <div className="team-bid-lock">
          <span className="bid-lock-icon">
            <LockKeyhole size={22} />
          </span>
          <div>
            <strong>
              {teammateLeading
                ? `${room.lastBidderName ?? "Your teammate"} has the paddle`
                : "Your franchise holds the bid"}
            </strong>
            <p>
              Bidding reopens for your shared team when another franchise
              raises the price.
            </p>
          </div>
          <span className="bid-lock-price">₹{formatMoney(room.currentBid)} Cr</span>
        </div>
      ) : (
        <div>
          <div className="bid-actions">
            <button
              className="bid-button raise"
              onClick={onBid}
              disabled={!canBid || loading}
            >
              <span className="bid-hand">
                <Hand size={25} />
              </span>
              <span>
                <small>RAISE PADDLE</small>
                <strong>BID ₹{formatMoney(nextBid)} CR</strong>
              </span>
              <BadgeIndianRupee size={22} />
            </button>
            <button
              className="bid-button pass"
              onClick={onPass}
              disabled={!myTeam || loading || room.paused}
            >
              <HandCoins size={22} />
              <span>
                <small>STEP AWAY</small>
                <strong>PASS</strong>
              </span>
            </button>
          </div>
          <div className="bid-increment-rule">
            <span>BELOW ₹1 CR</span>
            <strong>+₹0.10 CR</strong>
            <i />
            <span>₹1–15 CR</span>
            <strong>+₹0.25 CR</strong>
            <i />
            <span>₹15 CR+</span>
            <strong>+₹0.50 CR</strong>
          </div>
        </div>
      )}

      {myTeam && (
        <div className="my-table-status">
          <span>
            <UserRound size={14} /> {myTeam.members.length}/
            {room.settings.maxMembers} managers
          </span>
          <span>
            <Users size={14} /> {myTeam.squad.length} squad
          </span>
          <span>
            <CircleDollarSign size={14} /> ₹{formatMoney(myTeam.purse)} Cr left
          </span>
          <span>
            <Zap size={14} /> Max bid ₹{formatMoney(myTeam.maximumBid)} Cr
          </span>
          <span>
            <span className="mini-rule-stat">✈</span> {myForeign}/
            {league.rules.maxForeign}
          </span>
          <span>
            <span className="mini-rule-stat">U</span> {myUncapped}/
            {league.rules.minUncapped}
          </span>
          <span>
            <Zap size={14} />{" "}
            {room.activeTeamIds.includes(myTeam.id)
              ? "In the ring"
              : "At the table"}
          </span>
        </div>
      )}
    </div>
  );
}

function TeamRailCard({
  team,
  league,
  leading,
  inRing,
  passed,
  mine,
}: {
  team: Team;
  league: LeagueSummary;
  leading: boolean;
  inRing: boolean;
  passed: boolean;
  mine: boolean;
  previousLeader: string | null;
}) {
  const foreign = team.squad.filter(
    (player) => !league.homeFlags.includes(player.c),
  ).length;
  const uncapped = team.squad.filter((player) => !player.capped).length;
  return (
    <article
      className={`team-rail-card${leading ? " leading" : ""}${mine ? " mine" : ""}${passed ? " passed" : ""}`}
      style={
        {
          "--team-accent": team.accent,
          "--team-secondary": team.secondary,
        } as React.CSSProperties
      }
    >
      <div className="team-rail-mark">{team.shortName}</div>
      <div className="team-rail-copy">
        <strong>
          {team.name}
          {team.isBot && <Bot size={12} />}
        </strong>
        <span>
          ₹{formatMoney(team.purse)} Cr left · {team.squad.length}/
          {league.rules.maxSquad}
        </span>
        <small>
          {foreign}/{league.rules.maxForeign} ✈ · {uncapped}/
          {league.rules.minUncapped} U
        </small>
      </div>
      <div
        className={`team-state ${leading ? "leading" : inRing ? "ring" : passed ? "passed" : ""}`}
      >
        {leading ? "LEAD" : inRing ? "RING" : passed ? "OUT" : ""}
      </div>
    </article>
  );
}

function SquadsView({
  room,
  viewer,
  league,
}: {
  room: PublicRoom;
  viewer: ViewerState;
  league: LeagueSummary;
}) {
  const ordered = [...room.teams].sort((a, b) => {
    if (a.id === viewer.teamId) return -1;
    if (b.id === viewer.teamId) return 1;
    return b.squad.length - a.squad.length;
  });
  return (
    <div className="squads-grid">
      {ordered.map((team) => {
        const groups = squadRoleSections.map((section) => ({
          ...section,
          players: team.squad.filter((player) => player.role === section.role),
        }));
        return (
          <article
            className={`squad-card${team.id === viewer.teamId ? " mine" : ""}`}
            key={team.id}
            style={
              {
                "--team-accent": team.accent,
                "--team-secondary": team.secondary,
              } as React.CSSProperties
            }
          >
            <div className="squad-card-head">
              <span>{team.shortName}</span>
              <div>
                <h3>{team.name}</h3>
                <p>
                  {
                    league.franchises.find(
                      (item) => item.id === team.franchiseId,
                    )?.n
                  }
                </p>
              </div>
              <strong>₹{formatMoney(team.purse)} Cr left</strong>
            </div>
            <div className="squad-summary">
              <span>{team.squad.length} bought</span>
              <span>₹{formatMoney(team.spent)} Cr spent</span>
            </div>
            <div className="squad-role-labels">
              {groups.map((group) => (
                <span
                  className={`role-composition role-${group.short}`}
                  key={group.role}
                >
                  <b>{group.short}</b>
                  {group.players.length}
                </span>
              ))}
            </div>
            <div className="squad-player-list">
              {team.squad.length ? (
                groups.map(
                  (group) =>
                    group.players.length > 0 && (
                      <section className="squad-role-group" key={group.role}>
                        <div className="squad-role-heading">
                          <span
                            className={`role-mini role-${group.short}`}
                          >
                            {group.short}
                          </span>
                          <strong>{group.label}</strong>
                          <b>{group.players.length}</b>
                        </div>
                        {group.players.map((player) => (
                          <div className="squad-player" key={player.id}>
                            <div>
                              <strong>{player.name}</strong>
                              <small>
                                {player.c} {player.role}
                              </small>
                            </div>
                            <b>₹{formatMoney(player.boughtFor)}</b>
                          </div>
                        ))}
                      </section>
                    ),
                )
              ) : (
                <div className="empty-squad">
                  <Gavel size={23} />
                  <span>No signings yet</span>
                </div>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}

function FeedView({ room }: { room: PublicRoom }) {
  return (
    <div className="feed-view">
      <div className="feed-header">
        <div>
          <span className="eyebrow">
            <Activity size={14} />
            AUCTION LOG
          </span>
          <h2>Every move, as it happens.</h2>
        </div>
        <span>{room.soldCount} sold · {room.unsoldCount} unsold</span>
      </div>
      <div className="feed-list">
        {room.events
          .slice()
          .reverse()
          .map((event) => (
            <div className={`feed-event tone-${event.tone ?? "neutral"}`} key={event.id}>
              <span className="feed-event-icon">
                {event.type === "player-sold" ? (
                  <Trophy size={15} />
                ) : event.type === "bid" ? (
                  <Gavel size={15} />
                ) : event.type === "admin-action" ? (
                  <ShieldCheck size={15} />
                ) : (
                  <Sparkles size={15} />
                )}
              </span>
              <p>{event.message}</p>
              <time>
                {new Date(event.createdAt).toLocaleTimeString("en-IN", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </time>
            </div>
          ))}
      </div>
    </div>
  );
}

type PoolDirectoryPlayer = {
  id: string;
  name: string;
  role: Player["role"];
  country: string;
  capped: boolean;
  tier: Player["tier"];
  basePrice: number;
  estimatedValue: number;
  stats: string[];
};

type PoolDirectory = {
  league: string;
  pools: Array<{
    name: string;
    players: PoolDirectoryPlayer[];
  }>;
};

const ALL_POOLS = "All categories";

function PoolExplorer({
  room,
  league,
  currentPlayerId,
}: {
  room: PublicRoom;
  league: LeagueSummary;
  currentPlayerId: string | null;
}) {
  const [directory, setDirectory] = useState<PoolDirectory | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedPool, setSelectedPool] = useState(
    room.currentPool?.name ?? ALL_POOLS,
  );
  const [query, setQuery] = useState("");
  const [targetsOnly, setTargetsOnly] = useState(false);
  const [targets, setTargets] = useState<string[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/pools?league=${encodeURIComponent(league.id)}`, {
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) throw new Error("Unable to load the player pools.");
        return response.json() as Promise<PoolDirectory>;
      })
      .then((data) => {
        setDirectory(data);
        setLoading(false);
      })
      .catch((error) => {
        if ((error as Error).name !== "AbortError") setLoading(false);
      });
    return () => controller.abort();
  }, [league.id]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        setTargets(
          JSON.parse(localStorage.getItem("auctionTargetPlayers") || "[]"),
        );
      } catch {
        setTargets([]);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  function toggleTarget(playerId: string) {
    setTargets((current) => {
      const next = current.includes(playerId)
        ? current.filter((id) => id !== playerId)
        : [...current, playerId];
      localStorage.setItem("auctionTargetPlayers", JSON.stringify(next));
      return next;
    });
  }

  const soldByPlayer = useMemo(
    () =>
      new Map(
        room.teams.flatMap((team) =>
          team.squad.map((player) => [
            player.id,
            {
              teamName: team.name,
              retained: player.source === "retention",
            },
          ]),
        ),
      ),
    [room.teams],
  );

  const visiblePools = useMemo(() => {
    if (!directory) return [];
    const normalizedQuery = query.trim().toLowerCase();
    return directory.pools
      .filter(
        (pool) => selectedPool === ALL_POOLS || pool.name === selectedPool,
      )
      .map((pool) => ({
        ...pool,
        players: pool.players.filter((player) => {
          if (targetsOnly && !targets.includes(player.id)) return false;
          if (
            normalizedQuery &&
            !`${player.name} ${player.role} ${player.capped ? "capped" : "uncapped"}`
              .toLowerCase()
              .includes(normalizedQuery)
          ) {
            return false;
          }
          return true;
        }),
      }))
      .filter((pool) => pool.players.length > 0 || selectedPool !== ALL_POOLS);
  }, [directory, query, selectedPool, targets, targetsOnly]);

  if (loading) {
    return (
      <div className="waiting-pool">
        <Loader size={27} />
        <h3>Loading strategic pool data</h3>
        <p>Building the category rosters without revealing nomination order.</p>
      </div>
    );
  }

  return (
    <div className="pool-view pool-explorer">
      <div className="pool-explorer-head">
        <div>
          <span className="eyebrow">AUCTION INTELLIGENCE</span>
          <h2>Explore every player pool</h2>
          <p>
            Category rosters are alphabetical. Auction nomination order remains
            private.
          </p>
        </div>
        <div className="pool-explorer-tools">
          <label>
            <Search size={15} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search player or role"
            />
          </label>
          <button
            className={`target-filter${targetsOnly ? " active" : ""}`}
            onClick={() => setTargetsOnly((current) => !current)}
          >
            <Star size={15} fill={targetsOnly ? "currentColor" : "none"} />
            Targets {targets.length}
          </button>
        </div>
      </div>

      <div className="pool-subtabs">
        <button
          className={selectedPool === ALL_POOLS ? "active" : ""}
          onClick={() => setSelectedPool(ALL_POOLS)}
        >
          All categories
        </button>
        {directory?.pools.map((pool) => (
          <button
            key={pool.name}
            className={selectedPool === pool.name ? "active" : ""}
            onClick={() => setSelectedPool(pool.name)}
          >
            {pool.name}
            <span>{pool.players.length}</span>
          </button>
        ))}
      </div>

      <div className="pool-directory">
        {visiblePools.map((pool) => (
          <section className="pool-directory-section" key={pool.name}>
            <div className="pool-directory-heading">
              <div>
                <h3>{pool.name}</h3>
                <span>
                  {
                    pool.players.filter((player) => !soldByPlayer.has(player.id))
                      .length
                  }{" "}
                  available
                </span>
              </div>
              <b>{pool.players.length} players</b>
            </div>
            <div className="pool-roster-grid">
              {pool.players.map((player) => {
                const sold = soldByPlayer.get(player.id);
                const isCurrent = player.id === currentPlayerId;
                const isTarget = targets.includes(player.id);
                return (
                  <div
                    className={`pool-roster-player${isCurrent ? " current" : ""}${sold ? " unavailable" : ""}`}
                    key={player.id}
                  >
                    <span
                      className={`role-mini role-${roleShort[player.role]}`}
                    >
                      {roleShort[player.role]}
                    </span>
                    <div>
                      <strong>{player.name}</strong>
                      <small>
                        {player.country} {player.role} · Base ₹
                        {formatMoney(player.basePrice)} Cr · Est ₹
                        {formatMoney(player.estimatedValue)} Cr
                      </small>
                      {isCurrent && <em>ON THE BLOCK</em>}
                      {sold && (
                        <em>
                          {sold.retained ? "RETAINED" : "SOLD"} · {sold.teamName}
                        </em>
                      )}
                    </div>
                    <button
                      className={`target-player-btn${isTarget ? " active" : ""}`}
                      onClick={() => toggleTarget(player.id)}
                      aria-label={
                        isTarget
                          ? `Remove ${player.name} from targets`
                          : `Add ${player.name} to targets`
                      }
                    >
                      <Star
                        size={16}
                        fill={isTarget ? "currentColor" : "none"}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
      {!visiblePools.length && (
        <div className="waiting-pool">
          <Star size={27} />
          <h3>No matching players</h3>
          <p>Change the search or include players outside your target list.</p>
        </div>
      )}
    </div>
  );
}

function PoolSpotlight({
  pool,
  currentPlayerId,
  onClose,
}: {
  pool: CurrentPool;
  currentPlayerId: string | null;
  onClose: () => void;
}) {
  return (
    <div className="pool-spotlight-overlay" onClick={onClose}>
      <aside
        className="pool-spotlight"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="pool-spotlight-head">
          <div>
            <span className="eyebrow">
              <Sparkles size={14} />
              NEW SLOT OPEN
            </span>
            <h2>{pool.name}</h2>
            <p>
              {pool.total} remaining players. This roster is alphabetical and
              does not reveal who will be nominated next.
            </p>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close pool">
            ×
          </button>
        </div>
        <div className="pool-spotlight-list">
          {pool.players.map((player) => (
            <div
              className={`pool-spotlight-player${player.id === currentPlayerId ? " current" : ""}`}
              key={player.id}
            >
              <span className={`role-mini role-${roleShort[player.role]}`}>
                {roleShort[player.role]}
              </span>
              <div>
                <strong>{player.name}</strong>
                <small>{player.c} {player.role}</small>
              </div>
              <b>₹{formatMoney(player.bp)} Cr</b>
            </div>
          ))}
        </div>
        <button className="button button-gold full-width" onClick={onClose}>
          Return to auction floor
        </button>
      </aside>
    </div>
  );
}

function CancelledRoom({
  room,
  onLeave,
}: {
  room: PublicRoom;
  onLeave: () => void;
}) {
  return (
    <div className="cancelled-page">
      <div className="cancelled-card">
        <div className="cancelled-icon">
          <StopCircle size={42} />
        </div>
        <span className="eyebrow">AUCTION ROOM CLOSED</span>
        <h1>No results were declared.</h1>
        <p>
          The administrator force-closed room <strong>{room.code}</strong>.
          Bidding has stopped and hidden scores will not be revealed.
        </p>
        <div className="cancelled-details">
          <span>{room.soldCount} players sold</span>
          <span>{room.unsoldCount} players unsold</span>
          <span>{room.teams.length} franchises</span>
        </div>
        <button className="button button-gold button-lg" onClick={onLeave}>
          Return to main lobby
        </button>
      </div>
    </div>
  );
}

function Results({
  room,
  results,
  league,
  myTeam,
}: {
  room: PublicRoom;
  results: TeamResult[];
  league: LeagueSummary;
  myTeam: Team | null;
}) {
  const [expanded, setExpanded] = useState<string | null>(
    results[0]?.teamId ?? null,
  );
  const winners = results.filter((result) => result.jointWinner);
  const noEligibleWinner = winners.length === 0;

  return (
    <div className="results-page">
      <section className="results-hero">
        <div className="trophy-rays" />
        <div className="result-trophy">
          <Trophy size={54} />
        </div>
        <div className="eyebrow">
          <LockKeyhole size={14} />
          HIDDEN POINTS REVEALED
        </div>
        <h1>
          {noEligibleWinner
            ? "No eligible champion"
            : winners.length > 1
              ? "Joint champions"
              : "Auction champion"}
        </h1>
        <p>
          {noEligibleWinner
            ? "One or more squads failed the mandatory roster rules."
            : `${winners.map((winner) => winner.teamName).join(" & ")} finished on top after the final gavel.`}
        </p>
        <div className="winner-score">
          <span>WINNING TOTAL</span>
          <strong>{winners[0]?.score ?? 0}</strong>
          <small>HIDDEN PERFORMANCE POINTS</small>
        </div>
        <div className="result-meta">
          <span>{league.flag} {league.name}</span>
          <span>{room.teams.length} franchises</span>
          <span>{room.soldCount} players sold</span>
          {myTeam && <span>Your table: {myTeam.name}</span>}
        </div>
      </section>

      <section className="leaderboard-results">
        <div className="result-section-head">
          <div>
            <span className="eyebrow">FINAL TABLE</span>
            <h2>Every squad, every point.</h2>
          </div>
          <span>Highest total wins</span>
        </div>
        <div className="result-list">
          {results.map((result, index) => (
            <article
              className={`result-row${result.jointWinner ? " winner" : ""}${!result.eligible ? " ineligible" : ""}`}
              key={result.teamId}
              style={
                {
                  "--team-accent": result.accent,
                } as React.CSSProperties
              }
            >
              <button
                className="result-summary"
                onClick={() =>
                  setExpanded((current) =>
                    current === result.teamId ? null : result.teamId,
                  )
                }
              >
                <span className="result-rank">
                  {result.jointWinner ? <Crown size={20} /> : `0${index + 1}`}
                </span>
                <span className="result-team-block">
                  <strong>{result.teamName}</strong>
                  <small>{result.franchiseName}</small>
                  {!result.eligible && (
                    <em>{result.ineligibilityReasons.join(" · ")}</em>
                  )}
                </span>
                <span className="result-squad-count">
                  {result.squadSize}
                  <small>PLAYERS</small>
                </span>
                <span className="result-spend">
                  ₹{formatMoney(result.spent)}
                  <small>SPENT</small>
                </span>
                <span className="result-score">
                  {result.score}
                  <small>POINTS</small>
                </span>
                <ChevronDown
                  size={18}
                  className={expanded === result.teamId ? "rotated" : ""}
                />
              </button>
              {expanded === result.teamId && (
                <div className="points-reveal">
                  {result.players.length ? (
                    result.players.map((player) => (
                      <div key={player.id}>
                        <span className={`role-mini role-${roleShort[player.role]}`}>
                          {roleShort[player.role]}
                        </span>
                        <strong>{player.name}</strong>
                        <small>₹{formatMoney(player.boughtFor)} Cr</small>
                        <b>{player.points} pts</b>
                      </div>
                    ))
                  ) : (
                    <p>No players signed.</p>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

function AuctionMetric({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div>
      {icon}
      <span>
        <strong>{value}</strong>
        <small>{label}</small>
      </span>
    </div>
  );
}

function AdminPanel({
  room,
  timer,
  purse,
  styleValue,
  loading,
  onTimerChange,
  onPurseChange,
  onStyleChange,
  onClose,
  onPause,
  onEnd,
  onCancel,
  onApply,
}: {
  room: PublicRoom;
  timer: number;
  purse: number;
  styleValue: "duel" | "open";
  loading: boolean;
  onTimerChange: (value: number) => void;
  onPurseChange: (value: number) => void;
  onStyleChange: (value: "duel" | "open") => void;
  onClose: () => void;
  onPause: () => Promise<void>;
  onEnd: () => Promise<void>;
  onCancel: () => Promise<void>;
  onApply: () => Promise<void>;
}) {
  const [working, setWorking] = useState(false);
  async function run(task: () => Promise<void>) {
    setWorking(true);
    try {
      await task();
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="admin-overlay" onClick={onClose}>
      <aside className="admin-panel" onClick={(event) => event.stopPropagation()}>
        <div className="admin-panel-head">
          <div>
            <span className="eyebrow">
              <ShieldCheck size={14} /> COMMISSIONER MODE
            </span>
            <h2>Room controls</h2>
          </div>
          <button className="icon-button" onClick={onClose}>
            ×
          </button>
        </div>
        <p className="admin-note">
          You can change the floor and still bid with your team. Hidden player
          points stay sealed from every participant, including you.
        </p>
        <div className="admin-setting">
          <label>
            <span>
              <Timer size={15} /> Shot clock
            </span>
            <strong>{timer}s</strong>
          </label>
          <input
            type="range"
            min="5"
            max="60"
            value={timer}
            onChange={(event) => onTimerChange(Number(event.target.value))}
          />
        </div>
        <div className="admin-setting">
          <label>
            <span>
              <Gavel size={15} /> Bidding style
            </span>
            <strong>{styleValue === "duel" ? "2-way" : "Open"}</strong>
          </label>
          <div className="segmented-control">
            <button
              type="button"
              className={styleValue === "duel" ? "selected" : ""}
              onClick={() => onStyleChange("duel")}
            >
              Two-way duel
            </button>
            <button
              type="button"
              className={styleValue === "open" ? "selected" : ""}
              onClick={() => onStyleChange("open")}
            >
              Open floor
            </button>
          </div>
        </div>
        <div className="admin-setting">
          <label>
            <span>
              <CircleDollarSign size={15} /> Starting purse
            </span>
            <strong>₹{purse} Cr</strong>
          </label>
          <input
            type="range"
            min="20"
            max="300"
            step="5"
            value={purse}
            onChange={(event) => onPurseChange(Number(event.target.value))}
          />
        </div>
        <button
          className="button button-glass full-width"
          disabled={working || loading}
          onClick={() => run(onApply)}
        >
          <Check size={16} />
          Apply settings
        </button>
        <div className="admin-divider" />
        <button
          className="admin-action-row"
          disabled={working || room.status !== "live"}
          onClick={() => run(onPause)}
        >
          {room.paused ? <Play size={18} /> : <Pause size={18} />}
          <span>
            <strong>{room.paused ? "Resume bidding" : "Pause bidding"}</strong>
            <small>Freeze the clock for every table.</small>
          </span>
        </button>
        <button
          className="admin-action-row danger"
          disabled={working || loading}
          onClick={() => {
            if (
              window.confirm(
                "End the auction and reveal all hidden team scores? Every franchise must have at least 18 players and obey the overseas and uncapped rules.",
              )
            ) {
              void run(onEnd);
            }
          }}
        >
          <StopCircle size={18} />
          <span>
            <strong>End auction and reveal</strong>
            <small>
              Available after every squad satisfies the 18-player rule.
            </small>
          </span>
        </button>
        <button
          className="admin-action-row danger force-close-action"
          disabled={working || loading}
          onClick={() => {
            if (
              window.confirm(
                "Force-close this room without declaring a winner or revealing results? This cannot be undone.",
              )
            ) {
              void run(onCancel);
            }
          }}
        >
          <StopCircle size={18} />
          <span>
            <strong>Force close room without results</strong>
            <small>Close immediately. No winner or scores will be declared.</small>
          </span>
        </button>
      </aside>
    </div>
  );
}
