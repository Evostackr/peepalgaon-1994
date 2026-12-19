# PEEPALGAON: 1994 — The Final Watch

3D first-person survival horror (Three.js 0.160 via esm.sh, procedural, no external assets).
English. New-moon night 9 PM → 6 AM, ancestral mansion + Peepal Tree, Brahmarakshas AI.

## Visual layer (v2 upgrade — gameplay untouched)
- Procedural PBR canvas textures (diffuse+bump+roughness, 256px, zero assets): peeling
  lime-plaster walls (damp stains, cracks, moss), wet mossy courtyard stone tiles with
  rain-puddle roughness (spec reflections), weathered teakwood, rusted iron, wet mud
  ground, twisted bark. `dress()` clones tile materials per-wall-length (shares images).
- Lighting: PCFSoftShadowMap, ACESFilmic (exposure 1.35), cold moon DirectionalLight
  with 1024 shadows, warm lantern PointLight + hand-held glow sprite (sway/bob),
  HemisphereLight fill. Clay-lamp/coin/fire/urn additive halo sprites (fake bloom).
- Single-pass post (no addons): chromatic aberration (horror-driven), cheap bright-pass
  bloom, film grain, vignette, warm grade + sRGB encode. CSS grain overlay + red
  horrorEdge overlay + horror-driven screen shake.
- Weather/fog: FogExp2 0.036, 850 LineSegment rain streaks, lightning flashes,
  200 indoor dust motes (opacity follows lantern).
- Architecture: arched door frames over 5 doors, stone pilasters/cornices/gate pillars,
  cobwebs, dried garlands + doorway cloth strips. Menacing Peepal: gnarled surface
  roots, 14 aerial roots, branches, 34-cluster 2-tone canopy, hanging moss, wind sway.
- Enemy (GLB model, user-supplied Pixal3D demon): `src/models/demon.glb` — horned
  ascetic-demon with topknot, skeletal face/fangs, janeu, dhoti, claw hands.
  Optimized offline from the raw 44.6 MB / 993k-tri export: position-weld +
  vertex-color bake from its per-face confetti atlas (no texture ships) +
  meshoptimizer decimation to 155k tris / 65k verts / 3.3 MB, ground at y=0.
  Static one-piece mesh scaled to 2.45 m and rotated to face +Z; ember eye-glow
  sprites seated in the sockets + dull iron trishul gripped in the right hand.
  Life is whole-body (breathe scale, hunch/chase lean, limp sway/bob, head-tilt
  bleed) via `enemy.modelHolder` in updateEnemy; AI/state/colliders untouched.
  The procedural v4 body stays as an instant fallback while the GLB streams in
  (`attachDemonModel` swaps it in and hides the procedural parts).
  Procedural 13-bone rig (`buildDemonBones` + distance-based skin weights,
  `SkinnedMesh`): human limp walk cycle (thigh/shin/ankle + opposed arm swing),
  smooth slerped turning (slow in stare, whip in chase), stare menace half-raise,
  and a trishul attack (windup overhead → chop) triggered in chase within 3.1 m
  on a 2.4 s cooldown; trishul rides the forearm bone. AI/state/colliders untouched.
- Perf: ~408 meshes, 13 point lights (no shadow), 1 shadow map, 1 post pass.
  12fps on WARP software GL here; expected 60fps on real GPUs (incl. integrated).
  pixelRatio capped 1.5.

## Map / systems (unchanged from v1)
- Compound 32×32, gate locks after the diary is read, Peepal door opens at 4 AM.
- Rooms: Courtyard (safe / holy-basil lamp / save), Sitting Room (radio), Prayer Room,
  Storeroom, Kitchen, Cellar (hidden room → Book of Mantras + black page),
  Roof (trunk with the Iron Key), y=3.35.
- Time 21:00→06:00, speed 1.08 game-min per real sec. 4 AM enrage + Peepal door opens.
- Lantern F/R, Sacred Ash ward G, whisper event, courtyard-lamp save, enemy stalk/stare/chase.
- Endings: hold E on the Urn for 5s (4 coins + Book) → Deliverance (good);
  + black page → The Occultist's Truth (secret); 6 AM → The New Watchman (bad);
  HP 0 → death. Lamp-out hides the main courtyard flame (W.diyaOn).
- Note: interior doors are chaukhat-framed teak leaves on side hingeGroups
  (hinge at the jamb edge, leaf offset +w/2, rotation.y 0→±1.5); closed leaves
  sit flush in real wall openings — incl. newly cut Pooja/Bhandar gaps
  (x -4.8..-2.8 / 2.8..4.8, previously sealed by solid wall). Main gate is a
  double-leaf iron-barred gate on two mirrored hinges. Blockers/prompts/audio
  positions unchanged, so main.js door logic needed no edits.

## Test hooks
- window.__game = {S, player, enemy, W, scene, renderer, lantern, fov, lookImp, crouch,
  press, teleport, interact, readRT, probeAt, groundSurface, roomAt, microDoorSlam,
  spawnSilhouette, startRadioGhost}. Used by automated playtests; harmless in production.

