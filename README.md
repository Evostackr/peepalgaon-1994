# PEEPALGAON: 1994 — The Final Watch

**PEEPALGAON: 1994 — The Final Watch** is a first-person 3D Indian folk survival horror game built in browser-native Three.js (v0.160) with procedural PBR textures and spatial Web Audio. You play as Raghav, stranded overnight in his grandfather's ancestral haveli during a 1994 monsoon new-moon night after a washed-out bridge cuts off escape.

To survive until 6:00 AM, keep your kerosene lantern lit, follow the three rules written on the courtyard wall, collect four Copper Coins and the Book of Mantras across five rooms, and shatter the cursed urn beneath the Peepal Tree.

## Run Locally

Because the game loads ES modules (`src/main.js`, `src/world.js`, `src/audio.js`), serve the repository over HTTP rather than opening `index.html` via `file://`:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000/` in a modern browser. It can also be hosted directly as a static site on GitHub Pages.

## Controls

- **Movement & Stealth:** `WASD` to move, `Mouse` to look, `Shift` to sprint, `C` to crouch.
- **Lantern & Survival:** `E` to interact or read, `F` to toggle lantern high/low, `R` to refill oil, `G` to draw a Sacred Ash ward, `M` to open the floorplan, `H` to recall your objective, `Esc` or `P` to pause.

## Technical Overview

- **Zero External Assets:** 256px procedural canvas textures (`src/world.js`) and real-time synthesized Web Audio with HRTF spatialization (`src/audio.js`).
- **Graphics Presets:** Switchable `High`, `Performance`, and `1994 Retro` modes saved to `localStorage`.
- **More Details:** See [src/README.md](src/README.md) for full architecture notes and Technical FAQ.
