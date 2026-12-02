# animation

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
