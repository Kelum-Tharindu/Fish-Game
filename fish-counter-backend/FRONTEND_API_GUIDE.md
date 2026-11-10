# Fish Counter Frontend API Guide

This guide describes the current backend endpoints, authentication process, request bodies, and response shapes for a frontend application. Values such as tokens, timestamps, IDs, and scores in examples are illustrative.

Local API base URL:

```text
http://localhost:8080/api/v1
```

Send JSON requests with `Content-Type: application/json`. Unless stated otherwise, protected requests can use an access token:

```http
Authorization: Bearer <accessToken>
```

The backend also supports session-cookie authentication. Configure `FRONTEND_ORIGIN` to match the frontend origin, for example `http://localhost:3000`. Use HTTPS in deployed environments.

## Authentication flow

1. Call `GET /auth/csrf` and retain its session cookie.
2. Register with `POST /auth/register` if the user does not have an account.
3. Log in with `POST /auth/login`, sending the CSRF token and session cookie.
4. Use the returned access token in the `Authorization` header for protected requests.
5. Exchange the refresh token at `POST /auth/refresh` when a new access token is needed. Replace both tokens with the returned pair.
6. If refresh fails, require the user to log in again.

Do not send an `Authorization` header on the CSRF, registration, login, or refresh requests. A request containing this header is routed through the bearer authentication chain. Browser requests that use the session cookie must use `credentials: "include"`.

Access tokens have a 900-second lifetime. Refresh tokens have a seven-day lifetime, are stored as hashes by the backend, and rotate on successful use. Each refresh token can be used once. Coordinate concurrent refresh attempts so only one request uses a given refresh token.

The refresh token is returned to JavaScript, not as an `HttpOnly` cookie. Protect tokens in transit with HTTPS, keep them private, and minimize persistent browser storage where possible.

### Get a CSRF token

```http
GET /auth/csrf
```

Authentication: none. Request body: none. Keep the session cookie returned with this request.

Example response, `200 OK`:

```json
{
  "token": "csrf-token-value",
  "headerName": "X-CSRF-TOKEN",
  "parameterName": "_csrf"
}
```

Send the returned token in the `X-CSRF-TOKEN` header for registration and login. The session cookie must accompany those requests.

### Register

```http
POST /auth/register
Content-Type: application/json
X-CSRF-TOKEN: <csrf-token>
```

Request:

```json
{
  "username": "fish_player",
  "password": "password123"
}
```

Response, `201 Created`:

```json
{
  "id": 1,
  "username": "fish_player",
  "role": "ROLE_PLAYER"
}
```

Username must be nonblank and at most 50 characters. Password must be at least 8 characters and no more than 72 UTF-8 bytes. Registration does not log the user in. A duplicate username returns `409`.

### Login

```http
POST /auth/login
Content-Type: application/json
X-CSRF-TOKEN: <csrf-token>
```

Request:

```json
{
  "username": "fish_player",
  "password": "password123"
}
```

Response, `200 OK`:

```json
{
  "id": 1,
  "username": "fish_player",
  "role": "ROLE_PLAYER",
  "accessToken": "eyJ...",
  "refreshToken": "random-refresh-token",
  "tokenType": "Bearer",
  "expiresIn": 900,
  "refreshExpiresIn": 604800
}
```

`expiresIn` and `refreshExpiresIn` are in seconds. Login also creates an authenticated session and invalidates the previous CSRF token. Fetch a fresh CSRF token after login if using session-based POST requests.

### Login with Google

```http
POST /auth/google
Content-Type: application/json
X-CSRF-TOKEN: <csrf-token>
```

Request (the ID token that Google Identity Services returns in the browser as `credential`):

```json
{
  "credential": "eyJhbGciOiJSUzI1NiIs..."
}
```

Response, `200 OK`: exactly the same body as `/auth/login` (user fields, `accessToken`, `refreshToken`, ...). The session and CSRF behaviour are the same too, so use it like a normal login.

The server verifies the token's signature against Google's public keys and requires the issuer, an audience equal to the server's `GOOGLE_CLIENT_ID`, a non-expired token and a verified e-mail. The first sign-in creates the player (a unique lower-case `username` derived from the Google name, e.g. `dana_diver`, plus a display name); later sign-ins find the same player by Google's account id. Existing password accounts are never linked by e-mail address. Google players have no password, so `/auth/login` can never succeed for them.

Errors: `400` missing credential, `401` invalid/expired/wrong-audience token or unverified e-mail (a missing or stale CSRF token is rejected the same way as on `/auth/login`: `401`, or `403` once a session exists), `409` the same Google account signed in at the same instant (retry), `503` the server has no `GOOGLE_CLIENT_ID` configured.

### Refresh tokens

```http
POST /auth/refresh
Content-Type: application/json
```

Request:

```json
{
  "refreshToken": "random-refresh-token"
}
```

Response, `200 OK`:

```json
{
  "accessToken": "new-eyJ...",
  "refreshToken": "new-random-refresh-token",
  "tokenType": "Bearer",
  "expiresIn": 900,
  "refreshExpiresIn": 604800
}
```

