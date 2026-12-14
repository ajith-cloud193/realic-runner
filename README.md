# Relic Runner: 3D endless temple runner

## Run it with the backend (accounts and leaderboard)
Needs Node.js 22.13 or newer.

```
cd server
npm install
npm start
```
Open http://localhost:3000. The terminal also prints an address for phones on the same Wi-Fi.
`npm test` runs the API tests. An "ExperimentalWarning: SQLite" message on Node 22 is harmless.

## Run it without the backend
Double-click `index.html`. The game plays fully; the Sign in and Leaderboard buttons are hidden.

## Backend
| File | What it does |
|---|---|
| `server/server.js` | Starts the server (`PORT` and `DB_FILE` can be set) |
| `server/app.js` | REST API, validation, rate limit, serves only the game files |
| `server/db.js` | SQLite tables: users, sessions, runs |
| `server/test/api.test.js` | API tests |
| `api.js`, `online.js` | Browser side: requests, sign-in and leaderboard panels |

| Endpoint | Purpose |
|---|---|
| `POST /api/register`, `/api/login`, `/api/logout` | Accounts |
| `GET /api/me` | Your best score, runs and coins |
| `POST /api/runs` | Start a run |
| `POST /api/runs/:id/finish` | Submit distance and coins; the server computes the score |
| `GET /api/leaderboard` | Top scores, one per player |

Passwords are stored as salted scrypt hashes and session tokens as SHA-256 hashes.

**Limits before putting it on the internet:**
- Score checks block impossible results, but a determined cheater can still send a believable fake.
- Use HTTPS, or passwords travel unprotected. On home Wi-Fi over plain HTTP, use a throwaway password.
- The database is one file (`server/data.db`). Hosts with temporary disks will erase it on restart.
- There is no password reset.
- Behind a hosting proxy, configure Express `trust proxy`, or all players share one rate limit.
- Never serve the whole project folder with a generic file server: that would expose the database.

## Controls
| Action | Desktop | Phone |
|---|---|---|
| Change lane | Left / Right (or A / D) | Swipe left / right |
| Jump | Up / Space (or W) | Swipe up |
| Slide (in mid-air: fast drop) | Down (or S) | Swipe down |
| Pause / sound | P or Esc / M | On-screen buttons |

## Obstacles
| Obstacle | How to pass |
|---|---|
| Stone block, fire | Jump or change lane |
| Wooden barrier | Slide or change lane |
| Broken bridge | Jump |
| Ancient pillar, rolling rock | Change lane |

Score = metres run + 10 per coin. The best score on this device and the sound setting are saved in localStorage.

## Files, by build phase
| Phase | Files | What it does |
|---|---|---|
| 1 Structure | `libs/`, `assets/` | Three.js r160 and GSAP stored locally |
| 2 Menu | `index.html`, `style.css` | Start, pause, game-over screens and HUD |
| 3 Environment | `environment.js`, `utils.js` | Causeway, river, waterfalls, jungle, mountains, temple gate |
| 4 Runner | `player.js`, `animations.js` | Jointed explorer: idle, run, jump, slide, fall, crash |
| 5 Controls | `controls.js` | Keyboard and swipe input |
| 6 Obstacles | `obstacles.js` | Six types, fair random patterns, swept collision |
| 7 Coins | `collectibles.js` | Spinning coins, trails, jump arcs |
| 8 Camera and effects | `camera.js`, `effects.js` | Follow camera, fire, smoke, dust, sparks |
| 9 Audio and UI | `audio.js`, `ui.js` | Synthesised music and sound effects |
| 10 Game flow | `game.js`, `main.js` | States, speed-up, pause, restart |
| 11 Mobile | `config.js`, `style.css` | Portrait camera, lower quality settings on phones |

`utils.js` is an extra file beyond your list. Speed, jump height and lane positions are in `config.js`.

## Testing done
Headless Chromium with software graphics, at desktop, portrait-phone and landscape-phone sizes:

- Every obstacle hit when ignored and passed with the correct move.
- Keyboard controls, touch swipes, pause, resume, restart and menu worked.
- Best score and mute setting survived a reload.
- An automated player ran about 22 km at top speed without meeting an impossible layout.
- No JavaScript errors.

Not tested: a real Android phone, real-world frame rate, how the sound actually sounds, Firefox and Safari.

## Problems found and fixed during the build
- Removing a deprecation warning from the Three.js file broke its first statement; repaired.
- The sound button covered the swipe hint on narrow screens.
- A waterfall floated above its cliff.
## Project Status

- Frontend: 3D game implementation completed.
- Backend: Node.js, Express.js and SQLite integration.
- Authentication: Registration and login APIs.
- Game Data: Score submission and leaderboard APIs.
- Version Control: Git and GitHub.
- Development Workflow: Feature branch and Pull Request.
