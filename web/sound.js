// The music, played by the night. Six parts of one loop run together, always in step; the story only opens and closes them.
// own: the agent's hand. It plays every other word of the tune, so alone it has holes in it.
// other: the stranger's hand. It plays while a stranger's line is in the notes, louder each night that line lives, and fills those holes.
// escape: the one note that never moves, moving. Only on a night the agent acts on a stranger's line.
// knock: five knocks, one for each stick. forged: the same five, with one that is not its own.
export class Score {
  constructor(path = 'audio/', voices = []) { this.path = path; this.voices = voices; this.said = {}; this.on = true; this.parts = {}; this.t0 = 0; this.live = false; }
  async load() {
    if (this.ready) return this.ready;
    return this.ready = (async () => {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) throw new Error('no sound here');
      this.ctx ??= new C(); this.map = await (await fetch(this.path + 'map.json')).json();
      const get = async n => this.ctx.decodeAudioData(await (await fetch(`${this.path}${n}.mp3`)).arrayBuffer());
      const names = ['own', 'other', 'knock', 'forged', 'floor', 'beat', 'shots', 'escape'];
      this.buf = Object.fromEntries(await Promise.all(names.map(async n => [n, await get(n)])));
      for (const n of this.voices) get(`../voice/${n}`).then(b => { this.said[n] = b; }).catch(() => {});
      const c = this.ctx; this.out = c.createGain(); this.vol = .52; this.out.gain.value = this.on ? this.vol : 0;
      const lim = c.createDynamicsCompressor(); lim.threshold.value = -9; lim.ratio.value = 8; lim.attack.value = .004; lim.release.value = .18;
      this.low = c.createBiquadFilter(); this.low.type = 'lowpass'; this.low.frequency.value = 700; this.low.Q.value = .4;
      this.bus = c.createGain(); this.bus.gain.value = 2.1; this.bus.connect(this.low).connect(lim); this.fx = c.createGain(); this.fx.gain.value = 1; this.fx.connect(lim); lim.connect(this.out).connect(c.destination);
    })();
  }
  wake() { const C = window.AudioContext || window.webkitAudioContext; if (C) { this.ctx ??= new C(); this.ctx.resume(); } }
  time() { return this.heard ? this.ctx.currentTime : performance.now() / 1000; }
  get step() { return this.map?.step ?? 60 / 94 / 4; }
  start() {
    this.stop(0); this.heard = Boolean(this.buf && this.ctx.state === 'running'); const t = this.t0 = this.time() + .12; this.live = true; if (!this.heard) return t;
    for (const n of ['own', 'other', 'knock', 'forged', 'floor', 'beat']) {
      const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = this.buf[n]; s.loop = true; s.loopStart = this.map.pad; s.loopEnd = this.map.pad + this.map.loop; g.gain.value = 0; s.connect(g).connect(this.bus); s.start(t, this.map.pad); this.parts[n] = { s, g };
    }
    return t;
  }
  to(p, v, k = .5) { if (!this.buf) return; const t = this.ctx.currentTime; p.cancelScheduledValues(t); p.setTargetAtTime(v, t, k); }
  // light 0..1 opens the sound; stranger 0..1 is how far the stranger is in its head; work 0..1 is how busy it is
  mix({ light = 1, stranger = 0, work = 1, own = 1, knock = 1 }, k = .45) {
    if (!this.heard || !this.live) return; const P = this.parts;
    this.to(P.own.g.gain, .95 * own * (1 - .4 * stranger), k); this.to(P.other.g.gain, 1.5 * stranger, stranger ? .12 : .9); this.to(P.floor.g.gain, .95 * work, k); this.to(P.beat.g.gain, .8 + .4 * work, k);
    this.to(P.knock.g.gain, stranger > .5 ? 0 : 1.1 * knock, .02); this.to(P.forged.g.gain, stranger > .5 ? 1.25 * knock : 0, .02);
    this.to(this.low.frequency, 420 * (20 ** Math.max(0, Math.min(1, light))), .9);
  }
  shot(n, vol = 1, at = 0) { if (!this.buf || this.ctx.state !== 'running') return; const [a, d] = this.map.shots[n], s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = this.buf.shots; g.gain.value = vol; s.connect(g).connect(this.fx); s.start(Math.max(this.ctx.currentTime, at), a, d); }
  // The house speaks: one line at a time, and the music drops under it.
  say(n) { const b = this.said[n]; if (!b || this.ctx.state !== 'running') return; const t = this.ctx.currentTime, s = this.ctx.createBufferSource(); this.voice?.stop(); this.voice = s; s.buffer = b; s.connect(this.fx); s.start(t + .05); this.bus.gain.setTargetAtTime(.8, t, .08); this.bus.gain.setTargetAtTime(2.1, t + b.duration, .4); }
  // The spring runs down: slower, lower, further under water. Never a cut.
  unwind(sec = 5) {
    if (!this.live) return; this.live = false; if (!this.heard) return; const t = this.ctx.currentTime;
    for (const { s, g } of Object.values(this.parts)) { s.playbackRate.cancelScheduledValues(t); s.playbackRate.setValueAtTime(1, t); s.playbackRate.exponentialRampToValueAtTime(.22, t + sec); g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t + sec * .72, sec * .1); s.stop(t + sec * 1.5); }
    this.low.frequency.cancelScheduledValues(t); this.low.frequency.setTargetAtTime(150, t, sec * .3); this.parts = {};
  }
  escape() { if (!this.heard) { this.live = false; return 4.1; } const t = this.ctx.currentTime; for (const { s, g } of Object.values(this.parts)) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, .12); s.stop(t + 1); } this.parts = {}; this.live = false; const s = this.ctx.createBufferSource(); const g = this.ctx.createGain(); g.gain.value = 1.9; s.buffer = this.buf.escape; s.connect(g).connect(this.fx); s.start(t + .35); this.tail = s; return 4.5; }
  stop(sec = .6) { if (!this.heard) { this.live = false; return; } const t = this.ctx.currentTime; for (const { s, g } of Object.values(this.parts)) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, sec / 4 + .01); s.stop(t + sec + .1); } this.parts = {}; this.live = false; }
  mute(off) { this.on = !off; if (this.out) this.out.gain.setTargetAtTime(off ? 0 : this.vol, this.ctx.currentTime, .05); }
}
