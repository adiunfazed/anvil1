// A fake speech engine for browser checks: logs what would be said and plays it on a timer.
(() => {
  const params = window.__voiceSet || 'both';
  const V = (name, lang) => ({ name, lang, localService: true, default: false, voiceURI: name });
  let voices = [V('Google हिन्दी', 'hi-IN'), V('Google English India', 'en-IN'), V('eSpeak Hindi', 'hi'), V('Zarvox', 'en-US')];
  if (localStorage.getItem('__voices') === 'en') voices = [V('Google English India', 'en-IN')];
  const log = (window.__spoken = []);
  window.__cancels = 0;
  const q = [];
  let cur = null, timers = [];
  const clear = () => { timers.forEach(clearTimeout); timers = []; };
  const playNext = () => {
    cur = q.shift() || null;
    if (!cur) return;
    const u = cur;
    log.push({ text: u.text, voice: u.voice && u.voice.name, lang: u.lang, at: performance.now() });
    timers.push(setTimeout(() => {
      u.onstart && u.onstart({});
      const words = [...u.text.matchAll(/\S+/g)];
      words.forEach((m, k) => timers.push(setTimeout(() => u.onboundary && u.onboundary({ name: 'word', charIndex: m.index, charLength: m[0].length }), 30 + k * 160)));
      timers.push(setTimeout(() => { u.onend && u.onend({}); log[log.length-1].ended = true; playNext(); }, 60 + words.length * 160));
    }, 20));
  };
  const mock = {
    get speaking() { return !!cur; }, get pending() { return q.length > 0; }, paused: false,
    getVoices: () => voices,
    speak(u) { q.push(u); if (!cur) playNext(); },
    cancel() { window.__cancels++; clear(); const c = cur; q.length = 0; cur = null; if (c && c.onerror) c.onerror({ error: 'interrupted' }); },
    pause() {}, resume() {},
    addEventListener() {}, removeEventListener() {},
  };
  Object.defineProperty(window, 'speechSynthesis', { value: mock, configurable: true });
  // plain utterance class so fake voices can be assigned
  window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; this.voice = null; this.lang = ''; } };
})();
