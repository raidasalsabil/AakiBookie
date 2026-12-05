# Planned architecture (build phase, Dec 11–20, 2026)

> **Plan only.** None of the code below exists yet. It will be written during the official build window, starting Dec 11, 2026 at 12:00 PM.

## Goals for Demo Day

1. A blind child can open the app, say “আঁকা শিখব”, and finish a line lesson and a triangle lesson **without seeing the screen**.
2. Voice understanding in Bangla and English, based on what the child is doing right now.
3. Real vibration on Android, with strength that changes with distance from the line.
4. A teacher dashboard showing real progress from real sessions.

## System overview

```
┌────────────────────── Android phone (Flutter app) ──────────────────────┐
│                                                                          │
│  Touch input ──► Path-tracking engine ──► Haptic engine (vibration)      │
│                        │                 └► Guide tone (audio)           │
│                        ▼                                                 │
│                 Lesson state ◄──── Adaptive difficulty model (AI)        │
│                        │                                                 │
│  Mic ──► Speech-to-text (bn-BD / en) ──► Intent model (AI) ──► Actions    │
│                                              │                           │
│                                              ▼                           │
│                            Answer builder ──► Text-to-speech (Bangla)    │
│                                                                          │
│  Freestyle strokes ──► Shape recogniser (AI) ──► spoken feedback         │
└────────────────────────────────┬─────────────────────────────────────────┘
                                 │ progress sync (anonymous learner IDs)
                                 ▼
                 ┌──────────── Cloud backend ────────────┐
                 │ Auth (teachers only) · Progress DB     │
                 │ Outcome report generator               │
                 └────────────────┬──────────────────────┘
                                  ▼
                     Teacher / NGO web dashboard
```

## Components

| Component | Planned technology | Notes |
|---|---|---|
| Mobile app | Flutter (Dart), Android first | Native vibration with amplitude control; works offline for lessons |
| Drawing canvas | Flutter `CustomPainter` + raw pointer events | A direct-touch region so TalkBack does not intercept drawing gestures |
| Path-tracking engine | Dart, on device | Distance from finger to path segment → 4 feedback levels, same logic as the mockup |
| Haptics | Android `VibrationEffect` via a Flutter plugin | Pulse patterns: target, reached, off-path, complete |
| Speech-to-text | On-device Android speech recognition (bn-BD, en) | Push-to-talk first; wake phrase later |
| Text-to-speech | Android TTS with a Bangla voice | Speed and volume controls |
| Backend | Firebase (Auth, Firestore) or Supabase | Progress sync and the teacher dashboard only |
| Teacher dashboard | Web frontend reading the progress DB | Outcome reports for schools, NGOs and sponsors |

## Where the AI is (and why it is not a wrapper)

| AI feature | What it does | Our own logic |
|---|---|---|
| **Context-aware intent recognition** | Understands Bangla and English requests such as “আর কয়টা ফোঁটা বাকি?” | A small classifier we train on our own Bangla/English command set; answers are built from live lesson state, not a chatbot |
| **Shape recognition** | Tells the child what their freestyle stroke looks like (“that looks like a circle”) | Stroke template matching or a small model on stroke points, running on the device |
| **Adaptive difficulty** | Tunes dot size, tolerance and how often Aaki speaks | Uses each learner's tracking-error history; help fades as the child improves |
| **Personal haptic calibration** | Learns the vibration strength each child responds to best | Per-learner tuning from session data |

## Privacy

- Voice is processed on the phone and not stored.
- Learners are identified by anonymous IDs; teachers see first names only.
- Children's disability data is never sold or used for advertising.

## 10-day build plan

| Day | Date | Work |
|---|---|---|
| 1 | Dec 11 | Flutter project, navigation, accessible home screen |
| 2 | Dec 12 | Canvas and path-tracking engine (port from mockup) |
| 3 | Dec 13 | Haptic patterns and guide tone; line lessons |
| 4 | Dec 14 | Shape lessons (square, triangle, circle); completion flow |
| 5 | Dec 15 | Bangla speech-to-text and text-to-speech |
| 6 | Dec 16 | Intent model and context-aware answers |
| 7 | Dec 17 | Backend: auth, progress sync |
| 8 | Dec 18 | Teacher dashboard and outcome report |
| 9 | Dec 19 | Adaptive difficulty and shape recognition |
| 10 | Dec 20 | Testing with screen curtain, TalkBack check, bug fixes |

Stretch goals: Color by Sound in the app, wake phrase “হেই আকি”, Bangla letter-shape lessons.