Replace both saved tokens. An invalid, expired, or previously used refresh token returns `401`.

### Current user

```http
GET /auth/me
Authorization: Bearer <accessToken>
```

Request body: none. Response, `200 OK`:

```json
{
  "id": 1,
  "username": "fish_player",
  "role": "ROLE_PLAYER",
  "displayName": "fish_player",
  "email": null,
  "avatar": null,
  "googleAccount": false
}
```

`displayName` is the editable name (it equals `username` until changed). `avatar` is a `data:image/...;base64,...` URL when the player uploaded a photo, otherwise the https URL of their Google picture, otherwise `null`. `email` is only set for Google players. `googleAccount` is `true` when the player signs in with Google. `register` returns the same shape.

### Logout

For session logout, fetch a fresh CSRF token after login, then send the session cookie and token:

```http
POST /auth/logout
X-CSRF-TOKEN: <fresh-csrf-token>
```

Request body: none. Response: `204 No Content`.

Logout invalidates the session but does **not** revoke issued access or refresh tokens. Clear the tokens in the frontend on logout; a copied refresh token remains usable until it expires or is exchanged.

### Browser login example

```javascript
const API = "http://localhost:8080/api/v1";

async function login(username, password) {
  const csrfResponse = await fetch(`${API}/auth/csrf`, {
    credentials: "include",
  });
  if (!csrfResponse.ok) throw new Error("Could not get CSRF token");
  const csrf = await csrfResponse.json();

  const response = await fetch(`${API}/auth/login`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      "X-CSRF-TOKEN": csrf.token,
    },
    body: JSON.stringify({ username, password }),
  });
  if (!response.ok) throw new Error("Login failed");

  const result = await response.json();
  return {
    user: { id: result.id, username: result.username, role: result.role },
    accessToken: result.accessToken,
    refreshToken: result.refreshToken,
  };
}
```

## Game endpoints

All game, recovery, profile, and leaderboard endpoints require authentication. The examples below use `Authorization: Bearer <accessToken>`. The difficulty values are `EASY`, `MEDIUM`, `HARD`, and `HARDEST`.

### Shared game-state response

Several endpoints return this structure:

```json
{
  "difficulty": "EASY",
  "currentLevel": 1,
  "currentRound": 1,
  "totalRounds": 1,
  "remainingLives": 1,
  "livesLost": 0,
  "currentScore": 0,
  "deadlineAt": null,
  "status": "IN_PROGRESS",
  "recoveryRequired": false
}
```

`deadlineAt` is an ISO-8601 timestamp or `null`. Game-state status is `IN_PROGRESS` or `RECOVERY_REQUIRED`.

### Start a game

```http
POST /game/start
Authorization: Bearer <accessToken>
Content-Type: application/json
```

Request:

```json
{
  "difficulty": "EASY"
}
```

Optionally include a positive `level`:

```json
{
  "difficulty": "EASY",
  "level": 1
}
```

Response: `200 OK` with the shared game-state response. Omit `level` to select the highest unlocked level; an explicit level must be unlocked. Only one game can be active per user. Abandon the current game before starting another.

### Get the current round

```http
GET /game/round
Authorization: Bearer <accessToken>
```

Request body: none. Example response:

```json
{
  "image": "https://example.com/fish-puzzle.png",
  "question": "How many fish are there?",
  "challengeToken": "one-use-challenge-token",
  "deadlineAt": "2026-11-01T12:00:30Z"
}
```

Use `image` as the image source and display `question`. Retain `challengeToken` and `deadlineAt` for the answer and timer. This endpoint can start the round deadline; do not treat it as a permanently cacheable resource.

### Submit an answer

```http
POST /game/answer
Authorization: Bearer <accessToken>
Content-Type: application/json
```

Request:

```json
{
  "challengeToken": "one-use-challenge-token",
  "answer": 4
}
```

Example response:

```json
{
  "correct": true,
  "pointsAwarded": 150.5,
  "state": {
    "difficulty": "EASY",
    "currentLevel": 2,
    "currentRound": 1,
    "totalRounds": 2,
    "remainingLives": 1,
    "livesLost": 0,
    "currentScore": 0,
    "deadlineAt": null,
    "status": "IN_PROGRESS",
    "recoveryRequired": false
  },
  "completedLevel": {
    "level": 1,
    "score": 301,
    "nextLevel": 2
  }
}
```

`completedLevel` is `null` when the answer does not complete a level. After completion, `state` describes the next level. A wrong answer reduces a life; inspect `state.recoveryRequired` to decide whether to show recovery. Challenge tokens are single-use and expire at the deadline.

### Process a timeout

```http
POST /game/timeout
Authorization: Bearer <accessToken>
Content-Type: application/json
```

Request:

```json
{
  "deadlineAt": "2026-11-01T12:00:30Z"
}
```

