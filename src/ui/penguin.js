// Berry: an inked cartoon penguin, drawn from a small set of joints that ease between poses.
// Drawn in units where the ground is y = 0 and up is negative. Berry is about 118 units tall and faces right.
const INK = '#100e14', COAT = '#2b2932', COAT_LIT = '#454250', CREAM = '#fff1d6', CREAM_SHADE = '#e6c9b0', ORANGE = '#ff9d1c', ORANGE_SHADE = '#dd6d0c';
// Hands are [x, y]. glasses: 0 on, 1 pushed up, -1 slipped down, 2 gone. eye: eyeball size. open: beak.
const POSES = {
  idle:      { lean: 0, tilt: 0, near: [41, -29], far: [-39, -30], glasses: 0, eye: 1, open: 0, grin: 0.5, brow: 0, prop: 1 },
  listening: { lean: 4, tilt: 7, near: [49, -86], far: [-39, -30], glasses: 1, eye: 1.08, open: 0, grin: 0.2, brow: 0.7, prop: 0 },
  thinking:  { lean: -2, tilt: -7, near: [19, -57], far: [-39, -30], glasses: 0, eye: 1, open: 0, grin: -0.3, brow: 0.3, prop: 0 },
  happy:     { lean: 0, tilt: 3, near: [52, -64], far: [-41, -34], glasses: 0, eye: 1, open: 0.12, grin: 1, brow: 0.3, prop: 0, thumb: 1 },
  music:     { lean: 0, tilt: 0, near: [55, -78], far: [-51, -64], glasses: 0, eye: 1, open: 0.1, grin: 1, brow: 0.2, prop: 0 },
  confused:  { lean: -3, tilt: 11, near: [55, -58], far: [-51, -54], glasses: -1, eye: 1, open: 0.08, grin: -0.6, brow: 1, prop: 0 },
  annoyed:   { lean: -3, tilt: -3, near: [-6, -39], far: [15, -34], glasses: 0, eye: 1, open: 0, grin: -1, brow: -1, prop: 0 },
  shocked:   { lean: -5, tilt: -5, near: [57, -82], far: [-53, -80], glasses: 2, eye: 1.5, open: 1, grin: 0, brow: 1, prop: 0 },
  sleeping:  { lean: -9, tilt: 13, near: [36, -20], far: [-38, -20], glasses: 0, eye: 1, open: 0.05, grin: 0.2, brow: 0, prop: 0, sit: 1 },
  held:      { lean: 0, tilt: 0, near: [55, -86], far: [-52, -86], glasses: 1, eye: 1.35, open: 0.75, grin: 0, brow: 1, prop: 0 },
  leaving:   { lean: 5, tilt: -3, near: [42, -27], far: [-39, -32], glasses: 0, eye: 1, open: 0, grin: -0.4, brow: -0.4, prop: 0, bag: 1 },
};
const KEYS = ['lean', 'tilt', 'glasses', 'eye', 'open', 'grin', 'brow', 'prop', 'thumb', 'sit', 'bag'];
const TALL = 118;

