# Fish Counter - React + TypeScript frontend

Underwater counting game for **CIS045-3 Distributed Service Architectures**. This single-page app talks to the existing Spring Boot REST API (`../fish-counter-backend`) over HTTP/JSON. It contains no game rules: the backend owns lives, scores and deadlines.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
```

| Command | Purpose |
|---|---|
| `npm run dev` | Dev server (pinned to port **3000**) |
| `npm run build` | Type-check + production build |
| `npm run lint` | ESLint |
| `npm test` | Vitest unit/component/integration-style tests (mocked HTTP) |

Configuration: copy `.env.example` to `.env` (already present). The only variable is `VITE_API_BASE_URL=http://localhost:8080/api/v1`. It is read once in `src/api/axios.ts`. Restart Vite after changing it. Never put secrets in `VITE_*` variables: they are shipped to the browser.

### Backend CORS

The backend allows exactly one origin, `FRONTEND_ORIGIN` (default `http://localhost:3000`), with credentials, the headers `Content-Type`, `X-CSRF-TOKEN`, `Authorization`, and the methods `GET/POST/PUT/DELETE/OPTIONS`. That is why Vite is pinned to port 3000 with `strictPort`. For another origin set `FRONTEND_ORIGIN=<origin>` in the backend `.env`; for HTTPS deployments also set `SESSION_COOKIE_SECURE=true` (and `SESSION_COOKIE_SAME_SITE=none` if the sites differ). No backend code changes were needed.

## Structure

```
src/
  api/        axios.ts (clients, token store, refresh, error normalisation)
              authApi.ts  gameApi.ts  playerApi.ts  useApiQuery.ts (read-only page data hook)
  components/ Navbar, ProtectedRoute, GameTimer, LivesDisplay, FishPuzzle, LoadingSpinner
              + AnswerForm, GameHud, ConfirmDialog, AbandonDialog, ErrorNotice, PasswordInput, Bubbles,
                AuthLayout, SceneBanner, ProgressCard (picture-based layout pieces)
  context/    AuthContext.tsx (who is signed in)   GameContext.tsx (shares the game controller)
  events/     gameEvents.ts (typed events + response->event mappers)
              gameReducer.ts (pure state transitions)
              useGameController.ts (event handlers + REST side effects)
              deadline.ts (server timestamp helpers)
  pages/      Home Login Register Dashboard Difficulty Game Recovery Result Leaderboard Profile NotFound
  theme/      difficulty.ts (title, colours and scene picture per difficulty - presentation only)
  types/      index.ts (request/response contracts)
public/images/  scene pictures (backdrop, hero, banners, difficulty scenes) + logo.png
```

Puzzle pictures are never stored here: they always come from the backend (`round.image`, `puzzle.image`).

## Integrated endpoints

| Area | Endpoint |
|---|---|
| Auth | `GET /auth/csrf`, `POST /auth/register`, `POST /auth/login`, `POST /auth/google`, `POST /auth/refresh`, `GET /auth/me`, `POST /auth/logout` |
| Game | `POST /game/start`, `GET /game/round`, `POST /game/answer`, `POST /game/timeout`, `GET /game/resume`, `POST /game/restart`, `POST /game/abandon` |
| Recovery | `GET /recovery/puzzle`, `POST /recovery/answer` |
| Player | `GET /profile`, `PUT /profile`, `PUT /profile/avatar`, `DELETE /profile/avatar`, `GET /leaderboard/{difficulty}?page&size` |

## Authentication flow

1. **Register / login / logout** use the backend's session + CSRF flow (`sessionClient`, `withCredentials`): a *fresh* `GET /auth/csrf` precedes every state-changing call and its token goes in `X-CSRF-TOKEN`. These requests never carry an `Authorization` header (the backend would route them to the stateless chain). `confirmPassword` is never sent.
2. **Login** returns user + `accessToken` + `refreshToken`. `AuthContext` stores them in the in-memory `tokenStore` and verifies them with `GET /auth/me`.
3. **Protected calls** use `apiClient`, whose request interceptor adds `Authorization: Bearer <accessToken>`. Pages never touch tokens.
4. **Refresh**: on a 401 the response interceptor performs a *single-flight* `POST /auth/refresh` (concurrent 401s share one request; refresh tokens rotate and are single-use), stores both new tokens atomically and retries the original request **once**. If the refresh token is rejected the session is cleared and the player is sent to `/login` with a notice. If the server is merely unreachable the session is kept.
5. **Logout** ends the server session (CSRF + cookie) and always clears local tokens. The backend does **not** revoke issued JWTs; the UI says so rather than claiming otherwise.

**Token storage trade-off:** tokens live only in memory, never in `localStorage`. A full page reload therefore requires signing in again (the player is returned to the page they were on, and game progress is restored from the server). Silent persistent login would need an `HttpOnly` refresh cookie issued by the backend, which is a backend change.

## Event-driven architecture

