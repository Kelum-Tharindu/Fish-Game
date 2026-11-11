# Running Fish Counter with Docker

Install Docker Desktop and start it. From the repository root:

```powershell
Copy-Item .env.example .env
# Edit .env: set DB_PASSWORD and a unique JWT_SECRET (at least 32 bytes).
# For example, generate the JWT secret with: openssl rand -base64 32
docker compose up --build -d
```

Open http://localhost:3000. The frontend proxies `/api/` requests to the backend; the backend connects to PostgreSQL using the Compose service name `db`. Flyway creates the database tables. PostgreSQL data persists in the `postgres_data` Docker volume.

```text
Fish-Game/
├── compose.yaml                       # Starts the three services
├── .env.example                       # Template for Docker settings
├── .env                               # Your local secrets (not committed)
├── fish-counter-backend/
│   ├── Dockerfile                     # Maven build + Java runtime
│   ├── .dockerignore
│   ├── pom.xml
│   └── src/
├── fish-counter-frontend/
│   ├── Dockerfile                     # Vite build + Nginx
│   ├── .dockerignore
│   ├── nginx.conf                     # SPA routes and API proxy
│   ├── package.json
│   └── src/
└── FIsh-Counter-Bruno/                # Optional API request collection
```

Useful commands:

```powershell
docker compose logs -f                 # Follow logs
docker compose ps                      # Check services
docker compose down                    # Stop containers; keep database data
docker compose up --build -d           # Rebuild after code/config changes
```

To enable Google sign-in, set `GOOGLE_CLIENT_ID` in the root `.env` to your Google OAuth Web client ID, add `http://localhost:3000` to its authorized JavaScript origins, and rebuild with `docker compose up --build -d`. Vite embeds this public ID at build time.

The example is intended for local use. If you change the public URL, update `FRONTEND_ORIGIN` in `compose.yaml` and configure HTTPS and secure cookies for deployment. Changing `DB_PASSWORD` after the database volume has been initialized does not change the existing PostgreSQL user's password; update the database credentials separately. The backend's puzzle store is in memory, so run only one backend instance.
