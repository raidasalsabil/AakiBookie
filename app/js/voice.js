// Push-to-talk recording + a simple, script-bound intent matcher.
export async function requestMic() {
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true });
    s.getTracks().forEach((t) => t.stop());
    return true;
  } catch { return false; }
}

// Records up to maxMs. Returns { stop(), blob: Promise<Blob> }.
export async function recordClip(maxMs = 5000) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mime = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus']
    .find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m));
  if (!mime) { stream.getTracks().forEach((t) => t.stop()); throw new Error('unsupported_audio'); }
  const rec = new MediaRecorder(stream, { mimeType: mime });
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const blob = new Promise((res) => {
    rec.onstop = () => { stream.getTracks().forEach((t) => t.stop()); res(new Blob(chunks, { type: mime })); };
  });
  rec.start();
  const timer = setTimeout(() => rec.state !== 'inactive' && rec.stop(), maxMs);
  return { stop: () => { clearTimeout(timer); if (rec.state !== 'inactive') rec.stop(); }, blob };
}

export function blobToBase64(blob) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1]);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
}

// Keyword matcher (English + a few Bangla words; have a Bangla speaker review these).
// To use an LLM later, replace classify() with a call that returns one of these ids.
const INTENTS = [
  { id: 'prevLevel', words: ['previous level', 'last level', 'go back', 'previous', 'আগের'] },
  { id: 'nextLevel', words: ['next level', 'skip', 'next', 'পরের'] },
  { id: 'restart', words: ['start over', 'restart', 'try again', 'from the start'] },
  { id: 'home', words: ['all levels', 'level list', 'main menu', 'menu', 'home', 'levels', 'হোম'] },
  { id: 'stop', words: ['stop', 'no more', "don't want", 'dont want', 'quit', 'finish', 'থামো', 'বন্ধ', 'আর না'] },
  { id: 'dontUnderstand', words: ["don't understand", 'dont understand', 'explain', 'help', 'বুঝিনি', 'বুঝতে পারছি না', 'সাহায্য'] },
  { id: 'repeat', words: ['again', 'repeat', 'say that', 'আবার'] },
  { id: 'whatDrawing', words: ['what am i drawing', 'what are we drawing', 'কী আঁকছি', 'কি আঁকছি'] },
  { id: 'pointsLeft', words: ['how many', 'points left', 'how much', 'কয়টা', 'কতগুলো'] },
  { id: 'vibMore', words: ['stronger', 'more vibration', 'vibration up', 'বেশি'] },
  { id: 'vibLess', words: ['softer', 'less vibration', 'vibration down', 'কম'] },
  { id: 'soundOff', words: ['turn off the sound', 'sound off', 'mute', 'শব্দ বন্ধ'] },
];
export function classify(text = '') {
  const t = text.toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, ' ');
  for (const it of INTENTS) if (it.words.some((w) => t.includes(w))) return it.id;
  return 'unknown';
}
export const speechSupported = () => !!(window.SpeechRecognition || window.webkitSpeechRecognition);

// Free, built into Chrome/Edge. Listens once (up to 6 seconds) and returns the text.
export function listenOnce(language = 'en') {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const rec = new SR();
  rec.lang = language === 'bn' ? 'bn-BD' : 'en-US';
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  const text = new Promise((resolve, reject) => {
    let heard = '';
    rec.onresult = (e) => { heard = e.results[0][0].transcript; };
    rec.onerror = (e) => (e.error === 'no-speech' || e.error === 'aborted' ? resolve('') : reject(new Error(e.error)));
    rec.onend = () => resolve(heard);
  });
  rec.start();
  setTimeout(() => { try { rec.stop(); } catch { /* already stopped */ } }, 6000);
  return { stop: () => { try { rec.stop(); } catch { /* already stopped */ } }, text };
}