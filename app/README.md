# AakiBookie: Round 2 starter (PWA + Supabase)

Vanilla HTML/CSS/JS, no build step. Works in **demo mode** (no backend) until you fill in `js/config.js`.

## Run it
1. Open this folder in VS Code (File > Open Folder).
2. Install the **Live Server** extension (VS Code suggests it), then right-click `index.html` > *Open with Live Server*.
   Or in the VS Code terminal: `npx serve .`
3. Open it in **Chrome** on your computer first. Use the phone toolbar (F12 > device icon) for a phone-sized view.

## Connect Supabase
1. supabase.com > New project.
2. Authentication > Sign In / Providers > Email: turn **Confirm email** OFF while testing.
3. SQL Editor > New query > paste all of `supabase/schema.sql` > Run.
4. Project Settings > API: copy **Project URL** and the **anon public** key into `js/config.js`. Never use the service_role key there.
5. Reload the app. The yellow "Demo mode" banner disappears.

## Speech-to-text (Google) via an Edge Function
1. Google Cloud console: new project > enable **Cloud Speech-to-Text API** > Credentials > Create API key > restrict it to that API.
2. Supabase > Edge Functions > Deploy a new function > name it exactly `transcribe` > paste `supabase/functions/transcribe/index.ts` > Deploy.
3. Supabase > Edge Functions > Secrets > add `GOOGLE_STT_API_KEY` = your key.
4. In the app, allow the microphone on the Terms screen, open a level, tap Talk, say "again" or "stop".
   The function allows 12 clips/minute and 300/day per user.

## Put it online (needed to test mic + install on a phone)
Drag the folder onto https://app.netlify.com/drop (or use Vercel / GitHub Pages). It must be HTTPS.
After changing any cached file, bump `VERSION` in `sw.js`.

## Where things are
- `data/levels.json`: lesson format (dot positions 0..1). Add your other levels here. Your friend's music course can use a new `type`.
- `js/script.js`: every sentence Aaki can say. `audio/manifest.json` maps a key to a recorded clip, e.g. `{ "greet": "greet.mp3" }`.
- `js/engine.js`: distance-to-path and haptic bands (unit tested: `npm test`).
- `js/api.js`: all backend calls + offline queue. `js/voice.js`: mic + intent keywords (swap `classify()` for an LLM later).

## Known limits
- Vibration works on Android Chrome only (not iPhone).
- Teacher dashboard and class codes are stubs (next step).
- Terms text is a draft: get it reviewed and translated into Bangla.
