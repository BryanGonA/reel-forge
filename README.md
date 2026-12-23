# ReelForge

Local-first, multi-brand AI Studio for creating **retention-engineered Instagram Reels & TikToks (`1080×1920`)** and **Instagram/Facebook Posts & Carousels (`1080×1350` 4:5 and `1080×1080` 1:1)** powered by **Remotion 4**, **Gemini API**, and optional local **VoiceStudio**.

## What It Does

- **1-Click Setup & Extras Manager (Step 1):** Connect and test your `GEMINI_API_KEY` (stored locally in `.env` with `0600` permissions), bootstrap Remotion's `chrome-for-testing` rendering browser in one click, and optionally install/connect local **VoiceStudio** (macOS Apple Silicon) or **Monid** API.
- **Multi-Source Brand Ingestion (Step 2):** Feed any brand using a **Website URL** (extracts Open Graph + JSON-LD Product title, price, and images), **Local Media Uploads** (videos, photos, background music), **TikTok URLs** (via oEmbed), **Instagram references**, or all of them combined.
- **AI-Guided Brand Discovery Wizard (Step 3):** An adaptive Gemini conversation (`gemini-4-hydrogen`) interviews you about your brand, audience, tone, and guardrails, then saves your Brand DNA and proposes your first Reel & Post ideas.
- **Express Batch Factory & Marketing Psychology:** Built-in behavioral marketing frameworks (Loss Aversion, Contrast Effect, Jobs to Be Done, Social Proof, Curiosity Gap, IKEA Effect) power a strategic advisor and 1-click batch generator producing a Reel + Carousel + Story Arc together.
- **3D Video-Stories Studio (`StoryFilmVideo` · Shot Routing + Lip-Sync + BYOK AI Video):** Inspired by [AI Motion Studio](https://github.com/gmidave/ai-motion-studio)'s Shot Routing architecture and Open Higgsfield's BYOK keyframe workflow, generate multi-shot narrative video stories (`9:16` vertical or `16:9` YouTube MP4) combining 4 engines per shot: an expressive 3D Brand Avatar (blinking, emotions, procedural lip-sync, or animated `.glb`), 3D product reveals (with optional `sculta-3d` props), kinetic motion titles, and optional **BYOK AI Video clips (`gemini-omni-1.2-flash`)** with `360p`/`720p`/`1080p`/`4k` cost estimation, first/last frame transitions, or zero-cost Google Flow `.mp4` uploads.
- **9:16 Interactive Story Arcs:** Design and export 4-frame Instagram/TikTok Story sequences (`hook-poll` → `tension` → `product-drop` → `dm-cta`) with interactive poll mockups and DM reply triggers.
- **Lightweight 3D Studio (`@remotion/three` + optional `sculta-3d`):** Render deterministic 3D product motion videos (bottles with wrapped labels, packaging boxes, floating cards, museum pedestals) directly in the browser without Blender, upload any `.glb` (from Sculta, Spline, Meshy, or Blockbench), or compile Sculta-Pipe scripts via the optional ~0.8 MB [`sculta-3d`](https://github.com/wrong-nebula/sculta) CLI (`npm i -g sculta-3d`).
- **Persistent Brand Avatars 2D & 3D (Character Bible):** Create reusable brand spokespeople or mascots with customizable 3D appearance (skin, hair, outfit, accessories, or animated `.glb` avatars), reference photo uploads, or Nano Banana 3 (`gemini-3.1-flash-image`), and reuse them across Video-Stories 3D, Reels, Stories, and Express Packs.
- **Intelligent AI Art Direction (No Rigid Background Presets):** Instead of limiting you to 4 static backgrounds, the AI Creative Director automatically synthesizes a custom visual identity per brand and per piece—choosing surface mood (`atelier-canvas`, `kinetic-editorial`, `radiant-mesh`, `luxury-dark`, `soft-split`, or `real-video`), WCAG-verified color palette, frame treatment, and dynamic Google Fonts typography (`Fredoka`, `Fraunces`, `Bricolage Grotesque`, `Syne`)—with natural-language **Rediseñar** iteration anytime.
- **API-Powered Content Enhancers (`Mejorar con IA`):** Use your connected Gemini API right inside the Studio to sharpen raw ideas/briefs, rewrite Reel scripts for retention & seamless loops, optimize SEO captions with niche hashtags, and tighten Carousel slide copy—with fast multi-model failover (`gemini-4-hydrogen` → `gemini-4-helium` → `gemini-3.8-flash` → `gemini-3.6-flash`).
- **Expressive Narration + Synced Captions:** Uses **`gemini-3.8-flash-tts`** (`speech_metadata.style` + `<short pause>` / `<gasp>` tags) or local **VoiceStudio**, paired with **`gemini-transcribe-1`** millisecond word timestamps inside the strict `9:16` universal safe zone.
- **Reels → Posts & Carousels in 1 Click:** Convert any Reel into a multi-slide `4:5` or `1:1` Carousel or single Post PNG pack, or generate standalone Posts directly from your brand resources.

---

## Quick Start

### Option 1 — 1-Command Install from GitHub (`curl`)

Once published to GitHub:

```bash
curl -fsSL https://raw.githubusercontent.com/BryanGonA/reel-forge/main/install.sh | bash
```

Override repository or target directory if needed:

```bash
REEL_FORGE_REPO="https://github.com/<your-user>/reel-forge.git" \
REEL_FORGE_DIR="$HOME/reel-forge" \
curl -fsSL https://raw.githubusercontent.com/<your-user>/reel-forge/main/install.sh | bash
```

### Option 2 — Local Clone (`pnpm` / `npm`)

```bash
git clone https://github.com/BryanGonA/reel-forge.git
cd reel-forge
pnpm install
pnpm run bootstrap:browser
./start.sh
```

Or launch directly with npm/pnpm scripts:

```bash
pnpm dev
```

This starts:
- **Studio UI:** `http://127.0.0.1:3000`
- **Local API Server:** `http://127.0.0.1:3001` (bound strictly to loopback `127.0.0.1`)

### Option 3 — Package CLI (`npx` / `pnpm dlx`)

When published to npm or linked globally (`pnpm link --global`):

```bash
reel-forge           # starts dev studio + API
reel-forge bootstrap # installs Remotion chrome-for-testing browser
reel-forge start     # serves built client + API on http://127.0.0.1:3001
```

---

## Configuration (`.env`)

You do not need to edit `.env` manually—the in-app **Paso 1** wizard writes and tests your keys automatically. For manual configuration, copy `.env.example` to `.env`:

| Variable | Required | Description |
|---|---|---|
| `GEMINI_API_KEY` | Recommended | Google AI Studio key for onboarding chat (`gemini-4-hydrogen`), expressive TTS (`gemini-3.8-flash-tts`), and exact captions (`gemini-transcribe-1`). |
| `GEMINI_TEXT_MODEL` | Optional | Defaults to `gemini-4-hydrogen`. |
| `GEMINI_TTS_MODEL` | Optional | Defaults to `gemini-3.8-flash-tts`. |
| `VOICESTUDIO_URL` | Optional | Local VoiceStudio endpoint (default `http://localhost:3900`, restricted to localhost/loopback). |
| `MONID_API_KEY` | Optional | Optional Monid social metrics key. |

---

## Workspace & Security Model

- All user brands, uploads, generated WAV narrations, and exported MP4/PNG files stay strictly on your machine under `workspace/` (gitignored).
- The local server binds exclusively to `127.0.0.1`.
- Web/social ingestion enforces SSRF protection (blocks non-HTTP(S) schemes, credentials, `localhost`, `.local`/`.internal`, RFC1918/CGNAT/link-local/metadata IPs, IPv4-mapped IPv6, and unsafe redirects).
- Static serving restricts `/workspace-files/` to `uploads/`, `audio/`, and `renders/` with strict path-traversal guards and upload extension allowlists.
- `.env` is written with `0600` permissions and raw API keys are never returned to the browser.

---

## Development Scripts

```bash
pnpm run typecheck          # TypeScript check
pnpm run build:client       # Production Vite bundle (dist/client)
pnpm test                   # Run unit, security & API tests (Vitest)
pnpm run bootstrap:browser  # Ensure Remotion chrome-for-testing binary
pnpm run studio             # Open native Remotion Studio preview
```
