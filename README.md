# Uh No!

A card game in the browser for 2–20 players, or for one player against bots, even offline. Match the color or the number, and be the first to empty your hand.

## Status

All six planned stages are built; a playtest with 10+ real players is still to come. The game runs online at a single table (2–10 players) or as a tournament (11–20 players), with a 3D or 2D table, bots, voice chat, reactions, turn timers, automatic reconnection, sound, and spectator heckles. Playing against bots also works offline.

The game is in English by default, and also in Indonesian, Spanish, Japanese, and Simplified Chinese.

## Getting started

Requires Node 22.19+ (22.x), 24, or 26+.

```bash
npm install
npm run dev
```

To let phones on the same WiFi join, run this instead and open the "Network" address it prints:

```bash
npm run dev -w apps/web -- --host
```

## Tests

```bash
npm test
npm run typecheck
npm run test:e2e
```

`test:e2e` needs Google Chrome installed.

GitHub Actions runs all three on every pull request and every push to `main` (`.github/workflows/ci.yml`).

## Deployment

The game runs on Cloudflare Workers and is deployed with the `cf` CLI, not Wrangler. To deploy from your own machine, sign in with `npx cf auth login`, then run:

```bash
npm run deploy -w apps/web
```

To deploy on every push with Workers Builds, use these settings under **Settings > Build**. The default `npx wrangler deploy` fails because the app is in `apps/web`, not in the repository root.

| Setting | Value |
| --- | --- |
| Root directory | `/` |
| Build command | leave empty; the deploy command also builds |
| Deploy command | `npm run deploy -w apps/web` |
| Preview command | `npm exec -w apps/web -- cf previews deploy` |

### Voice chat behind strict networks

Voice chat works without any setup on most networks. Some mobile and office networks block direct connections between players; those need a TURN relay. To add one, create a TURN key under **Realtime** in the Cloudflare dashboard, then add `TURN_KEY_ID` and `TURN_KEY_API_TOKEN` as secrets under the Worker's **Settings > Variables and Secrets**. Without them, only players on such networks are affected.

## Project structure

- `packages/rules`: the game rules and tournament table split in pure TypeScript, with no UI, networking, or timers. The bots' choices are in `bot.ts`. `GameState` holds every player's cards, so never send it to a client.
- `apps/web/src/room`: the room logic (seats, turns, timers, bots), shared by the server and offline games. Its `viewFor` function is the only way data reaches a client.
- `apps/web/src/worker`: the server. Each room is one Durable Object.
- `apps/web/src/client`: the React UI. The screens outside the table are in `start/`, the 2D and 3D tables in `board/`, the cards in your hand in `hand/` (always HTML), the translations in `lang/`, voice chat in `voice/`, and offline games in `local/`.
- `apps/web/art`: scripts that draw the pictures of the players, the hand, the room with its table, and the app icons.
- `apps/web/src/shared`: the messages exchanged between client and server.

## Rules

