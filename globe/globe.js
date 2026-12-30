// One Note: the globe. Lays the lit rooms over the dark house, so the light seems to walk.
// const g = await Globe(canvas, 'globe/');  g.set({room:'loft', light:.6, items:{loft:'chest'}, boards:{kitchen:'26--'}, door:'frozen'})
// room: passage kitchen sleeping loft storeroom smithy, or null when the light is out
// items: per room: chest chestopen lamp lampon board     door: frozen thawed open     light: 0 to 1
async function Globe(canvas, path = '') {
  const L = await (await fetch(path + 'layout.json')).json();
  const load = f => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = path + f; });
  const [base, atlas] = await Promise.all([load('base.webp'), load('atlas.webp')]);
  try { await document.fonts.load('40px "Five Sticks"', '0-9'); } catch (e) {}
  const [W, H] = L.size, x = canvas.getContext('2d'), still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  canvas.width = W; canvas.height = H;
  const rooms = Object.keys(L.rooms), S = { room: null, light: 1, items: {}, boards: {}, door: 'frozen' }, lit = Object.fromEntries(rooms.map(r => [r, 0]));
  const [cx, cy, cr] = [W / 2, 610, 520];
  const flakes = Array.from({ length: 70 }, (_, i) => ({ a: Math.random() * 7, x: Math.random(), y: Math.random(), v: .010 + Math.random() * .022, r: .7 + Math.random() * 1.5, d: Math.random() * 6 }));
  const put = n => { const c = L.crops[n]; if (c) x.drawImage(atlas, c[4], c[5], c[2] - c[0], c[3] - c[1], c[0], c[1], c[2] - c[0], c[3] - c[1]); };
  // a soft dark shape for each room: the doll stays solid while its light sinks
  const shade = Object.fromEntries(rooms.map(r => { const c = L.crops[r + '-lit'], o = document.createElement('canvas'); o.width = c[2] - c[0]; o.height = c[3] - c[1]; const q = o.getContext('2d'); q.drawImage(atlas, c[4], c[5], o.width, o.height, 0, 0, o.width, o.height); q.globalCompositeOperation = 'source-in'; q.fillStyle = '#060302'; q.fillRect(0, 0, o.width, o.height); return [r, o]; }));
  let glow = 1;
  const board = (r, a) => { const t = S.boards[r], p = L.item[r]; if (!t || !p) return; x.globalAlpha = a; x.fillStyle = '#170802'; x.font = '27px "Five Sticks"'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, p[0], p[1] + 1); };
  let last = 0, alive = true;
  function frame(t) {
    if (!alive) return; const dt = Math.min(.05, (t - last) / 1000 || 0); last = t;
    x.globalAlpha = 1; x.drawImage(base, 0, 0);
    const flick = still ? 1 : 1 - .05 * Math.abs(Math.sin(t / 310) * Math.sin(t / 127 + 1)) - .03 * Math.sin(t / 71) ** 2;
    glow += (S.light - glow) * Math.min(1, dt * 2.5);
    for (const r of rooms) {
      const goal = S.room === r ? 1 : 0; lit[r] += (goal - lit[r]) * Math.min(1, dt * (goal > lit[r] ? 5 : 3.4)); if (lit[r] < .004) lit[r] = 0;
      const i = r === 'passage' ? (S.door === 'frozen' ? null : S.door) : S.items[r];
      x.globalAlpha = 1; if (i) put(`${r}-dark-${i}`); if (i === 'board') board(r, .55);
      if (lit[r]) { x.globalAlpha = lit[r]; put(r + '-lit'); if (i) put(`${r}-lit-${i}`); if (i === 'board') board(r, .9 * lit[r]); const d = .62 * (1 - glow * flick) * lit[r] * (i === 'lampon' ? .4 : 1); if (d > .003) { x.globalAlpha = d; x.drawImage(shade[r], L.crops[r + '-lit'][0], L.crops[r + '-lit'][1]); } }
    }
    x.globalAlpha = .75; x.fillStyle = '#e8f3f8'; x.beginPath();
    for (const f of flakes) { if (!still) { f.y += f.v * dt * 2.2; if (f.y > 1) { f.y = 0; f.x = Math.random(); } } const fx = cx - cr + 2 * cr * f.x + 9 * Math.sin(t / 1400 + f.d), fy = cy - cr + 2 * cr * f.y; if ((fx - cx) ** 2 + (fy - cy) ** 2 < (cr - 14) ** 2) { x.moveTo(fx + f.r, fy); x.arc(fx, fy, f.r, 0, 7); } }
    x.fill(); x.globalAlpha = 1; requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return { set(o) { Object.assign(S, o); }, layout: L, stop() { alive = false; } };
}
