# Fish Counter backend service guide

This document describes what each controller endpoint calls, which service owns the business rule, and what the service methods do. All game and recovery endpoints require an authenticated session.

## Request flow

```text
Client -> Controller -> Service -> Repository / Puzzle API / PuzzleStore -> PostgreSQL response
```

Controllers accept HTTP input and return DTOs. Services contain game rules. Repositories persist data. `PuzzleStore` keeps a short-lived answer and token in memory so the answer is never sent to the client.

## Game controller

`GameController` owns the `/api/v1/game` routes and delegates every operation to `GameService`.

| Endpoint | Controller method | Service method | Purpose |
| --- | --- | --- | --- |
| `POST /start` | `start` | `startGame` | Starts an unlocked level and creates an active checkpoint. |
| `GET /round` | `round` | `getCurrentRound` | Returns the active fish puzzle, question, token, and deadline. |
| `POST /answer` | `answer` | `submitAnswer` | Validates one submitted answer, awards points when correct, or removes a life when wrong. |
| `POST /timeout` | `timeout` | `timeout` | Applies one life loss after the supplied deadline has passed. |
| `POST /restart` | `restart` | `restartLevel` | Starts the same level again after all lives are lost. |
| `GET /resume` | `resume` | `resumeGame` | Returns the saved game state and applies an already-expired deadline. |
| `POST /abandon` | `abandon` | `abandonGame` | Marks the current attempt as failed and removes its active checkpoint. |

## Service classes

### `GameService` - gameplay orchestration

| Method | What it does |
| --- | --- |
| `startGame` | Locks the player's record, checks there is no active game and that the requested level is unlocked, creates a `LevelAttempt`, and saves a `GameCheckpoint`. |
| `getCurrentRound` | Reuses the active fish challenge when available; otherwise fetches a fish puzzle, calculates its answer, creates a deadline, and stores a one-use challenge token. |
| `submitAnswer` | Checks the deadline and challenge token, records a correct round and score, or removes one life for a wrong answer. When all rounds are complete, it completes the level. |
| `timeout` | Confirms the supplied deadline is the active expired deadline, then removes one life. This prevents repeated timeout requests from removing multiple lives. |
| `resumeGame` | Returns the active game state. If the saved round has already expired, it first removes one life. |
| `restartLevel` | Available only with zero lives. Marks the old attempt failed and creates a new attempt for the same level. |
| `abandonGame` | Marks the attempt failed, invalidates its puzzle tokens, and deletes the active checkpoint. |
| `newAttempt` | Internal helper that creates an in-progress level attempt with the initial number of lives. |
| `completeLevel` | Calculates the final score, marks the level completed, records leaderboard progress, and prepares the next level. |
| `loseLife` | Internal helper that removes one life, clears the active round deadline, and invalidates the current challenge. |

### `ScoringService` - rules and calculations

| Method | What it does |
| --- | --- |
| `calculateInitialLives` | Calculates the initial lives allowed for a difficulty and level. |
| `calculateRoundTime` | Calculates the time limit for a round, decreasing it as levels increase while respecting the difficulty minimum. |
| `calculateExpectedAnswer` | Maps difficulty to the required fish-puzzle answer: fish count, sum, absolute difference, or product. |
| `calculateBasePoints` | Calculates base points from difficulty and level. |
| `calculateRoundScore` | Adds a time bonus to base points; faster correct answers earn more. |
| `calculateAccuracy` | Calculates completed rounds divided by completed rounds plus lives lost. |
| `calculateLevelScore` | Applies the accuracy bonus to total round points and rounds the final level score. |

### `CheckpointService` - active game persistence

| Method | What it does |
| --- | --- |
| `lock` | Loads the active game checkpoint with a database lock, preventing simultaneous requests from corrupting state. |
| `save` | Sets the checkpoint save timestamp and persists it. |
| `delete` | Removes an active checkpoint after the game is abandoned. |

### `RecoveryService` - recovery after all lives are lost

| Method | What it does |
| --- | --- |
| `getRecoveryPuzzle` | Requires zero lives, reuses or fetches a banana puzzle, and returns a 60-second one-use recovery token. |
| `submitRecoveryAnswer` | Consumes the recovery token. A correct answer restores one life, records recovery usage, and invalidates existing puzzle tokens. |

### `LeaderboardService` - player progress and rankings

| Method | What it does |
| --- | --- |
| `getLeaderboard` | Returns paginated players for one difficulty, ordered by total score. |
| `getProfile` | Returns the authenticated player's progress for each difficulty and level-attempt history. |
| `recordCompletedLevel` | Updates the player's highest unlocked level and score after their first successful completion of a level. |

### `AuthService` - account data

| Method | What it does |
| --- | --- |
| `register` | Validates the username and password length, hashes the password with BCrypt, and creates a user. |
| `getCurrentUser` | Loads the current user's ID, username, and role for an API response. |

## Supporting components

| Component | Responsibility |
| --- | --- |
| `FishApiClient` | Retrieves a fish puzzle from the external Fish API. |
| `BananaApiClient` | Retrieves a recovery puzzle from the external Banana API. |
| `PuzzleStore` | Holds short-lived challenge answers in memory, issues secure tokens, enforces expiry, and consumes tokens only once. |
| `GameCheckpointRepository` | Stores the active game state for one user. |
| `LevelAttemptRepository` | Stores each level attempt and its completion status. |
| `RoundAttemptRepository` | Stores completed round scores, time, and life-loss information. |
| `PlayerProgressRepository` | Stores each user's unlocked level and cumulative score per difficulty. |

## Typical game sequence

1. Call `POST /api/v1/game/start` with a difficulty and optional unlocked level.
2. Call `GET /api/v1/game/round` to receive the image, question, challenge token, and deadline.
3. Call `POST /api/v1/game/answer` with the token and numeric answer before the deadline.
4. Repeat from step 2 until the level completes or all lives are lost.
5. With zero lives, either solve `GET /api/v1/recovery/puzzle` and `POST /api/v1/recovery/answer`, or call `POST /api/v1/game/restart`.