Use the exact `deadlineAt` returned for the round. Response: `200 OK` with the shared game-state response. The server rejects a timeout before the deadline or for a deadline that is no longer active. An expired answer is rejected; call timeout or resume to update state.

### Resume a game

```http
GET /game/resume
Authorization: Bearer <accessToken>
```

Request body: none. Response: `200 OK` with the shared game-state response. Resume can apply an expired round timeout before returning the state.

### Restart a level

```http
POST /game/restart
Authorization: Bearer <accessToken>
```

Request body: none. Response: `200 OK` with the shared game-state response. Restart is available when recovery is required because no lives remain.

### Abandon a game

```http
POST /game/abandon
Authorization: Bearer <accessToken>
```

Request body: none. Response: `204 No Content`.

## Recovery endpoints

Recovery is available when the player has no remaining lives.

### Get a recovery puzzle

```http
GET /recovery/puzzle
Authorization: Bearer <accessToken>
```

Request body: none. Example response:

```json
{
  "image": "https://example.com/banana-puzzle.png",
  "challengeToken": "one-use-recovery-token",
  "deadlineAt": "2026-11-01T12:01:00Z"
}
```

The image can be an HTTP URL or a `data:image/png;base64,...` URI; either can be used as an image source.

### Submit a recovery answer

```http
POST /recovery/answer
Authorization: Bearer <accessToken>
Content-Type: application/json
```

Request:

```json
{
  "challengeToken": "one-use-recovery-token",
  "answer": 7
}
```

Correct-answer response:

```json
{
  "correct": true,
  "remainingLives": 1,
  "recoveryRequired": false
}
```

For a wrong answer, `correct` is `false` and `recoveryRequired` remains `true`. Fetch another recovery puzzle before trying again; the challenge token is single-use.

## Profile and leaderboard

### Player profile

```http
GET /profile
Authorization: Bearer <accessToken>
```

Request body: none. Example response:

```json
{
  "id": 1,
  "username": "fish_player",
  "displayName": "fish_player",
  "email": null,
  "avatar": null,
  "googleAccount": false,
  "progress": [
    {
      "difficulty": "EASY",
      "highestLevel": 2,
      "totalScore": 1250
    }
  ],
  "history": [
    {
      "difficulty": "EASY",
      "level": 2,
      "status": "COMPLETED",
      "livesLost": 1,
      "score": 650,
      "startedAt": "2026-11-01T12:00:00Z",
      "endedAt": "2026-11-01T12:02:00Z"
    }
  ]
}
```

`progress` and `history` can be empty. `endedAt` can be `null` while an attempt is in progress. History statuses are `IN_PROGRESS`, `COMPLETED`, and `FAILED`.

### Edit the profile

The login `username` is permanent (it is the token subject). A player can change their **display name** and **profile photo**; all three calls need `Authorization: Bearer <accessToken>` and return the updated user object (same shape as `/auth/me`).

```http
PUT /profile
Content-Type: application/json

{ "displayName": "Captain Fin" }
```

Control characters and repeated whitespace are collapsed; the name must not be blank and has at most 50 characters (`400` otherwise).

```http
PUT /profile/avatar
Content-Type: multipart/form-data

file=<image bytes>      (form field name: "file")
```

The photo is stored in the database (`users.avatar_data`). Limits: PNG, JPEG or WebP only (the type is detected from the file's bytes, not its name or declared type; SVG/GIF are refused), at most **256 KB**. Errors: `400` empty file, `413` too large, `415` not a PNG/JPEG/WebP image. Resize photos in the browser before uploading.

```http
DELETE /profile/avatar
```

Removes the uploaded photo; the Google picture (if any) is shown again. Response: the updated user object.

### Leaderboard

```http
GET /leaderboard/EASY?page=0&size=20
Authorization: Bearer <accessToken>
```

Request body: none. The difficulty path value is `EASY`, `MEDIUM`, `HARD`, or `HARDEST`. `page` defaults to `0`; `size` defaults to `20` and must be between `1` and `100`.

Example response:

```json
{
  "difficulty": "EASY",
  "entries": [
    {
      "rank": 1,
      "username": "fish_player",
      "displayName": "fish_player",
      "highestLevel": 2,
      "totalScore": 1250
    }
  ],
  "page": 0,
  "totalPages": 1,
  "totalEntries": 1
}
```

The leaderboard requires authentication.

## Error handling

| Status | Meaning |
| --- | --- |
| `400` | Invalid request or validation failure |
| `401` | Invalid credentials, access token, or refresh token |
| `403` | Access denied, commonly a missing or invalid CSRF token on a session request |
| `404` | Requested resource or game state not found |
| `409` | Conflict, such as an active game, locked level, expired round, or consumed challenge |
| `502` | An external puzzle service is unavailable or returned invalid data |

Controller-handled errors commonly have this structure:

```json
{
  "status": 409,
  "message": "An active game already exists",
  "timestamp": "2026-11-01T12:00:00Z"
}
```

Security-filter errors may have a different response body. Handle the HTTP status even when there is no JSON `message`.
