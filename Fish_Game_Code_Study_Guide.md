# Fish Counter application code study guide

This guide explains the application as it exists in this repository. It is intended to help you understand and investigate your own code. Follow the current assessment brief and your tutor's guidance when preparing your individual submission. The brief permits generative AI for code but not for the video; do not treat this guide as a video script.

## 1. What the assessment asks you to understand

The assessment asks for an authentic individual video, at most 10 minutes, beginning with a short working demonstration and then explaining four themes using your code: **low coupling and high cohesion**, **event-driven programming**, **interoperability**, and **virtual identity**. The stronger rubric descriptors ask for critical discussion, justification and alternatives, not just definitions. The code, source acknowledgements and evidence of presenting to the tutor are separate supporting requirements. Consult the actual brief and BREO for current details; this guide is not proof of assessment compliance.

## 2. What the application does

Fish Counter is a browser game. A player registers or signs in, chooses a difficulty, answers questions about pictures obtained from the Fish service, gains points and progresses through levels. Wrong answers and expired rounds cost lives. When no lives remain, a Banana puzzle can restore a life. The application also provides a profile, game history and a leaderboard.

The React client handles display and interaction. Spring Boot owns the authoritative game state, checks answers and deadlines, manages identity, and persists player data in PostgreSQL. Fish and Banana are external services; Google sign-in is optional.

```text
Browser: React + TypeScript
    |  HTTP JSON; session cookie + CSRF for login,
    |  bearer access token for protected requests
    v
Spring Boot REST controllers
    | -> services and rules -> repositories -> PostgreSQL
    | -> Fish API (puzzles)
    | -> Banana API (recovery puzzles)
    | -> Google token verification (optional identity provider)
```

**Architecture classification:** the frontend, backend, database and external APIs communicate across process or network boundaries. The backend itself is a layered application, not evidence of multiple independently deployed business microservices. The frontend event reducer is an in-process event-driven design; there is no message broker in the inspected game flow.

## 3. Repository map

| Location | Purpose |
| --- | --- |
| `fish-counter-frontend/` | Browser application, tests, Vite build and container configuration. |
| `fish-counter-backend/` | Java REST application, database migrations, tests and Maven build. |
| `FIsh-Counter-Bruno/` | Saved API requests for manual exploration. |
| `compose.yaml` | Defines PostgreSQL, backend and frontend containers and a persistent database volume. |
| `.env.example` files | Describe configuration names; actual `.env` files can contain secrets and should not be shared. |
| `DOCKER.md` | Container setup and operational instructions. |

## 4. Frontend structure

```text
src/
  main.tsx        application entry and providers
  App.tsx         routes, shared layout and lazy-loaded pages
  api/            HTTP clients, endpoint wrappers and error handling
  components/     reusable visual and interaction components
  context/        shared authentication and game state
  events/         typed game events, reducer, controller and deadlines
  pages/          screen-level components
  theme/          difficulty presentation
  types/          TypeScript request and response shapes
  utils/          image processing utilities
  index.css       application styling
public/images/    static visual assets
```

### Routes and screens

`App.tsx` defines public routes for Home, Login and Register. `ProtectedRoute` wraps Dashboard, Difficulty, Game, Recovery, Result, Leaderboard and Profile. `NotFound` handles unmatched routes. Gameplay and data screens are lazy loaded with `Suspense`, so they can be loaded when needed. `GameProvider` is keyed by user ID, so changing user resets the frontend game state. A route guard improves navigation, but the backend must still authenticate every protected API call: a browser guard alone is not security.

`Dashboard` shows player information; `Difficulty` starts or changes the chosen game; `Game` presents the current round; `Recovery` handles the extra puzzle; `Result` presents level results; `Leaderboard` and `Profile` display server data. `Login` and `Register` collect credentials. Read each screen alongside the corresponding API wrapper to trace an interaction.

### Components and state

`FishPuzzle` displays the image and question, `AnswerForm` collects an answer, `GameTimer` displays time, `LivesDisplay` displays lives, and `GameHud` groups game information. Other components provide navigation, dialogs, loading/error states, password inputs, profile editing and Google sign-in. Their job is presentation and user interaction, not authoritative scoring.

