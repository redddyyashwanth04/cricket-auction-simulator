import { ArrowUpRight, Heart, Sparkles } from "lucide-react";

const RAZORPAY_URL = "https://razorpay.me/@marideyashwanthreddy";

const supportContent = {
  home: {
    eyebrow: "MADE FOR CRICKET FANS",
    title: "This auction floor was built by Yashwanth.",
    body: "If the game made your match night better, you can back the creator directly and help power what comes next.",
  },
  room: {
    eyebrow: "CREATOR SPOTLIGHT",
    title: "Enjoying the auction? Back Yashwanth.",
    body: "This experience is independently designed and built by Yashwanth. Your contribution goes directly toward keeping the auction room and future features alive.",
  },
  result: {
    eyebrow: "THE FINAL WHISTLE ISN'T THE END",
    title: "Loved tonight's auction? Back the creator.",
    body: "You built your squad—now you can back the person who built the experience. Support Yashwanth directly through Razorpay.",
  },
} as const;

export function CreatorSupport({
  variant,
}: {
  variant: keyof typeof supportContent;
}) {
  const content = supportContent[variant];
  const titleId = `creator-support-${variant}`;

  return (
    <section
      className={`creator-callout creator-callout-${variant}`}
      aria-labelledby={titleId}
    >
      <div className="creator-callout-glow" aria-hidden="true" />
      <div className="creator-callout-mark" aria-hidden="true">
        <Heart size={variant === "result" ? 28 : 22} fill="currentColor" />
      </div>
      <div className="creator-callout-copy">
        <span className="creator-callout-kicker">
          <Sparkles size={14} />
          {content.eyebrow}
        </span>
        <h2 id={titleId}>{content.title}</h2>
        <p>{content.body}</p>
        <span className="creator-callout-signature">
          <i>Y</i>
          Independently created by <strong>Yashwanth</strong>
        </span>
      </div>
      <a
        className="creator-pay-button"
        href={RAZORPAY_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Back Yashwanth by contributing through Razorpay"
      >
        <Heart size={20} fill="currentColor" />
        <span>
          <strong>Back Yashwanth</strong>
          <small>Contribute via Razorpay</small>
        </span>
        <ArrowUpRight size={19} />
      </a>
    </section>
  );
}