The game follows the [UNO rules on wikiHow (Indonesian)](https://id.wikihow.com/Bermain-UNO): 108 cards, 7 cards each, and as many rounds as it takes for someone to reach 500 points. The winner of a round scores every card left in the other players' hands: number cards at face value, colored action cards at 20, and wild cards at 50.

These rules are not covered there, or are different on purpose:

- The opening card is always a number card.
- You may draw even if you hold a playable card. After drawing, you may only play the card you just drew.
- Draw Two and Wild Draw Four cannot be stacked or countered.
- Wild Draw Four can be played at any time on your turn, just like a Wild.
- While you have one card left and have not pressed "Uh No!", anyone can catch you.
- The effect of a player's last card is not applied; that player wins right away.
- With two players, Reverse skips the opponent.

## Tournament

If 11 or more players are connected when the host starts, the round becomes a tournament. All of its tables are in the same room.

| Players | Heats | Final |
| --- | --- | --- |
| 11–15 | 3 tables (3–5 players) | 6 players |
| 16–20 | 4 tables (4–5 players) | 8 players |

- Players are assigned to tables at random, and the top 2 at each table advance. The final starts automatically 15 seconds after the last table finishes.
- The heats and the final are one round each, with an 8-minute limit. When time runs out, the player with the fewest cards wins.
- Ranking: fewest cards, then lowest total card value (scored as usual: actions 20, wilds 50), then seating order.
- Once your own table finishes, you see a board with every table. Players who are knocked out or join late watch the final without seeing anyone's cards.
- Playing to 500 points applies only to single-table games.

## Bots and offline play

- "Play bots" on the home page starts a game against 1–9 bots that runs entirely on the device. It has no turn timer, pauses while the page is hidden, and resumes after a refresh.
- After the first visit, a service worker (`client/sw.js`, filled in by `offline-plugin.ts`) keeps the whole game on the device, so it opens without internet. It can also be installed on the home screen. The page itself is loaded from the network when possible, so new versions show up right away.
- In an online room, the host can add bots between rounds. They fill free seats up to 10 and make room for people. Tournaments have no bots.
- There are three levels. Bots only know what a player in their seat would know. The levels differ in card choice and in how fast bots press "Uh No!" and catch others. UNO is mostly luck, so the hard bot wins only slightly more often than the normal one.
- Auto play: a bot takes over the turns of anyone who misses two in a row, loses their connection, or turns it on in the menu. "I’m back" or playing a card takes the seat back.

## Signal, frame rate, and limits

- A small readout in the corner shows the round trip to the server (online games) and the frame rate of the 3D table. The table is only drawn while something moves, so the frame rate is that of the latest movement. It can be switched off in the menu.
- The server answers only the game's own pages. Each network address can create 20 rooms and open 200 connections a minute (`cloudflare.config.ts`), and a connection that sends more than about 10 messages a second is closed. The player's browser then reconnects by itself.
- `public/_headers` sets the security headers, including a content security policy that only allows the game's own files. Anything loaded from another site must be added there first.

## Voice chat and reactions

- Up to 10 people in a room can join voice chat with the microphone button. Refreshing the page rejoins muted. Without microphone permission, you can still listen.
- Audio goes directly between browsers and never through the game server, which only passes along the messages needed to connect. This means people in the same voice chat can find out each other's IP address.
- Browsers only allow the microphone over HTTPS or on `localhost`, so the button is hidden when testing over WiFi with `--host`.
- Seated players can send one of six reactions, which appear next to their name at the same table.

## 3D table

- Built with React Three Fiber and downloaded only when a table opens. Names and buttons stay as HTML on top of the canvas.
- The canvas redraws only while something is animating. A 10-player table takes about 50 draw calls and 125,000 triangles per frame, including shadows. The low level has no shadows and takes about 20 draw calls and 56,000 triangles.
- Graphics are automatic by default: if animations drop below about 22 fps, the quality goes down one level (high, medium, low, 2D), or two if it is very slow. The result is remembered for 14 days. Players who pick a level in the menu keep it.
- The 2D table is used when WebGL 2 is missing or the 3D table fails to load.

## Sound and spectator heckles

- All sounds are generated in the browser (`client/sound/synth.ts`), so there are no audio files. Browsers only allow sound after the first tap. The sound switch is in the menu, and the choice is remembered.
- Spectators of a running table can throw a tomato, send smoke, or blow a trumpet. Everyone sees and hears it, but the game does not change and every button still works.
- Each spectator can heckle once every 10 seconds, with a shared 3-second gap between heckles, so only one shows at a time.

## Timers and connections

- A turn lasts 30 seconds online. After that, the player draws 1 card automatically and the turn passes. Drawing a card does not add time.
- Disconnected players keep their seat and cards. After their first missed turn, auto play takes over until they return.
- If everyone leaves, the game pauses, including the tournament's 8-minute limit. Rooms left empty for 24 hours are deleted.
- The client checks its connection every 5 seconds and reconnects on its own. The server closes connections that are silent for more than 90 seconds.

## Look and text

- Colors, card names, and the four-color Wild follow UNO, so anyone who knows it can start right away. The artwork is original: a speech bubble instead of UNO's oval, and a shape for every color, so cards can be told apart without seeing color.
- Sizes and distances are real: one unit is 30 cm, players sit at least 50 cm apart, and your eyes are 45 cm above the table, level with the other players and right behind the armrest, so you sit at the table instead of standing over it. A card has the same size in your hand, on the table and in the other players' hands (9 cm, like the large UNO cards), so it only looks smaller because it is farther away. `test/layout.test.ts` checks this for every number of players.
- Everyone, including you, sits evenly around one table, and you see it from your own chair. Drag the screen left or right, or press the arrow keys, to turn your head and look at the players beside you. Names are shown only for players in view. When someone out of view has the turn, an arrow appears on their side; tap it to look at them. On your turn you look at the piles again.
- The panel above your hand always says whose turn it is and which card was just played, wherever you are looking. The player whose turn it is has a glowing gold name plate.
- The room and its table are one panorama around your eyes with see-through walls, so they take on the active color and cost a single draw. `board/views.json` holds the eye, the table size and the visible part for both the panorama and the 3D cards and players in front of it: after changing it, render the panorama again.
- The bot names are in `shared/bot-names.ts`.
- `client/cardArt.ts` holds the shapes used by both the HTML cards and the 3D cards. `client/avatar/looks.json` describes the ten players and robots, for both the 3D table and the pictures.

### Languages

Text is written in English where it is used, inside `say('…')` from `client/i18n.ts`. Each file in `client/lang/` maps those texts to one language, and a unit test fails if a translation is missing, unused, or loses a value such as a name. Players choose a language on the home page or in the menu. The choice is remembered, and switching reloads the page without losing the game.

To add a language, add it to `lang/languages.ts`, create its file, and list that file in `i18n.ts` and `test/lang.test.ts`.

### Pictures

The pictures are rendered with [Blender](https://www.blender.org) 5.3 and saved in the repository, so you only need it to change them. It takes about an hour, and stops if a hand goes through a card. Start `npm run dev`, then use the address it prints:

```bash
sh apps/web/art/render.sh http://localhost:5173/
```

If `blender` is not on your `PATH`, set `BLENDER` to its location first.

The shape of the hand in `art/hand.npz` comes from the realistic male body in the [Human Base Meshes](https://www.blender.org/download/demo-files/#assets) by Blender Studio (CC0). `hand_shape.py` bends its joints around the cards.