export class Penguin {
  constructor(canvas, { width, height, scale = 1, dpr = globalThis.devicePixelRatio || 1, calm = false }) {
    Object.assign(this, { canvas, W: width, H: height, scale, calm, dpr, mood: 'idle', held: false, talking: false, level: 0, t: 0, lookX: 0.3, lookY: 0, walk: 0, dir: 1, face: 1, squash: 0, squashV: 0, swing: 0, swingV: 0, item: 'juice', sip: 0, puffs: [], bits: [], acc: 0, phase: 0, fall: 0 });
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    if (canvas.style) { canvas.style.width = width + 'px'; canvas.style.height = height + 'px'; }
    this.ctx = canvas.getContext('2d');
    this.v = {}; for (const k of KEYS) this.v[k] = { x: POSES.idle[k] || 0, v: 0 };
    this.near = { x: 27, y: -50, vx: 0, vy: 0 }; this.far = { x: -37, y: -36, vx: 0, vy: 0 };
  }
  get pose() { return this.held ? 'held' : this.mood; }
  get tall() { return TALL * 0.74 * this.scale; }
  poke(v = 5) { this.squashV += v; }
  splat() { this.squashV += 9; for (let i = 0; i < 6; i++) this.bits.push({ x: (i - 2.5) * 10, y: -3, vx: (i - 2.5) * 32, vy: -30 - Math.random() * 30, life: 0.5, kind: 'dust' }); }
  // The body moved by (dx, dy) pixels: waddle in that direction, or swing if being carried.
  push(dx, dy) {
    const k = 1 / (0.74 * this.scale), d = Math.max(-20, Math.min(20, dx * k));
    if (this.held) this.swingV -= d * 0.22; else { this.walk += (Math.min(1, Math.abs(d) * 1.1) - this.walk) * 0.2; this.stride = 0.15; }
    if (Math.abs(d) > 0.3 && !this.held) this.dir = Math.sign(d);
  }
  update(dt) { this.acc = Math.min(this.acc + dt, 0.1); while (this.acc > 1 / 120) { this.step(1 / 120); this.acc -= 1 / 120; } }
  step(h) {
    this.t += h; const p = POSES[this.pose] || POSES.idle, t = this.t, calm = this.calm ? 0.25 : 1;
    const spring = (o, x, k = 170, d = 17) => { o.v += ((x - o.x) * k - o.v * d) * h; o.x += o.v * h; };
    for (const k of KEYS) spring(this.v[k], p[k] || 0, k === 'glasses' ? 120 : 170, k === 'open' ? 24 : 16);
    this.squashV += (-this.squash * 170 - this.squashV * 10) * h; this.squash += this.squashV * h;
    this.swingV += (-this.swing * 38 - this.swingV * 3) * h; this.swing += this.swingV * h; this.swing = Math.max(-0.55, Math.min(0.55, this.swing));
    this.stride = Math.max(0, (this.stride || 0) - h); if (!this.stride) this.walk *= 1 - 7 * h; this.phase += h * 11 * (this.walk > 0.05 ? 1 : 0);
    this.face += ((this.walk > 0.08 || this.pose === 'leaving' ? this.dir : 1) - this.face) * (1 - Math.exp(-14 * h));
    let [nx, ny] = p.near, [fx, fy] = p.far; const w = this.walk;
    const holding = p.prop && this.item, cycle = (t * 0.16) % 1; // a sip or a puff every few seconds
    this.sip += ((holding && cycle < 0.34 ? 1 : 0) - this.sip) * (1 - Math.exp(-7 * h));
    if (holding === 'juice') { ny = -37 - this.sip * 3; nx = 40; } else if (holding === 'beer') { nx = 46 - this.sip * 5; ny = -36 - this.sip * 22; } else if (holding === 'smoke') { nx = 47 - this.sip * 5; ny = -38 - this.sip * 27; }
    if (this.pose === 'music') { ny += Math.sin(t * 12) * 8 * calm; fy -= Math.sin(t * 12) * 8 * calm; nx += Math.sin(t * 6) * 5; fx += Math.sin(t * 6) * 5; }
    if (this.pose === 'held') { ny += Math.sin(t * 19) * 9 * calm; fy += Math.cos(t * 19) * 9 * calm; }
    if (this.pose === 'shocked') { nx += Math.sin(t * 45) * 1.4 * calm; fx += Math.cos(t * 45) * 1.4 * calm; }
    if (this.pose === 'thinking') ny += Math.max(0, Math.sin(t * 7)) * -2.5;
    if (this.talking && !holding && !['annoyed', 'sleeping', 'held', 'leaving'].includes(this.pose)) { nx += Math.sin(t * 7) * 4; ny += Math.sin(t * 9.3) * 6; }
    if (w > 0.08) { fx += Math.sin(this.phase) * 3; fy -= 5 * w; if (!holding) ny -= 5 * w; }
    for (const [o, x, y] of [[this.near, nx, ny], [this.far, fx, fy]]) { o.vx += ((x - o.x) * 150 - o.vx * 16) * h; o.vy += ((y - o.y) * 150 - o.vy * 16) * h; o.x += o.vx * h; o.y += o.vy * h; }
    if (this.item === 'smoke' && p.prop && Math.random() < h * (cycle > 0.34 && cycle < 0.5 ? 9 : 2)) this.puffs.push({ x: 0, y: 0, r: 1.6, life: 1, from: cycle > 0.34 && cycle < 0.5 ? 'beak' : 'tip', drift: Math.random() * 6 });
    if (this.pose === 'sleeping' && Math.random() < h * 0.7) this.bits.push({ x: 24, y: -84, vx: 6, vy: -13, life: 2.2, kind: 'z' });
    if (this.pose === 'music' && Math.random() < h * 1.6) this.bits.push({ x: (Math.random() < 0.5 ? -1 : 1) * 38, y: -86, vx: Math.random() * 10 - 5, vy: -18, life: 1.4, kind: 'note' });
    if (this.pose === 'shocked' && Math.random() < h * 5) this.bits.push({ x: (Math.random() < 0.5 ? -1 : 1) * 28, y: -104, vx: (Math.random() - 0.5) * 70, vy: -34, life: 0.7, kind: 'sweat' });
    for (const q of this.puffs) { q.life -= h * 0.45; q.r += h * 4; q.y -= h * 15; q.x += Math.sin(t * 2 + q.drift) * h * 7 + h * 3; }
    for (const q of this.bits) { q.life -= h; q.x += q.vx * h; q.y += q.vy * h; if (q.kind === 'sweat') q.vy += 160 * h; }
    this.puffs = this.puffs.filter((q) => q.life > 0).slice(-40); this.bits = this.bits.filter((q) => q.life > 0);
  }

