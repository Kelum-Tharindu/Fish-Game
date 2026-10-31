# Fish Counter backend

Java 21, Spring Boot 3.5 and PostgreSQL are required. Set `DB_URL`, `DB_USERNAME` and `DB_PASSWORD`, then run `mvn spring-boot:run`. Flyway applies the schema migrations and Hibernate validates the result. Other configuration includes `SERVER_PORT`, `FRONTEND_ORIGIN`, `FISH_API_URL`, `BANANA_API_URL`, `HTTP_CONNECT_TIMEOUT_MS`, `HTTP_RESPONSE_TIMEOUT_MS` and `CSRF_ENABLED`. Use `SESSION_COOKIE_SECURE=true` with HTTPS; adjust `SESSION_COOKIE_SAME_SITE` for the deployed frontend origin (cross-site cookies require SameSite=None and Secure). `CSRF_ENABLED` defaults to `true` and should remain enabled for browser-based deployments.

See `.env.example` for the available variables and local defaults. Copy it to `.env` and set your database credentials, then load those values into your environment or IDE run configuration before starting the application; Spring Boot does not automatically load this file.

## Browser session

Use credentialed requests. Fetch `GET /api/v1/auth/csrf` and send its `token` in the `X-CSRF-TOKEN` header on state-changing requests, including registration and login. Fetch a fresh CSRF token after login because authentication invalidates the previous token. Logout invalidates the session.

## Game API

`POST /api/v1/game/start` accepts `{"difficulty":"EASY","level":1}`; omit level to select the highest unlocked level. Only one game can be active per user. `POST /api/v1/game/abandon` abandons the current run before switching difficulty. `GET /api/v1/game/round` returns the Fish image URL, question, token and deadline; submit the token and numeric answer to `POST /api/v1/game/answer`. Use `GET /api/v1/game/resume` to restore server state. A client can call `POST /api/v1/game/timeout` with `{"deadlineAt":"..."}` using the round's exact deadline. This prevents repeated timeout requests from deducting additional lives. An expired submission is rejected; call timeout or resume to apply the life loss. `POST /api/v1/game/restart` is available when lives reach zero.

When recovery is required, fetch `GET /api/v1/recovery/puzzle` and submit the token and answer to `POST /api/v1/recovery/answer`. Rankings are at `GET /api/v1/leaderboard/{difficulty}?page=0&size=20` and player history is at `GET /api/v1/profile`. These routes require authentication.

Fish and Banana are requested as JSON, and their `question` image URLs are passed through to the client. Fish responses provide `question`, `fish` and `chest`; Banana provides `question` and `solution`. Submit recovery answers as a number (`{"challengeToken":"...","answer":3}`); for compatibility, recovery also accepts a Banana response object as `answer` and reads its `solution`. Answers are held only in a single-instance in-memory store. After a backend restart, a replacement puzzle can be fetched using the existing deadline; a restart never grants more time. The deadline starts when a puzzle is issued, including after a wrong answer or recovery.

`mvn clean verify` requires a PostgreSQL database configured through the environment above. Integration tests use mocked puzzle clients; they do not require the live puzzle services.
