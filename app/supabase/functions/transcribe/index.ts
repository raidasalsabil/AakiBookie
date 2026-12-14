// Supabase Edge Function: transcribe
// Receives a short audio clip from the app, asks Google Speech-to-Text, returns ONLY the text.
// The Google key lives in Supabase secrets, never in the browser. Audio is never stored.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const PER_MINUTE = 12;   // cost cap: max clips per user per minute
const PER_DAY = 300;     // cost cap: max clips per user per day

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: 'unauthorized' }, 401);

    // Rate limit using the service role (stt_usage has no client access).
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const count = async (sinceMs: number) => {
      const { count } = await admin.from('stt_usage').select('id', { count: 'exact', head: true })
        .eq('user_id', user.id).gte('created_at', new Date(Date.now() - sinceMs).toISOString());
      return count ?? 0;
    };
    if ((await count(60_000)) >= PER_MINUTE || (await count(86_400_000)) >= PER_DAY) {
      return json({ error: 'slow_down' }, 429);
    }

    const { audio, mimeType = 'audio/webm', language = 'bn' } = await req.json();
    if (typeof audio !== 'string' || audio.length < 100 || audio.length > 300_000) {
      return json({ error: 'bad_audio' }, 400);
    }
    await admin.from('stt_usage').insert({ user_id: user.id });

    const key = Deno.env.get('GOOGLE_STT_API_KEY');
    if (!key) return json({ error: 'missing_google_key' }, 500);

    const config: Record<string, unknown> = {
      encoding: mimeType.includes('ogg') ? 'OGG_OPUS' : 'WEBM_OPUS',
      languageCode: language === 'en' ? 'en-US' : 'bn-BD',
      alternativeLanguageCodes: language === 'en' ? ['bn-BD'] : ['en-US'],
      maxAlternatives: 1,
    };
    const g = await fetch(`https://speech.googleapis.com/v1/speech:recognize?key=${key}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ config, audio: { content: audio } }),
    });
    if (!g.ok) {
      console.error('google_stt_error', g.status, await g.text());
      return json({ error: 'stt_failed' }, 502);
    }
    const out = await g.json();
    const text = (out.results ?? []).map((r: any) => r.alternatives?.[0]?.transcript ?? '').join(' ').trim();
    return json({ text });
  } catch (e) {
    console.error(e);
    return json({ error: 'server_error' }, 500);
  }
});
