# Free deployment guide

This project has two online parts:

1. The Next.js website, deployed on Vercel.
2. The Socket.IO auction server, deployed on Render.

Both have free tiers, but free-tier limits and sleeping policies can change.
Check each provider's current limits before inviting a large group.

The realtime server keeps active rooms in memory. There is no database,
Supabase project, or persistence service to configure. A Render restart or
sleep clears active rooms, so players should finish each auction in one sitting.

## 1. Put the project on GitHub

The original scaffold contains a nested Git repository inside `apps/web`. Move
that metadata to a backup before creating one repository for the whole project:

```powershell
Set-Location C:\cricket-auction-pro

if (Test-Path .\apps\web\.git) {
  Move-Item .\apps\web\.git .\apps\web\.git.scaffold-backup
}

git init
git add .
git commit -m "Build cricket auction application"
```

Create a new empty repository on GitHub named `cricket-auction-pro`. Do not add a
README or `.gitignore` during creation because both already exist locally.

```powershell
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/cricket-auction-pro.git
git push -u origin main
```

Replace `YOUR_USERNAME` with your GitHub username.

## 2. Deploy the realtime server on Render

1. Sign in to the new Render account.
2. Choose **New → Web Service**.
3. Connect the GitHub repository.
4. Use these settings:

```text
Name: cricket-auction-simulator
Language: Node
Branch: main
Root Directory: leave empty
Build Command: npm install
Start Command: npm run start -w @auction/realtime
Health Check Path: /health
Instance Type: Free
```

5. Add these environment variables:

```text
NODE_VERSION=22.15.0
WEB_ORIGIN=https://cricket-auction-simulator-chi.vercel.app
```

Do not add `DATABASE_URL`, Supabase, or any database credential.

6. Select **Deploy Web Service** and wait until the log says the service is
   live. Open:

```text
https://YOUR-SERVICE.onrender.com/health
```

It should return JSON containing:

```json
{
  "ok": true,
  "service": "auction-realtime",
  "persistence": "memory",
  "database": "not-required"
}
```

Copy the Render service URL. It will be needed by Vercel.

## 3. Deploy the website on Vercel

1. Sign in at [Vercel](https://vercel.com).
2. Choose **Add New → Project**.
3. Import the same GitHub repository.
4. Open **Project Settings → General**.
5. Set **Root Directory** to:

```text
apps/web
```

6. Enable **Include source files outside of the Root Directory in the Build Step**
   if Vercel shows that option.
7. Vercel will use `apps/web/vercel.json`. The install command runs from the
   monorepo root so the shared `@auction/game-core` workspace is available.
8. Add this environment variable:

```text
NEXT_PUBLIC_REALTIME_URL=https://YOUR-SERVICE.onrender.com
```

9. Select all environments when Vercel asks.
10. Deploy the project.

The `NEXT_PUBLIC_REALTIME_URL` value is compiled into the browser application,
so changing it requires a new Vercel deployment.

## 4. Allow the Vercel website through WebSocket CORS

After Vercel gives you a production address such as:

```text
https://cricket-auction-pro.vercel.app
```

return to Render, open the service's **Environment** settings, and replace:

```text
WEB_ORIGIN=http://localhost:3000
```

with the exact Vercel address:

```text
WEB_ORIGIN=https://cricket-auction-pro.vercel.app
```

Save and redeploy the Render service so the new value takes effect. Do not add a
trailing slash.

## 5. Test the live deployment

Use two browsers or one normal and one incognito window:

1. Open the Vercel URL.
2. Create an auction with two or three managers per franchise.
3. Open the **Invite & join** tab.
4. Copy the invite link into the second browser.
5. Join the same franchise from both browsers.
6. Start the auction.
7. Place a bid with one co-manager.
8. Confirm that the other co-manager's bid control is locked.
9. Bid from a rival franchise.
10. Confirm that both co-managers can bid again.
11. Refresh the website and verify that the room remains available.

The deployed `/health` endpoint must return HTTP 200 with
`"persistence":"memory"` and `"database":"not-required"` before the game is
shared with players.

## Free-tier limitations

- Vercel Hobby is intended for personal and non-commercial projects.
- Render free services sleep after inactivity. The first connection can take
  30–60 seconds while the server wakes.
- A free uptime-monitor request to `/health` every five minutes may reduce
  sleeping, but Render's current policies still apply.
- Active rooms are lost when Render restarts, redeploys, crashes, or sleeps.
- A room pauses after every participant disconnects for 12 seconds and resumes
  when a participant rejoins during the same server process lifetime.

For a public competitive launch, a small paid realtime instance is preferable
because it avoids cold starts.
