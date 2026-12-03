"use client";

import Image from "next/image";
import type { SyntheticEvent } from "react";
import type { Player } from "@auction/game-core";
import photoOverrides from "@/data/player-photos.json";

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("");
}

export function PlayerPortrait({
  player,
  priority = false,
  className = "",
}: {
  player: Pick<Player, "id" | "name" | "photo" | "tier">;
  priority?: boolean;
  className?: string;
}) {
  const source =
    player.photo ??
    (photoOverrides as Record<string, string>)[player.id] ??
    null;
  const dynamicSource = `/api/player-photo?name=${encodeURIComponent(player.name)}`;

  return (
    <div className={`player-portrait tier-${player.tier.toLowerCase()} ${className}`}>
      <div className="portrait-orbit portrait-orbit-one" />
      <div className="portrait-orbit portrait-orbit-two" />
      <div className="portrait-fallback" aria-hidden={Boolean(source)}>
        <span>{initials(player.name)}</span>
      </div>
      {source ? (
        <Image
          src={source}
          alt={player.name}
          fill
          priority={priority}
          sizes="(max-width: 768px) 220px, 320px"
          className="portrait-photo"
          onLoad={(event: SyntheticEvent<HTMLImageElement>) =>
            event.currentTarget.classList.add("loaded")
          }
          onError={(event: SyntheticEvent<HTMLImageElement>) => {
            event.currentTarget.style.display = "none";
          }}
        />
      ) : (
        <Image
          src={dynamicSource}
          alt={player.name}
          fill
          unoptimized
          sizes="(max-width: 768px) 220px, 320px"
          className="portrait-photo loaded"
          priority={priority}
          referrerPolicy="no-referrer"
          onError={(event: SyntheticEvent<HTMLImageElement>) => {
            event.currentTarget.style.display = "none";
          }}
        />
      )}
      <div className="portrait-shine" />
    </div>
  );
}
