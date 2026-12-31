// Musiques originales synthétisées : [note de base, tempo en ms, onde, motif en demi-tons].
(() => {
const TUNE = { aviad:[220,240,'triangle',[0,4,7,4]], jetav:[110,130,'sawtooth',[0,0,12,7]], skyme:[330,320,'sine',[0,7,9,12]],
  oriz:[260,200,'square',[0,6,1,11]], protex:[165,280,'triangle',[0,5,7,5]], splix:[196,150,'sine',[0,3,6,9,12]],
  rocketa:[147,140,'square',[0,7,12,14]], balona:[392,260,'sine',[0,4,2,5]], helika:[98,100,'square',[0,0,2,0]], kintana:[523,300,'sine',[0,4,11,7]] };
window.note = (f, type = 'sine', len = 0.15, vol = 0.04) => {
  if (!sound) return;
  const o = audio.createOscillator(), g = audio.createGain(); o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(vol, audio.currentTime); g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + len);
  o.connect(g); g.connect(audio.destination); o.start(); o.stop(audio.currentTime + len);
};
let i = 0, last = 0;
setInterval(() => {
  if (!sound || !PREF.music || document.body.dataset.view !== 'game' || state?.phase !== 'running') return;
  const [base, tempo, type, seq] = TUNE[game], now = Date.now();
  if (now - last < tempo) return;
  last = now; note(base * 2 ** (seq[i++ % seq.length] / 12), type, 0.18, type === 'sine' || type === 'triangle' ? 0.05 : 0.02);
}, 20);
})();
