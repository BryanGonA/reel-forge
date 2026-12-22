# ReelForge

Local-first, multi-brand AI Studio for creating **retention-engineered Instagram Reels & TikToks (`1080×1920`)** and **Instagram/Facebook Posts & Carousels (`1080×1350` 4:5 and `1080×1080` 1:1)** powered by **Remotion 4**, **Gemini API**, and optional local **VoiceStudio**.

## What It Does

- **1-Click Setup & Extras Manager (Step 1):** Connect and test your `GEMINI_API_KEY` (stored locally in `.env` with `0600` permissions), bootstrap Remotion's `chrome-for-testing` rendering browser in one click, and optionally install/connect local **VoiceStudio** (macOS Apple Silicon) or **Monid** API.
- **Multi-Source Brand Ingestion (Step 2):** Feed any brand using a **Website URL** (extracts Open Graph + JSON-LD Product title, price, and images), **Local Media Uploads** (videos, photos, background music), **TikTok URLs** (via oEmbed), **Instagram references**, or all of them combined.
- **AI-Guided Brand Discovery Wizard (Step 3):** An adaptive Gemini conversation (`gemini-4-hydrogen`) interviews you about your brand, audience, tone, and guardrails, then saves your Brand DNA and proposes your first Reel & Post ideas.
- **4 Clean Dynamic Background Themes:**
  - `studio-paper` — Editorial warm paper canvas with subtle micro-grid and crisp studio shadows
  - `color-blocks` — Kinetic editorial color-blocking synced to every beat
  - `sunlit-mesh` — Bright warm gradient mesh with clean high-contrast typography
  - `real-video` — Full-bleed user-uploaded B-roll video with clean readable scrim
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
