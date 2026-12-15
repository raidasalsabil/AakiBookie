// Every sentence Aaki can say lives here. Responses are bound to this script (no free-form AI text).
// When your voice actor records a line, add the file name to audio/manifest.json under the same key.
// To add Bangla later, turn a line into { en: '...', bn: '...' } and update T() below.
export const LINES = {
  goPrev: "Going to the previous level.",
  goNext: "Going to the next level.",
  goHome: "Going back to all levels.",
  restart: "Okay, let's start again.",
  noPrev: "This is the first level.",
  noNext: "Finish this level first to unlock the next one.",
  greet: "Hi, I'm Aaki! I'll help you draw with your ears and your fingers.",
  askWho: "Who is here today? A parent, a teacher, or a child with a class code?",
  termsIntro: "Parents, please read this before we start. You can allow the microphone, or use buttons only.",
  micAllowed: "Great, the microphone is on. Tap the big microphone when you want to talk to me.",
  micSkipped: "No problem. You can use the buttons instead.",
  authPrompt: "Please sign in, or make an account.",
  profilePrompt: "Let's make a profile for your child. What should I call them?",
  settingsPrompt: "Choose how you want me to help. You can change this later.",
  levelSelect: (name) => `Hi ${name}! Choose a level.`,
  keepGoing: "Keep going.",
  oneMore: "One more point.",
  closer: "You're getting closer.",
  onTrack: "You're on the right path.",
  hint_left: "Move slightly left.",
  hint_right: "Move slightly right.",
  hint_up: "Move upward.",
  hint_down: "Move downward.",
  pointsLeft: (n) => (n === 1 ? "One point left." : `${n} points left.`),
  whatDrawing: (t) => `We are drawing: ${t}.`,
  stopToday: "Okay, that's it for today. Great work!",
  notUnderstood: "I didn't catch that. You can say again, stop, or I don't understand.",
  micFailed: "I couldn't hear you. Please use the buttons.",
  micOff: "The microphone is off. Please use the buttons.",
  vibMore: "Vibration stronger.",
  vibLess: "Vibration softer.",
  soundOff: "Sound is off. Vibration only.",
  offlineSaved: "You're offline. I saved your progress and will send it later.",
};

export function T(key, ...args) {
  const v = LINES[key];
  if (v == null) return '';
  return typeof v === 'function' ? v(...args) : v;
}