`AuthContext.tsx` owns the current signed-in user. `GameContext.tsx` exposes the game controller to screens. In `events/`, `gameEvents.ts` defines typed events and maps server responses to events; `gameReducer.ts` computes UI state; `useGameController.ts` coordinates asynchronous requests and dispatches events; `deadline.ts` supports deadline calculations. `types/index.ts` documents the TypeScript shapes passed between these pieces. These types help development but do not validate untrusted network data by themselves.

### HTTP layer

`api/authApi.ts`, `gameApi.ts`, and `playerApi.ts` wrap the backend endpoints. `axios.ts` centralises client configuration, in-memory tokens, authorization headers, refresh, retry and error normalization. `useApiQuery.ts` supports read-only requests; `authMessages.ts` and `userMapper.ts` adapt messages and user data. This keeps pages from needing to know the HTTP authentication details.

Example from `src/api/gameApi.ts`:

```ts
export async function submitAnswer(request: SubmitAnswerRequest): Promise<AnswerResponse> {
  const { data } = await apiClient.post<AnswerResponse>('/game/answer', request)
  return data
}
```

The wrapper translates a typed application action into an HTTP POST and returns the response. The backend, not this wrapper, determines whether the answer is correct. The `GameApi` interface in the same file makes it possible to inject a fake API in controller tests, reducing coupling to live network calls.

## 5. Backend structure

The Java source root is `fish-counter-backend/src/main/java/com/fishcounter/backend/`.

| Package | Responsibility |
| --- | --- |
| `controller` | HTTP routes, request binding, validation and delegation. |
| `service` | Authentication, game rules, scoring, checkpoints, recovery, profiles and rankings. |
| `repository` | Database access through Spring Data repository methods. |
| `entity` | Persistent Java models mapped to database records. |
| `dto` | Request and response shapes, separate from persistent entities. |
| `security` | JWT generation/verification configuration, user lookup and Google identity verification. |
| `config` | Spring Security filter chains, CORS and outbound WebClient settings. |
| `client` | Integration with external puzzle services and in-memory challenge storage. |
| `enums` | Supported difficulties and attempt states. |
| `exception` | Central HTTP exception handling. |

`FishCounterBackendApplication.java` boots Spring. `pom.xml` defines build dependencies. `application.yml` configures the runtime from environment values. Flyway migrations in `src/main/resources/db/migration/` create and evolve the schema; Hibernate validates it. Test sources are under `src/test/`.

### Controller example

`controller/GameController.java` exposes the game's HTTP interface:

```java
@PostMapping("/answer")
public GameDto.AnswerResponse answer(
    Principal p, @Valid @RequestBody GameDto.SubmitAnswerRequest request) {
  return service.submitAnswer(p.getName(), request);
}
```

`@PostMapping` maps the route, `@RequestBody` binds JSON to a DTO, and `@Valid` activates its validation constraints. The `Principal` identifies the authenticated caller. The controller delegates the rule to `GameService`, which can check the player's own checkpoint rather than trusting a user ID supplied in the request. The full route is `/api/v1/game/answer` because of the class-level mapping.

Other controllers are `AuthController` (identity), `RecoveryController` (Banana puzzle), `ProfileController` (profile and avatar), and `LeaderboardController` (paged ranking with input bounds). `GlobalExceptionHandler` converts handled errors into HTTP responses. The corresponding DTO files define the messages used across the boundary.

### Services and persistence

`GameService` starts, resumes, abandons and restarts games; requests a round; checks answers and timeouts; advances levels; and uses transactions and locks when modifying state. `ScoringService` contains calculation rules. `CheckpointService` manages the active game checkpoint. `RecoveryService` manages the Banana challenge. `LeaderboardService` maintains progress and exposes ranking/history. `ProfileService` handles profile details and validates avatar content. `AuthService`, `RefreshTokenService` and `UserMapper` support account management and identity responses.

Entities and repositories match the persisted concepts: `User`, `PlayerProgress`, `LevelAttempt`, `RoundAttempt`, `GameCheckpoint`, `RecoveryLog` and `RefreshToken`. A user has progress for each difficulty and can have attempts; an attempt has completed rounds and recovery records. A checkpoint points to the active attempt. The initial schema enforces one checkpoint per user and a composite foreign key connecting the checkpoint to an attempt belonging to that user. Later migrations adjust score precision, add refresh tokens, and add profile and Google fields. Database constraints complement service checks.

## 6. Game rules and calculations

`Difficulty.java` stores base points, a life divisor, starting time and minimum time for each difficulty. `ScoringService` implements these rules:

