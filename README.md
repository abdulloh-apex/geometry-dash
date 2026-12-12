# Crown Dash

Crown Dash is a rhythm platformer that runs in your browser. Jump, fly and flip to the music, build your own levels, and play levels made by other players.

## Play

Play online at **https://abdulloh-apex.github.io/geometry-dash/**

## Features

- **10 main levels**, from Easy to Demon, each with its own song, 3 coins and stars to collect.
- **8 game modes:** cube, ship, ball, UFO, wave, robot, spider and swing. Plus gravity portals, mini portals and 5 speeds.
- **Orbs and pads:** yellow, pink, red, blue, green and black orbs. Yellow, pink, red and blue pads.
- **Normal and practice mode.** Practice has checkpoints (tap the green diamond, or press Z; X removes the last one) and calm practice music. Auto checkpoints can be turned on in Settings.
- **Level editor:** build, edit and delete modes, swipe to place many blocks, rotate, move, copy, undo and redo, color triggers, start position, 12 songs, custom colors. Playtest any time.
- **Upload levels:** beat your level once (verify), pick how hard it is, then make it **Public** (everyone can find it) or **Private** (only people with the link can play it).
- **Online levels:** Featured, Recent, Most Liked, Most Played and My Uploads. Search by level name, creator name or level ID, and filter by difficulty. Like levels and share links.
- **Icons:** 12 cube designs and 16 colors for every mode.
- **No sign up:** just type a name. If someone already has it, the game asks for a different one. It's the same name as in Powder Rush, Crown Racers and Crown Chess.
- Works on phones, tablets and computers. Tap, click, Space, W or ↑ to jump. Esc pauses.

## How it works

- Plain HTML, CSS and JavaScript. No build step. GitHub Pages serves the files.
- `js/engine.js` is the physics. It runs at a fixed 240 steps per second, so the game plays the same on every device and every frame rate. Taps are timed to the exact millisecond.
- `js/render.js` draws everything on one canvas. `js/audio.js` makes all the music live with Web Audio (no sound files).
- `js/solver.js` is a bot that searches for a way to beat a level. `tools/build-levels.mjs` builds the main levels and starter levels from patterns, and keeps a pattern only if the bot can still beat the level, so every level that ships is beatable. Patterns are placed on the beat of each song.
- Online levels use the same Supabase project as Powder Rush, Crown Racers and Crown Chess. `supabase/levels.sql` makes the `gd_` tables and functions. If the server can't be reached, the starter levels in `data/community.json` still show up so there is always something to play.

## Made by

Made by Abdulloh.
