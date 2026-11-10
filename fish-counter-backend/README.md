# Fish Counter backend

Java 21, Spring Boot 3.5 and PostgreSQL are required. Set `DB_URL`, `DB_USERNAME` and `DB_PASSWORD`, then run `mvn spring-boot:run`. Flyway applies the schema migrations and Hibernate validates the result. Other configuration includes `SERVER_PORT`, `FRONTEND_ORIGIN`, `FISH_API_URL`, `BANANA_API_URL`, `HTTP_CONNECT_TIMEOUT_MS`, `HTTP_RESPONSE_TIMEOUT_MS` and `CSRF_ENABLED`. Use `SESSION_COOKIE_SECURE=true` with HTTPS; adjust `SESSION_COOKIE_SAME_SITE` for the deployed frontend origin (cross-site cookies require SameSite=None and Secure). `CSRF_ENABLED` defaults to `true` and should remain enabled for browser-based deployments.

See `.env.example` for the available variables and local defaults. Copy it to `.env` in the backend directory and set your database credentials and JWT secret. Spring loads this file from the process working directory; run the app with `fish-counter-backend` as its working directory. Environment variables set in the OS or IDE take precedence. The `.env` file uses Java properties syntax (`KEY=value`), without `export` or shell quoting, and is ignored by Git.

Set `JWT_SECRET` to a unique, cryptographically random secret of at least 32 UTF-8 bytes before starting the application. For example, generate a random value with `openssl rand -base64 32`. Keep it private and use HTTPS in deployments.

## Bearer token authentication

Send username and password as JSON to `POST /api/v1/auth/login`, using the session CSRF flow below. The response includes user details, `accessToken`, `refreshToken`, `tokenType`, `expiresIn` (900 seconds), and `refreshExpiresIn` (604800 seconds). Send `Authorization: Bearer <accessToken>` to access protected endpoints. Bearer requests do not use the session or require a CSRF token. Access tokens are signed, not encrypted.

To renew, send `POST /api/v1/auth/refresh` with JSON `{"refreshToken":"..."}` and no Authorization header. It returns a new access token and refresh token. Refresh tokens are random, stored hashed in the database, expire after seven days and are rotated on every successful refresh; using an old, invalid or expired token returns 401. Keep the returned refresh token private. Each login creates a separate refresh token. Session logout does not revoke either kind of token; an issued refresh token can still be used until it expires. Protect tokens in transit with HTTPS.

## Browser session

Use credentialed requests. Fetch `GET /api/v1/auth/csrf` and send its `token` in the `X-CSRF-TOKEN` header on state-changing requests, including registration and login. Fetch a fresh CSRF token after login because authentication invalidates the previous token. Logout invalidates the session.

## Game API

`POST /api/v1/game/start` accepts `{"difficulty":"EASY","level":1}`; omit level to select the highest unlocked level. Only one game can be active per user. `POST /api/v1/game/abandon` abandons the current run before switching difficulty. `GET /api/v1/game/round` returns the Fish image URL, question, token and deadline; submit the token and numeric answer to `POST /api/v1/game/answer`. Use `GET /api/v1/game/resume` to restore server state. A client can call `POST /api/v1/game/timeout` with `{"deadlineAt":"..."}` using the round's exact deadline. This prevents repeated timeout requests from deducting additional lives. An expired submission is rejected; call timeout or resume to apply the life loss. `POST /api/v1/game/restart` is available when lives reach zero.

When recovery is required, fetch `GET /api/v1/recovery/puzzle` and submit the token and answer to `POST /api/v1/recovery/answer`. Rankings are at `GET /api/v1/leaderboard/{difficulty}?page=0&size=20` and player history is at `GET /api/v1/profile`. These routes require authentication.

Fish and Banana are requested as JSON, and their `question` image URLs are passed through to the client. Fish responses provide `question`, `fish` and `chest`; Banana provides `question` and `solution`. Submit recovery answers as a number (`{"challengeToken":"...","answer":3}`); for compatibility, recovery also accepts a Banana response object as `answer` and reads its `solution`. Answers are held only in a single-instance in-memory store. After a backend restart, a replacement puzzle can be fetched using the existing deadline; a restart never grants more time. The deadline starts when a puzzle is issued, including after a wrong answer or recovery.

`mvn clean verify` requires a PostgreSQL database configured through the environment above. Integration tests use mocked puzzle clients; they do not require the live puzzle services.

## Google sign-in, profile name and photo

* Migration `V4__user_profile_and_google.sql` adds `display_name`, `email`, `google_sub`, `picture_url`, `avatar_content_type`, `avatar_data`, `avatar_updated_at` to `users` (all nullable).
* `POST /api/v1/auth/google` takes a Google ID token; set `GOOGLE_CLIENT_ID` (see `.env.example`). Empty = the endpoint answers `503`.
* `PUT /api/v1/profile` (display name), `PUT /api/v1/profile/avatar` (multipart, PNG/JPEG/WebP, max 256 KB, type sniffed from the bytes), `DELETE /api/v1/profile/avatar`.
* Details and examples: `FRONTEND_API_GUIDE.md`.