```
click / Enter / timer expiry / HTTP response
   -> typed GameEvent                 events/gameEvents.ts
   -> pure reducer transition         events/gameReducer.ts
   -> side effect: REST call          events/useGameController.ts
   -> result event(s) -> re-render
```

* **Events** (`GAME_STARTED`, `ROUND_LOADED`, `ANSWER_SUBMITTING`, `ANSWER_SUBMITTED`, `ROUND_TIMEOUT`, `LIFE_LOST`, `LEVEL_COMPLETED`, `RECOVERY_REQUIRED`, `RECOVERY_COMPLETED`, `GAME_RESUMED`, `GAME_ABANDONED`, `GAME_ERROR`, plus a few for recovery and reconciliation) form one discriminated union. The reducer ends in an exhaustiveness check.
* **Reducer** is pure, never calls the API and ignores events invalid for the current phase (a late or duplicate response returns the *same* state object).
* **Controller** turns events into requests. `eventsForAnswer()` maps one `/game/answer` response to `ANSWER_SUBMITTED`, then `LIFE_LOST` / `LEVEL_COMPLETED` / `RECOVERY_REQUIRED`. Success events are dispatched only after the server answered.
* **Safety rules:** a challenge token is never submitted twice; an uncertain outcome (409, network error) is settled with `GET /game/resume` instead of retrying; results of superseded requests are dropped; round/resume requests are de-duplicated (React Strict Mode).
* **Timer** (`GameTimer`) shows `deadline - Date.now()` against the server's absolute deadline, fires `ROUND_TIMEOUT` once per deadline, clears its interval on expiry/unmount and recomputes when a background tab wakes. If the device clock runs ahead and the server answers 409 "not expired", the controller polls `/game/resume` (bounded) instead of deducting anything locally.

## Low coupling, high cohesion

Pages render state and call actions; they import no Axios. `api/*` only builds requests. `AuthContext` is the only owner of "who is signed in". The reducer knows nothing about HTTP; the controller takes the API as an injectable dependency (`GameApi`), which is how the tests run it without a server. Each component has one job (`GameTimer` = countdown, `LivesDisplay` = hearts, `FishPuzzle` = picture + question).

## Interoperability

React (browser) -> JSON over REST/HTTP -> Spring Boot -> external University Fish/Banana puzzle APIs. The frontend never calls the university APIs directly and holds no backend secrets. HTTP failures are normalised into one `ApiError` (400/401/403/404/409/502, network, timeout; bodies without a `message` are handled).

## Demonstration script

1. Start PostgreSQL + the backend (`:8080`), then `npm run dev`.
2. **Virtual identity:** Register -> Log in -> note `Authorization: Bearer ...` in the Network tab on `/game/*`; show `/profile` and that `/dashboard` redirects to `/login` when signed out.
3. **Interoperability:** Play EASY; show the JSON request/response for `/game/round` (picture served by the external API via the backend).
4. **Event-driven:** answer correctly (`ANSWER_SUBMITTING` -> `ANSWER_SUBMITTED` -> level result), answer wrongly (`LIFE_LOST`), let the timer run out (`ROUND_TIMEOUT` -> `POST /game/timeout`), run out of lives (`RECOVERY_REQUIRED` -> recovery puzzle). Open `events/` and walk the flow.
5. **Token refresh:** in DevTools, `const ax = await import('/src/api/axios.ts'); ax.tokenStore.set({accessToken:'x', refreshToken: ax.tokenStore.getRefreshToken()})`, then click around: exactly one `POST /auth/refresh` appears and nothing fails.
6. **Coupling/cohesion:** show the folders and the injectable `GameApi`; run `npm test`.

## Google sign-in and profile editing

* **Profile:** the Profile page lets a player change their **display name** and **photo**. The login `username` is permanent (it is the token subject). Photos are cropped to a square and shrunk to 256x256 JPEG in the browser (backend limit: 256 KB, PNG/JPEG/WebP) and stored in the database (`users.avatar_data`).
* **Google button (optional):** shown only when `VITE_GOOGLE_CLIENT_ID` is set. Setup:
  1. Google Cloud Console -> APIs & Services -> Credentials -> *Create OAuth client ID* -> **Web application**.
  2. Add `http://localhost:3000` under *Authorised JavaScript origins*.
  3. Put the client id in `fish-counter-frontend/.env` as `VITE_GOOGLE_CLIENT_ID=...` **and** in `fish-counter-backend/.env` as `GOOGLE_CLIENT_ID=...` (the same value; it is public, not a secret). Restart both.
* **Flow:** Google returns an ID token to the browser -> `POST /auth/google` -> the backend verifies it (signature, issuer, audience, expiry, verified e-mail) and answers like `/auth/login` (session + access/refresh tokens). The first sign-in creates the player; existing password accounts are never linked by e-mail.
* An older backend without these fields still works: missing profile fields get defaults (`src/api/userMapper.ts`).
