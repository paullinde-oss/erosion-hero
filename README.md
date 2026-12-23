# Erosion Hero: booth build

`Erosion_Hero.html` is the game. It's one self-contained file (art, font, music and SFX are all embedded) and runs offline in any modern browser.

## Editing
- Game code lives in `src/game.html`. The playable crew members (sprites + select-screen portraits) are Canva art packed by `python3 tools/build_crew.py`. Art is in `src/assets.js`, the title image in `src/title_bg.txt`, and the font in `src/pressstart2p-latin.woff2`.
- After editing, run `python3 build.py` to regenerate `Erosion_Hero.html`.

## Controls
| | Keyboard | Arcade encoder / gamepad | Touch |
|---|---|---|---|
| Move | Arrows / WASD | Stick or D-pad | On-screen D-pad |
| Action (lay blanket, confirm) | Space, Z, X, Left Ctrl/Alt/Shift | A (any face button until set up) | LAY |
| Back (delete letter, leave character select) | Backspace | B (also lays blankets during play) | — |
| Start | Enter, 1 | Start | Tap |
| Pause | Esc, P | Select (Start also pauses mid-game) | II |

Name entry also accepts typing letters directly on a keyboard.

## Title screen
PRESS START plays. HOW TO PLAY and LEADERBOARD are below it (joystick down/left/right + A, or click/tap). A leaderboard opened from the title stays on screen until someone exits (idle reset is skipped), so it can be left up at the booth.

