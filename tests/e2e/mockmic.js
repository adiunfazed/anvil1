// A fake microphone for browser checks. window.__mic.say('words', {final:true}) feeds the open
// recognition session; window.__mic.end() ends it, as a phone does after a pause.
(() => {
  const state = (window.__mic = { sessions: 0, open: null, opts: [], say, end, heardLog: [] });
  function emit(rec) {
    const results = rec._results.map((r) => Object.assign([...r.alts], { isFinal: r.isFinal }));
    rec.onresult && rec.onresult({ resultIndex: 0, results });
  }
  function say(text, o = {}) {
    const rec = state.open;
    if (!rec) return false;
    const alts = (o.alts || [text]).map((t, i) => ({ transcript: t, confidence: o.conf ? o.conf[i] : 0.9 - i * 0.1 }));
    const last = rec._results[rec._results.length - 1];
    if (last && !last.isFinal) rec._results.pop();
    rec._results.push({ alts, isFinal: o.final !== false });
    emit(rec);
    return true;
  }
  function end() {
    const rec = state.open;
    if (!rec) return false;
    state.open = null;
    setTimeout(() => rec.onend && rec.onend(), 10);
    return true;
  }
  class Rec {
    constructor() { this._results = []; }
    start() {
      state.sessions++;
      state.opts.push({ lang: this.lang, continuous: this.continuous, interim: this.interimResults, alts: this.maxAlternatives });
      state.open = this;
    }
    stop() { if (state.open === this) end(); }
    abort() { if (state.open === this) { state.open = null; setTimeout(() => this.onend && this.onend(), 5); } }
  }
  window.SpeechRecognition = Rec;
  window.webkitSpeechRecognition = Rec;
})();
