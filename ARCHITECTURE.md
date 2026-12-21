# AakiBookie Architecture

This document describes the system **as it is built today** (the `app/` folder). It replaces the earlier build-phase plan, which proposed a Flutter app with on-device AI models. The project went a different way: an installable web app (PWA) on Supabase. See [Differences from the original plan](#differences-from-the-original-plan).

## 1. Design principles

1. **Multi-sensory by default.** Every cue exists as sound, vibration and text, and the child picks which to use. Nothing important is conveyed by only one sense.
2. **Scripted, predictable teacher.** Aaki only says lines from a fixed script. There is no free-form generated text, so every sentence can be reviewed, translated or recorded by a voice actor.
3. **Works with no backend and no network.** Demo mode and an offline queue mean a lesson never fails because of connectivity.
4. **No framework, no build step.** Plain ES modules, so anyone can run it by serving a folder.
5. **Security lives in the database.** Access rules are Postgres Row Level Security (RLS) policies, not client code. The browser only holds the public anon key.
6. **Pure logic is separated from the DOM** (`engine.js`, `paint.js`, `timeline.js`) so it can be unit-tested in Node.

## 2. System context

```mermaid
flowchart LR
    subgraph Device["Child / parent / teacher device (browser, installable PWA)"]
        UI["Screens and UI<br/>(ES modules)"]
        SW["Service Worker<br/>(offline cache)"]
        LS[("localStorage<br/>progress cache,<br/>demo data")]
        IDB[("IndexedDB<br/>offline queue")]
        WEB["Browser APIs<br/>Canvas, Web Audio, Vibration,<br/>Web Speech, Pointer Events"]
    end
    subgraph Supabase["Supabase"]
        AUTH["Auth<br/>email + anonymous"]
        PG[("Postgres<br/>+ RLS + SQL functions")]
        EF["Edge Function<br/>transcribe (not wired to UI)"]
    end
    CDN["jsDelivr CDN<br/>supabase-js"]
    GOOG["Google Speech-to-Text"]

    UI --> WEB
    UI <--> SW
    UI <--> LS
    UI <--> IDB
    UI -- "supabase-js (HTTPS)" --> AUTH
    UI -- "supabase-js (HTTPS)" --> PG
    UI -.-> EF
    EF --> GOOG
    CDN -. "loaded at runtime" .-> UI
```

There is **no custom application server**. The browser talks directly to Supabase, and the database enforces who can see what.

## 3. Front-end architecture

The app is a single page (`app/index.html`) with one `<main id="app">`. Each screen is a function that builds DOM with the tiny `h()` helper and swaps it in with `mount()`. There is no router; screens call each other directly.

### 3.1 Module map (`app/js/`)

| Layer | Module | Responsibility |
|---|---|---|
| **Boot** | `main.js` | Registers the service worker, shows the demo-mode banner, loads levels and the audio manifest, then waits for "Tap to begin" (needed to unlock browser audio) |
| **Flow / screens** | `screens.js` | Greeting, who-is-here, terms and mic consent, sign in, child profile, settings, level select, parent gate and parent corner, child class-code join |
| | `levelScreen.js` | The guided drawing screen: canvas, pointer tracking, feedback, voice, saving, finish screen |
| | `freestyle.js` | Freestyle drawing screen, colour/tool/layer UI, undo/redo, gallery |
| | `teacher.js` | Teacher sign-in, setup, dashboard, class page (roster, homework, seats) |
| | `replay.js`, `artReplay.js` | Time-lapse players for guided drawings and freestyle art |
| **Pure logic** | `engine.js` | `PathGuide`: distance-to-path, feedback bands, target tracking, accuracy |
| | `drawingEngine.js` | Layered canvas engine: brushes, bucket fill, layers, op replay |
| | `paint.js` | Flood fill, mask dilation, seeded RNG (no DOM) |
| | `timeline.js` | Compresses strokes into a replay timeline (no DOM) |
| **Content** | `lessons.js` + `data/levels.json` | Level definitions |
| | `script.js`, `freestyleLines.js` | Every sentence Aaki can say |
| **Feedback** | `audio.js` | Speech (recorded clip first, browser voice as fallback), tones, vibration patterns, per-child settings |
| | `voice.js` | Speech recognition, keyword intent matcher `classify()` |
| **Data access** | `api.js` | Facade over Supabase or demo mode, local progress cache, result sync |
| | `classApi.js`, `drawingApi.js`, `artApi.js` | Classes/teachers, guided-drawing history, freestyle artworks |
| | `offlineQueue.js` | IndexedDB queue with retry |
| **Shared** | `ui.js`, `state.js`, `config.js` | DOM helpers and loaders, in-memory app state, Supabase URL/anon key/terms version |

### 3.2 Screen flow

```mermaid
flowchart TD
    A[Tap to begin] --> B{Signed in<br/>with children?}
    B -- yes --> L
    B -- no --> C[Aaki greets]
    C --> D{Who is here?}
    D -- Parent --> T[Terms + mic consent]
    T --> AU[Sign in / create account]
    AU --> P[Child profile + settings]
    P --> L[Level select]
    D -- Teacher --> TD[Teacher auth, setup, dashboard]
    TD --> CL[Class page:<br/>roster, homework, seats, watch drawings]
    D -- "Child with class code" --> JC[Code + nickname<br/>anonymous sign-in]
    JC --> L
    L --> LV[Guided level]
    L --> FS[Freestyle]
    L --> PG[Parent gate: maths check]
    PG --> PM[Parent corner:<br/>settings, drawings, join class,<br/>switch child, delete data, sign out]
    LV --> RP[Time-lapse replay]
    FS --> GAL[Gallery / replay]
```

### 3.3 State

`state.js` is a single plain object: current user, children, current child, levels, a progress map, and mic/consent flags. There are no reactive bindings; each screen reads `state` when it mounts and re-mounts to refresh. Persistent state lives in Supabase (or `localStorage` in demo mode).

## 4. The guidance engine

Guided drawing is plain geometry, not machine learning. This is what makes it fast, offline-capable and predictable.

- Each level is a list of target points in normalised coordinates (0..1), so it scales to any screen. Circles can be defined by centre and radius and are expanded into 12 points.
- `PathGuide` holds the index of the next target dot.
  - **Search mode** (target 0): the child is looking for the first dot. The state is `near` if within 3× tolerance, else `far`.
  - **Follow mode:** the distance from the finger to the segment between the previous and next dots is mapped to a band: `on` (≤ tolerance), `soft` (≤ 2×), `medium` (≤ 4×), `strong` (beyond).
  - A dot is **reached** when the finger comes within 1.2× tolerance. Accuracy is the share of samples within 1.5× tolerance.
- `levelScreen.js` turns each result into feedback, with throttling so cues do not pile up:
  - vibration pattern per band (`PATTERNS` in `audio.js`), scaled by the child's vibration setting (0, 0.6, 1, 1.6)
  - a tone (low "square" tone when far off, a higher one on reaching a dot)
  - a spoken direction hint ("Move slightly left") when off-path, at most once every 3.5 s
  - success jingle and a vibration pattern on completion

## 5. Voice pipeline

```
Mic button ─► SpeechRecognition (Chrome/Edge, free, 6 s max)
           ─► text ─► classify() keyword match ─► intent id
           ─► handle() in levelScreen ─► action + scripted reply ─► speak()
```

- `classify()` lowercases the text and checks each intent's keyword list in order. First match wins; no match means "I didn't catch that". The comment in `voice.js` marks this function as the single place to swap in an LLM later.
- Supported intents: previous/next level, restart, home, stop, "I don't understand" (repeats the level's explanation), repeat, "what am I drawing", "how many points left", vibration stronger/softer, sound off.
- `speak()` plays a pre-recorded clip if `audio/manifest.json` has one for that line's key, otherwise it falls back to the browser's speech synthesis. The manifest is currently empty, so everything uses the browser voice.
- A parent can disable the microphone at the Terms screen. Children who join by class code have the mic off by default because no parent consent was captured.
- A **server-side alternative exists but is not connected:** `recordClip()` / `blobToBase64()` in `voice.js`, `api.transcribe()` and the `transcribe` Edge Function. The function verifies the user, rate-limits to 12 clips per minute and 300 per day, forwards the clip to Google Speech-to-Text with a key kept in Supabase secrets, and returns only text.

## 6. Freestyle drawing engine

`DrawingEngine` keeps one offscreen 800×800 canvas per layer (max six) plus a temporary canvas for the stroke in progress.

**Everything the child does is an operation**, stored in order in a list:

| Op | Fields |
|---|---|
| `stroke` | layer, tool, colour, size, random seed, points `[x, y, t]` |
| `fill` | layer, x, y, colour, time |
| `addLayer`, `delLayer`, `vis`, `move` | layer id and parameters |

This design gives several features from one structure:
- **Undo/redo** are operations popped off or pushed back, then `engine.rebuild(ops)` replays them.
- **Time-lapse** replays the ops with their timestamps. Textured brushes (crayon, spray) use a **seeded** random generator (`mulberry32`) so the replay is pixel-identical to the original.
- **Save** stores `{ v, size, ops }` as JSON, with a small JPEG thumbnail for the gallery.
- A session lives outside the screen (`newSession()`), so a child can leave to watch the time-lapse and return without losing work.

Guided levels use a simpler form of this: they record strokes as `[x, y, t]` arrays, and `timeline.js` shortens long pauses (default cap 400 ms) before replaying.

## 7. Data layer and offline behaviour

`api.js` exposes one `api` object with the same method names whether the backend is configured:

- **`isConfigured`** is true when `config.js` has a real `https://` URL and key. Otherwise the **demo implementation** stores children, progress and a few drawings in `localStorage`.
- **Supabase implementation** uses `supabase-js`, loaded lazily from jsDelivr on first use.

### Saving a level result

```mermaid
sequenceDiagram
    participant L as levelScreen
    participant A as api.saveResult
    participant LS as localStorage
    participant S as Supabase
    participant Q as IndexedDB queue

    L->>A: result (level, accuracy, completed, strokes)
    A->>LS: bump local progress (next level unlocks instantly)
    A->>S: rpc record_level_result(...)
    alt success
        S-->>A: ok
    else offline or error
        A->>Q: enqueue {type: result}
        Note over A: Aaki says "I saved your progress and will send it later"
    end
    Note over Q,S: on window "online" or next app start:<br/>syncQueue() drains in order
```

- **Local-first progress.** `getProgress()` merges the local cache with server rows, keeping the best of each field, so progress never goes backwards.
- **Queue behaviour** (`offlineQueue.js`): items are retried in order and drain stops at the first failure. An item is dropped after 10 failed tries.
- **Freestyle** saves use an upsert keyed by a client-generated UUID, so retrying a save is safe.
- Calls to Supabase and Google are never cached by the service worker.

## 8. Backend

### 8.1 Data model

```mermaid
erDiagram
    AUTH_USERS ||--o{ CHILDREN : "parent_id"
    AUTH_USERS ||--o{ CONSENTS : "parent_id"
    AUTH_USERS ||--o| TEACHERS : "user_id"
    TEACHERS ||--o{ CLASSES : "teacher_id"
    CLASSES ||--o{ CLASS_MEMBERS : ""
    CHILDREN ||--o{ CLASS_MEMBERS : ""
    CLASSES ||--o{ ASSIGNMENTS : ""
    CHILDREN ||--o{ PROGRESS : ""
    CHILDREN ||--o{ DRAWINGS : "guided-level strokes"
    CHILDREN ||--o{ ARTWORKS : "freestyle ops"

    CHILDREN { uuid id text nickname text avatar jsonb settings }
    PROGRESS { text level_id text status int attempts numeric best_accuracy }
    DRAWINGS { text level_id jsonb strokes int duration_ms }
    ARTWORKS { text title jsonb doc text thumb int duration_ms }
    TEACHERS { text display_name int seat_limit }
    CLASSES  { text name text join_code }
    ASSIGNMENTS { text level_id text title timestamptz due_at }
    CONSENTS { text terms_version bool mic_consent }
```

`stt_usage` (user id, timestamp) is used only by the Edge Function for rate limiting and has **no client access**. Level definitions are not in the database; they ship as `levels.json`, and progress and assignments refer to them by `level_id`.

### 8.2 Access control (RLS)

Every table has Row Level Security enabled.

| Who | Can do |
|---|---|
| **Parent** | Full control of their own children, and of those children's progress, drawings, artworks and consents |
| **Teacher** | Manage their own classes and assignments. **Read-only** access to the children, progress, drawings and artworks of students in their classes |
| **Parent of a class member** | See that class and its assignments |
| **Anonymous child** (class-code path) | Treated as a parent account that owns one child profile |
| **Anyone** | No access to `stt_usage`; teachers cannot edit their own `seat_limit` (insert is only allowed with 50, and there is no update policy) |

Policies on related tables use small `security definer` helper functions (`owns_class`, `owns_child`, `teaches_child`, `parent_in_class`) to avoid recursive policy checks. Execute rights on them are revoked from `anon`.

### 8.3 Server-side functions

- **`record_level_result(...)`** (security invoker, so RLS still applies): upserts progress (increments attempts, keeps best accuracy, never un-completes a level) and inserts the drawing in one atomic call.
- **`join_class(code, child)`** (security definer): checks the caller owns the child, finds the class by code (case-insensitive), returns early if already a member, then takes a per-teacher **advisory lock** and enforces the seat limit. The limit counts *distinct* children across all of one teacher's classes, and the lock stops two simultaneous joins from slipping past it. Class members can only be added through this function.
- **`make_join_code()`**: 6 characters from an alphabet without look-alike letters (no `0/O`, `1/I`), retried until unique.

### 8.4 Edge Function: `transcribe`

Deno function. Flow: verify the JWT, count recent rows in `stt_usage` with the service role, reject with 429 if over the limit, validate the audio size, record usage, call Google, and return `{ text }`. The Google key and service-role key exist only in the function's environment. Audio is never stored.

## 9. PWA and offline shell

`sw.js` precaches the list in `CORE` (HTML, CSS, every JS module, levels, logos, icons).
- **Same-origin GET requests:** cache-first with a background refresh (stale-while-revalidate). The app still loads with no network.
- **jsDelivr** (`supabase-js`) is cached the same way. Supabase and Google requests are never intercepted.
- On `localhost` it goes network-first so you see edits immediately.
- **Updating:** change `VERSION` (currently `aaki-v6`) to invalidate old caches. Any **new JS file must also be added to `CORE`**.

## 10. Privacy and safety

- Children are identified by **nickname and avatar only**. The UI explicitly says no real names are needed.
- Voice recordings are not stored. Terms and mic consent are recorded with a terms version (`TERMS_VERSION` in `config.js`).
- A parent can delete a child, which cascades to progress, drawings, artworks and class memberships.
- Teachers see only students who joined their class, and only read-only.
- The parent corner is behind a random maths question. This stops young children wandering in but is not a security boundary.

## 11. Testing

`app/test/` holds dependency-free Node scripts using `node:assert`:

| File | Covers |
|---|---|
| `engine.test.js` | Distance maths, bands, `PathGuide`, circle expansion, `classify()` intents |
| `paint.test.js` | Flood fill, dilation and speed of an 800×800 fill, timeline building |
| `timelapse.test.js` | Pause compression in the time-lapse |

There are no UI or end-to-end tests, and the SQL/RLS rules have no automated tests.

## 12. Extension points

| To add… | Touch |
|---|---|
| A level | `data/levels.json`, then bump `VERSION` in `sw.js` |
| A new level type (e.g. a music course) | Give it a new `type` in `levels.json` and a branch in `levelScreen.js` |
| Bangla speech | Turn lines in `script.js` into `{ en, bn }`, update `T()`, and record clips in `audio/manifest.json` |
| A smarter voice model | Replace `classify()` in `voice.js` (it should return an intent id) |
| Server-side STT | Wire `recordClip()` + `api.transcribe()` into `levelScreen.talk()` |
| A new table | A SQL file with RLS policies, a `*Api.js` module, and `sw.js` `CORE` if you add JS |

## 13. Known gaps and technical debt

Found while reviewing the code, in rough priority order:

1. **Forks share the team's backend.** `config.js` is committed with the team's real Supabase URL and anon key. The anon key is meant to be public (RLS protects the data), but anyone running a clone writes to the team's database until they change it.
2. **Teacher accounts are open sign-up.** Anyone can register as a teacher with 50 seats. There is no payment or approval step yet, even though paid packages are planned.
3. **Anonymous child accounts** are tied to the browser session. If the child clears site data, access to that profile is probably lost (not tested).
4. **The `drawings` table has no size cap**, unlike `artworks` (4 MB check). Stroke arrays come from the client.
5. **Queue items are silently dropped** after 10 failures, so a persistent server error can lose a result.
6. **`npm test` runs only `engine.test.js`.** The other two test files must be run by hand.
7. **Unused code path:** the `transcribe` Edge Function, `recordClip()` and `api.transcribe()` are built but not connected.
8. **`audio/manifest.json` is empty and Aaki is English only.** The "Bangla" setting depends on recorded clips and a device Bangla voice.
9. **Terms text is a draft** and not translated.
10. **The `CORE` list in `sw.js` is maintained by hand**, so a forgotten file breaks offline loading.

## Differences from the original plan

The earlier `docs/ARCHITECTURE.md` (written for the Round 1 submission) proposed a **Flutter Android app**, **on-device speech and trained intent/shape models**, adaptive difficulty and a Firebase or Supabase backend. What exists instead:

| Planned | Built |
|---|---|
| Flutter (Dart), Android first | Vanilla JS PWA, runs on any modern browser, installable |
| Native Android haptics with amplitude control | Web Vibration API, with pattern length scaled by the child's strength setting |
| Trained Bangla/English intent classifier | Keyword matcher (`classify()`) |
| Shape-recognition model, adaptive difficulty, haptic calibration | Not built. Guidance is geometric, and difficulty is a fixed `tolerance` per level |
| Firebase or Supabase | Supabase |
| Teacher dashboard with outcome reports | Teacher dashboard with roster, completion counts, homework and drawing replay |
| Anonymous learner IDs, teachers see first names only | Nickname-only child profiles; anonymous auth for class-code joins |
