# AakiBookie · আঁকিবুকি

**Hear it. Feel it. Follow it. Create it.**  
শুনি, ছুঁই, আঁকি।

AakiBookie is an inclusive drawing teacher for children, including children with disabilities. It offers several ways to explore drawing through touch, visual guidance, captions, optional speech, sound and vibration. Children can choose the feedback that works for them; no single sense or way of communicating is required.

The product plan keeps 15 guided levels and freestyle free for everyone, then offers optional paid, age-based courses through age 10 for colors, shapes, mixing shapes and creative drawing. Aaki is the AI-teacher concept; this static demo still uses scripted prompts and does not connect to an AI service or process real speech.

> **Aethermind 2026 · Category 2.6 Education (Edtech) · SDG Target 4.5**  
> This repository holds the **Round 1 static frontend mockup and documentation only**, as allowed by Rulebook Sections 3.2 and 5.3.

| | |
|---|---|
| **Team** | `[Team name]` |
| **Members** | `[Name, University, Department]` × 2–4 (at least one STEM member) |
| **Team leader** | `[Name, email]` |
| **Live mockup** | `[https://YOUR-USERNAME.github.io/aakibookie/]` |
| **Pitch deck (PDF)** | `[Google Drive link: anyone with the link can view]` |
| **Video pitch** | `[YouTube link, 3 min max]` |

---

## The problem

- **About 6.5 lakh people in Bangladesh live with a visual disability.** The National Survey on Persons with Disabilities 2021 (BBS) found 2.8% of people have a disability, and visual impairment is 14.11% of them.
- **Children are left out of school.** UNICEF reports that more than half of children with disabilities in Bangladesh are not in any formal education.
- **Few places to learn.** The Department of Social Services runs 5 special schools for blind children and 64 integrated schools, one per district, mostly in towns.
- **Creative learning needs more ways in.** Drawing activities often depend on vision, speech, fine motor control or a classroom helper. AakiBookie aims to offer visual, spoken, touch and vibration options so children can choose how to take part.

## Our solution

AakiBookie is planned as a multimodal drawing teacher:

1. **Multiple ways to learn.** Visual routes, touch, optional speech, captions and vibration support different access needs.
2. **Free core.** Fifteen guided drawing levels and freestyle stay free.
3. **Paid courses.** Optional age-based courses cover colors, shapes, combining shapes and self-expression.
4. **AI teacher concept.** This static demo uses scripted prompts; it does not connect to an AI service or recognize live speech.

## What the mockup shows

| Screen | What you can do |
|---|---|
| **Home** (হোম) | Three simple choices: free drawing levels, free freestyle and courses |
| **Learn to Draw** (আঁকা শিখি) | 15 free levels; levels 1–2 use dots and levels 3–15 use continuous routes |
| **Courses** | Paid course concepts for ages 3–10 |
| **Lesson** (পাঠ) | Trace by touch with optional sound and vibration; switch between Navigate and Draw |
| **Freestyle** (নিজের মতো আঁকি) | Crayons with Bangla names; Guided mode describes each stroke |
| **Color by Sound** (শব্দে রং করি) | Each colour has its own tone; colour a house by part name |
| **My Stars** (আমার তারা) | Stars, badges, week view (Saturday to Friday) |
| **Grown-ups** (শিক্ষক ও অভিভাবক) | Sample class dashboard and outcome report |
| **Voice & Buzz** (কণ্ঠ ও কম্পন) | Listening mode, feedback mode, buzz strength, speech speed, language, help level |

**Voice input is simulated.** Tap Teacher Choices to select a phrase in Bangla or English. Real AI tutoring and speech input are not connected in this static demo.

**Best on:** Chrome on Android (vibration and Bangla voice) or Microsoft Edge on a laptop (Bangla voice). Desktop Chrome often has no Bangla voice; the app then speaks English and shows a notice.

---

## Tech stack (Round 1 mockup)

| Layer | Used | Why |
|---|---|---|
| Markup | HTML5 | One page, no build step |
| Styling | CSS3 (custom properties, grid, flexbox) | No framework |
| Logic | Vanilla JavaScript (ES2020) | Screen switching and tracing interaction, all in the browser |
| Drawing | Canvas 2D API, Pointer Events | Finger and mouse tracing, dot rendering |
| Sound | Web Audio API | Guide tone, “TII” dot sound, colour tones |
| Vibration | Vibration API (`navigator.vibrate`) | Buzz on Android browsers |
| Speech output | Web Speech API, `speechSynthesis` only | Reads Aaki's lines aloud with the browser's built-in voice |
| Icons and mascot | Inline SVG | No image files |
| Fonts | Google Fonts: Baloo Da 2, Hind Siliguri | Bangla and Latin support |
| Hosting | GitHub Pages | Static hosting |

No npm packages, no frameworks, no backend, no database, no API keys, no network requests of our own.

## Round 1 rules compliance

| Rule | How this repo follows it |
|---|---|
| Repo created on or after **Nov 25, 2026** (5.3) | Created `[date]` |
| Before **Dec 11, 12:00 PM** only a static frontend mockup and docs (3.2, 5.3) | Only HTML, CSS, browser JavaScript and Markdown |
| No backend, database, API integration or AI/ML code before Dec 11 (5.3) | None. No server, no storage, no requests, no models |
| Voice “understanding” | Scripted. Every answer is pre-written; no speech recognition and no intent model |
| Dashboard data | Hard-coded sample rows, clearly labelled “Sample data” |
| Open-source licence (7.1) | MIT, see [`LICENSE`](LICENSE) |
| AI tools and outside tools listed (7.2) | See the next section |

Full checklist: [`docs/ROUND1_COMPLIANCE.md`](docs/ROUND1_COMPLIANCE.md).  
Planned build-phase architecture: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## AI and outside tools used (Rulebook 7.2)

- **Claude (Anthropic)** helped with market research, drafting the mockup code (HTML, CSS, JavaScript) and writing this documentation. The team reviewed, tested and edited all of it.
- **AI-assisted graphics:** the Aaki mascot and the icons are SVG code drafted with Claude's help. They are labelled here as AI-assisted.
- **Google Fonts** (Baloo Da 2, Hind Siliguri) loaded from fonts.googleapis.com, under the SIL Open Font License.
- **Browser APIs:** Canvas 2D, Web Audio, Vibration, Pointer Events and Web Speech `speechSynthesis`. These are built into the browser; no third-party libraries are used.

## Run it locally

No install needed.

1. Download or clone this repo.
2. Open `index.html` in Chrome or Edge, **or** in VS Code right-click `index.html` and choose **Open with Live Server**.

## Project structure

```
aakibookie/
├── index.html            # the app shell and all screens
├── assets/
│   ├── css/style.css     # design tokens and styles
│   └── js/app.js         # navigation, tracing engine, sound, scripted voice
├── docs/
│   ├── ARCHITECTURE.md   # planned system for the Dec 11–20 build
│   └── ROUND1_COMPLIANCE.md
├── LICENSE               # MIT
└── README.md
```

## SDG alignment

**Target 4.5:** eliminate disparities in education and ensure equal access for persons with disabilities.  
We will measure: learners onboarded, lessons completed per learner, change in tracing accuracy over time, and partner schools or NGOs using the app.

## Licence

MIT © 2026 `[Team name]`. See [`LICENSE`](LICENSE).