  draw() {
    const c = this.ctx, v = (k) => this.v[k].x, t = this.t, calm = this.calm ? 0.25 : 1, k = 0.74 * this.scale * this.dpr;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.canvas.width, this.canvas.height); c.lineJoin = c.lineCap = 'round';
    const ox = (this.W * this.dpr) / 2, oy = this.H * this.dpr - 9 * this.dpr;
    const waddle = Math.sin(this.phase) * Math.min(1, this.walk * 1.5) * 0.12 * calm, hop = Math.abs(Math.cos(this.phase)) * Math.min(1, this.walk * 1.5) * 3 * calm;
    const beat = this.pose === 'music' ? Math.sin(t * 6) * 0.08 * calm : 0, bounce = this.pose === 'music' ? Math.abs(Math.sin(t * 6)) * 5 * calm : 0;
    const sit = v('sit'), sy = Math.max(0.6, Math.min(1.3, 1 - this.squash * 0.5 + Math.sin(t * 2.2) * 0.009 * calm)), sx = 1 / Math.sqrt(sy);
    if (!this.held) { c.setTransform(k, 0, 0, k * 0.2, ox, oy); const g = c.createRadialGradient(0, 0, 6, 0, 0, 44); g.addColorStop(0, '#0007'); g.addColorStop(1, '#0000'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 44, 0, 7); c.fill(); }
    c.setTransform(k, 0, 0, k, ox, oy);
    if (this.held) { c.translate(0, -TALL - 14); c.rotate(this.swing); c.translate(0, TALL - 4); }
    const f = Math.abs(this.face) < 0.15 ? 0.15 * Math.sign(this.face || 1) : this.face; c.scale(f, 1);
    c.save();

    // feet
    const foot = (x, lift, kick) => { c.save(); c.translate(x, -4 - lift); c.rotate(kick); c.scale(1.22, 1.22); this.shape(() => { c.moveTo(-11, 2); c.bezierCurveTo(-13, -8, 6, -11, 14, -3); c.quadraticCurveTo(19, -1, 17, 3); c.quadraticCurveTo(13, 4, 11, 2); c.quadraticCurveTo(9, 6, 4, 3); c.quadraticCurveTo(0, 6, -4, 3); c.quadraticCurveTo(-9, 5, -11, 2); }, ORANGE, 3); c.restore(); };
    const stride = Math.sin(this.phase) * Math.min(1, this.walk * 1.6), dangle = this.held ? Math.sin(t * 15) * 0.35 : 0;
    const feet = () => {
      foot(-15 + stride * 7, Math.max(0, -Math.cos(this.phase)) * 6 * Math.min(1, this.walk * 1.6) + (this.held ? -7 : 0), dangle - sit * 0.5);
      foot(14 - stride * 7 + sit * 9, Math.max(0, Math.cos(this.phase)) * 6 * Math.min(1, this.walk * 1.6) + (this.held ? -7 : 0), -dangle - sit * 0.7);
    };
    if (sit < 0.5) feet();

