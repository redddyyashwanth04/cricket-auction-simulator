import { describe, expect, it } from "vitest";
import {
  buildAuctionQueue,
  cricketDomainRating,
  generateSecretScores,
  getLeague,
  nextBidIncrement,
  poolCategory,
} from "../src";

describe("hidden scoring", () => {
  it("creates stable scores for one auction seed", () => {
    const first = generateSecretScores("ipl", "auction-one");
    const second = generateSecretScores("ipl", "auction-one");
    expect(first).toEqual(second);
  });

  it("shifts every players' points between auctions", () => {
    const first = generateSecretScores("ipl", "auction-one");
    const second = generateSecretScores("ipl", "auction-two");
    const moved = Object.keys(first).filter((id) => first[id] !== second[id]);
    expect(moved.length).toBeGreaterThan(300);
  });

  it("keeps every score within the public point range", () => {
    const scores = generateSecretScores("ipl", "bounds-test");
    for (const value of Object.values(scores)) {
      expect(value).toBeGreaterThanOrEqual(1);
      expect(value).toBeLessThanOrEqual(100);
    }
  });
});

describe("bid increments", () => {
  it("uses 10, 25, and 50 lakh slabs at the correct boundaries", () => {
    expect(nextBidIncrement(0.3)).toBe(0.1);
    expect(nextBidIncrement(0.9)).toBe(0.1);
    expect(nextBidIncrement(1)).toBe(0.25);
    expect(nextBidIncrement(14.9)).toBe(0.25);
    expect(nextBidIncrement(15)).toBe(0.5);
    expect(nextBidIncrement(25)).toBe(0.5);
  });
});

describe("auction catalog", () => {
  it("loads every IPL player with a stable unique ID", () => {
    expect(getLeague("ipl").players.length).toBeGreaterThan(300);
    const queue = buildAuctionQueue("ipl");
    expect(queue).toHaveLength(getLeague("ipl").players.length);
    expect(new Set(queue).size).toBe(327);
  });

  it("orders every auction slot according to the published pool sequence", () => {
    const league = getLeague("ipl");
    const queue = buildAuctionQueue("ipl");
    const categories = queue.map((id) =>
      poolCategory(
        "ipl",
        league.players.find((player) => player.id === id)!,
      ),
    );
    const order = [
      "Icon Pool",
      "Batsman - 1",
      "All Rounders - 1",
      "Bowlers - 1",
      "Batsman - 2",
      "All Rounders - 2",
      "Bowlers - 2",
      "Uncapped Batsman - 1",
      "Uncapped Allrounders - 1",
      "Uncapped Bowlers - 1",
    ];
    const compact = categories.filter(
      (category, index) => category !== categories[index - 1],
    );
    expect(compact).toEqual(order);
    expect(
      league.players.every((player) => queue.includes(player.id)),
    ).toBe(true);
  });

  it("creates a different order inside each category for a fresh auction", () => {
    const league = getLeague("ipl");
    const first = buildAuctionQueue("ipl", () => 0.18);
    const second = buildAuctionQueue("ipl", () => 0.83);
    expect(first).not.toEqual(second);

    const categories = (queue: string[]) =>
      queue
        .map((id) =>
          poolCategory(
            "ipl",
            league.players.find((player) => player.id === id)!,
          ),
        )
        .filter((category, index, values) => category !== values[index - 1]);

    expect(categories(first)).toEqual(categories(second));
    expect(new Set(first)).toEqual(new Set(second));
  });

  it("converts cricket statistics into a domain rating", () => {
    const league = getLeague("ipl");
    const player = league.players.find((item) => item.tier === "Icon");
    expect(player).toBeDefined();
    const rating = cricketDomainRating(player!);
    expect(rating).toBeGreaterThanOrEqual(5);
    expect(rating).toBeLessThanOrEqual(100);
  });
});