| Difficulty | Expected answer | Base points at level 1 | Start seconds | Minimum seconds |
| --- | --- | ---: | ---: | ---: |
| EASY | fish | 100 | 30 | 5 |
| MEDIUM | fish + chests | 150 | 20 | 3 |
| HARD | absolute difference | 200 | 15 | 2 |
| HARDEST | fish × chests | 300 | 10 | 1 |

For example, 5 fish and 2 chests produce answers 5, 7, 3 and 10 respectively. Initial lives are `max(1, round-half-up(level / lifeDivisor))`. Each level contains a number of rounds equal to its level number. Time halves for each block of ten levels, bounded by the difficulty minimum. Base points increase by 10 per level. A correct round receives `base + base × remaining time / allowed time`. The level score multiplies total round points by `1 + accuracy`, then rounds; accuracy uses completed rounds and lives lost, including relevant failed attempts since the previous completion. The code clamps remaining time and uses `BigDecimal` for precision.

Example from `ScoringService.java`:

```java
return switch (difficulty) {
  case EASY -> fish;
  case MEDIUM -> Math.addExact(fish, chests);
  case HARD -> Math.abs(fish - chests);
  case HARDEST -> Math.multiplyExact(fish, chests);
};
```

The switch makes each rule explicit; checked arithmetic helps detect overflow. If a level 1 EASY player answers with 15 seconds of a 30-second allowance left, the round score is 100 + 100 × 15/30 = 150 before the level accuracy multiplier.

## 7. End to end workflows

### Registration and login

1. The browser gets `/api/v1/auth/csrf`; it sends the returned CSRF token with credentialed session requests.
2. Registration sends a username and password to `/auth/register`. `AuthService` checks for duplicate usernames, hashes the password using the configured encoder and saves a user. Registration does not itself sign the user in.
3. Login sends credentials to `/auth/login`. `AuthenticationManager` checks them. `AuthController.startSession` issues a token pair, changes the session ID, resets the CSRF token, and saves the authentication in the security context.
4. The frontend stores access and refresh tokens in memory. Protected requests attach the bearer access token. On a 401, the frontend may exchange the refresh token once, store the new pair and retry; concurrent requests share a refresh operation.
5. Logout ends the session and clears frontend tokens. Existing issued access and refresh tokens are not revoked by session logout; a refresh token may remain usable until expiry.

### Start, answer and progress

1. The player chooses difficulty. `POST /game/start` checks the user, existing checkpoint and unlocked level, creates a level attempt and saves a checkpoint.
2. `GET /game/round` checks state, fetches a Fish puzzle if necessary, computes its correct answer on the server, records a deadline, and returns the image, question, deadline and opaque challenge token. It does not return the expected numeric answer as a field.
3. The screen shows the puzzle and countdown. Submitting sends a number and the challenge token to `/game/answer`.
4. The backend locks the checkpoint, checks the deadline and consumes the matching one-use challenge. A wrong answer loses a life. A correct answer records the round and awards points; the last round completes the level, updates progress and starts the next attempt.
5. The response is converted to frontend events and the reducer updates the view. The server remains the authority for lives and score.

The puzzle image itself may make the answer visible to the player, which is the intended game; keeping the answer out of the response prevents simply reading the explicit solution field. It does not prevent automation or cheating in general.

### Timeout, recovery and resume

The timer uses the server-issued absolute deadline. `/game/timeout` checks the exact deadline and rejects requests for a stale or not-yet-expired round, preventing repeated timeout calls from applying the same life loss. `/game/resume` loads the saved checkpoint and can apply an expired timeout. For uncertain network outcomes, the frontend reconciles with the server rather than blindly repeating an answer.

At zero lives, `/recovery/puzzle` obtains a Banana challenge. `/recovery/answer` consumes its token; a correct answer restores one life, logs recovery and permits play to continue. A wrong answer requires another challenge. Restart instead marks the old attempt failed and creates a new attempt for the same level. Abandon marks the attempt failed and deletes the checkpoint.

## 8. Four assessed concepts with code evidence

### A. Low coupling and high cohesion

**Cohesion** means related responsibilities are grouped. `ScoringService` groups score, time, answer and lives calculations; `GameTimer` focuses on rendering and firing a deadline event. **Coupling** describes dependencies between parts. Controllers depend on services, while pages use API functions and game actions instead of directly performing database work. `GameApi` allows the controller hook to receive a fake for tests.