## Feel & immersion polish (mechanics untouched)
- First-person: mouse-look inertia (`lookImp`, decays ~6/s) lags the hand lantern on
  fast turns + idle breathing sway; 7 additive moths flutter around the flame when lit.
- Sprint FOV kick 71→78 eased; headbob amplitude eases still/walk/sprint/crouch (no pops).
- Crouch: hold C → eye −0.55m eased, 45% slower. No collider changes (radius same).
- Interaction: prompt pill only when actually looking at the object (angle gate by
  distance); center dot morphs into a ring + ping animation on E.
- Low oil <25%: lantern distance 22→~11, glow shrinks, flicker shudder grows;
  HUD tag pulses red with "OIL EMPTY — press R!".
- Guide glints: star-sprite blink (~3s period) + emissive pulse on all 4 coins;
  kerosene cans shimmer on a different rhythm.
- Windows (2 Sitting Room + 1 Kitchen, decor only) with ragged curtains swaying in W.update;
  shared pane material + 1 courtyard PointLight pulse with lightning (`flashI`).
- VHS intro card on start: "NEW MOON NIGHT — 1994 | PEEPALGAON, INDIA" fade in/out ~4.4s.
  (index.html: #introCard, #ringPulse, minimal prompt CSS, C in hints/ctrlGrid.)

## Audio v4 — cinematic horror redesign (gameplay untouched)
- REMOVED the repetitive "dhan-dhan" enemy thud: `sting(true)` no longer plays
  saw-hits — it is one multi-layered cinematic sting: (A) 90→28Hz sub drop
  (0.8s, soft-clipped) + chest thump, (B) dissonant demonic shriek (minor-2nd +
  tritone saws, formant band, 14Hz-LFO-rasped noise), (C) metallic scrape trio
  decaying 2s in dark verb. `sting(false)` minor scares unchanged.
- NEW `ghostStinger(pos,dur,vol)`: waterphone/bowed-metal screech (4 detuned
  inharmonic highs, FM shimmer, resonant sweep) + reverse-cymbal cold whoosh.
  Fires on stare-apparition spawn, chhat courtyard apparition, and silhouette.
- NEW `shellShock(2.5s)`: post-hit tinnitus — weather LP pinned to 400Hz plus
  faint 4.5–5.5kHz ringing that fades as the filter breathes back to the live
  indoor/outdoor target. Fired in `damageHP`; `die()` no longer replays sting.
- REPLACED ringtone bell with Mandir ki Ghanti: 20ms HP-noise clapper burst +
  FM click at t=0; 8 inharmonic brass partials (f0 235–280Hz; hum 0.5x/9s,
  prime 1.0x/6.5s, tierce 1.183x/4.5s, fifth 1.506x/3.5s, nominal 2.0x/3s
  loudest, shimmer 2.756/3.41/4.07x fast) with ±1.5–3Hz beating pairs on
  prime+nominal; dark stereo convolver (3.2s decaying IR, 1800Hz LP) + HRTF
  outFor so it rings from its real spot (Pooja altar/courtyard/Peepal door).
- Thunder: `W.flash()` fires first, then `audio.flashThunder()` picks its own
  natural 300–1800ms distance delay. Layered brown/pink noise body (LP sweep
  down to 55Hz), 35–80Hz dual-sine sub rumble, sharp crack on close strikes,
  4–7s echoing decay. All thunder/rain/wind route through `weatherLP`.
- Rain: heavy two-layer pink-noise bed + scheduled droplet crackles + low valley
  rumble. Indoor/outdoor muffling: per-frame `roomAt` flag drives
  `audio.tick(dt,{indoor,danger})` → weatherLP ramps 17000Hz (Aangan/outside,
  roof) <-> 480Hz (Haveli rooms) with a smooth tau; thunder/wind muffle too.
- Wind: brown-noise moan + wandering 600–1200Hz corridor whistle; gusts swell
  and fade via tick(). Low-frequency HRTF stingers (~every 35–75s, skipped at
  high danger): dark-corner ghungroo, slow creak, `distantThud`, ear-to-ear
  `whisperBehind`. `deadSilence(1s)` ducks only the ambience bus right before
  chases/whisper/peepal/lamp-out scares — stingers stay loud over the drop.
- Unlock: ctx resume attempted on init + first pointer/key/visibility change;
  `audio.unlock()` exposed. Master Volume slider path unchanged (master gain).

## Audio v2 — 3D spatial + proximity (gameplay untouched)
- HRTF PannerNode per one-shot via `audio.bus(x,y,z)`: whispers/name-call,
  anklet bells, radio hymn/static, pots, coin, door creak/slam. Old non-spatial
  calls keep working (no `pos` = v1 behavior).
- `audio.updateListener()` called every frame from camera; proximity system
  `updateProximity(dist)` fades a sub-bass drone (36/38Hz) as the Brahmarakshas
  nears + auto heartbeat (yields to chase/whisper which own the heartbeat).
- Footsteps are surface-aware: wet stone (courtyard/roof), creaky wood (indoors:
  hollow knock + creak), soft mud (outside/Peepal). Sprint raises gain.
- Settings: Master Volume persisted (`peepalgaon1994_settings_v1`), applied on boot/start.

## Micro-scares (non-lethal, HP never drops — max sanity -5/-4/-3)
- Distant door slam (far closed door flinches open then slams, spatial creak+slam).
- Doorway silhouette (black figure + red eyes, ~2.2s; vanishes when the lantern's
  high beam shines on it, else times out; whisper at its position).
- Haunted radio (within ~9m of the Sitting Room radio when radioHeard=false: static then
  possessed hymn + flickering radio light; interacting with the radio stops it).
- Triggered every ~45-95s after 10 PM by location/sanity; never during note/pause/ending.
- Doors: side-hinge swing (rotation.y 0→±1.5 on jamb-edge hingeGroups) + synced `doorCreak`
  on open/close (stick-slip groan + end-knock), hidden door uses longer creak.

## Pause & settings (Esc/P, pointer-lock exit auto-pauses)
- #pauseMenu: Master Volume slider, Mouse Sensitivity slider (0.2-3×, pointer +
  drag + touch look), Graphics toggle High/Performance/1994-PS1-Retro, Resume/Restart.
