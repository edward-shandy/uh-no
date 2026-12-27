# Uh No!

A card game in the browser for 2–20 players, or for one player against bots, even offline. Match the color or the number, and be the first to empty your hand.

## Status

All six planned stages are built; a playtest with 10+ real players is still to come. The game runs online at a single table (2–10 players) or as a tournament (11–20 players), with a 3D or 2D table, bots, voice chat, reactions, turn timers, automatic reconnection, jump-ins, sound, and spectator heckles. Playing against bots also works offline.

The in-game text is in Indonesian.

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
- `apps/web/src/client`: the React UI. The 2D and 3D tables are in `board/`, voice chat in `voice/`, and offline games in `local/`. The cards in your hand are always HTML.
- `apps/web/src/shared`: the messages exchanged between client and server.

## Rules

The game follows the [UNO rules on wikiHow (Indonesian)](https://id.wikihow.com/Bermain-UNO): 108 cards, 7 cards each, and as many rounds as it takes for someone to reach 500 points. The winner of a round scores every card left in the other players' hands: number cards at face value, colored action cards at 20, and wild cards at 50.

These rules are not covered there, or are different on purpose:

- The opening card is always a number card.
- You may draw even if you hold a playable card. After drawing, you may only play the card you just drew.
- Draw Two and Wild Draw Four cannot be stacked or countered.
- Wild Draw Four can be played at any time on your turn, just like a Wild.
- While you have one card left and have not pressed "Siap!" (Ready!), anyone can catch you.
- The effect of a player's last card is not applied; that player wins right away.
- With two players, Reverse skips the opponent.
- Jump-in: a card with exactly the same color and number (or action) as the top card can be played out of turn. Play continues from the player who jumped in. Wild cards cannot be used to jump in.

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

- "Main lawan bot" on the home page starts a game against 1–9 bots that runs entirely on the device. It has no turn timer, pauses while the page is hidden, and resumes after a refresh.
- After the first visit, a service worker (`client/sw.js`, filled in by `offline-plugin.ts`) keeps the whole game on the device, so it opens without internet. It can also be installed on the home screen. The page itself is loaded from the network when possible, so new versions show up right away.
- In an online room, the host can add bots between rounds. They fill free seats up to 10 and make room for people. Tournaments have no bots.
- There are three levels. Bots only know what a player in their seat would know. The levels differ in card choice and in how fast bots press "Siap!", catch others, and jump in. UNO is mostly luck, so the hard bot wins only slightly more often than the normal one.
- Auto play: a bot takes over the turns of anyone who misses two in a row, loses their connection, or turns it on in the menu. "Aku balik" or playing a card takes the seat back.

## Voice chat and reactions

- Up to 10 people in a room can join voice chat with the microphone button. Refreshing the page rejoins muted. Without microphone permission, you can still listen.
- Audio goes directly between browsers and never through the game server, which only passes along the messages needed to connect. This means people in the same voice chat can find out each other's IP address.
- Browsers only allow the microphone over HTTPS or on `localhost`, so the button is hidden when testing over WiFi with `--host`.
- Seated players can send one of six reactions, which appear next to their name at the same table.

## 3D table

- Built with React Three Fiber and downloaded only when a table opens. Names and buttons stay as HTML on top of the canvas.
- The canvas redraws only while something is animating. There are no dynamic shadows; a 10-player table takes about 33 draw calls and 10,000 triangles.
- Graphics are automatic by default: if animations drop below about 22 fps, the quality goes down one level (high, medium, low, 2D), or two if it is very slow. The result is remembered for 14 days. Players who pick a level in the menu keep it.
- The 2D table is used when WebGL 2 is missing or the 3D table fails to load.

## Sound and spectator heckles

- All sounds are generated in the browser (`client/sound/synth.ts`), so there are no audio files. Browsers only allow sound after the first tap. The sound switch is in the menu, and the choice is remembered.
- Spectators of a running table can throw a tomato, send smoke, or bang a pan. Everyone sees and hears it, but the game does not change and every button still works.
- Each spectator can heckle once every 10 seconds, with a shared 3-second gap between heckles, so only one shows at a time.

## Timers and connections

- A turn lasts 30 seconds online. After that, the player draws 1 card automatically and the turn passes. Drawing a card does not add time.
- Disconnected players keep their seat and cards. After their first missed turn, auto play takes over until they return.
- If everyone leaves, the game pauses, including the tournament's 8-minute limit. Rooms left empty for 24 hours are deleted.
- The client checks its connection every 5 seconds and reconnects on its own. The server closes connections that are silent for more than 90 seconds.

## Theme

Names in the code are neutral, so the theme can be changed in `apps/web/src/client/text.ts` (bot names are in `apps/web/src/shared/bot-names.ts`):

| Code | Kitchen theme (as shown in the game) | Meaning |
| --- | --- | --- |
| `green` / `red` / `blue` / `yellow` | Sayur / Daging / Laut / Bumbu | Vegetables / Meat / Seafood / Spices |
| `skip` | Kompor Mati | Stove's out |
| `reverse` | Putar Meja | Turn the table |
| `draw2` | Tambah Pesanan | Extra order |
| `wild` | Koki Pilih | Chef's choice |
| `wild4` | Kompor Meledak | Stove explosion |