Discuss a trade-off: the backend `GameService` coordinates many repositories and responsibilities. That makes the game flow easy to find in one place but also makes the class large and testing more involved. Further separation into round, lifecycle and completion services could reduce its responsibilities, although it would introduce more interfaces and coordination. Do not claim the application has no coupling: collaboration requires dependencies, and its external JSON contract is a real dependency.

### B. Event-driven programming

An event represents something that happened or is happening, such as a click, deadline or server response. The frontend converts these into typed `GameEvent` values. A reducer receives the old state and an event, returning the next state. HTTP requests occur in the controller hook, outside the pure reducer.

Example from `events/gameReducer.ts`:

```ts
case 'ANSWER_SUBMITTING':
  if (state.phase !== 'ready' || !state.round) return state
  return { ...state, phase: 'submitting', error: null }
```

The guard accepts the transition only when a round is ready. Returning the original state for an invalid event reduces the effect of late or duplicate responses. The controller then sends the answer; `eventsForAnswer` maps the actual response to `ANSWER_SUBMITTED` and, as appropriate, `LIFE_LOST`, `LEVEL_COMPLETED` or `RECOVERY_REQUIRED`. This is local event handling, not evidence of a distributed event bus. An alternative would be local state in each screen: simpler initially, but coordinating asynchronous responses, retries and phases across screens becomes harder.

### C. Interoperability

Interoperability is independent components exchanging information through agreed contracts. The React/TypeScript browser and Java/Spring backend communicate using HTTP and JSON. The backend also uses HTTP to call Fish and Banana; their formats are interpreted by Java clients. `FishApiClient` requests JSON and validates that `question`, `fish` and `chest` have the required types and values; `BananaApiClient` handles its `question` and `solution` and accepts either an HTTP image URL or encoded PNG. Errors become an HTTP 502 response.

```java
web.get()
    .uri(/* configured URL with out=json */)
    .retrieve()
    .bodyToMono(String.class)
    .block();
```

This is an abbreviated illustration of `FishApiClient.fetchPuzzle`; consult the source for the complete URI construction and validation. `block()` means this call waits for the upstream response; using WebClient does not make the entire request path non-blocking. Server-side integration centralizes validation and keeps the solution out of the response, but creates a dependency on upstream availability and latency. An alternative would be a browser-to-provider call; that changes CORS, validation and exposure of upstream data. The backend can return a URL that causes the browser to retrieve an image separately, so distinguish JSON retrieval from image retrieval.

### D. Virtual identity and security

Virtual identity is the application's representation of a player and how it links requests to that player. A username and `User` record identify a local account; authentication establishes who is making a request. Authorization decides whether a request may access a protected resource. `Principal.getName()` connects a protected request to the user used by services.

In `SecurityConfig`, the password encoder uses BCrypt. The first security chain handles requests with an Authorization header and the refresh route as stateless; the second handles browser sessions and CSRF. CORS permits the configured frontend origin and selected methods and headers. CORS is a browser policy and is not a substitute for authentication. Session state-changing calls use a CSRF token; the bearer chain disables CSRF because it does not use session authentication. HTTPS is needed in deployment to protect credentials and tokens in transit.

Example from `AuthController.java`:

```java
var authentication = manager.authenticate(
    UsernamePasswordAuthenticationToken.unauthenticated(body.username(), body.password()));
var user = auth.getCurrentUser(authentication.getName());
return startSession(authentication, user, request, response);
```

The manager verifies the credentials through Spring Security before a session and token pair are created. The session ID changes after authentication, reducing session fixation risk. Signed access tokens have a limited lifetime; signing does not encrypt their contents. Refresh tokens are random, stored as SHA-256 hashes, locked for rotation, and replaced when used. The frontend stores tokens in memory rather than localStorage, reducing persistence across reloads but requiring another sign-in after a full reload. Memory storage does not protect against malicious scripts running in the page.

Optional Google sign-in validates a Google ID token before finding or creating a local user; an existing password account is not automatically linked merely by matching email. A session-only design would avoid handing bearer tokens to JavaScript but needs secure cookie and CSRF handling. A persistent HttpOnly refresh cookie is another possible design, requiring changes to cookie, CSRF and session handling. Neither alternative is already implemented merely because it is discussed here.

### Additional security and reliability boundaries

