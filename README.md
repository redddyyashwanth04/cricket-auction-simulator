# The Auction Room

A low-latency multiplayer cricket auction built around an authoritative
WebSocket game server. Every auction receives a fresh secret set of player
points. Squad scores stay server-side until the administrator ends the auction.

## Stack

- Next.js 16, React 19, TypeScript, and Tailwind CSS
- Fastify and Socket.IO for realtime room events
- Single-process in-memory rooms with no external database
- Local CDN-style player portraits with initials fallback

## Run locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

The web app runs on port `3000`; the realtime server runs on port `4001`.

## Room lifetime

Auction rooms and hidden scores live in the realtime server's memory. No
database or account is required. When the last participant disconnects, an
active room pauses after 12 seconds and resumes when someone rejoins.

A Render restart, redeploy, crash, or free-instance sleep clears all active
rooms. This is intentional: players use a room to invite friends, complete one
auction, view the result, and then close it.

## Hidden scoring

At auction start the server generates a new seed and calculates:

```text
final player points = round((0.65 × cricket domain score) + (0.35 × seeded random score))
```

Scores are generated again for every new auction, remain fixed for that auction,
and are never included in participant-facing room payloads. After the
administrator ends the auction, the server calculates each squad total and
broadcasts only the final result.

## Verification

```bash
npm run test
npm run lint
npm run build
node scripts/smoke-auction.mjs
node scripts/bot-timing-smoke.mjs
node scripts/co-owner-smoke.mjs
node scripts/sale-broadcast-smoke.mjs
node scripts/ui-smoke.mjs
```

Franchises can be configured for one, two, or three managers. Co-managers share
the same purse and squad. While their franchise leads, both managers see the
shared locked-bid state until another franchise raises the price.

The UI smoke test requires the local development servers to be running and uses
the installed Chrome executable.

## Player portraits

`apps/web/public/players/CREDITS.json` records the Wikimedia Commons source page
for every locally cached portrait. Players without a cached photo use their
initials and team styling.
