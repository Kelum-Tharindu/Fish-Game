# Fish Counter

An underwater counting game built for **CIS045-3 Distributed Service Architectures**. A player registers (or signs in with Google), picks a difficulty, and answers questions about pictures of fish and treasure chests. Correct answers earn points and unlock harder levels. Wrong answers and expired timers cost lives, and when lives run out a Banana puzzle can win one back.

| Part | Technology | Port |
| --- | --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, Axios, React Router 7 | `3000` |
| Backend | Java 21, Spring Boot 3.5, Spring Security, Spring Data JPA, WebClient, Flyway | `8080` |
| Database | PostgreSQL 17 | `5432` |
| External services | University **Fish** API (round puzzles), **Banana** API (recovery puzzles), Google Identity (optional) | - |

---

## Table of contents

1. [Objectives](#1-objectives)
2. [Architecture](#2-architecture)
3. [Game rules](#3-game-rules)
4. [Frontend](#4-frontend)
5. [Backend](#5-backend)
6. [Database](#6-database)
7. [How to run](#7-how-to-run)
8. [Configuration reference](#8-configuration-reference)
9. [Testing](#9-testing)
10. [File structure](#10-file-structure)
11. [Further documentation](#11-further-documentation)
12. [Troubleshooting](#12-troubleshooting)

---

## 1. Objectives

### Product objectives

- Let a player create an account (username and password, or Google), sign in securely and keep their progress.
- Serve counting puzzles at four difficulties (`EASY`, `MEDIUM`, `HARD`, `HARDEST`) with timed rounds, lives, scoring and level progression.
- Keep the **server authoritative**: the backend owns lives, scores, deadlines and answer checking. The browser only displays state and sends actions.
- Allow a player to resume an interrupted game, recover from losing all lives through a Banana puzzle, and compare scores on a per-difficulty leaderboard.
- Provide a profile page with game history, an editable display name and a profile photo.

### Learning objectives (module assessment themes)

| Theme | Where to look in this project |
| --- | --- |
| **Low coupling, high cohesion** | Backend layers (`controller` -> `service` -> `repository`), `ScoringService` for all calculations, frontend pages that never import Axios, injectable `GameApi` for tests. |
| **Event-driven programming** | `fish-counter-frontend/src/events/` - typed `GameEvent`s, a pure `gameReducer`, and `useGameController` for side effects. |
| **Interoperability** | React <-> Spring Boot over HTTP/JSON, and Spring Boot <-> Fish/Banana APIs through `FishApiClient` / `BananaApiClient`. |
| **Virtual identity** | Registration, BCrypt passwords, session + CSRF login, short-lived JWT access tokens, rotating refresh tokens, optional Google sign-in, per-user authorization. |

> The backend is a layered application, not a set of independently deployed microservices. The distributed boundaries are browser <-> backend <-> database <-> external APIs.

---

## 2. Architecture

```text
 Browser (React + TypeScript)
    |  HTTP/JSON
    |  - session cookie + CSRF token for register / login / logout
    |  - Authorization: Bearer <access token> for protected calls
    v
 Nginx (Docker only: serves the SPA, proxies /api/ to the backend)
    v
 Spring Boot REST API  (/api/v1)
    |-- controllers -> services -> repositories --> PostgreSQL (Flyway-managed schema)
    |-- FishApiClient    --> University Fish API   (round puzzles)
    |-- BananaApiClient  --> University Banana API (recovery puzzles)
    '-- GoogleTokenVerifier --> Google (optional sign-in)
```

**Typical request flow (submit an answer):** `Game.tsx` -> `useGameController.ts` -> `gameApi.ts` -> `GameController` -> `GameService` (locks the checkpoint, checks deadline and one-use challenge token) -> `ScoringService` -> repositories -> JSON response -> frontend events -> reducer -> re-render.

---

## 3. Game rules

| Difficulty | Expected answer | Base points (level 1) | Start seconds | Minimum seconds |
| --- | --- | ---: | ---: | ---: |
| `EASY` | number of fish | 100 | 30 | 5 |
| `MEDIUM` | fish + chests | 150 | 20 | 3 |
| `HARD` | \|fish - chests\| | 200 | 15 | 2 |
| `HARDEST` | fish x chests | 300 | 10 | 1 |

- Each level has as many rounds as its level number.
- Initial lives are `max(1, round(level / lifeDivisor))` (divisors 2 / 3 / 4 / 5 for the four difficulties).
- Round time halves for every block of ten levels, never below the difficulty minimum. Base points grow by 10 per level.
- A correct round scores `base + base x remainingTime / allowedTime`. A level score multiplies the round total by `1 + accuracy`.
- A wrong answer or timeout costs a life. At zero lives the player can solve a **Banana recovery puzzle** (restores one life), restart the level, or abandon the run.
- Only one game can be active per user at a time.

The exact calculations live in `ScoringService.java` and `Difficulty.java`.

---

## 4. Frontend

**Location:** [`fish-counter-frontend/`](fish-counter-frontend) - a single-page React app that holds no game rules.

### Pages / routes

| Route | Page | Access |
| --- | --- | --- |
| `/` | Home | public |
| `/login`, `/register` | Sign in / create account (+ optional Google button) | public |
| `/dashboard` | Player overview | signed in |
| `/difficulty` | Choose or change difficulty | signed in |
| `/game` | Timed puzzle round | signed in |
| `/recovery` | Banana recovery puzzle | signed in |
| `/result` | Level result | signed in |
| `/leaderboard` | Rankings per difficulty | signed in |
| `/profile` | History, display name, photo | signed in |
| `*` | Not found | public |

### Key design points

- **State and events:** `events/gameEvents.ts` defines typed events, `gameReducer.ts` is a pure state machine, and `useGameController.ts` performs the REST calls and dispatches result events.
- **HTTP layer:** `api/axios.ts` configures two Axios clients (session + CSRF, and bearer), keeps tokens **in memory only**, performs a single-flight token refresh on `401`, and normalises errors into one `ApiError`.
- **Timer:** `GameTimer` counts down to the **server-issued absolute deadline** and fires one timeout event per round.
- **Auth guard:** `ProtectedRoute` improves navigation; the backend still authenticates every protected call.
- **Styling:** Tailwind CSS with game-style scene images from `public/images/`.

More detail: [`fish-counter-frontend/README.md`](fish-counter-frontend/README.md).

---

## 5. Backend

**Location:** [`fish-counter-backend/`](fish-counter-backend) - Spring Boot REST API, base path `/api/v1`.

### Layers

| Package (`com.fishcounter.backend`) | Responsibility |
| --- | --- |
| `controller` | HTTP routes, request binding and validation; delegates to services. |
| `service` | Game rules, scoring, checkpoints, recovery, auth, refresh tokens, profile, leaderboard. |
| `repository` | Spring Data JPA repositories. |
| `entity` | JPA entities mapped to the database tables. |
| `dto` | Request/response shapes, kept separate from entities. |
| `security` | JWT creation/verification, user lookup, Google ID-token verification. |
| `config` | Spring Security filter chains, CORS, outbound `WebClient`. |
| `client` | Fish and Banana API clients and the in-memory `PuzzleStore` of one-use challenge tokens. |
| `enums` | `Difficulty`, `GameStatus`. |
| `exception` | `GlobalExceptionHandler` maps errors to HTTP responses. |

### API summary (all routes relative to `/api/v1`)

| Area | Endpoints |
| --- | --- |
| Identity | `GET /auth/csrf`, `POST /auth/register`, `POST /auth/login`, `POST /auth/google`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me` |
| Gameplay | `POST /game/start`, `GET /game/round`, `POST /game/answer`, `POST /game/timeout`, `GET /game/resume`, `POST /game/restart`, `POST /game/abandon` |
| Recovery | `GET /recovery/puzzle`, `POST /recovery/answer` |
| Player | `GET /profile`, `PUT /profile`, `PUT /profile/avatar`, `DELETE /profile/avatar`, `GET /leaderboard/{difficulty}?page=0&size=20` |

### Security summary

- Passwords hashed with **BCrypt**.
- Two Spring Security filter chains: a **stateless bearer chain** (requests with an `Authorization` header and `/auth/refresh`) and a **session + CSRF chain** for browser login flows.
- Access tokens: signed JWT, **15 minutes**. Refresh tokens: random, stored as SHA-256 hashes, **7 days**, rotated on every use.
- CORS allows exactly one origin, `FRONTEND_ORIGIN`.
- Session logout does **not** revoke already-issued tokens.
- `PuzzleStore` is in memory, so **run a single backend instance**.

More detail: [`fish-counter-backend/README.md`](fish-counter-backend/README.md), [`FRONTEND_API_GUIDE.md`](fish-counter-backend/FRONTEND_API_GUIDE.md), [`docs/SERVICE_GUIDE.md`](fish-counter-backend/docs/SERVICE_GUIDE.md).

---

## 6. Database

PostgreSQL, database `fish_counter`. The schema is created and evolved by **Flyway** migrations in `fish-counter-backend/src/main/resources/db/migration/`; Hibernate runs with `ddl-auto: validate`, so it only checks the schema and never changes it.

### Migrations

| File | Purpose |
| --- | --- |
| `V1__initial_schema.sql` | `users`, `player_progress`, `level_attempt`, `round_attempt`, `game_checkpoint`, `recovery_log`. |
| `V2__round_score_precision.sql` | Widens `running_score` and `points_awarded` to `NUMERIC(30,12)`. |
| `V3__refresh_tokens.sql` | Adds `refresh_token`. |
| `V4__user_profile_and_google.sql` | Adds display name, email, Google subject, picture URL and avatar columns to `users`. |

### Entity relationships

```mermaid
erDiagram
    USERS ||--o{ PLAYER_PROGRESS : "has one per difficulty"
    USERS ||--o{ LEVEL_ATTEMPT : plays
    USERS ||--o| GAME_CHECKPOINT : "has at most one active"
    USERS ||--o{ REFRESH_TOKEN : owns
    LEVEL_ATTEMPT ||--o{ ROUND_ATTEMPT : contains
    LEVEL_ATTEMPT ||--o{ RECOVERY_LOG : records
    LEVEL_ATTEMPT ||--o{ GAME_CHECKPOINT : "is current attempt of"
```

### Tables

| Table | Purpose | Notable constraints |
| --- | --- | --- |
| `users` | Player account: `username`, `password_hash`, `role` (default `ROLE_PLAYER`), plus profile and Google fields (`display_name`, `email`, `google_sub`, `picture_url`, `avatar_content_type`, `avatar_data`, `avatar_updated_at`). | Unique `username` and `google_sub`; avatar type limited to PNG/JPEG/WebP and must accompany the data. |
| `player_progress` | Highest level and total score per user and difficulty. | Unique `(user_id, difficulty)`; index for leaderboard ordering. |
| `level_attempt` | One attempt at a level: lives left/lost, score, status (`IN_PROGRESS`, `COMPLETED`, `FAILED`), timestamps, optimistic-lock `version`. | `unique (id, user_id)` so a checkpoint can prove ownership. |
| `round_attempt` | A completed round: lives lost, time taken, points awarded. | Unique `(level_attempt_id, round_no)`. |
| `game_checkpoint` | The user's active game: current round, lives, running score, round deadline. | Unique `user_id` (one active game per user); composite FK `(level_attempt_id, user_id)` to `level_attempt`. |
| `recovery_log` | Each time a Banana puzzle restored a life. | Indexed by attempt and time. |
| `refresh_token` | Hashed refresh tokens with expiry. | Unique `token_hash`; `ON DELETE CASCADE` from `users`. |

---

## 7. How to run

### Prerequisites

| Tool | Needed for |
| --- | --- |
| Docker Desktop | Option A (everything in containers), or just PostgreSQL for Option B |
| JDK 21 (Maven wrapper included) | Option B backend |
| Node.js 22+ and npm | Option B frontend (Docker image uses Node 24) |
| Internet access | The Fish and Banana puzzle APIs are hosted externally |

### Option A - Docker Compose (recommended)

From the repository root:

```bash
cp .env.example .env
```

Edit `.env`: set `DB_PASSWORD` and a unique `JWT_SECRET` of at least 32 bytes (for example `openssl rand -base64 32`). Then start all three services:

```bash
docker compose up --build -d
```

Open **http://localhost:3000**. Nginx serves the frontend and proxies `/api/` to the backend; the backend reaches PostgreSQL as host `db`; Flyway creates the tables on first start. Data persists in the `postgres_data` volume.

```bash
docker compose logs -f
```

```bash
docker compose ps
```

```bash
docker compose down
```

`docker compose down` keeps the database volume. Add `-v` only if you want to delete all data. See [`DOCKER.md`](DOCKER.md) for more.

### Option B - Run each part locally

**1. Start PostgreSQL** (create the `fish_counter` database and user):

```bash
docker run --name fish-db -e POSTGRES_DB=fish_counter -e POSTGRES_USER=fish_counter -e POSTGRES_PASSWORD=root -p 5432:5432 -d postgres:17-alpine
```

You can use a locally installed PostgreSQL instead, as long as the credentials match the backend `.env`.

**2. Start the backend** (must be run from `fish-counter-backend`, because Spring loads `.env` from the working directory):

```bash
cd fish-counter-backend
cp .env.example .env
```

Edit `.env`: set `DB_PASSWORD` to match the database and replace `JWT_SECRET` with your own random value (at least 32 bytes). Then run:

```bash
./mvnw spring-boot:run
```

On Windows use `mvnw.cmd spring-boot:run`. The API listens on **http://localhost:8080**.

**3. Start the frontend:**

```bash
cd fish-counter-frontend
npm install
npm run dev
```

Open **http://localhost:3000**. The dev server is pinned to port 3000 with `strictPort` because the backend's CORS allows only `FRONTEND_ORIGIN` (default `http://localhost:3000`). In dev the frontend calls the backend at `VITE_API_BASE_URL` (default `http://localhost:8080/api/v1`).

**Running the backend in IntelliJ IDEA:** the `pom.xml` is in `fish-counter-backend/`, not the repository root, so IntelliJ will not detect a Maven project if you open the root `Fish-Game` folder.

- *Easiest:* **File > Open**, choose `fish-counter-backend/pom.xml` (or the `fish-counter-backend` folder) and select **Open as Project**. The working directory is then the backend folder, so `.env` is found automatically.
- *Or from the root project:* open the **Maven** tool window, click **+ (Add Maven Projects)** and select `fish-counter-backend/pom.xml` (or right-click the file > **Add as Maven Project**). Then edit the `FishCounterBackendApplication` run configuration and set **Working directory** to `fish-counter-backend`, otherwise `.env` is not loaded.
- Set the project SDK to a JDK 21 (**File > Project Structure > Project**), then run `FishCounterBackendApplication`. Install the **Lombok** plugin / enable annotation processing if IntelliJ reports missing getters.

### Optional: Google sign-in

1. In Google Cloud Console create an OAuth client ID of type **Web application** and add `http://localhost:3000` as an authorised JavaScript origin.
2. Set the same client ID as `GOOGLE_CLIENT_ID` (backend / root `.env`) and `VITE_GOOGLE_CLIENT_ID` (frontend `.env`).
3. Restart the backend. With Docker, rebuild (`docker compose up --build -d`) because Vite embeds the ID at build time.

If `GOOGLE_CLIENT_ID` is empty, `POST /auth/google` answers `503` and the button is hidden.

### Optional: try the API with Bruno

Open `FIsh-Counter-Bruno/` as a collection in [Bruno](https://www.usebruno.com/), copy `environments/Local.example.bru` to `Local.bru`, and select **Local**. Follow [`FIsh-Counter-Bruno/README.md`](FIsh-Counter-Bruno/README.md): get a CSRF token, register, log in, then start a game.

---

## 8. Configuration reference

### Root `.env` (Docker Compose)

| Variable | Required | Description |
| --- | --- | --- |
| `DB_PASSWORD` | yes | PostgreSQL password. Changing it later does not change an already-initialised volume. |
| `JWT_SECRET` | yes | At least 32 UTF-8 bytes; unique per deployment. |
| `GOOGLE_CLIENT_ID` | no | Enables Google sign-in (backend and frontend build). |

### Backend (`fish-counter-backend/.env`, or OS/IDE environment variables)

| Variable | Default | Description |
| --- | --- | --- |
| `DB_URL` | `jdbc:postgresql://localhost:5432/fish_counter` | JDBC URL. |
| `DB_USERNAME`, `DB_PASSWORD` | empty | Database credentials. |
| `JWT_SECRET` | none | **Required.** Signing key, at least 32 bytes. |
| `SERVER_PORT` | `8080` | HTTP port. |
| `FRONTEND_ORIGIN` | `http://localhost:3000` | The one allowed CORS origin. |
| `SESSION_COOKIE_SAME_SITE` | `lax` | Use `none` (with `SESSION_COOKIE_SECURE=true`) for cross-site deployments. |
| `SESSION_COOKIE_SECURE` | `false` | Set `true` behind HTTPS. |
| `CSRF_ENABLED` | `true` | Keep enabled for browser deployments. |
| `GOOGLE_CLIENT_ID` | empty | Empty disables Google sign-in. |
| `FISH_API_URL` | `https://marcconrad.com/uob/fish/api.php` | Fish puzzle service. |
| `BANANA_API_URL` | `https://marcconrad.com/uob/banana/api.php` | Banana recovery service. |
| `HTTP_CONNECT_TIMEOUT_MS` | `3000` | Outbound connect timeout. |
| `HTTP_RESPONSE_TIMEOUT_MS` | `5000` | Outbound response timeout. |

The `.env` file uses Java properties syntax (`KEY=value`, no `export`, no quotes) and is ignored by Git.

### Frontend (`fish-counter-frontend/.env`)

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `http://localhost:8080/api/v1` | Backend base URL (the Docker image uses `/api/v1`). |
| `VITE_GOOGLE_CLIENT_ID` | empty | Shows the Google button when set. |

`VITE_*` values are compiled into the browser bundle, so never put secrets in them.

---

## 9. Testing

| Part | Command | Notes |
| --- | --- | --- |
| Backend | `./mvnw clean verify` (from `fish-counter-backend`) | Needs the PostgreSQL database configured above. Puzzle clients are mocked, so the Fish/Banana services are not required. |
| Frontend tests | `npm test` (from `fish-counter-frontend`) | Vitest + Testing Library with mocked HTTP. `npm run test:watch` for watch mode. |
| Frontend lint | `npm run lint` | ESLint. |
| Frontend build / types | `npm run build` or `npm run typecheck` | `tsc -b` plus the Vite build. |

Backend tests cover scoring, puzzle clients and store, JWT security, refresh tokens, gameplay, profile and Google scenarios. Frontend tests sit next to the code they cover (`*.test.ts` / `*.test.tsx`).

---

## 10. File structure

```text
Fish-Game/
├── README.md                                   # This file
├── DOCKER.md                                   # Docker run notes
├── compose.yaml                                # db + backend + frontend services, postgres_data volume
├── .env.example                                # Template for Docker settings (copy to .env)
├── .gitignore                                  # Ignores .env and .idea
├── Fish_Game_Code_Study_Guide.md               # Code walkthrough for the assessment themes
├── Fish_Counter_Mid_Evaluation_Presentation_Guide.docx / .pdf
│
├── FIsh-Counter-Bruno/                         # Bruno API request collection
│   ├── README.md
│   ├── bruno.json, collection.bru
│   ├── environments/Local.example.bru          # Copy to Local.bru
│   ├── Auth/         Get CSRF Token, Register, Login, Refresh Token, Current User (JWT), Current User, Logout
│   ├── Game/         Start Game, Get Current Round, Submit Answer, Process Timeout, Resume Game, Restart Level, Abandon Game
│   ├── Recovery/     Get Recovery Puzzle, Submit Recovery Answer
│   ├── Leaderboard/  Leaderboard
│   └── Profile/      Get Profile
│
├── fish-counter-backend/                       # Spring Boot REST API
│   ├── pom.xml                                 # Maven build (Java 21, Spring Boot 3.5.7)
│   ├── mvnw, mvnw.cmd, .mvn/wrapper/           # Maven wrapper
│   ├── Dockerfile                              # Maven build stage + JRE runtime
│   ├── .env.example                            # Backend settings template
│   ├── README.md, FRONTEND_API_GUIDE.md
│   ├── docs/SERVICE_GUIDE.md
│   └── src/
│       ├── main/
│       │   ├── java/com/fishcounter/backend/
│       │   │   ├── FishCounterBackendApplication.java      # Spring Boot entry point
│       │   │   ├── controller/
│       │   │   │   ├── AuthController.java                 # csrf, register, login, google, refresh, logout, me
│       │   │   │   ├── GameController.java                 # start, round, answer, timeout, resume, restart, abandon
│       │   │   │   ├── RecoveryController.java             # Banana recovery puzzle
│       │   │   │   ├── ProfileController.java              # profile + avatar
│       │   │   │   └── LeaderboardController.java          # paged rankings
│       │   │   ├── service/
│       │   │   │   ├── AuthService.java, RefreshTokenService.java, UserMapper.java
│       │   │   │   ├── GameService.java                    # Game lifecycle and answer checking
│       │   │   │   ├── ScoringService.java                 # Answers, time, lives, score calculations
│       │   │   │   ├── CheckpointService.java              # Active-game checkpoint
│       │   │   │   ├── RecoveryService.java                # Life recovery
│       │   │   │   ├── ProfileService.java                 # Display name, avatar validation
│       │   │   │   └── LeaderboardService.java             # Progress, rankings, history
│       │   │   ├── repository/                             # User, PlayerProgress, LevelAttempt, RoundAttempt,
│       │   │   │                                           # GameCheckpoint, RecoveryLog, RefreshToken repositories
│       │   │   ├── entity/                                 # User, PlayerProgress, LevelAttempt, RoundAttempt,
│       │   │   │                                           # GameCheckpoint, RecoveryLog, RefreshToken
│       │   │   ├── dto/                                    # AuthDto, GameDto, ProgressDto, RecoveryDto
│       │   │   ├── enums/                                  # Difficulty, GameStatus
│       │   │   ├── security/
│       │   │   │   ├── JwtService.java                     # Access-token signing/verification
│       │   │   │   ├── CustomUserDetailsService.java
│       │   │   │   └── GoogleTokenVerifier.java            # Google ID-token validation
│       │   │   ├── config/
│       │   │   │   ├── SecurityConfig.java                 # Bearer + session/CSRF chains, CORS, BCrypt
│       │   │   │   └── WebClientConfig.java                # Outbound HTTP client and timeouts
│       │   │   ├── client/
│       │   │   │   ├── PuzzleClient.java                   # Puzzle provider abstraction
│       │   │   │   ├── FishApiClient.java                  # Fish API integration
│       │   │   │   ├── BananaApiClient.java                # Banana API integration
│       │   │   │   └── PuzzleStore.java                    # In-memory one-use challenge tokens
│       │   │   └── exception/GlobalExceptionHandler.java
│       │   └── resources/
│       │       ├── application.yml                         # Runtime config driven by environment variables
│       │       └── db/migration/                           # V1 initial schema, V2 score precision,
│       │                                                   # V3 refresh tokens, V4 profile + Google
│       └── test/
│           ├── java/com/fishcounter/backend/
│           │   ├── FishCounterBackendApplicationTests.java
│           │   ├── GameplayIntegrationTest.java
│           │   ├── JwtSecurityTest.java
│           │   ├── ProfileAndGoogleIntegrationTest.java
│           │   ├── client/    PuzzleClientTest, PuzzleStoreTest
│           │   ├── dto/       RecoveryDtoTest
│           │   ├── security/  GoogleTokenVerifierTest
│           │   └── service/   ProfileServiceTest, RefreshTokenServiceTest, ScoringServiceTest
│           └── resources/config/application.yml           # Test configuration
│
└── fish-counter-frontend/                      # React + TypeScript single-page app
    ├── package.json, package-lock.json         # Scripts and dependencies
    ├── vite.config.ts                          # Vite + Tailwind + Vitest (port 3000)
    ├── tsconfig.json, tsconfig.app.json, tsconfig.node.json
    ├── eslint.config.js
    ├── index.html
    ├── Dockerfile, nginx.conf, .dockerignore   # Vite build stage + Nginx (SPA routes, /api proxy)
    ├── .env.example                            # VITE_API_BASE_URL, VITE_GOOGLE_CLIENT_ID
    ├── README.md
    ├── public/
    │   ├── favicon.svg
    │   └── images/                             # logo, ocean backdrop, home/auth/dashboard/leaderboard/
    │                                           # recovery/result/not-found banners, diff-* difficulty scenes
    └── src/
        ├── main.tsx                            # Entry point and providers
        ├── App.tsx                             # Routes, layout, lazy-loaded pages
        ├── index.css                           # Global styling
        ├── format.ts, vite-env.d.ts, setupTests.ts, testUtils.tsx
        ├── api/
        │   ├── axios.ts                        # Clients, in-memory token store, refresh, error normalisation
        │   ├── authApi.ts, gameApi.ts, playerApi.ts
        │   ├── googleIdentity.ts               # Google Identity script loader
        │   ├── useApiQuery.ts                  # Read-only data hook
        │   ├── authMessages.ts, userMapper.ts
        │   └── *.test.ts                       # authApi, authMessages, axios, gameApi, profileApi, userMapper
        ├── components/
        │   ├── auth/       AuthLayout, GoogleSignInButton, PasswordInput, ProtectedRoute
        │   ├── game/       AbandonDialog, AnswerForm, FishPuzzle, GameHud, GameTimer, LivesDisplay
        │   ├── layout/     Bubbles, Navbar, SceneBanner
        │   ├── profile/    ProfileEditor, ProgressCard
        │   ├── shared/     Avatar, ConfirmDialog, ErrorNotice, LoadingSpinner
        │   └── *.test.tsx  components, GoogleSignInButton, GameTimer, ProfileEditor
        ├── context/
        │   ├── AuthContext.tsx                 # Who is signed in
        │   └── GameContext.tsx                 # Shares the game controller
        ├── events/
        │   ├── gameEvents.ts                   # Typed GameEvent union + response-to-event mappers
        │   ├── gameReducer.ts                  # Pure state transitions
        │   ├── useGameController.ts            # Events -> REST calls -> events
        │   ├── deadline.ts                     # Server deadline helpers
        │   └── *.test.ts                       # gameReducer, useGameController
        ├── pages/
        │   ├── Home, Login, Register, Dashboard, Difficulty, Game,
        │   │   Recovery, Result, Leaderboard, Profile, NotFound  (.tsx)
        │   └── *.test.tsx                      # auth, data, gameplay, googleLogin
        ├── theme/difficulty.ts                 # Titles, colours and scene image per difficulty
        ├── types/index.ts                      # Request/response contracts
        └── utils/imageResize.ts (+ test)       # Square-crop and resize profile photos
```

---

## 11. Further documentation

| Document | Contents |
| --- | --- |
| [`DOCKER.md`](DOCKER.md) | Docker Compose setup and useful commands. |
| [`fish-counter-backend/README.md`](fish-counter-backend/README.md) | Backend configuration, authentication, game API, Google sign-in. |
| [`fish-counter-backend/FRONTEND_API_GUIDE.md`](fish-counter-backend/FRONTEND_API_GUIDE.md) | API details and examples for frontend developers. |
| [`fish-counter-backend/docs/SERVICE_GUIDE.md`](fish-counter-backend/docs/SERVICE_GUIDE.md) | Backend service guide. |
| [`fish-counter-frontend/README.md`](fish-counter-frontend/README.md) | Frontend structure, auth flow, event-driven design. |
| [`FIsh-Counter-Bruno/README.md`](FIsh-Counter-Bruno/README.md) | Using the Bruno request collection. |
| [`Fish_Game_Code_Study_Guide.md`](Fish_Game_Code_Study_Guide.md) | Code walkthrough mapped to the four assessment themes. |

---

## 12. Troubleshooting

| Symptom | Likely cause and fix |
| --- | --- |
| Backend fails at startup with a JWT or secret error | `JWT_SECRET` missing or shorter than 32 bytes. Set a random value. |
| Backend cannot connect to the database | PostgreSQL not running, or `DB_URL` / `DB_USERNAME` / `DB_PASSWORD` do not match. For local runs the backend must start from `fish-counter-backend` so it finds `.env`. |
| Docker: `DB_PASSWORD` / `JWT_SECRET` not set | Create the root `.env` from `.env.example` before `docker compose up`. |
| Changed `DB_PASSWORD` but the database still rejects it | The old password is stored in the `postgres_data` volume. Update the PostgreSQL user, or remove the volume (this deletes data). |
| Browser shows CORS errors | The frontend origin differs from `FRONTEND_ORIGIN`. Use `http://localhost:3000`, not `127.0.0.1`, or update the setting. |
| Vite refuses to start | Port 3000 is in use (`strictPort` is on). Free the port. |
| `502` when requesting a round | The Fish/Banana service is unreachable or returned an unexpected response. Check your connection and `FISH_API_URL` / `BANANA_API_URL`. |
| Signed out after refreshing the page | By design: tokens are kept in memory only. Sign in again; game progress is restored from the server. |
| Google button missing | `VITE_GOOGLE_CLIENT_ID` is empty (rebuild the frontend in Docker after setting it). |