- `PuzzleStore` generates random challenge tokens, associates them with a user, attempt, round and type, checks expiry and removes them on consumption. It is an in-memory single-instance store: restarts lose challenges and multiple backend instances would need shared coordination. The saved Fish deadline prevents obtaining extra round time after a restart.
- Avatar uploads are size/type checked by the backend, not just the browser. Credentials and secrets belong in environment configuration; never copy actual `.env` values into a report or recording.
- Session logout does not revoke existing tokens. Production hardening could include refresh-token revocation, rate limiting, stricter deployment controls and monitoring; verify any such controls before claiming they exist.
- Database transactions and checkpoint locking reduce conflicting updates. External puzzle fetches occur outside the critical transaction and the game state is checked again afterwards. This limits how long database locks are held while accounting for state changes during a network call.

## 9. API map

All routes below are relative to `/api/v1`.

| Area | Endpoints | Purpose |
| --- | --- | --- |
| Identity | `GET /auth/csrf`; `POST /auth/register`, `/auth/login`, `/auth/google`, `/auth/refresh`, `/auth/logout`; `GET /auth/me` | Account, session, token and current identity operations. |
| Gameplay | `POST /game/start`, `/game/answer`, `/game/timeout`, `/game/restart`, `/game/abandon`; `GET /game/round`, `/game/resume` | Game lifecycle and authoritative state. |
| Recovery | `GET /recovery/puzzle`; `POST /recovery/answer` | Challenge and life recovery. |
| Player | `GET /profile`; `PUT /profile`; `PUT` or `DELETE /profile/avatar`; `GET /leaderboard/{difficulty}` | History, profile, image and ranking. |

Validation errors, authentication failures, state conflicts and upstream failures are different cases. For example, 401 means authentication is missing or invalid; 403 may indicate denied access or CSRF failure; 409 can mean the requested action conflicts with current game state; 502 can indicate an unavailable puzzle provider. Exact response bodies depend on the point of failure.

## 10. Deployment and testing

For local setup, consult the repository READMEs and `.env.example`. The frontend uses Vite and the backend uses Java 21, Maven, Spring Boot and PostgreSQL. Docker Compose defines `db`, `backend` and `frontend`; the frontend is exposed on port 3000 and PostgreSQL uses a named volume. Configuration and secrets are environment driven. Frontend `VITE_` values are built into browser assets and must not contain secrets.

Frontend tests include API, reducer, controller, component and page tests using mocked HTTP. Backend tests include scoring, puzzle clients/store, token/security, gameplay, profile and Google scenarios. Examples: `ScoringServiceTest`, `GameplayIntegrationTest`, `JwtSecurityTest`, `gameReducer.test.ts` and `useGameController.test.ts`. The backend README says integration tests need configured PostgreSQL and mock puzzle services. Test files demonstrate intended checks; their presence alone does not prove that tests currently pass. No test run or live end-to-end verification was performed for this guide.

## 11. Study and inspection checklist

1. Run the application using its documented configuration and trace one correct answer, one wrong answer, a timeout, and recovery. Observe actual responses; do not expose tokens in shared screenshots.
2. In the editor, follow `Game.tsx` → `useGameController.ts` → `gameApi.ts` → `GameController.java` → `GameService.java` → `ScoringService.java` and the repositories. Describe what crosses each boundary.
3. Trace `Login.tsx` → `authApi.ts` → `AuthController.java` → Spring Security and `AuthService`; then inspect `axios.ts` and `RefreshTokenService.java` for protected calls and token renewal.
4. For each assessed concept, identify a real example, explain why the design was chosen, give an alternative and discuss its trade-off in your own understanding.
5. Check the assessment brief for deliverables and acknowledge external or AI-generated code as required. Evidence of tutor presentation, authorship and actual testing must come from your own work.

## 12. Source references

- Assessment: `CIS045-3_AY2627_SEM1_Assessment - Tagged.pdf`, especially deliverables and four-theme marking rubric.
- Project source: the paths named throughout this guide, together with `fish-counter-backend/README.md`, `fish-counter-frontend/README.md`, the database migrations and `compose.yaml`.
- University Fish API referenced by the assessment: https://marcconrad.com/uob/fish/doc.php

This guide reflects static inspection of selected source and configuration files. For precise behavior and complete implementation details, read the corresponding source files and tests; configurations and later changes can alter the running application.
