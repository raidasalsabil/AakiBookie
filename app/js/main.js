import { h, mount, bigButton, logo, setSplash, loadingScreen } from './ui.js';
import { loadLevels } from './lessons.js';
import { loadAudioManifest, unlockAudio } from './audio.js';
import { isConfigured, syncQueue } from './api.js';
import { start } from './screens.js';

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW failed', e));

const banner = document.getElementById('banner');
if (!isConfigured) { banner.hidden = false; banner.textContent = 'Demo mode: progress is saved on this device only. Fill in js/config.js to connect Supabase.'; }
window.addEventListener('online', () => syncQueue());

async function boot() {
  loadingScreen('Waking up Aaki…');
  await Promise.all([loadLevels(), loadAudioManifest()]);
  mount(h('div', { class: 'center' }, logo(), h('h1', {}, 'AakiBookie'),
    bigButton('Tap to begin', async () => { unlockAudio(); syncQueue(); await start(); }, 'primary')));
  setSplash(true);                                   // title screen uses the yellow app colour too
}
boot().catch((err) => mount(h('div', { class: 'center' }, h('h1', {}, 'Something went wrong'), h('pre', {}, String(err)))));
