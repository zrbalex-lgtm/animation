# animation

## GAME CENTER (`game-center/`)
A colourful game portal in the style of the big browser-game sites: a dense grid of game tiles with search and categories.
Playable: **Mine Clone** (`game-center/mineclone/`, a Minecraft-style survival game with bots, enchanting and superweapons),
**Arena 3D** (`game-center/quake/`, copy of the `quake` repo; touch devices get `quake/mobile/`) and **Aura RNG**
(`game-center/rng-game/`, copy of the `rng-game` repo). Each has a "Back to Game Center" button. The other tiles are
placeholders marked "Soon".

Open: `https://zrbalex-lgtm.github.io/animation/game-center/` · play directly: `https://zrbalex-lgtm.github.io/animation/game-center/mineclone/`

## PERIODIC TABLE (`elements/`)
A clean, interactive periodic table of all 118 elements in a single HTML file, no libraries. Hover to preview; click to zoom
into a card with facts, data and an electron-shell diagram (arrow keys step through elements, Esc closes). Search by name, symbol
or number, highlight a category from the legend, and switch dark mode on or off (the choice is remembered).

Open: `https://zrbalex-lgtm.github.io/animation/elements/` (`#Fe` links straight to an element).

### Molecule Tree (`elements/tree/`)
Opened with the "Tree" button. A 3D tree (Three.js, bundled in `lib/`) that grows from 9 elements into 23 molecules: every element is a
coloured strand, and strands twist together where a molecule forms (H + O → H2O, H2O + CO2 → glucose ...). Drag, zoom, click for the
reaction and the story of each molecule. `data.js` holds the molecules; `main.js` builds the scene. Link to one with `tree/#H2O`.

## THE MONOLITH (`monolith/`)
A ~10-second single continuous shot: a hooded wanderer with a lantern walks a misty stone path at night,
the camera swings behind them and tilts up as runes ignite in a wave and a colossal monolith fires a beam into the sky.

Rendering is a hand-written WebGL2 HDR pipeline: 4× MSAA, real-time shadow map, voxel ambient occlusion, height fog with
light scattering, bloom, god rays, depth of field, ACES tone mapping, colour grading, film grain. The wanderer walks with
planted feet (2-bone leg IK), bending knees and elbows, a swinging lantern that lights the scene, and a cape.
Sound (wind, footsteps, drone, rune chimes, boom, choir chord) is synthesised live with WebAudio.

Watch: `https://zrbalex-lgtm.github.io/animation/monolith/` (press ▶ — sound on). `?t=8` jumps to second 8.

## THE MONOLITH — Part II (`monolith2/`)
Sequel (~12 s): the wanderer crosses the plaza to the monolith's entrance, where a dormant undead guard with a greatsword
wakes up, eyes igniting, and rips the blade out of the stone. The wanderer sets the lantern down and draws a glowing sword.
Stand-off, cut to black. Watch: `https://zrbalex-lgtm.github.io/animation/monolith2/`

## THE DUEL — fight part 1 of 3 (`monolith3/`)
~10 s, continuing the stand-off: the guard roars and charges, a ground-splitting overhead smash (slow-mo sidestep),
counter-slash and clang, a sweep the wanderer ducks under, a rising strike into a blade lock, a spinning slash that tears off
the guard's pauldron, a backhand that sends the wanderer sliding, and the guard's greatsword igniting. Procedural foot planting,
blade-trail ribbons, slow motion with matching sound, synthesized drums. Watch: `https://zrbalex-lgtm.github.io/animation/monolith3/`

## THE DUEL — fight part 2 of 3 (`monolith4/`)
~10 s: the guard's blazing downswing sends a wave of fire along the ground; the wanderer front-flips over it and strikes from
the air onto the guard's block, drives him back with a four-hit flurry, takes a kick and tumbles away, rolls out from under the
guard's leaping slam (the ground erupts in fire), slashes his back, then both charge into a colossal clash that throws them apart.
Both blades power up as the monolith's runes flare. Watch: `https://zrbalex-lgtm.github.io/animation/monolith4/`

## THE DUEL — fight part 3 of 3, the finale (`monolith5/`)
~13 s: a final charge; the wanderer knee-slides under the guard's smash and cuts him as they pass. The guard rises in fury and
spins into a tornado of fire, beating the wanderer down to one knee. As the execution blow falls, the monolith sends a beam of
light into the wanderer's blade — the greatsword shatters, a rising strike splits the guard with light and he dissolves into
blocks and motes that drift up to the monolith. The doorway opens; the wanderer walks into the light. THE END.
Watch: `https://zrbalex-lgtm.github.io/animation/monolith5/`

## THE DUEL — complete (`monolithduel/`)
All three duel parts (`monolith3`, `monolith4`, `monolith5`) as one continuous ~35 s film: each part hands straight over to the
next at its cut, with one title at the start and THE END at the finish. Shares one renderer and one set of render buffers.
Watch: `https://zrbalex-lgtm.github.io/animation/monolithduel/` (`?scene=2&t=3` jumps into part 2 at second 3)