- High: pixelRatio≤1.5, shadows on, post on. Performance: pixelRatio 1, 512 shadows,
  no dust. PS1 Retro: pixelRatio 0.55 + pixelated canvas, shadows off, post off,
  no rain/dust. Applied live; persisted; `__paintQ` highlights active button.
- Pause freezes sim (loop early-returns, still renders), suspends AudioContext,
  exits pointer lock; resume re-locks (guarded `.catch` for iframe test env).

## Localization (international English pass — text only, no logic changes)
- Every user-facing string is natural, atmospheric English: HUD, objectives, prompts
  ("[E] Open Door", "[E] Read Diary", "[E] Refill Lantern"), subtitles, toasts, pause menu.
- Folklore names kept as proper nouns (Peepalgaon, Brahmarakshas, Peepal Tree) with
  self-explaining English item terms: Kerosene Lantern, Sacred Ash, Clay Lamp,
  Copper Coin, Iron Key, Book of Mantras, Ancestral Mansion, Urn, Watchman.
- The 3 Rules, both diary pages, and all four endings rewritten as literary horror English.
- No Devanagari anywhere in UI strings; `roomAt`/door/coin ids stay as-is (internal only).

## Showcase landing (separate view, game untouched)
- Hash-routed landing at `#showcase` (share link: `https://perchance.org/<name>#showcase`).
  `src/showcase.js` toggles `body.showcase-mode` (hides #app, shows #showcase, enables
  page scroll); game boots normally behind it. No square brackets in landing copy
  (perchance templating). Game hotkeys suppressed while landing is up (capture phase).
- Sections (Outlast-style): sticky top bar (logo, STORY / CHAPTERS / CHARACTERS /
  MEDIAS jumps, PLAY NOW), dark hero (acclaim kicker, giant PEEPALGAON title,
  genre line, SEE THE EVIDENCE + PLAY NOW, platform chips, night-vision green
  enemy render), torn-edge dividers, white STORY (lead + 3 Rules + LEARN MORE),
  torn wide Peepal band, black CHAPTERS (6 location shots, lightbox), white
  CHARACTERS (THE HEIR / THE BRAHMARAKSHAS / THE VOICES tabs + prev/next),
  THREE DAWNS fates strip, MEDIAS (featured 0:32 NIGHT WATCH tour video
  `src/videos/demo-tour.webm` with poster + ALL / OUTSIDE / INSIDE filter + lightbox),
  FIELD MANUAL, black footer (PLAY NOW, back link, credits, 18+ badge).
  The tour video HAS sound: game-accurate procedural soundtrack (rain/wind beds,
  diya + pooja bells, diary thunder, whispers, stare stinger, chase sting +
  shell-shock, peepal finale) rendered offline with the real `HorrorAudio` class
  and muxed as an Opus track (32.4s, peaks verified on every beat).
- PLAY CTAs (scPlayBtn0/Btn/Btn2/Btn3) clear the hash and auto-start the run
  (or resume if paused); entering #showcase mid-game auto-pauses. Title screen
  has a GAME SHOWCASE button. Section jumps use buttons + scrollIntoView
  (never hash links — those would break routing).
- CSS quirk: `src/showcase.css` background urls resolve relative to the css file
  (e.g. `url(images/...)` — not `src/images/...`); the hero + character portraits
  are `<img src="src/images/shot-face.jpg">` (page-relative, real in-game face
  close-up captured live) with a night-vision green filter.
- Platform CSS has `button:not([disabled]){color:inherit}` (specificity 0,1,1) which
  beats plain class color rules — all showcase button color rules MUST be written
  as `button.sc-*` (buy, tbtn, link, tab, more, back, char arrows).
