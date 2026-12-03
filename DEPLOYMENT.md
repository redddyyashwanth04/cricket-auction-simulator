# Free deployment guide

This project has two online parts:

1. The Next.js website, deployed on Vercel.
2. The Socket.IO auction server, deployed on Render.
3. Room data and hidden scores, stored in a free Supabase PostgreSQL database.

All three have free tiers, but free-tier limits and sleeping policies can change.
Check each provider's current limits before inviting a large group.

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

## 2. Create the free database

1. Sign in at [Supabase](https://supabase.com).
2. Create a new project.
3. Choose the region closest to your players. Singapore is reasonable for India.
4. Save the database password securely.
5. Open **SQL Editor**.
6. Copy the contents of
   `apps/realtime/migrations/001_auction_rooms.sql` and run it.
7. Open **Project Settings → Database**.
8. Find the **Session Pooler** connection string.
9. Copy the complete PostgreSQL URL. It should resemble:

```text
postgresql://postgres.PROJECT:YOUR_PASSWORD@HOST:5432/postgres?sslmode=require
```

This value is the production `DATABASE_URL`. Never place it in a
`NEXT_PUBLIC_` environment variable.

10. In **Database → Settings → SSL Configuration**, download
    `prod-ca-2021.crt`.
11. Save it as:

```text
apps/realtime/certs/prod-ca-2021.crt
```

12. Commit and push the certificate. It is a public CA certificate and does not
    contain your database password.

The backend verifies Supabase's certificate chain and hostname. It deliberately
refuses to disable TLS certificate validation.

## 3. Deploy the realtime server on Render

1. Sign in at [Render](https://render.com).
2. Choose **New → Blueprint**.
3. Connect the GitHub repository.
4. Render will read `render.yaml`.
5. Apply the Blueprint.
6. When prompted, enter:

```text
WEB_ORIGIN=http://localhost:3000
DATABASE_URL=the Supabase Session Pooler URL
```

`WEB_ORIGIN` is temporary. It will be changed to the Vercel address after the
frontend is deployed.

Wait for the service to become live. Open:

```text
https://YOUR-SERVICE.onrender.com/health
```

It should return JSON containing:

```json
{
  "ok": true,
  "service": "auction-realtime",
  "persistence": "postgres",
  "database": "connected"
}
```

If this endpoint returns HTTP 503, the service is running but PostgreSQL is not
reachable. Check `DATABASE_URL` and the downloaded CA certificate.

Copy the Render service URL. It will be needed by Vercel.

## 4. Deploy the website on Vercel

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

## 5. Allow the Vercel website through WebSocket CORS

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

## 6. Test the live deployment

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
`"database":"connected"` before the game is shared with players.

## Free-tier limitations

- Vercel Hobby is intended for personal and non-commercial projects.
- Render free services sleep after inactivity. The first connection can take
  30–60 seconds while the server wakes.
- A free uptime-monitor request to `/health` every five minutes may reduce
  sleeping, but Render's current policies still apply.
- Supabase free projects may pause after prolonged inactivity and have database
  and storage quotas.
- Free server filesystems are temporary. PostgreSQL persistence is required;
  do not depend on Render's local JSON room file.

For a public competitive launch, a small paid realtime instance is preferable
because it avoids cold starts.