    c.save();
    c.translate(0, -5 - hop - bounce + sit * 4); c.rotate(waddle + beat + (v('lean') * Math.PI) / 180 * 0.6 - this.swing * 0.2); c.scale(sx * (1 + sit * 0.05), sy * (1 - sit * 0.07));
    const hx = v('lean') * 0.9 + v('tilt') * 0.35;
    // tail and the far flipper sit behind the body
    this.shape(() => { c.moveTo(-26, -20); c.quadraticCurveTo(-42, -12, -45, -3); c.quadraticCurveTo(-32, -2, -20, -8); }, COAT, 3.6);
    if (v('bag') < 0.5 && this.pose !== 'annoyed') this.flipper(-27, -57, this.far, -1);

    // body
    const body = () => { c.moveTo(-32, -24); c.bezierCurveTo(-38, -48, -30 + hx * 0.5, -60, -29 + hx, -82); c.bezierCurveTo(-29 + hx, -106, -16 + hx, -TALL, hx, -TALL); c.bezierCurveTo(17 + hx, -TALL, 30 + hx, -106, 29 + hx, -82); c.bezierCurveTo(30 + hx * 0.5, -60, 39, -48, 33, -24); c.bezierCurveTo(30, -4, 17, -3, 0, -3); c.bezierCurveTo(-17, -3, -30, -4, -32, -24); c.closePath(); };
    this.shape(body, COAT, 4.4);
    c.save(); c.beginPath(); body(); c.clip();
    c.strokeStyle = COAT_LIT; c.lineWidth = 5; c.beginPath(); c.moveTo(-24 + hx, -78); c.bezierCurveTo(-23 + hx, -99, -13 + hx, -110, 1 + hx, -111); c.stroke();
    // belly and face are one cream shape with an ink edge
    const cream = [() => c.ellipse(6, -29, 25, 29, 0.05, 0, 7), () => { c.moveTo(-9 + hx, -76); c.quadraticCurveTo(-16, -56, -18, -36); c.lineTo(28, -36); c.quadraticCurveTo(29, -58, 25 + hx, -76); c.closePath(); }, () => c.ellipse(-6 + hx, -82, 15.5, 18.5, -0.1, 0, 7), () => c.ellipse(17 + hx, -82, 13, 17.5, 0.1, 0, 7)];
    c.strokeStyle = INK; c.lineWidth = 5; for (const s of cream) { c.beginPath(); s(); c.stroke(); } c.fillStyle = CREAM; for (const s of cream) { c.beginPath(); s(); c.fill(); }
    c.save(); c.beginPath(); for (const s of cream) { const q = new Path2D(); void q; s(); c.closePath(); } c.clip();
    c.fillStyle = CREAM_SHADE; c.globalAlpha = 0.75; c.beginPath(); c.ellipse(14, -5, 34, 11, -0.12, 0, 7); c.fill(); c.beginPath(); c.ellipse(9 + hx, -63, 19, 5.5, 0.08, 0, 7); c.fill(); c.restore();
    c.restore(); c.strokeStyle = INK; c.lineWidth = 4.4; c.beginPath(); body(); c.stroke();

