# Fish Counter Bruno collection

Open this `bruno` folder as a collection in Bruno. Select the **Local** environment, set `baseUrl` if needed, and set a username and password for a local test account. No real credentials are included. The local environment is ignored by Git because Bruno saves the CSRF and challenge tokens into it. If `Local` is missing after a fresh checkout, copy `environments/Local.example.bru` to `environments/Local.bru` and select `Local`; do not select the example as your working environment.

Start the backend and PostgreSQL first. Leave Bruno's cookie handling enabled so that the JSESSIONID cookie is retained between requests. Use `localhost` consistently rather than switching between `localhost` and `127.0.0.1`.

## Sign in

For JWT authentication, register and log in using the steps below. **Auth / Login** saves `accessToken` and `refreshToken` in the selected environment. Run **Auth / Current User (JWT)** to check it, or add `Authorization: Bearer {{accessToken}}` to a protected request. JWT requests do not need the CSRF header. Access tokens expire after 15 minutes. Run **Auth / Refresh Token** to replace both tokens; each refresh token is single-use and expires after seven days. Session logout does not revoke issued tokens.

1. Run **Auth / Get CSRF Token**. It stores `csrfToken` in the selected environment and establishes a session cookie.
2. For a new username, run **Auth / Register**. Registration requires the CSRF token; duplicate usernames return 409.
3. Run **Auth / Login**. The login changes the session and invalidates the CSRF token.
4. Run **Auth / Get CSRF Token** again before any authenticated POST. **Auth / Current User** confirms the session.

## Play

1. Set `difficulty` to `EASY`, `MEDIUM`, `HARD`, or `HARDEST`. Run **Game / Start Game**. The highest unlocked level is selected; add a numeric `level` property to its JSON body to replay an unlocked level.
2. Run **Game / Get Current Round**. Its response includes `image` (a PNG data URI), a question and deadline. It stores `fishChallengeToken` and `roundDeadlineAt` automatically. To view the image, copy the data URI to an image viewer that accepts data URLs.
3. Set `answer` to your numeric answer in the Local environment and run **Game / Submit Answer**. Repeat for the current round or the next level.
4. For an expired round, run **Game / Process Timeout** using the saved deadline, or run **Game / Resume Game**. If no lives remain, use **Recovery / Get Recovery Puzzle**, set `recoveryAnswer`, and run **Recovery / Submit Recovery Answer**. Alternatively use **Game / Restart Level**.
5. Use **Game / Abandon Game** to end an active run before selecting another difficulty. The leaderboard and profile requests require the authenticated session.

Do not run the entire collection as a batch: several requests are alternative, state-dependent actions. Puzzle and recovery tokens are single-use and expire. If the CSRF request or a puzzle request fails, its post-response script leaves the prior saved value unchanged; resolve the error and fetch a new token rather than reusing an old one. The answer defaults are placeholders, not puzzle solutions.
