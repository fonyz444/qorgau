# Qorgau

**Qorgau** is an interactive educational web prototype that teaches residents of Almaty, Kazakhstan to recognize online fraud — **phishing messages**, **fake websites**, and **scam calls** — through realistic simulations with instant feedback and local progress tracking.

> All banks, companies, phone numbers, and website addresses shown inside the simulations are fictional educational examples.

## Tech stack

- **React 19** + **Vite 8**
- **React Router 7** (`BrowserRouter`)
- **Tailwind CSS v4** via `@tailwindcss/vite` (configured directly in `src/index.css`; no `tailwind.config.js` or PostCSS config)
- No backend, no external APIs, and no paid libraries — scenarios live in `src/data/scenarios.json` and progress is stored in browser `localStorage`

## Getting started

### Prerequisites

- **Node.js** 20+ and **npm**

### Install and run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (typically `http://localhost:5173`).

### Production build

```bash
npm run build
npm run preview
```

## Screens & routes

| Route | Screen | Description |
|---|---|---|
| `/` | Home | Platform overview, "Start learning" CTA, and cards for the three simulations |
| `/simulations` | Simulations | Cards for Phishing message, Fake website, Scam call (each with status badge and score), plus a disabled "Deepfakes" ("Coming soon") card |
| `/simulations/:id` | Simulation | Plays through 3 scenarios (`phishing`, `fake-website`, or `scam-call`) inside a shared shell, then displays the result screen |
| `/progress` | Progress | Total score (`/ 90`), simulations completed (`N of 3`), per-simulation results, and a "Reset progress" button |

## Project structure

```text
Qorgau/
├─ index.html
├─ vite.config.js                 # React + Tailwind CSS v4 Vite plugins
├─ package.json
├─ public/
│  └─ favicon.svg
└─ src/
   ├─ main.jsx                    # ProgressProvider + BrowserRouter
   ├─ App.jsx                     # Route table inside Layout
   ├─ index.css                   # @import "tailwindcss", @theme tokens, base styles
   ├─ data/
   │  └─ scenarios.json           # 9 Kazakhstan-specific scenarios (3 per simulation)
   ├─ i18n/
   │  ├─ en.js                    # All English UI copy
   │  └─ index.js                 # t(key, vars) translation helper
   ├─ lib/
   │  ├─ simulations.js           # Simulation catalogue and metadata
   │  ├─ scenarios.js             # Scenario filtering and scam-call node helpers
   │  ├─ scoring.js               # Pure scoring functions (10 pts/scenario, 30/sim, 90 total)
   │  └─ storage.js               # Safe try/catch localStorage persistence with validation
   ├─ context/
   │  └─ ProgressContext.jsx      # Global progress state backed by storage.js
   ├─ components/
   │  ├─ Layout.jsx               # Skip link, header, main outlet, footer
   │  ├─ Header.jsx               # Top navigation bar
   │  ├─ Icon.jsx                 # Inline SVG icon set
   │  ├─ SimulationCard.jsx       # Reusable active/disabled simulation card
   │  ├─ ui/
   │  │  ├─ Badge.jsx
   │  │  └─ Button.jsx
   │  └─ simulation/
   │     ├─ ScenarioShell.jsx     # Shared progress bar, feedback banner, Next button, scoring
   │     ├─ ProgressIndicator.jsx
   │     ├─ FeedbackBanner.jsx
   │     ├─ PhishingRenderer.jsx
   │     ├─ FakeWebsiteRenderer.jsx
   │     ├─ ScamCallRenderer.jsx
   │     ├─ ResultScreen.jsx      # Score / 30, mistake review, 3 protection tips
   │     └─ renderers.js          # Maps scenario type -> renderer component
   └─ pages/
      ├─ HomePage.jsx
      ├─ SimulationsPage.jsx
      ├─ SimulationPage.jsx
      ├─ ProgressPage.jsx
      └─ NotFoundPage.jsx
```

## Scoring & persistence

- Each simulation has **3 scenarios** worth **10 points** each (**30 points** max per simulation, **90 points** max overall):
  - **Phishing message:** 10 points for picking the correct action (`isCorrect: true`).
  - **Fake website:** 10 points only if every suspicious element is flagged and there are no false positives.
  - **Scam call:** 10 points only if the conversation ends on a terminal node with `outcome: "safe"`.
- A simulation's result is saved to `localStorage` under the key `qorgau.progress.v1` when all 3 scenarios finish. Leaving midway does not save partial progress.
- Replaying a simulation overwrites its previous saved score.
- Every `localStorage` read, write, and removal in `src/lib/storage.js` is wrapped in `try/catch` and validated on load.

## Scenario data conventions (`src/data/scenarios.json`)

- Scenarios are stored as a flat JSON array with common fields `id`, `type`, `title`, and `tips` (3 short strings).
- **Fake website elements** use two reserved IDs for the simulated browser address bar:
  - `address-https` — rendered as the HTTPS padlock or "Not secure" indicator.
  - `address-url` — rendered as the website address bar.
  - Remaining elements render in array order inside the mock webpage and are styled by their ID prefix: `header-`, `notice-`, `text-`, `field-`, `button-`, or `footer-`.
- **Scam call nodes** are stored as an array; nodes with empty `replies` are terminal and carry `outcome: "safe" | "scammed"`, while non-terminal nodes have 3 replies and no `outcome`.

## Internationalization

All interface copy lives in `src/i18n/en.js` and is accessed via `t(key, vars)` in `src/i18n/index.js`. To add Russian (`ru.js`) or Kazakh (`kk.js`) later, mirror the keys in `en.js` and register the new locale in `src/i18n/index.js`.
