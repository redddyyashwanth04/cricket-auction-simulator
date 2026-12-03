import { Trophy } from "lucide-react";

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="brand-lockup">
      <div className="brand-crest" aria-hidden="true">
        <div className="brand-crest-glow" />
        <Trophy size={compact ? 18 : 22} strokeWidth={2.4} />
        <span className="brand-stumps">
          <i />
          <i />
          <i />
        </span>
      </div>
      <div>
        <div className={`brand-wordmark${compact ? " compact" : ""}`}>
          THE AUCTION ROOM
        </div>
        {!compact && (
          <div className="brand-subtitle">BUILD THE SQUAD · OWN THE ROOM</div>
        )}
      </div>
    </div>
  );
}
