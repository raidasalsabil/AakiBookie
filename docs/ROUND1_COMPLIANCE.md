# Round 1 compliance checklist

Checked against the Aethermind 2026 Official Rulebook.

## Section 3.2: the four public links (due Dec 5, 2026)

| # | Link | Status |
|---|---|---|
| 1 | Pitch deck / Lean Canvas, Google Drive PDF, up to 7 pages, “Anyone with the link can view” | `[ ]` |
| 2 | Video pitch, public or unlisted YouTube, 3 minutes max, Section 3.3 time plan | `[ ]` |
| 3 | Public GitHub repo, created on or after Nov 25, 2026 (this repo) | `[ ]` |
| 4 | Deployed frontend mockup (GitHub Pages) | `[ ]` |

## Section 5.3: what is in this repo before Dec 11, 12:00 PM

| Allowed | In this repo |
|---|---|
| Static frontend UI mockup or interactive wireframe | `index.html`, `assets/css/style.css`, `assets/js/app.js` |
| Documentation | `README.md`, `docs/`, `LICENSE` |

| Banned before Dec 11, 12:00 PM | In this repo? |
|---|---|
| Backend logic or server code | No |
| Database schemas or any data storage | No. Learner data is hard-coded sample rows |
| API integrations | No. The code makes no network requests. The only outside file is the Google Fonts stylesheet |
| AI/ML model code (speech recognition, intent detection, shape recognition, adaptive difficulty) | No. Voice input is a list of scripted phrases with pre-written answers |

### Notes for judges

- **Tracing guidance is plain geometry**, not AI: distance from the finger to the line segment, mapped to four buzz levels and a tone.
- **Spoken output** uses the browser's built-in `speechSynthesis` voice. We do not call any speech service ourselves. To switch it off completely, set `ENABLE_SPEECH = false` at the top of `assets/js/app.js`.
- **No speech recognition** is used. The mic button opens a phrase list.

## Section 7.1: open source

- [x] Public repository
- [x] MIT licence (`LICENSE`)

## Section 7.2: AI and outside tools

- [x] AI tools used to help write code and docs are listed in `README.md`
- [x] AI-assisted graphics (mascot and icons) are labelled in `README.md`
- [x] Outside tools (Google Fonts, browser APIs) are listed in `README.md`
- [x] The planned product is not a basic AI wrapper (see `docs/ARCHITECTURE.md`)

## Section 5.2: build phase reminders (Dec 11–20)

- Backend, database and AI code start **after Dec 11, 12:00 PM**.
- Commit on **at least 8 of the 10 days**.
- Every member who writes code pushes **from their own GitHub account**.
- No bulk uploads of pre-written code.
