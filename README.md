# AakiBookie · আঁকিবুকি

**Hear it. Feel it. Follow it. Create it.**
শুনি, ছুঁই, আঁকি।

AakiBookie is an inclusive drawing teacher for children, including children with disabilities. A child can learn to draw by **touch, sound, vibration, voice and sight**, and chooses the feedback that works for them. No single sense is required.

**Aaki**, the friendly guide, speaks short, scripted instructions, buzzes the phone as the child's finger gets closer to or further from the line, and celebrates each finished shape. Teachers can run classes, assign homework and watch a time-lapse of each child's drawing.

> **Aethermind 2026 · Category 2.6 Education (Edtech) · SDG Target 4.5**
> Team **Britto**: Raida Salsabil Sarwar and Fardin Tajwar Chowdhury, East Delta University.

| | |
|---|---|
| **Live app** | https://aakibookie.vercel.app/ |
| **Pitch deck (PDF)** | https://drive.google.com/file/d/1CG_MNd3DVhXK3IhdX3zVGGVs4Q_zefLZ/view |
| **Video pitch** | https://www.youtube.com/watch?v=56aP_mTgDw8 |

---

## Why we built it

- About 6.5 lakh people in Bangladesh live with a visual disability (National Survey on Persons with Disabilities 2021, BBS: 2.8% of people have a disability, and visual impairment is 14.11% of them).
- UNICEF reports that more than half of children with disabilities in Bangladesh are not in any formal education.
- The Department of Social Services runs 5 special schools for blind children and 64 integrated schools, mostly in towns.
- Drawing activities usually depend on vision, speech, fine motor control or a classroom helper. AakiBookie offers visual, spoken, touch and vibration routes so children can choose how to take part.

## Features

**For children**
- **Guided levels.** Follow dots and lines with a finger. The app reads the finger's distance from the path and answers with graded vibration, tones and short spoken hints ("Move slightly left", "One more point"). Six levels today: horizontal, vertical and diagonal lines, a triangle, a square and a circle. Levels unlock in order.
- **Voice commands.** Push-to-talk ("again", "next level", "how many points left", "stronger vibration", "stop"), in English with a few Bangla keywords.
- **Freestyle drawing.** 20 named colours that are spoken aloud, six tools (pencil, brush, marker, crayon, spray, eraser), a bucket fill, up to six layers, undo/redo, save and a gallery.
- **Time-lapse replay.** Every guided drawing and freestyle drawing can be replayed stroke by stroke and downloaded.
- **Accessibility settings per child:** voice on/off, speech speed, vibration strength (off/low/medium/high), feedback type (sound, vibration or both), language.

**For parents**
- Account, child profiles (nickname and avatar only, no real names needed), terms and microphone consent, settings, drawing history, and a "delete all of my child's data" button, all behind a simple maths gate.

**For teachers**
- Create classes with a 6-character join code, view a roster with progress, watch students' drawings, and assign homework (a level plus an optional due date). Each teacher account has a **50-student seat limit** that is enforced in the database.

**Works offline.** It is an installable PWA. Results made offline are queued on the device and synced when the connection returns. With no backend configured at all, it runs in **demo mode**, saving everything on the device.

## Tech stack

