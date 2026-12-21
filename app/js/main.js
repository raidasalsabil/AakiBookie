import { h, mount, bigButton, logo, setSplash, loadingScreen } from './ui.js';
import { loadLevels } from './lessons.js';
import { loadAudioManifest, unlockAudio } from './audio.js';
import { isConfigured, syncQueue } from './api.js';
import { start } from './screens.js';
import { artApi } from './artApi.js';
import { state } from './state.js';

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW failed', e));

const banner = document.getElementById('banner');
if (!isConfigured) { banner.hidden = false; banner.textContent = 'Demo mode: progress is saved on this device only. Fill in js/config.js to connect Supabase.'; }
function retrySync() {
  if (isConfigured && state.user && navigator.onLine) void syncQueue().then(() => artApi.syncDrafts()).catch(() => {});
}
window.addEventListener('online', retrySync);
window.addEventListener('aaki:authenticated', retrySync);
document.addEventListener('visibilitychange', () => { if (!document.hidden) retrySync(); });
setInterval(retrySync, 60000);
retrySync();

async function boot() {
  loadingScreen('Waking up Aaki…');
  await Promise.all([loadLevels(), loadAudioManifest()]);
  mount(h('div', { class: 'center' }, logo(), h('h1', {}, 'AakiBookie'),
    bigButton('Tap to begin', async () => { unlockAudio(); retrySync(); await start(); }, 'primary')));
  setSplash(true);                                   // title screen uses the yellow app colour too
}
boot().catch((err) => mount(h('div', { class: 'center' }, h('h1', {}, 'Something went wrong'), h('pre', {}, String(err)))));