## Operator menu (PIN protected)
- Open it with the small hard-hat icon (bottom right of the title) or the backtick key `` ` ``. It asks for the operator PIN: **123** by default. Enter it with UP/DOWN + A on a controller, by typing, or on the on-screen keypad. Change it in the menu under OPERATOR PIN.
- The title screen is silent. Sound starts when a player hits PRESS START. Players can turn it off during a game from the pause menu (SOUND) or with the M key. The operator menu has separate MUSIC and SOUND FX switches.
- Leaderboard: top 10, with a small arrow button (bottom right) that flips to ranks 11-20 and back. A new score ranked 11-20 opens on page 2.
- Yard sites (1-3): three hand-made layouts each, same patch/slope/water counts and balance-tested with a bot; one is picked at random every run and mirrored left-to-right half the time (6 looks per site).
- Before each site: a short title card (site name and a 3-second demo of what's new, no text to read). It moves on by itself after about 4.5 s, or press A.
- Everything works without a mouse: on the title screen, move down to LEADERBOARD / the helmet (operator menu) with the D-pad or arrows and press A. PIN digits: UP/DOWN to change, A for the next digit. B closes the operator menu.
- Inside: jump to any site, event mode, controller setup, secret heroes, music/SFX/idle reset, fullscreen, PIN, and conference leads.
- **F**: fullscreen. **M**: music on/off.
- **Idle reset:** title-screen menus return to the title after 30s with no input; a game in progress after 60s; screens in the middle of a run (site briefings, tallies, ending, name entry) after 90s.

## Event modes (operator menu > EVENT MODE)
Run flow: title > (PUBLIC only) EASY / MEDIUM / HARD > character select > HOW TO PLAY (controls for this setup: WASD/arrows + SPACE on a computer, on-screen buttons on a phone, D-pad + A in CONFERENCE, with a looping demo of the chosen hero) > site 1.
Difficulty (PUBLIC): EASY 5 hearts, score x1; MEDIUM (the original public tuning) x1.5; HARD x2. The multiplier is added at the end as a bonus row, and the board shows an E/M/H badge (older scores show M). CONFERENCE always plays the booth tuning with no multiplier. Tuning lives in `applyDifficulty()` and `DIFFS` in `src/game.html`.
Difficulty follows the mode: CONFERENCE plays the base tuning (built for one or two tries at a booth); PUBLIC is harder on every site (faster spawns and traffic, quicker Inspector, stronger river current, stricter curtain match). The site briefing shows which one is active. Tuning lives in `applyDifficulty()` in `src/game.html`.
- **PUBLIC** (default): names only. When `FIREBASE_CONFIG` is set in `src/game.html`, scores go to the online leaderboard. Each score is saved on the device first and uploaded when there's internet, so nothing is lost offline. The title has no badge.
- **CONFERENCE**: offline board on this laptop only (browser storage), name + company, title shows "CONFERENCE EDITION". **EXPORT CSV** downloads the leads ranked by score (the top row is your prize winner). **RESET** only works after exporting the current list, then asks to confirm, so the board is ready for the next event.
- Both modes reject offensive names, including number spellings like 5H1T.

## 2 players (Conference and Public)
After PRESS START, players pick **1 PLAYER** or **2 PLAYERS** (Public then picks the difficulty). In 2-player mode:
- Public: two people share one keyboard, with 1P on **W A S D + SPACE** and 2P on **ARROWS + /**, or each uses a game controller (Xbox, PlayStation and USB pads all work). Both players pick their heroes at the same time on their own keys, and the How to Play screen shows who has which keys. 2-player isn't offered on phones and tablets, which have only one set of on-screen buttons.
- Public team scores save as `PAUL & GRANT` (names only) with both faces and the difficulty badge.
- Both players pick at the same time, fighting-game style: 1P's card (portrait, name, bio) on the left, 2P's on the right facing inward, and the grid in the middle with a red 1P cursor and a blue 2P cursor, each on its own controller. **A** locks a hero in (READY!), **B** undoes it, and the heroes must be different. With two controllers, 1P is the first and 2P the second. With one controller, 2P uses the keyboard. With none, 1P uses W A S D + SPACE and 2P uses ARROWS + /.
- The team **shares 4 hearts**. Anyone's mistake costs the team (a hit, a washout, a missed drain). Game over at 0.
- Curtain sites: 1P drives the Lakeshore boat and 2P drives the Riverbank boat.
- Balance: 2-player sites have the **same number of patches and drains to score** as solo, so the most points possible is the same. The added difficulty is danger, not extra chances to score: patches wash out about 30% faster, the Inspector walks 20% faster, and traffic comes about 30% more often and 12% faster. Bot tests put a good duo and a good solo player at about the same score on every site.
- At the end: 1P name, 2P name, then one company (the team is assumed to work for the same company). The board shows `PAUL & GRANT - BMP SUPPLIES` with both faces. The ending scene shows Player 1's hero.
- CSV export: one row per person, with a `players` column (1 or 2) and a `teammate` column. A team's two rows share the same rank and score.

## Edit the leaderboard (operator menu)
Helmet → PIN → **LEADERBOARD → EDIT** lists the top 20 of the board for the current event mode. Move to a score and press **A** twice (the row turns red and reads "A = YES") to delete it. Moving away cancels. **B** or CLOSE goes back.
- **Conference board:** deletes from this laptop right away, with a controller only.
- **Online board:** deleting needs the admin sign-in (Firebase email + password, typed on a keyboard, once per device; SIGN OUT is on the same screen). The device remembers the email after the first sign-in, so later sign-ins only ask for the password. Scores still waiting to upload from this device delete without signing in. The PIN alone can't delete online scores, because the Firestore rules decide who can.

One-time Firebase setup for online deletes:
1. Firebase console → **Authentication** → Get started → Sign-in method → **Email/Password** → Enable.
2. Authentication → **Users** → Add user (the admin email + a strong password). Copy that user's **User UID**.
3. Authentication → **Settings** → User actions → turn **off** "Enable create (sign-up)", so nobody else can create accounts.
4. Firestore → **Rules**: add `allow delete: if request.auth != null && request.auth.uid == '<that UID>';` to `match /scores/{id}` and keep `allow update: if false;`. Publish.

## Mini Games (operator menu)
Helmet → PIN → **MINI GAMES → PLAY** lists the mini games: **Stakes Only**, **BMP Wrestle Fest**, **BMP Open** (golf) and **3PT Showdown** (basketball). Pick one, then **EASY / MEDIUM / HARD** (1 player vs the CPU) or **2 PLAYERS**, then heroes. Heroes a game can't use are greyed out (Wrestle Fest: Hogan or Brett; BMP Open: Tiger or Happy; 3PT Showdown: Mike or Obama). Vs the CPU, the CPU takes the other hero of the pair (Stakes Only: a random hero). The ending reads YOU WIN! or CPU WINS!. To add a game: a row in `#miniScreen` and an entry in `MINI_GAMES` (src/game.html).

