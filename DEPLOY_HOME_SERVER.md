# ARK Tribe HQ — Ubuntu home-server deployment

This stack runs the website, API, and PostgreSQL on the Ubuntu server. Cloudflare Tunnel publishes HTTPS without opening router ports. PostgreSQL is never exposed to the internet.

## 1. Prepare the Ubuntu server

Install Docker Engine and the Docker Compose plugin if they are not already installed. Clone this repository, then from its root:

```bash
cp .env.example .env
nano .env
```

Generate the two secrets on the Ubuntu server and paste them into `.env`:

```bash
openssl rand -hex 24
openssl rand -hex 32
```

Use the first output for `POSTGRES_PASSWORD` and the second for `JWT_SECRET`. Keep `.env` private; never commit it to GitHub or send it in chat.

## 2. Create the Cloudflare Tunnel

In Cloudflare Zero Trust, create a remotely managed tunnel and copy its token into `CLOUDFLARE_TUNNEL_TOKEN` in `.env`.

Add these public hostnames to that tunnel:

| Hostname | Service |
| --- | --- |
| `arktribehq.com` | `http://web:3000` |
| `www.arktribehq.com` | `http://web:3000` |
| `api.arktribehq.com` | `http://api:3000` |

The tunnel container is on the same private Docker network as the website and API. Do not add a public hostname for PostgreSQL.

## 3. Deploy through Portainer (or the terminal)

For Portainer, create a new stack using **Add stack → Git Repository**:

- Repository: `https://github.com/austinyates492-spec/ArkCommandCenter`
- Reference: `main` after the migration PR is merged
- Compose path: `compose.yaml`
- Enable Git-based updates if you want Portainer to pull later commits.

In the stack's Environment variables section, add the same values listed in `.env.example`: database name/user/password, JWT secret, member limit, website/API origins, and Cloudflare tunnel token. Keep these values private. Portainer Git stacks do not need the local `.env` file committed to GitHub.

You can also deploy from a terminal as described below.

## 4. Start the stack

From the repository root:

```bash
docker compose up -d --build
docker compose ps
docker compose logs --tail=100 api web cloudflared
```

The first build compiles the website with `https://api.arktribehq.com` as its API address. The API creates and upgrades its database tables automatically. A new Docker volume starts with an empty database; this deployment does not copy data from the old Railway database. The old Railway database is left untouched. If you want existing accounts or tribe records transferred, export and restore that database before creating the new owner account. If you want a clean account start, just use the new empty database.

## 5. Verify

```bash
curl -fsS https://arktribehq.com/ >/dev/null && echo "Website OK"
curl -fsS https://api.arktribehq.com/api/v1/health
```

Expected API response includes `"ok":true`.

Create your first account using **Create a tribe**. That account becomes the owner. Share the generated invite code with the other people joining. The owner can copy or regenerate the code and remove members from the Account page. Each tribe is limited to six members by default.

## 6. Backups

The database lives in the persistent Docker volume `arktribehq-db`. Also make regular off-server backups:

```bash
chmod +x scripts/backup-postgres.sh
./scripts/backup-postgres.sh
```

Copy the resulting `backups/` directory to another device or storage provider. A Docker volume alone is not a backup.

## 7. Windows app auto-updates

The native Windows updater is now pointed at `https://api.arktribehq.com`. To keep updating already-installed Windows apps, restore the **same existing** Tauri signing private key into the API container's `TAURI_SIGNING_PRIVATE_KEY` environment variable. The public key is already pinned in the app. Do not generate a replacement key unless you intend to migrate every installed Windows client to a newly signed installer. If the old private key is unavailable, the website and API can still run, but signed in-app Windows updates will not publish until the original key is restored.

## 8. Updates

When you are ready to update from GitHub:

```bash
git pull
docker compose up -d --build
```

Keep the old public deployment available until the home-server version has been verified. Do not delete the old database or Railway services until you have confirmed that all account data and shared tribe data are present on the Ubuntu server.

## Notes

- No router port-forwarding is required.
- The only public entry point is Cloudflare Tunnel over outbound connections.
- PostgreSQL is internal-only.
- `POSTGRES_PASSWORD`, `JWT_SECRET`, and the Cloudflare tunnel token belong only in the server's private `.env`.
- If your domain is not managed by the same Cloudflare account as the tunnel, move its DNS to Cloudflare or configure the hostname routing with your existing DNS provider.
