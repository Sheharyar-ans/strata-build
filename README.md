# Strata Build

Interactive 3D architectural construction showcase for residential developers and private landholders — following a hillside lot from raw surveyed rock through structural steel, travertine cladding, and handover.

**Live Site:** [https://sheharyar-ans.github.io/strata-build/](https://sheharyar-ans.github.io/strata-build/)

## Features

- **Scroll-Driven 6-Stage Construction Sequence:** Sticky full-viewport hero scrubbing smoothly through six pixel-aligned hillside photographs (`Raw land` → `Foundation` → `Structure` → `Enclosure` → `Interiors` → `Handover`).
- **Raw vs. Finished Comparison Slider:** Draggable split view comparing the ungraded limestone ridge against the completed house.
- **Interactive 3D Twin (Three.js):** 360° drag-orbit architectural model with stage-by-stage structural build choreography, custom GLSL pool water, and `Golden hour` / `Dusk` lighting toggle.
- **Built Work & Project Dossiers:** Asymmetric residential study showcase (`Hillside House`, `Casa Solis`, `Veranda Ridge`) with slide-over technical specifications.
- **Exterior Material Schedule & Site Inquiry:** Grounded specification table (`Board-formed concrete`, `Roman travertine`, `Western red cedar`, `Low-iron glazing`) and a configurable `data-endpoint` inquiry form.

## Tech Stack

- **Vite** + **TypeScript**
- **Three.js** (`OrbitControls`, `RoomEnvironment`, `EffectComposer`, `UnrealBloomPass`, custom GLSL sky/water/survey shaders)
- **GitHub Actions** → **GitHub Pages**

## Local Development

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

## Optional Video Generation

If you want to generate a standalone 1080p timelapse MP4 using Google Gemini (`gemini-omni-1.2-flash`), set `GEMINI_API_KEY` and run:

```bash
pip install -U google-genai
python scripts/generate-gemini-video.py
```