## Phone controller (operator menu)
Helmet → PIN → **PHONE CONTROLLER → CONNECT** shows a QR code. Scanning it opens `pad.html` on the phone (D-pad, A, B, START, SELECT), which connects straight to the game (WebRTC). The first phone is 1P, the second 2P; they work everywhere a USB controller does. Keep that screen open until the phones say CONNECTED. Needs internet on both; same Wi-Fi works best (some locked-down Wi-Fi blocks it).

One-time Firebase setup (Firestore → Rules), next to `match /scores/{id}`:
```
match /rooms/{room}/joins/{id} {
  allow read, delete: if true;
  allow create: if request.resource.data.keys().hasOnly(['offer','t'])
                && request.resource.data.offer is string && request.resource.data.offer.size() < 20000;
  allow update: if request.resource.data.diff(resource.data).affectedKeys().hasOnly(['answer'])
                && request.resource.data.answer is string && request.resource.data.answer.size() < 20000;
}
```

## 3PT Showdown (Mini Games)
A three-point contest, Mike vs Obama (also starts when those two are picked in the main game's 2 players). Five racks round the arc, five balls on each; the last ball on every rack is the red, white and blue **money ball** (2 points, the rest 1, 30 max). Each player gets **two 60-second turns**, taking turns; most points wins. A tie goes to **sudden death**: one rack each at the top of the key (20 seconds), repeated until someone wins.
**A** jumps (he's already holding the next ball), **A** again at the top of the jump shoots. The meter beside him runs up to the top of the jump and back down: **green** (the very top) is a swish, **yellow** goes in a bit under half the time, **orange** now and then, red misses. Every jump is a little quicker or slower, so watch the meter rather than shooting on rhythm, and the money ball's green is smaller. Roughly: a casual player scores 12-16 a turn, a sharp one about 20, near-perfect timing high 20s; the CPU averages about 11 / 15 / 20 on easy / medium / hard. Missing the second press shoots on the way down (TOO LATE!). The other player stands at the bottom of the screen and reacts. **Trash talk**: a speech bubble when the shooter goes five-for-five perfect on a rack (always), or now and then on a perfect shot; at most 2 a turn (lines in `HP_TALK`). The money ball in his hands is a repainted copy of each frame (`msrc`, made by the packer), so his fingers stay on top of it. Code: `src/hoops.js`; art: `art/hq/hoops/` packed by `tools/pack_hoops.py` into `src/hoops_sprites.js`.

## Stakes Only (Mini Games)
A just-for-fun mode for BMP Supplies staff, under **MINI GAMES**.
- Both players pick at the same time (same as 2-player mode). Every hero is unlocked, cheat-code heroes included, and the two must be different.
- The arena is Main Street with the street frozen: no drains, no Inspector. Cars and BMP trucks drive slowly from both sides (top lane right-to-left, bottom lane left-to-right).
- D-pad (or WASD / arrows) moves. **A** (or Space / `/`) throws a blanket stake the way you're facing. After each throw, a reload bar above your hero's head fills over about 1.2 s and flashes green with a click when ready. Pressing early does nothing, so time your shots.
- 5 hearts each. A stake hit or a car costs one heart, followed by a short blink when you can't be hit. Cars block stakes, which stick in them.
- Last player standing wins: a "WINS!" pop-up, then the winner's Job Well Done bar scene, then REMATCH / NEW HEROES / BACK (to the operator menu). Nothing is saved to a leaderboard.

## Retro USB controller (NES style)
Generic USB pads number their buttons differently, and the browser can list two pads in either order. Once per laptop: operator menu → **CONTROLLER SETUP** → 1P presses **A** then **B** on their controller, then 2P presses **A** on the other one (with one controller, press any keyboard key to finish). That controller is always 1P and the other 2P (matched by name and USB slot), and A/B are learned. After that A selects and lays blankets; B goes back (and also lays blankets during play). Start pauses.

## Character select
After PRESS START, players pick from the six-person crew (Daryl, Sheryl, Marcus, Tanya, Rosa, Kenji). Below the crew, **UNLOCK SECRET HEROES** opens a second page of guest stars (Mike, Wayne, Oprah, Donald, Taylor, Tom, Hogan, Tiger, Dolly, Jim (BMP Supplies' founder), Brett and Serena). Ralph, Chief and Rosie (the Riveter) are hidden: enter UP UP DOWN DOWN LEFT RIGHT LEFT RIGHT on the Secret Heroes page to reveal them; they lock again when the game returns to the title. In the operator menu, SECRET HEROES → LOCKED keeps the button visible but locked. The leaderboard shows each player's face. Names and one-line bios are in `tools/build_crew.py`; the secret list is `SECRET_IDS` in `src/game.html`.

## Tablet arcade cabinet (joystick + 1 button)
- One button is enough: it starts the game, lays blankets, picks menu items and confirms letters in name entry. The joystick moves the hero and the menu cursor.
- The on-screen D-pad hides as soon as the joystick or button is used, and comes back if someone touches the screen.
- **Android or Windows tablet:** a standard USB arcade encoder (e.g. "zero delay" kits) works over a USB-C/OTG adapter as a gamepad.
- **iPad:** iPadOS doesn't support generic USB gamepads. Use an encoder that can run in **keyboard mode** (arrows + Space/Enter), which works as a USB keyboard.
- Before the doors open, tap the screen once after loading so the browser allows sound. Then turn off auto-lock/screen sleep, and lock the tablet to the game (Android: App Pinning; iPad: Guided Access).

## Kiosk setup (recommended)
Browsers block sound until someone clicks, taps or presses a key on the page. **Game controller buttons don't count.** At a controller-only booth, launch Chrome in kiosk mode with the flag below so the music plays from launch (or press any key on the laptop once after opening the game). Without it, a game started with only a controller stays silent until someone presses a key or clicks.

```
chrome --kiosk --autoplay-policy=no-user-gesture-required "file:///path/to/Erosion_Hero.html"
```

## Leaderboard / Firebase
Conference scores live in this browser's localStorage (`erosionHeroLeads_v1`). Public scores are kept in `erosionHeroScores_public_v1` and uploaded to the Firestore collection `scores` through the REST API (no SDK). Firebase project: `erosion-hero` (config in `FIREBASE_CONFIG`). Delete bad entries from the game (operator menu → LEADERBOARD → EDIT, see above) or in the Firebase console under Firestore Database > scores. The security rules allow anyone to read and add scores (name, crew, score, site, curtain %, date only), and nobody to edit or delete them from the game.

## Scoring
- +50 per erosion control blanket (each covers 2 tiles), +25 per protected inlet; -15 per life lost. On Main Street a drain that gets past you costs half a heart (-8), since traffic can block it.
- Blanket and basin sites: +100 for clearing the site, +100 more if you finished it without getting hit.
- Curtain sites (one pass each, 45s limit): your match to the plan, 0-100%, x 10 points (max 1,000), plus +100 for securing the site (Lakeshore). Being 5px off the line on average scores about 85%; only a near-perfect trace gets 100%.
- Finishing all seven: +50 per remaining life (half hearts count as 25).
- Leaderboard ties are broken by the average curtain match, then by whoever scored first.