    this.head(c, hx, v, t);
    if (this.pose === 'annoyed') this.flipper(-27, -55, this.far, 1);
    if (v('bag') > 0.4) this.suitcase(c);
    this.flipper(30, -55, this.near, 1, v('thumb') || 0);
    if (this.item && v('prop') > 0.35) this.prop(c, hx, this.item, v('prop'));
    c.restore();
    if (sit >= 0.5) feet();
    c.restore();
    for (const q of this.puffs) { const x = (q.from === 'tip' ? this.near.x + 5 : 36) + q.x, y = (q.from === 'tip' ? this.near.y - 13 : -72) + q.y; c.globalAlpha = q.life * 0.4; c.fillStyle = '#e9e6e2'; c.beginPath(); c.arc(x, y, q.r, 0, 7); c.fill(); } c.globalAlpha = 1;
    for (const q of this.bits) this.bit(c, q);
  }
  shape(path, fill, line) { const c = this.ctx; c.beginPath(); path(); c.fillStyle = fill; c.fill(); c.strokeStyle = INK; c.lineWidth = line; c.stroke(); }
  flipper(x, y, hand, bend, thumb = 0) {
    const c = this.ctx, dx = hand.x - x, dy = hand.y - y, len = Math.hypot(dx, dy) || 1, slack = Math.max(0, 34 - len) * 0.6 + 5, mx = (x + hand.x) / 2 + (-dy / len) * -slack * bend, my = (y + hand.y) / 2 + (dx / len) * slack * bend + 3;
    const limb = (grow, color) => { c.strokeStyle = c.fillStyle = color; for (let i = 0; i <= 16; i++) { const u = i / 16, w = 1 - u, r = 7.6 - u * 2.3 + Math.sin(u * 3.1) * 0.9; c.beginPath(); c.arc(w * w * x + 2 * w * u * mx + u * u * hand.x, w * w * y + 2 * w * u * my + u * u * hand.y, r + grow, 0, 7); c.fill(); } };
    limb(2.2, INK);
    if (thumb > 0.2) { c.strokeStyle = INK; c.lineWidth = 10.5; c.beginPath(); c.moveTo(hand.x, hand.y - 2); c.lineTo(hand.x - 1, hand.y - 2 - 13 * thumb); c.stroke(); }
    limb(0, COAT);
    if (thumb > 0.2) { c.strokeStyle = COAT; c.lineWidth = 6.4; c.beginPath(); c.moveTo(hand.x, hand.y); c.lineTo(hand.x - 1, hand.y - 2 - 13 * thumb); c.stroke(); }
    c.strokeStyle = COAT_LIT; c.lineWidth = 2; c.beginPath(); c.moveTo((x + mx) / 2 - 2 * bend, (y + my) / 2 - 2); c.quadraticCurveTo(mx - 2 * bend, my - 2, (mx + hand.x) / 2 - 2 * bend, (my + hand.y) / 2 - 1); c.stroke();
  }
  head(c, hx, v, t) {
    c.save(); c.translate(5 + hx, -84); c.rotate((v('tilt') * Math.PI) / 180);
    const off = v('glasses'), size = v('eye'), big = Math.max(0, size - 1.1), asleep = this.pose === 'sleeping', shut = this.blinking || asleep;
    // eyes, visible whenever the glasses are not covering them
    if (Math.abs(off) > 0.12) for (const [ex, r, i] of [[-10, 8.6, 0], [12, 8, 1]]) {
      const R = r * size, y = -1 - big * 9; c.beginPath(); c.arc(ex + (i ? big * 4 : -big * 4), y, R, 0, 7); c.fillStyle = '#fffdf6'; c.fill(); c.strokeStyle = INK; c.lineWidth = 2.6; c.stroke();
      const cx = ex + (i ? big * 4 : -big * 4);
      if (shut) { c.fillStyle = COAT; c.beginPath(); c.arc(cx, y, R, 0, 7); c.fill(); c.stroke(); }
      else { const pr = big > 0.15 ? 2.1 : 3.7, lx = cx + this.lookX * R * 0.42, ly = y + this.lookY * R * 0.4; c.fillStyle = INK; c.beginPath(); c.arc(lx, ly, pr, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(lx - pr * 0.35, ly - pr * 0.4, pr * 0.34, 0, 7); c.fill();
        if (big > 0.2) { c.strokeStyle = INK; c.lineWidth = 1.2; c.beginPath(); c.arc(cx, y, R + 3.4, 0.7, 2.3); c.stroke(); }
        else if (off > 0 === false) { c.save(); c.beginPath(); c.arc(cx, y, R, 0, 7); c.clip(); c.fillStyle = COAT; c.fillRect(cx - R, y - R, R * 2, R * 0.75); c.strokeRect(cx - R - 3, y - R - 5, R * 2 + 6, R * 0.75 + 5); c.restore(); } }
    }
    const br = v('brow'); // eyebrows
    if (Math.abs(br) > 0.15) { const lift = off > 0.5 ? -13 - big * 14 : -17; c.strokeStyle = INK; c.lineWidth = 3.4; c.beginPath(); c.moveTo(-18, lift - Math.max(0, br) * 3 + (br < 0 ? 0 : 1)); c.lineTo(-5, lift - Math.max(0, br) * 2 - Math.min(0, br) * 6); c.moveTo(6, lift - Math.max(0, br) * 5 - Math.min(0, br) * 6); c.lineTo(19, lift - Math.max(0, br) * 6); if (off < 0.6 || off > 1.4) c.stroke(); }

    // beak
    let open = v('open'); if (this.talking) open = this.amp == null ? 0.16 + Math.abs(Math.sin(t * 13) + Math.sin(t * 21) * 0.5) * 0.3 : 0.06 + Math.min(1, this.amp) * 0.6;
    const grin = v('grin'), o = open * 21, suck = this.sip * 1.5 * v('prop');
    if (o > 1) {
      this.shape(() => { c.moveTo(-6, 10); c.quadraticCurveTo(-7, 14 + o * 1.05, 7, 16 + o); c.quadraticCurveTo(21, 15 + o * 0.9, 21, 12); c.closePath(); }, ORANGE_SHADE, 3);
      c.save(); c.beginPath(); c.moveTo(-3, 10); c.quadraticCurveTo(-4, 11 + o * 0.95, 7, 12.5 + o * 0.93); c.quadraticCurveTo(18, 11 + o * 0.8, 18, 11); c.closePath(); c.fillStyle = '#26070d'; c.fill(); c.clip(); c.fillStyle = '#e2464b'; c.beginPath(); c.ellipse(8, 12 + o * 0.98, 7, 3 + o * 0.3, -0.15, 0, 7); c.fill(); c.restore();
    } else this.shape(() => { c.moveTo(-5, 11); c.quadraticCurveTo(4, 19 + grin, 17, 14); c.closePath(); }, ORANGE_SHADE, 3);
    this.shape(() => { c.moveTo(-8, 11 - grin * 2); c.bezierCurveTo(-4, 3, 2, 1 - open * 3, 6, 1 - open * 3); c.bezierCurveTo(16, 2, 25 + suck, 8, 25 + suck, 14 - grin); c.quadraticCurveTo(14, 12 + grin * 2.4, 7, 13 + grin * 1.4); c.quadraticCurveTo(-2, 14 + grin, -8, 11 - grin * 2); }, ORANGE, 3);
    c.strokeStyle = '#ffd68a'; c.lineWidth = 2; c.beginPath(); c.moveTo(4, 5 - open * 3); c.quadraticCurveTo(10, 5, 14, 7); c.stroke(); c.fillStyle = INK; c.beginPath(); c.ellipse(9, 5.4 - open * 2, 1.4, 0.8, 0.4, 0, 7); c.fill();

    // sunglasses
    if (off < 1.9) {
      c.save(); c.globalAlpha = Math.max(0, Math.min(1, (1.9 - off) * 2.5)); const gone = Math.max(0, off - 1), up = Math.min(1, Math.max(0, off));
      c.translate(gone * 26, -up * 19 + Math.max(0, -off) * 8 - gone * 38); c.rotate(0.05 - up * 0.1 + Math.max(0, -off) * 0.16 + gone * 1.6);
      c.strokeStyle = INK; c.lineWidth = 5; c.beginPath(); c.moveTo(-22, -5); c.lineTo(-33 - hx * 0.1, -7); c.stroke();
      const lens = (x, w) => { this.shape(() => { c.moveTo(x - w, -9); c.lineTo(x + w, -9); c.quadraticCurveTo(x + w + 1.5, 3, x + w * 0.62, 8); c.quadraticCurveTo(x, 10, x - w * 0.62, 8); c.quadraticCurveTo(x - w - 1.5, 3, x - w, -9); }, '#17151c', 3.6); c.save(); c.clip(); c.strokeStyle = '#7d7a8c'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(x - w * 0.55, 7); c.lineTo(x - w * 0.02, -7); c.stroke(); c.lineWidth = 1.5; c.beginPath(); c.moveTo(x - w * 0.12, 7); c.lineTo(x + w * 0.38, -7); c.stroke(); c.restore(); };
      lens(-11.5, 11); lens(13, 10); c.strokeStyle = INK; c.lineWidth = 5; c.beginPath(); c.moveTo(-23, -9); c.lineTo(24, -9); c.stroke(); c.strokeStyle = '#4b4858'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-20, -10); c.lineTo(21, -10); c.stroke(); c.restore();
    }
    if (this.pose === 'music') { c.strokeStyle = INK; c.lineWidth = 7; c.beginPath(); c.arc(-3, -6, 31, Math.PI * 1.02, Math.PI * 1.98); c.stroke(); c.strokeStyle = '#e8414b'; c.lineWidth = 3.4; c.stroke(); this.shape(() => c.ellipse(-33, -3, 6.5, 11, 0, 0, 7), '#e8414b', 3); this.shape(() => c.ellipse(27, -3, 5, 10, 0, 0, 7), '#e8414b', 3); }
    if (this.pose === 'listening') { c.strokeStyle = '#fff'; c.lineWidth = 5; c.globalAlpha = 0.95; for (let i = 0; i < 2; i++) { const r = 11 + i * 7 + this.level * 4; c.strokeStyle = INK; c.lineWidth = 5.4; c.beginPath(); c.arc(31, -4, r, -0.75, 0.75); c.stroke(); c.strokeStyle = this.level > 0.12 + i * 0.2 ? '#ffd24a' : '#fff1d6'; c.lineWidth = 2.6; c.stroke(); } c.globalAlpha = 1; }
    if (this.pose === 'confused') { c.font = '900 30px "Segoe UI", sans-serif'; c.strokeStyle = INK; c.lineWidth = 7; c.save(); c.translate(27, -30 + Math.sin(t * 4) * 2); c.rotate(0.18); c.strokeText('?', 0, 0); c.fillStyle = '#ffd24a'; c.fillText('?', 0, 0); c.restore(); }
    c.restore();
  }
  prop(c, hx, item, a) {
    const { x, y } = this.near; c.save(); c.globalAlpha = Math.min(1, a * 1.4);
    if (item === 'juice') {
      const mouth = [28 + hx, -70]; c.strokeStyle = INK; c.lineWidth = 5; c.beginPath(); c.moveTo(x + 8, y - 17); c.lineTo(x + 8, y - 27); c.lineTo(mouth[0], mouth[1]); c.stroke(); c.strokeStyle = '#fff'; c.lineWidth = 2.2; c.stroke();
      c.translate(x + 3, y - 1); c.rotate(0.07); const s = 1 - this.sip * 0.06;
      this.shape(() => { c.moveTo(11 * s, -17); c.lineTo(17, -20); c.lineTo(17, 13); c.lineTo(11, 17); }, '#e88b0c', 3); this.shape(() => { c.moveTo(-11 * s, -17); c.lineTo(-5, -20); c.lineTo(17, -20); c.lineTo(11, -17); c.closePath(); }, '#ffe9a6', 3);
      this.shape(() => { c.moveTo(-11, -17); c.lineTo(11, -17); c.quadraticCurveTo(11 * s - this.sip, 0, 11, 17); c.lineTo(-11, 17); c.quadraticCurveTo(-11 * s + this.sip, 0, -11, -17); }, '#ffc21f', 3);
      c.fillStyle = '#1f9148'; c.fillRect(-9.5, -15, 19, 6.5); c.fillStyle = '#fff'; c.font = '900 5.4px "Segoe UI", sans-serif'; c.textAlign = 'center'; c.save(); if (this.face < 0) c.scale(-1, 1); c.fillText('MANGO', 0, -9.8); c.restore(); c.fillStyle = '#ff7a1a'; c.beginPath(); c.ellipse(0, 2, 7.5, 6, -0.5, 0, 7); c.fill(); c.fillStyle = '#ffb04a'; c.beginPath(); c.ellipse(-2, 0, 2.8, 2, -0.5, 0, 7); c.fill(); c.fillStyle = '#1f9148'; c.beginPath(); c.ellipse(5, -5, 3.6, 1.6, -0.5, 0, 7); c.fill();
    } else if (item === 'beer') {
      c.translate(x + 4, y - 3); c.rotate(0.05 - this.sip * 0.55);
      this.shape(() => { c.moveTo(-9, -17); c.lineTo(11, -17); c.lineTo(9, 15); c.lineTo(-7, 15); c.closePath(); }, '#fff6dd', 3); c.fillStyle = '#f0a01e'; c.beginPath(); c.moveTo(-7, -13); c.lineTo(9, -13); c.lineTo(7.4, 12); c.lineTo(-5.4, 12); c.closePath(); c.fill(); c.fillStyle = '#ffd473'; c.fillRect(-4, -10, 3, 19);
      this.shape(() => { c.moveTo(-10, -13); c.bezierCurveTo(-17, -18, -10, -26, -4, -23); c.bezierCurveTo(0, -30, 9, -27, 9, -22); c.bezierCurveTo(17, -22, 16, -13, 11, -13); c.quadraticCurveTo(10, -7, 7, -12); c.quadraticCurveTo(3, -10, 0, -13); c.quadraticCurveTo(-3, -4, -6, -12); c.closePath(); }, '#fffdf6', 2.8);
    } else {
      c.translate(x + 2, y - 8); c.rotate(-0.5 + this.sip * 0.15); c.strokeStyle = INK; c.lineWidth = 6.6; c.beginPath(); c.moveTo(-8, 0); c.lineTo(13, 0); c.stroke(); c.strokeStyle = '#fff'; c.lineWidth = 3.6; c.beginPath(); c.moveTo(-2, 0); c.lineTo(11, 0); c.stroke(); c.strokeStyle = '#d98d45'; c.beginPath(); c.moveTo(-8, 0); c.lineTo(-3, 0); c.stroke(); c.strokeStyle = this.sip > 0.5 ? '#ff5a1f' : '#c9401c'; c.beginPath(); c.moveTo(13, 0); c.lineTo(13.4, 0); c.stroke();
    }
    c.restore();
    if (item !== 'smoke') { c.save(); c.globalAlpha = Math.min(1, a * 1.4); c.strokeStyle = INK; c.lineWidth = 11; c.beginPath(); c.moveTo(x - 9, y + 4); c.quadraticCurveTo(x - 3, y + 8, x + 5, y + 5); c.stroke(); c.strokeStyle = COAT; c.lineWidth = 6.6; c.stroke(); c.restore(); }
  }
  suitcase(c) { const { x, y } = this.near; c.save(); c.translate(x + 1, y + 13 + Math.sin(this.phase) * 1.2); c.strokeStyle = INK; c.lineWidth = 3.4; c.strokeRect(-5, -14, 10, 7); this.shape(() => c.roundRect(-16, -8, 32, 21, 4), '#c25b3a', 3); c.fillStyle = '#e9b04a'; c.fillRect(-10, -6.4, 4, 18); c.fillRect(6, -6.4, 4, 18); c.restore(); }
  bit(c, q) {
    c.globalAlpha = Math.min(1, q.life * 2);
    if (q.kind === 'dust') { c.fillStyle = '#d8cfc4'; c.beginPath(); c.arc(q.x, q.y, 3 + (0.5 - q.life) * 8, 0, 7); c.fill(); }
    else if (q.kind === 'sweat') this.shape(() => { c.moveTo(q.x, q.y - 6); c.quadraticCurveTo(q.x + 5, q.y + 1, q.x, q.y + 3); c.quadraticCurveTo(q.x - 5, q.y + 1, q.x, q.y - 6); }, '#8fd8ff', 1.8);
    else { c.save(); c.translate(q.x, q.y); if (this.face < 0) c.scale(-1, 1); c.font = `900 ${q.kind === 'z' ? 12 + (2.2 - q.life) * 5 : 17}px "Segoe UI", sans-serif`; c.strokeStyle = INK; c.lineWidth = 5; const s = q.kind === 'z' ? 'z' : '♪'; c.strokeText(s, 0, 0); c.fillStyle = q.kind === 'z' ? '#fff1d6' : '#ffd24a'; c.fillText(s, 0, 0); c.restore(); }
    c.globalAlpha = 1;
  }
}