## FIREPOWER (`firepower1/`)
~15 s blaster duel in a desert outpost at dusk, starting mid-fight: an armoured trooper (navy armour, orange visor) against a
gunslinger in a dust coat. Cover fire on crates, an exploding barrel, a dive over a wall, a roll out of cover, suppressive fire,
then a slow-motion stand-off: the trooper shoots the pistol out of the gunslinger's hand and drops him with a stun bolt.
No bolt passes through a body: every miss hits scenery with a clearance of at least 0.6 m (checked in code, `checkBolts()`),
and only the two winning shots connect, each with a visible effect. Watch: `https://zrbalex-lgtm.github.io/animation/firepower1/`

## SPACEWAR (`spacewar1/`)
~17 s dogfight in an asteroid field above a blue planet: the white-and-blue Lancer chases the twin-hulled Marauder, lasers
streak past (every miss clears both ships, checked in code, `checkLasers()`), a big asteroid shatters, the Lancer locks on
and fires a homing rocket. The rocket is simulated (pure pursuit with a turn limit, then lead pursuit): the Marauder's hard
break makes it overshoot by a hair, it swings back around and hits — the Marauder explodes into its own blocks.
Watch: `https://zrbalex-lgtm.github.io/animation/spacewar1/`

## SPACEWAR II (`spacewar2/`)
The same dogfight as SPACEWAR with accurate gunnery: every laser bolt leaves exactly along the nose of the ship that fired it
(the Marauder's tail gun straight back), carries the ship's own velocity, and stops at the first rock in its path. Where a
nose-aligned shot would clip the other ship, the trigger moment shifts by a few hundredths of a second (all bolts keep ≥ 1 m
off the hulls, `checkLasers()`). The big asteroid sits where the Lancer's guns really point, with a chase shot to show it.
Watch: `https://zrbalex-lgtm.github.io/animation/spacewar2/`

## SPACEWAR III — the hangar run (`spacewar3/`)
~14 s: the camera rides with one Lancer through a fleet battle (42 Lancers and Marauders, nose-aligned gunfire; any bolt that
reaches a ship stops in sparks, none touch the hero, five ships are destroyed in view). A Marauder cuts in front, jinks (every
early bolt misses cleanly), then straightens out — the Lancer's bolts blow its engine and it tumbles away trailing smoke. The
Lancer climbs away toward a huge Marauder command ship whose hangar door is closing; a cockpit readout shows the door's seal
time against his ETA. The numbers are solved together: at his speed he reaches the door at ~18.5 s with a 2.6 m gap
(the Lancer is 1.7 m tall), 1.2 s before it seals — the sequel. `doorInfo()` prints the figures.
Watch: `https://zrbalex-lgtm.github.io/animation/spacewar3/`

## SPACEWAR IV — inside the hangar (`spacewar4/`)

Sequel to SPACEWAR III (~15 s). The Lancer squeezes under the closing hangar door with 0.3 m to spare and the door seals 1.2 s later.
He brakes, opens the canopy and jumps out in his pilot armour. In mid-air he draws his blaster and stuns the third mechanic before that mechanic can reach a weapon.
The other two mechanics grab blasters from the cart and the rack, and a firefight starts across the hangar. Every other shot misses: each one is checked in code to pass at least 0.66 m from any body.

Watch: `https://zrbalex-lgtm.github.io/animation/spacewar4/`

## SPACEWAR V — the way out (`spacewar5/`)

Sequel to SPACEWAR IV (~15 s). The firefight continues. One mechanic's bolt reaches the pilot, but it glances off his shoulder armour in a burst of sparks and ricochets into the ceiling.
He shoots back and stuns both remaining mechanics, then runs across the hangar and out through a lit doorway in the back wall.
Every bolt is checked in code: misses stay clear of all bodies, and no bolt passes through a prop.

Watch: `https://zrbalex-lgtm.github.io/animation/spacewar5/`

## SPACEWAR VI — security footage (`spacewar6/`)

Sequel to SPACEWAR V (~15 s), seen only through the command ship's black-and-white security cameras. The overlay shows REC, the camera name, a time code, and a burst of static on every camera switch.
The pilot runs through three corridors into the reactor control room and pulls the SELF DESTRUCT lever. The camera zooms in on the lever as he pulls it.
The klaxon starts, the lights drop to emergency level, and he runs back the way he came.

Watch: `https://zrbalex-lgtm.github.io/animation/spacewar6/`

## SPACEWAR VII — the jump (`spacewar7/`, finale)

The last part (~17 s). The pilot runs back through the hangar while the self-destruct tears it apart. He jumps into his Lancer, which lifts and turns to face the sealed door.
A missile blows the door out into space, and he boosts through the burning gap. The Lancer squadron forms up on him while the command ship explodes behind them.
The whole squadron jumps to hyperspace, followed by a white flash and THE END.

Watch: `https://zrbalex-lgtm.github.io/animation/spacewar7/`

## SPACEWAR — the complete hangar run (`spacewar8/`)

SPACEWAR III, IV, V, VI and VII played back to back as one movie (~75 s). Each part cuts over at its own fade to black, there is one title at the start, and THE END closes it.
The parts run their original scene code unchanged, each in its own scope, and share one renderer, one set of render targets, one audio context and the SPACEWAR III world.

Watch: `https://zrbalex-lgtm.github.io/animation/spacewar8/`

## SPACEWAR — the complete hangar run, smoothed (`spacewar8fix/`)

The same movie as `spacewar8/`, with smoothed movement and seamless transitions:
- The parts no longer fade to black and back in between: each cuts straight into the next, and the outgoing part's sound fades out under the incoming one. Only the very start fades in and only THE END fades out.
- Every ship eases into and out of its turns, so the bank never snaps (the hero's fastest bank change dropped from about 7,000°/s to 100°/s).
- Character positions, headings, poses and aiming are averaged over a short window, so nobody spins around instantly. The fastest turn is now about 340°/s, a quick human turn.
- The run-in to the hangar door curves into the level approach instead of kinking.

All clearance checks still pass: the door gap is unchanged, the closest miss is 0.65 m, and every hit still lands.

Watch: `https://zrbalex-lgtm.github.io/animation/spacewar8fix/`

## SPACEWAR — final cut (`spacewarfinal/`)

The complete movie: `spacewar8fix/` with a reworked ending.
- The Lancer squadron is already holding formation outside when he blasts out of the exploding command ship. He flies through them, eases into the empty point slot at the front and completes the formation, and they jump to hyperspace together.
- The pilot now sits fully inside the cockpit under a see-through canopy. His helmet no longer pokes through the ship.

Watch: `https://zrbalex-lgtm.github.io/animation/spacewarfinal/`

## FIREPOWER II — the blaster duel on three.js (`firepower2/`)

The FIREPOWER duel (~15 s) rebuilt on [three.js](https://threejs.org) r170 instead of the hand-written WebGL engine.
The choreography, the shots and the clearance rule are the same: every miss keeps at least 0.64 m from a body, and only the disarm and the stun connect.
three.js now provides:
- physically based materials and soft sun shadows
- a sky model and distance haze
- ambient occlusion (GTAO), bloom and depth of field
- ACES tone mapping, plus a small film pass for vignette, grain and letterbox

three.js and the add-ons it needs are bundled in `firepower2/lib` (MIT licence included), so the page doesn't depend on a CDN.

Watch: `https://zrbalex-lgtm.github.io/animation/firepower2/`

## FIREPOWER II, fast (`firepower2fix/`)

FIREPOWER II tuned for frame rate, with the same scene and look:
- It renders at screen resolution instead of up to 1.5× pixel density.
- Depth of field reuses the depth buffer of the one main render, instead of drawing the scene a second time.
- Ambient occlusion runs at half resolution.
- Quality steps down automatically (high → medium → low) when the frame rate stays under 48 fps. **Q** switches the tier by hand, and `?q=0|1|2` fixes it.

Watch: `https://zrbalex-lgtm.github.io/animation/firepower2fix/`

## GAMETEST 1 — fly the Lancer yourself (`gametest1/`)

The first step toward a SPACEWAR game. You fly a Lancer through the SPACEWAR space scene, past an asteroid field, a frigate and the command ship. There's no combat yet.
- **Controls:**
  - Mouse steers: it locks to the window and moves a virtual stick, shown as the yellow dot.
  - **W/S** throttle, **A/D** roll, **Shift/Space** boost (energy bar).
  - **C** chase or cockpit view, **I** invert pitch, **R** restart, **H** help, **Esc** pause.
- **Flight model:** arcade. Turn rates are capped and the ship banks into turns automatically. The velocity swings toward the nose, so hard turns drift a little.
- **Collisions:** you bounce off hulls and asteroids, without damage.
- **Practice course:** 8 glowing rings to fly through in order. An arrow points to the next one, and lap times are recorded.

Play: `https://zrbalex-lgtm.github.io/animation/gametest1/`

## GAMETEST 2 — flight plus weapons (`gametest2/`)

GAMETEST 1 with weapons. There are still no enemies.
- **Lasers:** hold left mouse (or F). The twin wing lasers alternate and converge on the crosshair at 260 m. A heat bar fills as you fire, and the lasers lock out when they overheat.
- **Rockets:** right mouse (or G), with a 1.6 s cooldown. A rocket flies straight with a smoke trail and explodes on impact. The blast breaks every small asteroid within 22 m.
- **Small asteroids:** they break apart after a few laser hits, with chunks, dust and a fireball. Big ones only spark. Hits, accuracy and broken asteroids are counted.
- **Crashing:** touching any asteroid destroys the Lancer. It breaks into its own parts and the camera pulls back from the explosion. After 3 s you respawn at the last ring you passed, facing the next one.
- Hulls (the command ship and the frigate) still just bounce you off.

Play: `https://zrbalex-lgtm.github.io/animation/gametest2/`

## GAMETEST 3 — ship choice, ammo, breakable asteroids (`gametest3/`)

- **Start menu:** pick the **Lancer** (fast, twin wing lasers) or the **Marauder** (heavier, slower).
  - The Marauder has a double cannon on its nose and a rear laser turret. Press **V** to switch to the turret: the mouse turns it up to 150° to either side, and the ship holds its course meanwhile.
  - A **Multiplayer** button is there but doesn't do anything yet. **Esc → Change ship** goes back to the menu.
- **Rockets:** 6 per life, with a counter on the HUD. They refill when you respawn or restart.
- **Asteroids:** every one can be destroyed. Strength grows with size (1.3 per metre of radius): small ones break in a few hits, the biggest take about 4 s of fire or 2–3 rockets. Rockets also do blast damage around the impact. Asteroids flash when hit, darken as they take damage, and explode with debris scaled to their size.
- **Command ship:** the one that stood behind the last ring is removed.

Play: `https://zrbalex-lgtm.github.io/animation/gametest3/`

## GAMETEST 4 — fight a bot (`gametest4/`)

- **Main menu:** **PRACTICE** (the ring course and asteroids, as before), **FIGHT**, and **MULTIPLAYER** (not available yet).
- **FIGHT:** pick your ship and the bot's ship, then start a 1-on-1 in the asteroid field. The HUD shows your hull, the bot's name, hull bar and distance, an orange bracket on the bot, an arrow when it's off screen, and a yellow diamond lead marker that shows where to aim. The fight ends with **VICTORY** or **DEFEATED**, with REMATCH and MAIN MENU.
- **Bot (basic):**
  - It chases you, aims ahead of you with a little deliberate error, and fires in bursts when its nose is lined up and the line of fire is clear.
  - It steers around asteroids, jinks when you're on its tail, and uses its rear turret (Marauder) or rockets (Lancer).
- **Marauder:** no rockets any more, only lasers (nose cannon and rear turret).
- **Hits:** asteroids are fatal for both ships. Laser hits and rocket blasts damage ships, and ramming each other costs both a little hull.

Play: `https://zrbalex-lgtm.github.io/animation/gametest4/`

## GAMETEST 5 — online multiplayer (`gametest5/`)

- **Pilot name:** set it on the main menu; it is shown on the scoreboard and above your ship.
- **MULTIPLAYER:** two public servers (SERVER 1 and SERVER 2). The lobby shows how many pilots each one has and who is hosting it. The first pilot to join a server hosts it, and if the host leaves, the next pilot takes over automatically.
  - Pick a ship and join. It's a free-for-all for up to 4 pilots: you wait in the asteroid field until someone else joins.
  - You respawn 4 s after being destroyed. The scoreboard in the top right shows kills and deaths.
- **PARTY (from the FIGHT screen):** two players share one Marauder against a bot.
  - **Create** a party to get a 4-character code. You are the pilot: you steer and fire the nose cannon, and you pick the bot.
  - Your friend enters the code to **join** as the gunner and controls the rear turret with the mouse.
- **How it works:** there is no game server. Every server and party is a Supabase Realtime channel (broadcast + presence) on the "Home projects" project, so no database tables are used.
  - Free-for-all: each player simulates their own ship. The host keeps the asteroids in sync.
  - Party: the pilot's browser runs the whole fight and streams it to the gunner.
- **Offline test:** `?local=1` uses a BroadcastChannel between tabs of one browser instead of the network.

Play: `https://zrbalex-lgtm.github.io/animation/gametest5/`

## GAMETEST 6 — homing rockets (`gametest6/`)

- **Homing rockets (Lancer):** a rocket locks onto the enemy closest to its nose (within a 30° cone, up to 900 m) and looks again 4 times a second if it has no target.
  - Top speed is 170 m/s, the same as a Lancer at full boost.
  - The motor only pushes along the rocket's nose, so the rocket keeps its momentum and swings wide in hard turns.
- **ROCKET HOMING setting (main menu):** a slider from 1 to 100 that sets how fast the rocket's nose can turn (1 = barely, 100 = very sharp). It is saved in the browser, and online every rocket uses its shooter's setting.
- **One hit kills:** a rocket hit, or a blast within 6 m of a hull, destroys any ship. Rockets also have a proximity fuse.
- **Ship collisions:** two ships that touch both explode instantly (bot fights, party and online).
- Online servers and parties are separate from gametest5.

Play: `https://zrbalex-lgtm.github.io/animation/gametest6/`

## GAMETEST 7 — deflector shields (`gametest7/`)

- **Rocket homing** is fixed at 25 (the slider is gone).
- **Hull:** both ships have 100 hull and die to two laser hits on the bare hull.
- **Deflectors:** every ship has a FRONT and a REAR deflector sharing 100 energy, split 50 / 50 at the start.
  - While a deflector holds energy, the ship's hitbox becomes a larger sphere.
  - A hit drains the deflector on the side it lands on. Only what that deflector can't absorb reaches the hull.
  - A laser drains 5 energy. A rocket drains 100, so a full rear deflector holding all the energy stops a whole rocket, but at 50 / 50 a rocket still kills.
- **E — deflector panel:** the game keeps running while it's open.
  - The mouse wheel or ← → moves energy in 5% steps. 1 = all front, 2 = half / half, 3 = all rear.
  - Energy flows over to the new split within about a second.
- **HUD:** each deflector is shown as a percentage of its own share above the hull bar. A deflector with a small share still reads 100% when full but drops much faster. The bot's deflectors are shown under its hull bar.
- **Regeneration:** after 30 s without any deflector being hit, each deflector recharges 1% every 5 s.
- **Bot:** it only rethinks its split every ~2.6 s, and moves energy 5× slower than the player.
- Online servers and parties are separate from gametest5 and gametest6.

Play: `https://zrbalex-lgtm.github.io/animation/gametest7/`

## GAMETEST 8 — big battle (`gametest8/`)

- **BIG BATTLE (main menu):** pick a side — **LANCERS** or **MARAUDERS**. You and 11 bots fight 12 enemy bots. Each team has a capital ship, and you win by destroying the enemy's.
- **Capital ships:** the **AEGIS** (a white Lancer carrier) and the **BASTION** (a dark Marauder dreadnought) look different but are equally strong.
  - Each has a 3000 deflector, a 3000 hull and 10 visible double laser turrets.
  - The deflector is an invisible bubble around the whole ship. A laser hit costs it 5 and a rocket 100, and it recharges after 30 s without hits.
  - While the deflector holds energy, the turrets and hull can't be damaged. Once it is down, you can shoot the turrets off (150 each) and break the hull.
  - Each turret fires a double shot at the closest enemy fighter in range, at most once every 5 s and not very accurately.
  - When the hull is gone, the capital explodes along its length and breaks apart.
- **HUD:** at the top, both capitals' deflector, hull and turret count, plus how many fighters each side has alive and how many each side has destroyed. Your own fighter's deflectors and hull stay on the left.
- **Bots:** about a third fly attack runs on the enemy capital (Lancers also fire rockets at it), and they go for turrets once its deflector is down. The rest dogfight, mostly enemies near their own capital.
  - They avoid asteroids, the capital ships and each other. Destroyed bots come back at their capital after 8 s.
- **Rules:** teammates' shots pass through each other, and flying into a capital's hull is fatal. You respawn at your capital after 5 s, and the battle ends when a capital is destroyed.

Play: `https://zrbalex-lgtm.github.io/animation/gametest8/`

## GAMETEST 9 — hardcore big battle (`gametest9/`)

- **Hardcore:** in BIG BATTLE nobody respawns, neither you nor the bots.
  - After you're destroyed, the camera follows a living pilot from your team (or the enemy's once your team is gone). Click to switch to another pilot.
  - If both squadrons are wiped out, the side whose capital has more deflector + hull left wins.
- **FIGHTERS REMAINING:** a large counter at the top between the two capital panels, with your side in blue and the enemy in orange.
- **Capital turrets** have 80 hull instead of 150.
- **Moving capitals:** both capital ships cruise forward at about 10 m/s, turning steadily in a 250 m circle near their starting point. Their deflector bubble, hull, turrets and hitboxes all move and turn with them.
- Online servers and parties are separate from the earlier versions.

Play: `https://zrbalex-lgtm.github.io/animation/gametest9/`

## GAMETEST 10 — scenarios, bot skill and the destroyer (`gametest10/`)

- **FIGHT:** choose the bot's skill: **NOOB** (sloppy aim, short bursts, no dodging, slow deflectors), **CLASSIC** (the normal bot, selected by default) or **ACE** (tight aim, longer bursts, early dodging, fast deflector changes).
- **BIG BATTLE scenarios:**
  - **CLASSIC:** 12 vs 12 with both capital ships, hardcore.
  - **OUTNUMBERED:** your side has 6 fighters and a capital ship with a 1.5× deflector, against 18 fighters and a capital ship.
  - **RAID:** fighters only. You and 7 wingmen (Lancers carry 12 rockets) must destroy the enemy capital ship and its 12 guards. You lose if your squadron is wiped out.
  - **DEFEND:** protect your capital ship from 3 waves of 6, 9 and 12 fighters. Your 8-fighter squadron is topped up after each wave.
  - **DESTROYER:** you and 23 wingmen against 12 fighters and a giant DESTROYER (5000 deflector, 5000 hull, 50 turrets with 100 hull each, ~620 m long).
    - It is a stepped wedge with two designs: the white Lancer **SOLARIS** with stern fins, and the dark Marauder **OBSIDIAN** with a split two-pronged bow and an armoured citadel.
  - **CUSTOM:** set your fighters (1–24), the enemy's fighters (1–24), whether you have a capital ship, the enemy's capital (capital ship / destroyer / none) and respawns. Respawns only work for a side that still has its capital ship.
- **Homing rockets** can now lock onto capital ships and destroyers when no fighter is in the cone.
- **Fix:** turret bases are now drawn again (they were missing in gametest8/9).

Play: `https://zrbalex-lgtm.github.io/animation/gametest10/`

## GAMETEST 11 — online big battle (`gametest11/`)

- **BIG BATTLE → HOST ONLINE BATTLE:** creates a 4-character code for the scenario and side you picked (custom settings included).
- **JOIN:** anyone who enters the code on the BIG BATTLE screen joins the lobby.
  - In the lobby everyone picks a team: the host's side or the opposing one.
  - Up to 16 players; bots fill all the empty spots. If more players pick a side than it has fighters, that side gets extra fighters.
- **START (host only):** everyone launches into the same battle. Other players have name tags (blue for your team, orange for the enemy) and are counted in the top display.
  - Players who join after the start get into the next round when the host presses REMATCH.
  - If the host leaves, the battle ends.
- **How it works:**
  - The host's browser runs the battle: bots, capital ships, turrets and asteroids. Every player flies their own ship.
  - Damage to a player's ship is decided by that player's browser. Hits on bots, capital ships, turrets and asteroids are reported to the host by whoever fired.
  - Traffic stays small for the free Supabase plan (100 messages/s for the whole project). The host sends one snapshot of the whole battle on the main channel, and each player sends their own ship on a private channel that only the host listens to. The send rate drops from 10 to 3 per second as more players join.
- `?local=1` tests it between tabs of one browser without the network.

Play: `https://zrbalex-lgtm.github.io/animation/gametest11/`

## GAMETEST 12 — rocket feedback, capital launchers, spectating and turrets (`gametest12/`)

- **Rocket homing** is now 40 (was 25).
- **Rocket results:** after each of your rockets a message says what happened:
  - **missed** (or hit an asteroid)
  - **hit** a ship and destroyed it
  - **hit** a ship and it survived because its deflector took the hit
  - **hit** a capital ship's deflector, hull or a turret, and whether the turret or ship was destroyed
- **Incoming rocket warning:** while a rocket is homing on you, a blinking red **⚠ ROCKET INCOMING — 420 m** warning shows its distance and beeps faster as it gets closer. This works in every mode.
- **Capital rocket launchers:** every capital ship has one fixed forward launcher at its bow, and the destroyer has two. They can't turn: they fire a homing rocket only when an enemy is inside the 30° cone ahead of the bow, at most every 8–10 s.
- **After you die in a big battle:**
  - The panels show the ship you're watching: speed, boost, laser heat, rockets, deflectors and hull. Click or press **N** for the next pilot.
  - If your side's capital ship is still alive, press **T** to take over one of its turrets (T again for the next one). The mouse aims it and left click fires a double shot every 1.2 s. While you control it, the turret no longer aims or fires by itself.
  - This also works online: the host stops that turret's automatic fire, and your hits are reported like your own shots.

Play: `https://zrbalex-lgtm.github.io/animation/gametest12/`

## GAMETEST 13 — balance and left/right controls (`gametest13/`)

- **Lancers turn faster:** pitch 1.6 → 1.85, yaw 1.0 → 1.15, roll 2.8 → 3.1.
- **Big battle bots:**
  - Lancer bots fire their homing rockets much more readily: a wider aiming cone and 100–450 m range.
  - Marauder bots' rear turret was the reason the Marauders always won, because it hit every Lancer behind them perfectly. Bot gunners now aim a bit less precisely and fire in bursts. Player gunners are unchanged.
  - In 8 test battles with only bots, the Lancers won 5 and the Marauders 3 (before: the Marauders won 3 of 4).
- **Left/right fix:** steering a capital turret after death was reversed (mouse right turned it left); now mouse right turns it right.
- **New settings:** on the main menu, **INVERT LEFT/RIGHT** (key **L**) and **INVERT UP/DOWN** (key **I**). They are saved in the browser and apply to flying, the Marauder rear turret and capital turrets.

Play: `https://zrbalex-lgtm.github.io/animation/gametest13/`

## GAMETEST 14 — maps (`gametest14/`)

- **MAP** row on the main menu (saved in the browser). It applies to practice, fight, big battle and all online modes:
  - **CLASSIC:** the original asteroid field, frigate and wreckage.
  - **EMPTY:** nothing at all, just the sky and the planet in the background.
  - **HUGE FIELD:** the same kind of asteroid field, but about 2000 asteroids across ~2.5 × 0.6 × 2.6 km. The start points, fight spawns, online spawns and the practice ring course are kept clear.
  - **ASTEROID STORM:** 620 asteroids flying in straight lines at 35–90 m/s in all directions, wrapping around the edges of a 1 km storm zone. Every ship gets 3 s of protection after it appears.
  - **RANDOM:** classic, empty or huge field, chosen again for every game. It never picks the storm; the storm is only used when you choose it.
- **Online:**
  - Big battles and parties use the host's (or pilot's) map.
  - Public servers use the map of the player hosting them.
  - The host's clock keeps the storm's asteroids in the same places for everyone.
- Speed: the huge field and the storm use a grid so collision checks and bots only look at nearby asteroids, and far-away asteroids are not drawn.

Play: `https://zrbalex-lgtm.github.io/animation/gametest14/`

## GAMETEST 15 — star fortress (`gametest15/`)

- **STAR FORTRESS (main menu):** pick a side (Lancers / Marauders), then **ATTACK** or **DEFEND**.
- **The battle station:**
  - A giant armoured sphere (~840 m across) on the defenders' side. Its hull can't be damaged, and touching it destroys you.
  - It has one opening: a lit channel leading inside, which faces the battlefield.
  - 80 turrets with 100 hull each. 60 are spread over the side facing the attackers; they fire every 2 s and reach 650 m.
  - 20 more sit in two rings right around the opening. They aim well, fire every 0.8 s, reach 800 m, and each hit drains 4× the deflector energy.
  - In the Lancers' white design it is the **HALCYON**; in the Marauders' dark design, the **MONOLITH**.
- **Defenders:** the station, 2 capital ships, 1 destroyer and 16 fighters. About 40% of the fighters guard the opening.
- **Attackers:** 2 capital ships, 1 destroyer and 20 fighters. About 30% of the bots are "runners" that dive for the opening.
- **Capital duels:** on each flank an attacker capital ship faces a defender ship 600 m away. Their turrets and forward launchers fire at each other when no fighter is close.
- **Win:**
  - The attackers win as soon as one of their ships flies 120 m deep into the opening.
  - The defenders win when the attackers have no capital ships and no fighters left, or after 12 minutes.
- **Respawns:** fighters respawn at their side's capital ships while any survive.
- **HUD:** both sides' capital ships, the station's turrets, fighter counts, the timer and the distance to the opening. A marker (**▼ OPENING**) shows where it is.
- After you die, **T** lets you control turrets of your side, including the station's when you defend.
- In bot-only tests the runners never reached the opening in 4 × 5 minutes.

Play: `https://zrbalex-lgtm.github.io/animation/gametest15/`

## GAMETEST 16 — inside the station, death causes, graphics settings (`gametest16/`)

- **The run inside the station** (star fortress, attacking): when you fly into the opening you are teleported into a separate, tight tunnel.
  - The big battle is frozen and hidden meanwhile, so it doesn't slow the tunnel down. Bot wingmen that reach the opening disappear inside; only your run counts.
  - **Tunnel:** wiggly corridors (40 × 28 m) with pillars and barriers to fly around.
  - **5 forks:** one way leads on, the other ends at a sealed blast door. The maze is the same every time for a given station, so you can learn it. The lights in a wrong branch turn red only once it's too late.
  - **Chasers:** 3 enemy fighters chase you from the start and one more joins at each of the first three forks. They shoot when you are ahead of them and never respawn.
  - **Reactor:** after the 5th fork comes the reactor chamber. Lasers can't hurt the reactor; a rocket destroys it (every ship gets at least 2 rockets for this, Marauders included).
  - **Escape:** you then have **30 s** to fly out through the exit shaft (green lights). Make it and you come out in front of the station and watch it explode.
- **Death causes:** when you die, the screen says exactly how, for example:
  - shot down by the ace MARAUDER bot
  - hit by a homing rocket from RIVAL (LANCER)
  - shot by a turret on the BASTION / the rear turret of an enemy MARAUDER bot
  - crashed into an asteroid / the AEGIS / the station's armour
  - collided with a friendly LANCER bot
  - flew into a sealed blast door — fork 3 was the wrong way
  - caught in the reactor explosion
- **GRAPHICS (main menu):** LOW / MEDIUM / HIGH, saved in the browser.
  - LOW: 60% resolution, no anti-aliasing, no glow, fewer particles and a shorter asteroid draw distance.
  - MEDIUM: 80% resolution and 2× anti-aliasing.
  - HIGH: as before.

Play: `https://zrbalex-lgtm.github.io/animation/gametest16/`

## GAMETEST 17 — missile mode, squadron orders, tunnel respawns (`gametest17/`)

- **Missile mode (right mouse button):** switches between LASERS and MISSILES.
  - With missiles, **left click** fires a rocket.
  - **X** switches between **HOMING** and **STRAIGHT**: a straight rocket has no homing at all.
  - **Tab** or the mouse wheel picks the target: fighters, enemy capital ships, or the reactor in the tunnel. A homing rocket chases exactly that target.
  - The weapon line above the laser heat shows the mode, the target and its distance. **G** still fires a quick rocket at whatever is in front.
- **Red square:** it now only marks your missile target in missile mode. In laser mode there's no red square, only the lead diamond for aiming.
- **Squadron orders (Q, big battles and star fortress):** a panel like the deflector one; the game keeps running.
  - Pick with 1–6, ↑ ↓ or the mouse wheel. Your side's bots follow the order, including ones that respawn later.
  - **BALANCED:** each bot does its normal job.
  - **ATTACK THE CAPITAL SHIPS:** attack runs on the enemy capital ships' hulls.
  - **HUNT THE FIGHTERS:** chase every enemy fighter.
  - **DESTROY THE TURRETS:** go for the closest enemy turrets.
  - **DEFEND OUR CAPITAL:** stay near your capital ship and stop attackers.
  - Star fortress only: **RUSH THE OPENING** (attackers) or **GUARD THE OPENING** (defenders).
  - Online, only the host gives orders. Q no longer rolls (use A / D).
- **Tunnel respawns:**
  - Dying inside the station sends you back to the last checkpoint after 3 s. Checkpoints are after every right turn at a fork, and the exit shaft once the reactor is hit.
  - The chasers are pushed back behind you; destroyed ones stay destroyed.
  - The only ways to lose are time: the battle's 12 minutes run out, or the station explodes with you still inside.
  - The tunnel display shows the time left and your number of deaths.

Play: `https://zrbalex-lgtm.github.io/animation/gametest17/`

## GAMETEST 20 — hangar without the test button (`gametest20/`)
The same game as gametest19 (credits, hangar, upgrades, Interceptor / Bomber / Gunship, looks), but the "+1000 CREDITS (TEST)" button is gone.
Credits are saved separately from gametest19, so everything starts from 0 and has to be earned.
In the star fortress tunnel, 2 fighters (instead of 3) chase you in from the start.

Play: `https://zrbalex-lgtm.github.io/animation/gametest20/`

## GAMETEST 19 — credits and the hangar (`gametest19/`)
Everything from gametest18, plus money:
- **Earning credits:** a kill gives 10, a kill on an ACE bot 25, and an assist 5 (you hit the ship in its last 8 s but someone else finished it). Also: turret 15, capital ship 150, destroyer 300, fortress reactor 1000.
- **Win bonus:** fight 40, big battle 100, star fortress 500. A lost match pays no win bonus.
- **Pop-ups:** new credits show in the bottom right corner during a match, and the end screen shows what you earned.
- **HANGAR on the main menu, three tabs:**
  - **UPGRADES** — 6 upgrades with 3 levels each (200 / 450 / 900 credits): deflector energy, hull armour, laser cooling, rocket rack, boost recharge and manoeuvring. They work on every ship you fly.
  - **SHIPS** — **Interceptor** (1500): fastest and most agile, rapid wing lasers, 2 rockets, but a weak 70 hull. **Bomber** (2500): slow, 150 hull, 4 heavy rockets that do 3× damage to capital ships and turrets. **Gunship** (3000): 130 hull, a nose double cannon and two rear turrets that shoot by themselves at enemies beside or behind you (V takes them over). Bought ships can be picked in Practice, Fight and online free-for-all, and one of them can be set as your big battle / star fortress ship. Online battles always use the standard ship.
  - **LOOKS** — paint, laser colour, engine trail colour, and a name tag colour that other pilots see on the online free-for-all servers.
- **Saving:** credits and everything you bought are saved in this browser (localStorage).
- **Test button:** "+1000 CREDITS (TEST)" in the hangar adds 1000 credits per click.

Play: `https://zrbalex-lgtm.github.io/animation/gametest19/`

## GAMETEST 18 — tunnel entry fix, respawn rules, mode-specific orders (`gametest18/`)

- **Tunnel fix:** the teleport now happens right at the station's opening (25 m in, instead of 120 m down a 170 m channel).
  - The first stretch after the teleport is straight.
  - **No checkpoints:** if you die anywhere in the tunnel, you go back to the big battle and respawn at your capital ship like after any other death (only while your side still has a capital ship or destroyer). From there you can try the opening again.
- **Respawns:** fighters only come back while their side still has a capital ship or a destroyer. The battle station doesn't count, and the rule applies to you as well.
- **Orders (Q) fit the mode:**
  - **Star fortress, attacking:** BALANCED · RUSH THE OPENING · DESTROY THE TURRETS OF THE (station) · ATTACK THE ENEMY CAPITAL SHIPS AND DESTROYER · DESTROY THE TURRETS OF THE CAPITAL SHIPS AND DESTROYER · HUNT THE FIGHTERS · DEFEND OUR CAPITAL SHIPS AND DESTROYER.
  - **Star fortress, defending:** GUARD THE OPENING instead of the station orders.
  - **Big battles:** the names follow what the enemy actually has (capital ship / destroyer). Orders for ships that don't exist are left out; for example, DEFEND has only HUNT and DEFEND.

Play: `https://zrbalex-lgtm.github.io/animation/gametest18/`

---

---

---

---

---

---

---

---

---

---

---

---

---

---

---


**BLOCK CLASH** — a ~40-second blocky action short in the style of fan-made block-game animations
(smooth fights, sky islands, slow-mo, camera shake). Original characters: **Bolt** (blue, cyan visor) vs **Grim** (black armour, red eyes).

Everything is in `index.html`: a tiny hand-written WebGL2 renderer, no libraries, no build step.

## Watch
Open `index.html` in a browser, or enable GitHub Pages (Settings → Pages → Deploy from branch → `main` / root).

- Tap / Space — pause
- R — restart
- `?t=25` — start at second 25 of the story, `?pause` — start paused

## Scenes
1. Title flyover across the sky islands
2. Bolt and Grim size each other up
3. Bolt bridges across the void block by block
4. Grim fires an arrow — slow-mo dodge
5. Sword fight, blade lock, kick, rising slash
6. Grim flies off into the clouds, the bridge collapses… THE END?
