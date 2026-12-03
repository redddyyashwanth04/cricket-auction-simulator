import Image from "next/image";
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

  return (
    <div className={`player-portrait tier-${player.tier.toLowerCase()} ${className}`}>
      <div className="portrait-orbit portrait-orbit-one" />
      <div className="portrait-orbit portrait-orbit-two" />
      {source ? (
        <Image
          src={source}
          alt={player.name}
          fill
          priority={priority}
          sizes="(max-width: 768px) 220px, 320px"
          className="portrait-photo"
        />
      ) : (
        <div className="portrait-fallback">
          <span>{initials(player.name)}</span>
        </div>
      )}
      <div className="portrait-shine" />
    </div>
  );
}
