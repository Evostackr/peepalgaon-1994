# PEEPALGAON: 1994 — The Final Watch

**PEEPALGAON: 1994 — The Final Watch** is a first-person 3D Indian folk survival horror game built in browser-native Three.js (v0.160) with procedural PBR textures and spatial Web Audio. You play as Raghav, stranded overnight in his grandfather's ancestral haveli during a 1994 monsoon new-moon night after a washed-out bridge cuts off escape.

To survive until 6:00 AM, you must keep your kerosene lantern lit, follow the three rules written on the courtyard wall, collect four Copper Coins and the Book of Mantras across five rooms, and shatter the cursed urn beneath the Peepal Tree—all while evading a Brahmarakshas that hunts by sound, darkness, and gaze.

## Core Architecture & Technical Specifications

- **Rendering Engine:** Three.js 0.160 via ES modules, `PCFSoftShadowMap`, ACES Filmic tone mapping (exposure 1.35), and a single-pass custom post-processing shader (chromatic aberration, bloom, film grain, vignette, sRGB encoding).
- **Procedural Assets:** Zero external 3D models or audio files; 256px procedural canvas textures generate diffuse, bump, and roughness maps for lime-plaster walls, wet courtyard stone, weathered teakwood, rusted iron, and Peepal bark.
- **Spatial Audio System:** Custom Web Audio synthesizer (`src/audio.js`) using HRTF `PannerNode` 3D positioning, indoor/outdoor low-pass weather muffling (`17000Hz` outside vs. `480Hz` indoors), surface-aware footsteps (wet stone, creaky wood, mud), and post-hit shell-shock tinnitus.
- **Graphics Profiles:** Live-switchable presets saved to `localStorage` (`High` with 1.5x pixel ratio and post-processing; `Performance` with 512px shadows; `1994 Retro` at 0.55x pixelated resolution).
- **Map & Progression:** 32×32 compound featuring the Courtyard (safe zone and save lamp), Sitting Room, Prayer Room, Storeroom, Kitchen, Cellar (with a locked hidden room), Roof, and Peepal Tree enclosure.
- **Time & Pacing:** In-game clock runs from 9:00 PM to 6:00 AM at `1.08` game-minutes per real second; the Peepal Tree door unlocks and the entity enrages at 4:00 AM.
- **Endings:** Four outcomes based on player actions — *Deliverance* (4 coins + Book of Mantras at the urn), *The Occultist's Truth* (deliverance after reading the hidden Black Page), *The New Watchman* (surviving to 6:00 AM without breaking the urn), and *Death* (health reaching zero).

## Visual & UI Design System

- **Palette:** Warm dark neutral surfaces (`#12110f` to `#262421`) with 8% opacity hairlines and a single kerosene-amber accent (`#d99b38`).
- **Typography:** Georgia serif for display titles, diary pages, and endings; system sans-serif for HUD controls; `tabular-nums` monospace for the watch clock, oil/sanity/health meters, and inventory counters.
- **Iconography:** Inline 16px–18px vector icons (`stroke-width: 1.5`) replacing emojis across the HUD, modals, and mobile controls.

## Controls & Survival Mechanics

- **Movement & Stealth:** `WASD` to move, `Mouse` to look, `Shift` to sprint (increases breathing and noise), `C` to crouch (lowers eye height by 0.55m and slows movement by 45%).
- **Lantern & Resources:** `F` toggles lantern flame between high and low, `R` refills oil from collected cans, `G` draws a 22-second Sacred Ash ward, `E` interacts or reads, `M` opens the hand-drawn floorplan, `H` recalls the current objective, and `Esc` or `P` pauses.
- **Test Hooks:** Exposes `window.__game` (`S`, `player`, `enemy`, `W`, `scene`, `renderer`, `teleport`, `interact`, `roomAt`, `microDoorSlam`, `spawnSilhouette`, `startRadioGhost`) for automated playtesting.

## Technical FAQ

### How does PEEPALGAON: 1994 run without external texture or audio downloads?
All surface materials, weather effects, and soundscapes are generated procedurally in the browser at startup. `src/world.js` paints 256px HTML5 canvas textures for plaster, stone, wood, and bark, while `src/audio.js` synthesizes rain, thunder, temple bells, footsteps, and horror stingers in real time using the Web Audio API.

### What happens if you look back when the Brahmarakshas whispers your name?
When a whisper event triggers from behind, a warning appears on screen. Turning your camera toward the voice fails the check, triggering a close-range apparition, a 25-point sanity drop, and potential health damage. Holding your gaze forward until the timer expires restores 12 sanity.

### How do you unlock the secret ending in PEEPALGAON: 1994?
Collect the Iron Key from the trunk on the Roof, unlock the hidden door inside the Cellar, and read the Black Page alongside the Book of Mantras before shattering the urn beneath the Peepal Tree after 4:00 AM.
