"use client";

import { useMemo } from "react";
import { BadgeIndianRupee, Crown, Sparkles } from "lucide-react";
import type { SoldCelebration as Celebration } from "@auction/game-core";
import { PlayerPortrait } from "./player-portrait";

export function SoldCelebration({ sale }: { sale: Celebration }) {
  const confetti = useMemo(
    () =>
      Array.from({ length: 42 }, (_, index) => ({
        left: `${(index * 37) % 100}%`,
        delay: `${(index % 12) * 0.045}s`,
        duration: `${1.05 + (index % 7) * 0.08}s`,
        rotate: `${(index * 47) % 180}deg`,
        color: index % 3 === 0 ? sale.secondary : index % 2 ? "#f6bd47" : "#ffffff",
      })),
    [sale.secondary],
  );

  return (
    <div
      className="sale-celebration"
      style={
        {
          "--sale-accent": sale.accent,
          "--sale-secondary": sale.secondary,
        } as React.CSSProperties
      }
      role="status"
      aria-live="assertive"
    >
      <div className="sale-backdrop" />
      <div className="sale-flare" />
      {confetti.map((piece, index) => (
        <i
          className="confetti-piece"
          key={index}
          style={
            {
              left: piece.left,
              animationDelay: piece.delay,
              animationDuration: piece.duration,
              background: piece.color,
              transform: `rotate(${piece.rotate})`,
            } as React.CSSProperties
          }
        />
      ))}
      <div className="sale-card">
        <div className="sale-happy">CONGRATULATIONS</div>
        <div className="sale-player-wrap">
          <PlayerPortrait
            player={{
              id: sale.playerId,
              name: sale.playerName,
              photo: sale.photo,
              tier: "Icon",
            }}
            priority
          />
          <div className="sale-crown">
            <Crown size={24} />
          </div>
        </div>
        <div className="sale-word">SOLD</div>
        <h2>{sale.playerName}</h2>
        <div className="sale-joins">JOINS</div>
        <div className="sale-team">{sale.teamName}</div>
        <div className="sale-franchise">{sale.franchiseName}</div>
        <div className="sale-price">
          <BadgeIndianRupee size={21} />
          ₹{sale.price.toFixed(2)} CR
        </div>
        <div className="sale-spark">
          <Sparkles size={14} /> THE ROOM HAS A NEW SIGNING
        </div>
      </div>
    </div>
  );
}
