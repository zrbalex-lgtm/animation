# Chess Center

A chess site for GitHub Pages inside the Game Center: https://zrbalex-lgtm.github.io/animation/game-center/chess-center/

## What's in it
- **Bots**: 15 bots, rated from 300 (Pip) to 2900 (Omega), each with its own style and opening book, plus a custom-strength bot.
  - They run on Stockfish 17.1 (WebAssembly) in the browser.
  - Your **bot rating** starts at 800. Beating bots near your level raises it.
  - Games where you used undo or a hint are casual and don't count.
- **Puzzles**:
  - Modes: rated puzzles, a daily puzzle, theme filters and a streak mode.
  - After a wrong move you get an explanation and an animated solution.
  - Your puzzle rating and puzzle history are kept separately from your game ratings.
  - Puzzles come from the Lichess puzzle API. A bundled set made with Stockfish (`data/puzzles.json`) is the offline fallback.
- **Online play** (needs an account):
  - Ways to start a game: quick pairing by rating range, open games, invite links and codes, or challenges sent from a player's profile.
  - Games have live clocks, draw offers, resignation, and handling for disconnects and reconnects.
  - You get an online Elo rating, leaderboards, profiles, game history, and review with engine evaluation.

- **Ranks**: each rating (bots, puzzles, online) earns a rank from its own Elo.
  - The ladder: Pawn (0–599), Knight (600), Bishop (900), Rook (1200), Queen (1500), King (1800), Master (2100), Grandmaster (2400+).
  - Pawn has two divisions (II, I). Knight through Master have three (III, II, I) of 100 points each.
  - You get a rank-up message when you climb.
- **Game analysis** (Review → Analyse game): Stockfish checks every position.
  - Each move gets a grade from how much winning chance it gave away: Great, Best, Excellent, Good, Book, Inaccuracy, Mistake or Blunder.
  - For each move you see the better move with its line, and the punishing reply when you made a mistake.
  - You also get accuracy per side, an advantage graph you can click, and the key moments where the game turned.
  - Analyses are cached in the browser.

## How it's built
- **Frontend**: static HTML/CSS/ES modules, with no build step.
  - `js/pages/*`: one file per screen.
  - `js/board.js`: the board.
  - `js/bots.js` and `js/engine.js`: the bots and the engine.
  - `js/online.js`: the connection to the server.
- **Backend**: Supabase project "Home projects".
  - `server/schema.sql`: the `chess_center` schema. Browsers have no access to it (RLS on, no policies, grants revoked).
  - `server/chess-center/index.ts`: the Edge Function. It is the only thing that reads or writes that schema. It handles:
    - Accounts, checking every move (chess.js), clocks, Elo and matchmaking.
    - Challenges, and checking puzzle solutions before puzzle ratings change.
  - The browser holds only the public publishable key (`js/config.js`), so nobody can edit their rating or play an illegal move from the browser.
- Live updates use Supabase Realtime broadcast. Polling every 5 s is the fallback.

## Credits
- Stockfish (GPLv3), WebAssembly build by nmrugg.
- chess.js (BSD-2).
- Lichess puzzles (CC0).
- Piece sets from lichess:
  - cburnett: GPLv2+
  - merida: GPLv2+
  - maestro: CC BY-NC-SA 4.0
  - fantasy: MIT
  - chessnut: Apache 2.0

## Updating
Before each commit, run `python3 tools/stamp.py`. It adds a version number to every script and stylesheet link, so browsers load the new files right away instead of a cached copy (GitHub Pages lets browsers cache files for about 10 minutes). The current version is shown at the bottom of Settings.