| Layer | Technology |
|---|---|
| Front end | Vanilla HTML, CSS and JavaScript (ES modules). **No framework and no build step.** |
| Drawing | Canvas 2D and Pointer Events |
| Feedback | Web Audio (tones), Vibration API, Web Speech API (`speechSynthesis` for speech out, `SpeechRecognition` for voice commands) |
| Offline | Service Worker (cache-first), IndexedDB queue, `localStorage` cache |
| Backend | [Supabase](https://supabase.com): Postgres with Row Level Security, Auth (email/password and anonymous), SQL functions, one Edge Function |
| Hosting | Vercel (`vercel.json` redirects `/` to `/app/`); static, so GitHub Pages or Netlify also work |
| Tests | Plain Node `assert` scripts, no test framework |

Third-party runtime dependency: `@supabase/supabase-js` is loaded from the jsDelivr CDN. Fonts and icons are local.

## Getting started

### Prerequisites
- A modern browser. **Chrome on Android** gives the full experience, including vibration. iPhones do not support the Vibration API.
- Node 18 or newer, only if you want to run the dev server or the tests.

### Run it in demo mode (no backend)

```bash
git clone https://github.com/raidasalsabil/AakiBookie.git
cd AakiBookie/app
npm start            # serves on http://localhost:5173
```

You can also open the `app/` folder in VS Code and use the **Live Server** extension. Serve it over HTTP rather than opening `index.html` as a file, because ES modules and the service worker need it.

### Connect your own Supabase project

> ⚠️ `app/js/config.js` currently points at **the team's own Supabase project**. If you fork or clone the repo, replace those values with your own, or your test data will land in our database.

1. Create a project at [supabase.com](https://supabase.com).
2. **Authentication → Providers:**
   - Under Email, turn **Confirm email** off while testing.
   - Enable **Anonymous sign-ins**, which is needed for the "child with a class code" path.
3. In the **SQL Editor**, run these files **in this order**:
   1. `app/supabase/schema.sql`: children, progress, drawings, consents, RLS and `record_level_result()`
   2. `app/supabase/classes.sql`: teachers, classes, members, assignments and `join_class()`
   3. `app/supabase/freestyle.sql`: freestyle artworks (depends on helpers in `classes.sql`)
4. Copy **Project URL** and the **anon public** key from *Project Settings → API* into `app/js/config.js`. The anon key is designed to be public because RLS protects the data. **Never** put the `service_role` key in this file.
5. Reload. The yellow "Demo mode" banner disappears.

### Optional: server-side speech-to-text

The app's voice commands use the browser's built-in speech recognition. The repo also contains a Supabase Edge Function (`app/supabase/functions/transcribe`) that sends short clips to Google Speech-to-Text with per-user rate limits. It is **not wired into the UI yet**. To deploy it, create a Google Cloud API key restricted to Speech-to-Text, deploy the function as `transcribe`, and add the secret `GOOGLE_STT_API_KEY`.

### Tests

```bash
cd app
npm test                       # guidance engine + intent matcher
node test/paint.test.js        # bucket fill + timeline
node test/timelapse.test.js    # time-lapse timing
```

### Deploy

Deploy the repository as a static site. On Vercel, `vercel.json` sends visitors from `/` to `/app/`. HTTPS is required for the microphone and for installing the PWA. **After changing any cached file, bump `VERSION` in `app/sw.js`** so users get the update.

## Project structure

```
AakiBookie/
├── app/                       # The Round 2 application (PWA + Supabase)
│   ├── index.html             # App shell
│   ├── manifest.webmanifest   # PWA manifest
│   ├── sw.js                  # Service worker (offline cache)
│   ├── data/levels.json       # Lesson definitions (dot coordinates 0..1)
│   ├── audio/manifest.json    # Optional pre-recorded voice clips (currently empty)
│   ├── js/                    # ES modules (see docs/ARCHITECTURE.md)
│   ├── css/styles.css
│   ├── supabase/              # SQL schema files + Edge Function
│   └── test/                  # Node test scripts
├── docs/
│   ├── ARCHITECTURE.md        # Round 1 system architecture
│   └── ROUND1_COMPLIANCE.md   # Round 1 rulebook checklist
├── index.html, assets/        # Original Round 1 static mockup (kept for reference)
├── ARCHITECTURE.md            # How the system is put together
├── vercel.json                # Redirects / to /app/
└── LICENSE                    # MIT
```

## Adding content

- **New level:** add an entry to `app/data/levels.json` with an `id`, `title`, `intro`, `start_hint`, `explain`, `done` text, `points` (an array of `[x, y]` between 0 and 1) or a `circle` definition, plus `tolerance` and `closed`. Then bump `VERSION` in `sw.js`.
- **New spoken line:** add it to `app/js/script.js` (guided levels) or `app/js/freestyleLines.js` (freestyle). To use a recorded clip instead of the browser voice, add the file under `app/audio/` and map its key in `audio/manifest.json`.
- **New voice command:** add an entry to `INTENTS` in `app/js/voice.js` and handle it in `handle()` in `levelScreen.js`.

## Project status and known limitations

- Guided levels: **6 shipped** (the product plan is 15, plus paid age-based courses).
- Aaki's speech is scripted and **English only**. Bangla speech output needs recorded clips, because browsers often have no Bangla voice. Voice-command matching is keyword-based, not an AI model.
- Vibration works on Android Chrome only.
- The terms text is a **draft** and needs review and translation into Bangla before real families use the app.
- The paid courses are not built yet.

## AI and outside tools

- **Claude (Anthropic)** helped draft code and documentation. The team reviewed, tested and edited it.
- **Google Fonts** (Baloo Da 2, Hind Siliguri) in the Round 1 mockup, under the SIL Open Font License.
- **Supabase** (backend) and **jsDelivr** (CDN for `supabase-js`).
- Browser APIs: Canvas 2D, Web Audio, Vibration, Pointer Events and Web Speech.

## SDG alignment

**Target 4.5:** eliminate disparities in education and ensure equal access for persons with disabilities. We plan to measure learners onboarded, lessons completed per learner, change in tracing accuracy over time, and partner schools or NGOs using the app.

## Contributing

1. Fork the repo and create a branch.
2. Keep the code dependency-free and build-free; this is deliberate so that anyone can run it by serving a folder.
3. Run the tests before opening a pull request.
4. Treat accessibility as a requirement: every control needs a text label, and every spoken or buzzed cue should have a visible or text equivalent.

## Licence

MIT © 2026 Britto. See [`LICENSE`](LICENSE).
