# ROOM RACER AI — LOCKED MASTER SPEC
Tagline: "Your Reality. Your Racetrack."

## Core Loop
Photo(s) (1-3 angles, indoor OR outdoor) -> Vision JSON -> Zod + 2D BFS Spatial Validator -> Color-Matched 3D Digital Twin -> WASD / Gesture / Air-Steer RC Car Racing -> 2-Player Room Battle & AI Challenges.

## Locked Stack
- Frontend: React + TypeScript + Vite + Tailwind CSS v4
- 3D: Three.js + @react-three/fiber + @react-three/drei
- State/Validation: Zustand + Zod + Lucide React
- Backend Proxy: Single-file Express (`server/index.ts`) using `@google/genai` (`gemini-helium`) + optional `@anthropic-ai/sdk` (`claude-sonnet-5-5`)
- Add-ons: `@mediapipe/tasks-vision` (GestureDrive/Air Steering) + `socket.io` (2-player multiplayer)
- Cache: `localStorage` keyed by image-set hash + preloaded tracks in `public/samples/`

## Non-Negotiable Rules
1. NO Rapier/Cannon physics. Use custom 2D/2.5D Ackermann + Circle-vs-OBB wall-sliding (`vehiclePhysics.ts`).
2. NO `react-router-dom`. Single persistent `<Canvas>` controlled by Zustand `phase`: `UPLOAD | SCANNING | BUILDER | RACING | RESULTS`.
3. NO unvalidated AI JSON. Every scene/challenge passes Zod `.catch()` defaults + `spatialValidator.ts` (0.25m occupancy grid + 0.38m clearance + BFS reachability).
4. NO heavy post-processing bloom. Use emissive materials + subtle lights for 60 FPS on laptops.
5. Client-side compression (max 1024px JPEG q=0.8) before sending images to backend.
6. Indoor + outdoor native: `indoor_room` renders stylized half-cutaway walls; `outdoor_area` renders low racing perimeter guardrails + open twilight sky.

## Locked Visual Theme
- Background `#0B0D11`, Carbon panels `#141820`, Cyan `#00F0FF`, Lime `#A3FF12`, Amber `#FF9F1C`.
- Always show the original photo thumbnail as a Picture-in-Picture "SOURCE REALITY" card in Builder & Racing HUDs.
