// Berry's Loft. The room is rendered once with many soft light samples and kept as a picture with depth,
// so an idle desktop costs almost nothing. Berry and a few screens are drawn on top every frame.
const canvas = document.getElementById('c'), tip = document.getElementById('tip'), bubble = document.getElementById('bubble');
const still = new THREE.Scene(), live = new THREE.Scene();
const gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; gl.autoClear = false; gl.toneMapping = THREE.NoToneMapping;
const R = buildRoom(still);
const prefs = { time: 0, clock: true, curtains: true, lamp: null, keepLamp: false, disc: 0, zoom: 1, shiftX: 0, shiftY: 0, fps: 30, quality: 1, samples: 72, pc: 0, player: 0, notebook: 0 };
// How the room looks at each part of the day. Following the clock blends smoothly between these.
const LOOK = {
  golden: { name: 'Golden hour', sun: '#ff8a35', sunI: 15, from: [-4.4, 3.7, -8], sky: '#ffcfa6', skyI: 1.75, fill: 0.2, win: ['#f08a4e', '#ffd98a'], winI: 1.5, bg: ['#6a3c26', '#23110d'], tint: '#ffdfb8', lamps: 0.3, stars: 0, haze: '#ff9a45', hazeI: 0.27, sheer: 0.42 },
  day: { name: 'Daylight', sun: '#fff1dc', sunI: 6.5, from: [2.6, 7, -8], sky: '#e3eeff', skyI: 2.9, fill: 0.38, win: ['#8ec5ee', '#f3fafc'], winI: 1.7, bg: ['#6b5f58', '#332b28'], tint: '#ffffff', lamps: 0, stars: 0, haze: '#fff3dc', hazeI: 0.08, sheer: 0.24 },
  dusk: { name: 'Dusk', sun: '#ff6248', sunI: 2.6, from: [-5, 2.6, -8], sky: '#9a83cc', skyI: 1.05, fill: 0.13, win: ['#3c3470', '#f0795e'], winI: 1.05, bg: ['#32223a', '#110b1a'], tint: '#d9b9c8', lamps: 0.85, stars: 0.25, haze: '#e0607a', hazeI: 0.16, sheer: 0.18 },
  night: { name: 'Night', sun: '#7f9dff', sunI: 0.8, from: [3, 6, -8], sky: '#4c62a6', skyI: 0.34, fill: 0.045, win: ['#0b1130', '#26376b'], winI: 0.9, bg: ['#0f111d', '#040508'], tint: '#c2b2ae', lamps: 1, stars: 1, haze: '#3a4f9a', hazeI: 0.05, sheer: 0.02 },
};
const FIXED = ['golden', 'day', 'dusk', 'night'];
const DAY = [[0, 'night'], [5.5, 'night'], [6.5, 'golden'], [8.5, 'day'], [15.5, 'day'], [17, 'golden'], [18.2, 'golden'], [19, 'dusk'], [20, 'night'], [24, 'night']];
const mixC = (a, b, k) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();
function blend(a, b, k) { if (k <= 0) return a; if (k >= 1 || a === b) return b; const o = { name: k < 0.5 ? a.name : b.name }; for (const p of Object.keys(a)) { const x = a[p], y = b[p]; if (p === 'name') continue; o[p] = typeof x === 'number' ? x + (y - x) * k : typeof x === 'string' ? mixC(x, y, k) : x.map((v, i) => (typeof v === 'number' ? v + (y[i] - v) * k : mixC(v, y[i], k))); } return o; }
let testHour = null, look = LOOK.golden, lookKey = '';
function lookNow() {
  if (!prefs.clock) return LOOK[FIXED[prefs.time]];
  const d = new Date(), h = testHour ?? Math.floor((d.getHours() * 60 + d.getMinutes()) / 5) / 12; let i = 0; while (i < DAY.length - 2 && h >= DAY[i + 1][0]) i++;
  const [t0, a] = DAY[i], [t1, b] = DAY[i + 1]; return blend(LOOK[a], LOOK[b], (h - t0) / (t1 - t0));
}
const lampOn = () => prefs.lamp ?? (prefs.keepLamp || look.lamps > 0.5);
const lin = (c) => new THREE.Color(c);

// ---- lights ----
const lamp = (color, power, x, y, z, reach) => { const l = new THREE.PointLight(color, power, reach, 1.6); l.position.set(x, y, z); still.add(l); return l; };
const shadowed = (size) => { const l = new THREE.DirectionalLight('#fff', 1); l.castShadow = true; l.shadow.mapSize.set(size, size); const c = l.shadow.camera; c.left = c.bottom = -9; c.right = c.top = 9; c.near = 1; c.far = 34; l.shadow.bias = -0.0006; l.shadow.normalBias = 0.025; still.add(l, l.target); l.target.position.set(0.4, 0.6, 0); return l; };
const sun = shadowed(2048), sky = shadowed(1024), ambient = new THREE.HemisphereLight('#fff', '#a9785a', 0.3); still.add(ambient);
const deskLamp = lamp('#ff9a55', 0, -4.2, 1.42, -3.0, 5), discLamp = lamp('#ff6fa6', 0, 0.1, 1.95, -2.7, 5), warm1 = lamp('#ffb070', 0, 3.6, 1.6, 0.6, 7), warm2 = lamp('#ffb070', 0, -3.4, 3.1, 1.8, 6), redLamp = lamp('#ff7a50', 0, 3.72, 1.75, -2.55, 4);

// ---- camera and render targets ----
const cam = new THREE.PerspectiveCamera(21, 1, 5, 60), AZ = 0.735, EL = 0.6, aim = new THREE.Vector3(0.75, 0.95, 0.2);
let W = 0, Hh = 0, PR = 1, sample, sums = [], depth, front = 0, n = 0, fade = 1, dirty = true;
const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = (m) => { const s = new THREE.Scene(); const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; s.add(q); return s; };
const vs = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const addM = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: 'varying vec2 u; uniform sampler2D t; uniform float k; void main(){ gl_FragColor = min(texture2D(t, u), vec4(30.)) * k; }', uniforms: { t: { value: null }, k: { value: 1 } }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, depthTest: false, depthWrite: false, transparent: true });
const outM = new THREE.ShaderMaterial({ vertexShader: vs, depthTest: true, depthFunc: THREE.AlwaysDepth, uniforms: { a: { value: null }, b: { value: null }, d: { value: null }, f: { value: 1 }, c0: { value: lin('#fff') }, c1: { value: lin('#000') }, p0: { value: lin('#fff') }, p1: { value: lin('#000') }, asp: { value: 1.7 }, hz: { value: new THREE.Vector3() }, hp: { value: new THREE.Vector2(0.5, 0.6) }, mid: { value: new THREE.Vector2(0.5, 0.5) } },
  fragmentShader: `varying vec2 u; uniform sampler2D a, b, d; uniform float f, asp; uniform vec3 c0, c1, p0, p1; uniform vec2 mid, hp; uniform vec3 hz;
  vec3 aces(vec3 x){ x *= .82; return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.); }
  void main(){ vec4 s = mix(texture2D(a,u), texture2D(b,u), f); vec2 q = (u-mid)*vec2(asp,1.); float r = smoothstep(.05, 1.05, length(q*vec2(.8,1.)+vec2(0.,-.12)));
    vec3 bg = mix(mix(p0,p1,r), mix(c0,c1,r), f); vec2 g = (u-mid-vec2(.0,-.33))*vec2(asp*.62,2.1); bg *= 1. - .34*exp(-dot(g,g)*7.);
    vec3 col = aces(s.rgb) ; col = mix(bg, col / max(s.a,.001) * step(.001,s.a), clamp(s.a,0.,1.)); vec2 hd = (u-hp)*vec2(asp,1.2); col += hz * mix(.2, 1., clamp(s.a,0.,1.)) * exp(-dot(hd,hd)*4.5) * (1.-col); col = pow(col, vec3(1./2.2));
    col *= 1. - .16*dot(q,q); float h = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233)))*43758.5453); gl_FragColor = vec4(col + (h-.5)/255., 1.); gl_FragDepth = texture2D(d,u).r; }` });
const addScene = quad(addM), outScene = quad(outM);

function size() {
  const w = innerWidth, h = innerHeight; if (!w || !h) return; PR = Math.min(devicePixelRatio || 1, Math.sqrt((2.3e6 * prefs.quality) / (w * h)));
  gl.setPixelRatio(PR); gl.setSize(w, h, false); W = Math.round(w * PR); Hh = Math.round(h * PR);
  for (const t of [sample, ...sums, depth]) t?.dispose(); const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  sample = new THREE.WebGLRenderTarget(W, Hh, o); sums = [0, 1].map(() => new THREE.WebGLRenderTarget(W, Hh, { ...o, type: THREE.FloatType, depthBuffer: false })); depth = new THREE.WebGLRenderTarget(W, Hh, { depthTexture: new THREE.DepthTexture(W, Hh, THREE.FloatType) });
  aimCamera(); fade = 1; front = 0; n = 0; dirty = true; first = true;
}
let first = true;
function aimCamera() {
  cam.aspect = innerWidth / innerHeight; const far = 33.5 * Math.max(1, 1.45 / cam.aspect) / prefs.zoom;
  cam.position.set(Math.sin(AZ) * Math.cos(EL), Math.sin(EL), Math.cos(AZ) * Math.cos(EL)).multiplyScalar(far).add(aim); cam.lookAt(aim); cam.clearViewOffset();
  if (prefs.shiftX || prefs.shiftY) cam.setViewOffset(innerWidth, innerHeight, (-prefs.shiftX / 100) * innerWidth, (prefs.shiftY / 100) * innerHeight, innerWidth, innerHeight);
  cam.updateProjectionMatrix(); cam.updateMatrixWorld(); outM.uniforms.asp.value = cam.aspect; { const w = new THREE.Vector3(-0.6, 1.9, -3.9).project(cam); outM.uniforms.hp.value.set((w.x + 1) / 2, (w.y + 1) / 2); } outM.uniforms.mid.value.set(0.5 + prefs.shiftX / 100, 0.5 + prefs.shiftY / 100);
}
const radical = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const vec = new THREE.Vector3();
function setLights(i) {
  const t = look, open = prefs.curtains ? 1 : 0.1, L = t.lamps, on = lampOn();
  const a = radical(i + 1, 2) * 6.283, r = Math.sqrt(radical(i + 1, 3)) * 0.42; vec.set(...t.from).add(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0)); sun.position.copy(vec).multiplyScalar(1.5).add(sun.target.position); sun.color.set(t.sun); sun.intensity = t.sunI * open;
  const u = radical(i + 1, 5), p = radical(i + 1, 7) * 6.283, y = Math.sqrt(1 - u * 0.93), s = Math.sqrt(1 - y * y); sky.position.set(Math.cos(p) * s, y, Math.sin(p) * s).multiplyScalar(16).add(sky.target.position); sky.color.set(t.sky); sky.intensity = t.skyI;
  ambient.color.set(t.sky); ambient.intensity = t.fill * 2.4; R.glow.color.setScalar(t.winI);
  deskLamp.intensity = on ? 9 : 0; R.bulb.emissiveIntensity = on ? 2.4 : 0.15; warm1.intensity = 8 * L; warm2.intensity = 6 * L; redLamp.intensity = 6 * L; R.shade.emissiveIntensity = 1.5 * L; R.fairy.emissiveIntensity = 0.1 + 3.2 * L;
  const dc = ['#ff6fa6', '#5fb7ff', '#8dff9a', '#ffd24a'][prefs.disc]; R.disc.color.set(dc).lerp(lin('#fff'), 0.35); R.disc.emissive.set(dc); R.disc.emissiveIntensity = 0.45 + 1.15 * L; discLamp.color.set(dc); discLamp.intensity = 1.2 + 7.8 * L;
  R.sheer.emissiveIntensity = R.thick.emissiveIntensity = t.sheer; R.curtains.open.visible = prefs.curtains; R.curtains.closed.visible = !prefs.curtains;
}
const h0 = new THREE.Vector3(), h1 = new THREE.Vector3(), hazeOf = (t) => { const c = lin(t.haze); return new THREE.Vector3(c.r, c.g, c.b).multiplyScalar(t.hazeI * (prefs.curtains ? 1 : 0.35)); };
function refresh() { dirty = true; }
function begin() {
  dirty = false; n = 0; look = lookNow(); lookKey = JSON.stringify(look); R.paintWindow(look); const to = 1 - front; gl.setRenderTarget(sums[to]); gl.setClearColor(0, 0); gl.clear(); gl.setRenderTarget(depth); gl.clear(); setLights(0); gl.render(still, cam);
}
function accumulate() {
  const N = prefs.samples, to = 1 - front; setLights(n);
  const jx = radical(n + 1, 2) - 0.5, jy = radical(n + 1, 3) - 0.5, e = cam.projectionMatrix.elements; e[8] += (jx * 2) / W; e[9] += (jy * 2) / Hh;
  gl.setRenderTarget(sample); gl.setClearColor(0, 0); gl.clear(); gl.render(still, cam); cam.updateProjectionMatrix();
  addM.uniforms.t.value = sample.texture; addM.uniforms.k.value = 1 / N; gl.setRenderTarget(sums[to]); gl.render(addScene, quadCam); gl.setRenderTarget(null);
  if (++n >= N) { front = to; const u = outM.uniforms, t = look; h0.copy(first ? hazeOf(t) : h1); h1.copy(hazeOf(t)); u.p0.value.copy(first ? lin(t.bg[0]) : u.c0.value); u.p1.value.copy(first ? lin(t.bg[1]) : u.c1.value); u.c0.value.copy(lin(t.bg[0])); u.c1.value.copy(lin(t.bg[1])); fade = first ? 1 : 0; first = false; canvas.classList.add('ready'); }
}

// ---- live layer: Berry, the computer screen, the easel ----
const bc = document.createElement('canvas'), berry = new Penguin(bc, { width: 230, height: 230, scale: 2, dpr: 1.6 }), btex = new THREE.CanvasTexture(bc); btex.colorSpace = THREE.SRGBColorSpace; btex.generateMipmaps = true; btex.minFilter = THREE.LinearMipmapLinearFilter;
const TALL = 0.86, unit = TALL / (118 * 0.74 * 2), sprite = new THREE.Mesh(new THREE.PlaneGeometry(230 * unit, (230 * unit) / Math.cos(EL)).translate(0, ((230 / 2 - 9) * unit) / Math.cos(EL), 0), new THREE.MeshBasicMaterial({ map: btex, transparent: true, alphaTest: 0.02, depthWrite: false })); sprite.rotation.y = AZ; live.add(sprite);
const sc = document.createElement('canvas'); sc.width = 384; sc.height = 224; const sx = sc.getContext('2d'), stex = new THREE.CanvasTexture(sc); stex.colorSpace = THREE.SRGBColorSpace; const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.5), new THREE.MeshBasicMaterial({ map: stex })); screenMesh.position.set(-4.57, 1.48, -2.45); screenMesh.rotation.y = Math.PI / 2; live.add(screenMesh);
const easel = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.68), new THREE.MeshBasicMaterial({ map: R.easelArt[0] })); easel.position.set(R.easel[0], 1.07, R.easel[1] + 0.095); easel.rotation.x = -0.12; live.add(easel); let artNo = 0;
const track = { title: '', artist: '', loud: 0 };
let screenKey = '';
function drawScreen() {
  const d = new Date(), time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }), key = time + track.title; if (key === screenKey) return; screenKey = key;
  const g = sx.createLinearGradient(0, 0, 384, 224); g.addColorStop(0, '#33245e'); g.addColorStop(0.6, '#c4527a'); g.addColorStop(1, '#f2a15c'); sx.fillStyle = g; sx.fillRect(0, 0, 384, 224); sx.fillStyle = '#fff'; sx.font = '700 76px "Segoe UI",sans-serif'; sx.fillText(time, 24, 92); sx.font = '500 23px "Segoe UI",sans-serif'; sx.fillText(d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }), 28, 126, 330);
  if (track.title) { sx.fillStyle = '#0006'; sx.fillRect(0, 160, 384, 64); sx.fillStyle = '#fff'; sx.font = '600 21px "Segoe UI",sans-serif'; sx.fillText('♪ ' + track.title, 18, 187, 350); sx.font = '400 18px "Segoe UI",sans-serif'; sx.fillText(track.artist, 42, 211, 320); } stex.needsUpdate = true;
}

// ---- where Berry can walk ----
const SPOT = { door: [-1.95, 1.35], hall: [-1.2, 1.35], mid: [-0.7, 0.1], desk: [-2.55, -1.75], back: [-1.0, -1.9], pole: [0.35, -2.05], lounge: [1.6, -1.45], bar: [3.1, -1.85], right: [4.1, -0.75], easel: [4.7, -0.45], rug: [4.75, 2.1], table: [3.4, 2.62], music: [-0.4, 2.75], sofa: [1.75, 1.15, 0.72] };
const PATHS = [['door', 'hall'], ['hall', 'mid'], ['hall', 'music'], ['mid', 'desk'], ['mid', 'back'], ['desk', 'back'], ['back', 'pole'], ['mid', 'pole'], ['pole', 'lounge'], ['lounge', 'bar'], ['lounge', 'right'], ['bar', 'right'], ['right', 'easel'], ['easel', 'rug'], ['right', 'rug'], ['rug', 'table'], ['right', 'sofa'], ['lounge', 'sofa'], ['table', 'sofa']];
const near = (k) => PATHS.filter((p) => p.includes(k)).map((p) => (p[0] === k ? p[1] : p[0]));
function route(a, b) { const seen = { [a]: null }, q = [a]; while (q.length) { const k = q.shift(); if (k === b) break; for (const m of near(k)) if (!(m in seen)) { seen[m] = k; q.push(m); } } const out = []; for (let k = b; k && k !== a; k = seen[k]) out.unshift(k); return out; }
const me = { at: 'mid', path: [], pos: new THREE.Vector3(-0.7, 0, 0.1), from: null, u: 0, wait: 3, shown: 1, target: 1, stay: false };
const app = { linked: false, where: 'room', mood: 'idle', text: null, talking: false, amp: 0, level: 0, name: 'Berry' };
const go = (k) => { if (k === me.at && !me.path.length) return; me.path = route(me.from ? me.path[0] : me.at, k); if (me.from) me.path.unshift(me.next); };
// Clicking the Staff only door: Berry tells you off, goes inside, and comes out when it feels like it, when you knock, or when you talk to it.
function hiding(dt) {
  berry.mood = me.hide === 'telling' || me.hide === 'going' ? 'annoyed' : 'idle'; me.hideFor -= dt;
  if (me.hide === 'telling') { if (me.hideFor <= 0) { me.hide = 'going'; go('door'); } return true; }
  if (me.hide === 'going') { if (me.at === 'door' && !me.path.length) { me.hide = 'in'; me.target = 0; me.hideFor = 25 + Math.random() * 30; } return true; }
  if (me.hideFor > 0 && !(app.linked && ['listening', 'thinking'].includes(app.mood))) return true;
  me.hide = null; me.wait = 6; return false;
}
function decide(dt) {
  const m = app.linked ? app.mood : me.selfMood || 'idle'; berry.held = false;
  if (app.linked && app.where !== 'room') { if (app.where === 'away') { if (me.target) { go('door'); me.leaving = true; } if (me.at === 'door' && !me.path.length) { me.target = 0; me.leaving = false; } } else me.target = 0; me.hide = null; }
  else if (me.hide && hiding(dt)) return;
  else { if (!me.target) { me.target = 1; if (me.at === 'door') go('hall'); } me.leaving = false; }
  berry.mood = me.leaving ? 'leaving' : m; const talkingNow = app.linked && (app.text || ['listening', 'thinking', 'confused', 'shocked', 'annoyed', 'happy'].includes(m));
  if (me.leaving) return;
  if (m === 'sleeping') { if (!me.path.length && me.at !== 'sofa') go('sofa'); me.want = 'sofa'; if (me.path.length) berry.mood = 'idle'; return; }
  if (m === 'music') { if (me.want !== 'music') { me.want = 'music'; go('music'); } return; } me.want = null;
  if (talkingNow) return; if (me.path.length || (me.wait -= dt) > 0) return;
  me.wait = 7 + Math.random() * 16; const keys = Object.keys(SPOT).filter((k) => k !== me.at && k !== 'door'); go(keys[(Math.random() * keys.length) | 0]);
  if (!app.linked) { me.selfMood = null; if (track.loud > 0.02 && Math.random() < 0.6) { me.selfMood = 'music'; me.wait = 22; } else if (Math.random() < 0.3) berry.item = ['juice', 'juice', 'beer', 'smoke'][(Math.random() * 4) | 0]; }
}
const right = new THREE.Vector3(Math.cos(AZ), 0, -Math.sin(AZ));
function moveBerry(dt) {
  const pausing = app.linked && !me.leaving && !me.hide && ['listening', 'thinking', 'shocked'].includes(app.mood);
  if (me.path.length && !pausing) {
    if (!me.from) { me.from = me.pos.clone(); me.next = me.path[0]; me.u = 0; const s = SPOT[me.next]; me.to = new THREE.Vector3(s[0], s[2] || 0, s[1]); }
    const dist = Math.max(0.01, me.from.distanceTo(me.to)); me.u = Math.min(1, me.u + (dt * 0.8) / dist); me.pos.lerpVectors(me.from, me.to, me.u); const climb = Math.abs(me.to.y - me.from.y);
    if (climb > 0.1) { const v = Math.max(0, Math.min(1, me.to.y > me.from.y ? (me.u - 0.55) / 0.45 : me.u / 0.45)); me.pos.y = me.from.y + (me.to.y - me.from.y) * v + Math.sin(v * Math.PI) * 0.35; }
    vec.subVectors(me.to, me.from); berry.push(Math.sign(vec.dot(right)) * 1.5, 0); if (me.u >= 1) { me.at = me.next; me.from = null; me.path.shift(); if (climb > 0.1) berry.poke(6); }
  }
  me.shown += (me.target - me.shown) * (1 - Math.exp(-9 * dt)); sprite.visible = me.shown > 0.02; sprite.material.opacity = me.shown; sprite.position.copy(me.pos).addScaledVector(vec.copy(cam.position).sub(me.pos).normalize(), 0.4); // nudged forward so the floor never cuts the feet sprite.material.color.set(look.tint); easel.material.color.set(look.tint).multiplyScalar(1 - 0.25 * look.lamps);
}

// ---- clicking things ----
let lastOpen = 0; const open = (u) => { const t = performance.now(); if (t - lastOpen < 1500) return; lastOpen = t; window.__opened = u; if (!window.__dry) window.open(u, '_blank'); };
const act = (what) => { const L = window.BERRY_LINK; if (L && app.linked) fetch(`${L.url}/act?key=${L.key}&do=${encodeURIComponent(what)}`, { method: 'POST' }).catch(() => {}); };
const FOLDERS = ['shell:MyComputerFolder', 'shell:Personal', 'shell:Downloads', 'shell:Desktop'], NOTES = [['Notion', 'notion:'], ['OneNote', 'onenote:'], ['To Do', 'ms-to-do:']];
// A sleeping Berry stays where it is, whatever you click.
const visit = (k) => { if (!me.hide && !(app.linked && app.mood === 'sleeping')) go(k); };
const THINGS = [
  { c: [-4.45, 1.45, -2.45], s: [0.5, 0.7, 1.05], tip: () => 'Open File Explorer', run: () => { open(FOLDERS[prefs.pc] || FOLDERS[0]); visit('desk'); } },
  { c: [-4.3, 1.1, -1.72], s: [0.35, 0.2, 0.42], tip: () => 'Open ' + NOTES[prefs.notebook][0], run: () => open(NOTES[prefs.notebook][1]) },
  { c: [-4.48, 1.35, -3.12], s: [0.4, 0.7, 0.4], tip: () => (lampOn() ? 'Turn the lamp off' : 'Turn the lamp on'), run: () => { prefs.lamp = !lampOn(); refresh(); } },
  { c: [-0.6, 2.05, -4.05], s: [6.9, 2.9, 0.12], tip: () => (prefs.clock ? 'Following your clock. Change time of day for a while' : `${look.name}: ${prefs.time === 3 ? 'follow my clock again' : 'change time of day'}`), run: () => { if (prefs.clock) { prefs.clock = false; prefs.time = 0; } else if (prefs.time === 3) prefs.clock = true; else prefs.time++; clickedAt = prefs.clock ? 0 : Date.now(); refresh(); } },
  ...[[-4.0, 1.0], [-2.9, 0.6], [-0.75, 0.8], [0.85, 0.75], [2.55, 1.0]].map(([x, w]) => ({ c: [x, 2, -3.78], s: [w, 3.4, 0.12], tip: () => (prefs.curtains ? 'Close the curtains' : 'Open the curtains'), run: () => { prefs.curtains = !prefs.curtains; refresh(); } })),
  { c: [R.pole[0], 1.98, R.pole[1]], s: [0.7, 0.75, 0.5], tip: () => 'Change the glow colour', run: () => { prefs.disc = (prefs.disc + 1) % 4; refresh(); } },
  { c: [0.05, 0.55, 3.45], s: [2.2, 1.15, 0.75], tip: () => (track.title ? `${track.title}${track.artist ? ' by ' + track.artist : ''}. Open Spotify` : 'Open Spotify'), run: () => { open(prefs.player ? 'https://open.spotify.com/' : 'spotify:'); visit('music'); } },
  { c: [3.45, 0.75, -3.0], s: [1.0, 1.35, 0.9], tip: () => `Get ${app.name} a beer`, run: () => { visit('bar'); berry.item = 'beer'; act('item:beer'); } },
  { c: [3.6, 0.35, 1.45], s: [1.5, 0.5, 1.0], tip: () => `Give ${app.name} a juice`, run: () => { visit('table'); berry.item = 'juice'; act('item:juice'); } },
  { c: [R.easel[0], 1.05, R.easel[1]], s: [1.05, 1.1, 0.3], tip: () => 'Next painting', run: () => { artNo = (artNo + 1) % R.easelArt.length; easel.material.map = R.easelArt[artNo]; visit('easel'); } },
  { c: [-4.95, 3.05, 2.6], s: [0.15, 1.2, 2.3], tip: () => 'Open Pictures', run: () => open('shell:PicturesLibrary') },
  { c: [-2.08, 0.55, 2.6], s: [0.5, 0.95, 0.85], tip: () => 'Open Documents', run: () => open('shell:Personal') },
  { c: [5.8, 0.6, 0.75], s: [0.55, 1.4, 0.55], tip: () => 'Open Recycle Bin', run: () => open('shell:RecycleBinFolder') },
  { c: [1.35, 0.6, 1.2], s: [1.2, 1.0, 2.7], tip: () => `Send ${app.name} to the sofa`, run: () => { visit('sofa'); me.wait = 25; } },
  { c: [-2.32, 0.8, 1.35], s: [0.12, 1.6, 0.95], tip: () => (app.linked && app.where === 'away' ? `Call ${app.name} back` : me.hide === 'in' ? `Knock for ${app.name}` : 'Staff only'), run: () => {
    if (app.linked && app.where === 'away') return act('click');
    if (me.hide === 'in') { me.hideFor = 0; return; } if (me.hide) return;
    me.hide = 'telling'; me.hideFor = 2.2; me.selfMood = null; if (app.linked) act('door'); else { me.line = "It's my room. Stay away!"; me.lineFor = 4; }
  } },
].map((t) => ({ ...t, box: new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(...t.c), new THREE.Vector3(...t.s)) }));
const ray = new THREE.Raycaster(), hit = new THREE.Vector3(), headAt = new THREE.Vector3();
const toScreen = (v) => { headAt.copy(v).project(cam); return [((headAt.x + 1) / 2) * innerWidth, ((1 - headAt.y) / 2) * innerHeight]; };
const BERRY = { tip: () => (app.linked ? `Talk to ${app.name}` : `Start the ${app.name} app to talk`), run: () => { if (app.linked) act('click'); else { me.selfMood = 'shocked'; me.wait = 2; setTimeout(() => { me.selfMood = null; }, 1800); } } };
function pick(x, y) {
  if (sprite.visible) { const [ax, ay] = toScreen(me.pos), [, by] = toScreen(vec.copy(me.pos).setY(me.pos.y + TALL)); const h = ay - by; if (Math.abs(x - ax) < h * 0.5 && y < ay + 6 && y > by - 6) return BERRY; }
  ray.setFromCamera({ x: (x / innerWidth) * 2 - 1, y: 1 - (y / innerHeight) * 2 }, cam); let best = null, d = 1e9; for (const t of THINGS) if (ray.ray.intersectBox(t.box, hit)) { const k = hit.distanceTo(cam.position); if (k < d) { d = k; best = t; } } return best;
}
let over = null; const hint = (x, y) => { if (!over) { tip.className = ''; return; } tip.textContent = over.tip(); tip.className = 'on'; tip.style.transform = `translate(${Math.min(innerWidth - tip.offsetWidth - 12, x + 16)}px, ${Math.max(10, y - 40)}px)`; };
const lookAt = (x, y) => { const [ax, ay] = toScreen(vec.copy(me.pos).setY(me.pos.y + TALL * 0.8)); const dx = x - ax, dy = y - ay, l = Math.hypot(dx, dy) || 1, k = Math.min(1, l / 200); berry.lookX = (dx / l) * k; berry.lookY = (dy / l) * k; };
addEventListener('mousemove', (e) => { over = pick(e.clientX, e.clientY); document.body.style.cursor = over ? 'pointer' : 'default'; hint(e.clientX, e.clientY); lookAt(e.clientX, e.clientY); });
addEventListener('mouseout', (e) => { if (!e.relatedTarget) { over = null; tip.className = ''; } });
addEventListener('click', (e) => { const t = pick(e.clientX, e.clientY); if (t) { t.run(); over = t === BERRY ? null : t; hint(e.clientX, e.clientY); } });

// ---- talking to the Berry app ----
if (window.BERRY_LINK) { const es = new EventSource(`${window.BERRY_LINK.url}/events?key=${window.BERRY_LINK.key}`); es.onmessage = (e) => { const m = JSON.parse(e.data); app.linked = true; Object.assign(app, m); if (m.item) berry.item = m.item; if (m.cursor) lookAt(m.cursor[0] * innerWidth, m.cursor[1] * innerHeight); }; es.onerror = () => { app.linked = false; app.text = null; app.where = 'room'; }; }

// ---- Lively ----
window.livelyPropertyListener = (k, v) => { const set = (key, val, redo) => { if (prefs[key] !== val) { prefs[key] = val; if (redo) refresh(); } }; switch (k) { case 'timeOfDay': clickedAt = 0; prefs.clock = v === 4; if (v < 4) prefs.time = v; refresh(); break; case 'curtains': set('curtains', !!v, true); break; case 'lamp': prefs.lamp = null; set('keepLamp', !!v, true); break; case 'zoom': case 'shiftX': case 'shiftY': set(k, v); aimCamera(); refresh(); break; case 'fps': prefs.fps = [30, 60, 24][v] ?? 30; break; case 'quality': prefs.quality = [1, 1.8, 0.5][v] ?? 1; size(); break; case 'pcOpens': prefs.pc = v; break; case 'player': prefs.player = v; break; case 'notebook': prefs.notebook = v in NOTES ? v : 0; break; } };
window.livelyCurrentTrack = (d) => { let t = null; try { t = typeof d === 'string' ? JSON.parse(d) : d; } catch {} track.title = t?.Title || ''; track.artist = t?.Artist || ''; };
window.livelyAudioListener = (a) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += a[i] || 0; track.loud += ((s / (a.length / 4 || 1)) - track.loud) * 0.05; };
let paused = false; window.livelyWallpaperPlaybackChanged = (d) => { try { paused = !!(typeof d === 'string' ? JSON.parse(d) : d).IsPaused; } catch { paused = false; } };
// Checked twice a minute. The room is only redrawn when the light has really changed, so noon and midnight cost nothing.
let clickedAt = 0; const CLICK_LASTS = 10 * 60000; // a click on the window, often by accident, wears off after ten minutes
function checkClock() { if (clickedAt && Date.now() - clickedAt > CLICK_LASTS) { clickedAt = 0; prefs.clock = true; prefs.lamp = null; } if (!prefs.clock || n < prefs.samples || dirty) return; const next = lookNow(); if (JSON.stringify(next) === lookKey) return; if ((next.lamps > 0.5) !== (look.lamps > 0.5)) prefs.lamp = null; refresh(); }
setInterval(checkClock, 30000);

addEventListener('resize', size); size(); drawScreen();
let prev = performance.now(), drawn = 0, blinkAt = 3000;
function frame(now) {
  requestAnimationFrame(frame); if (paused || now - drawn < 1000 / prefs.fps - 4) return; drawn = now; const dt = Math.min(0.1, (now - prev) / 1000); prev = now;
  if (dirty) begin(); if (n < prefs.samples) for (let i = 0; i < 2 && n < prefs.samples; i++) accumulate(); if (first) return;
  fade = Math.min(1, fade + dt * 1.6); drawScreen(); decide(dt);
  Object.assign(berry, { talking: app.linked && app.talking, amp: app.linked ? app.amp : null, level: app.level }); if (now > blinkAt) { berry.blinking = now < blinkAt + 130; if (!berry.blinking) blinkAt = now + 2500 + Math.random() * 4000; }
  moveBerry(dt); berry.update(dt); if (sprite.visible) { berry.draw(); btex.needsUpdate = true; }
  const u = outM.uniforms; u.a.value = sums[1 - front].texture; u.b.value = sums[front].texture; u.f.value = n < prefs.samples ? 1 : fade; u.hz.value.lerpVectors(h0, h1, u.f.value); u.d.value = depth.depthTexture;
  gl.setRenderTarget(null); gl.clear(); gl.render(outScene, quadCam); gl.render(live, cam);
  me.lineFor = Math.max(0, (me.lineFor || 0) - dt); const say = !sprite.visible ? null : app.linked ? (app.where === 'room' ? app.text : null) : me.lineFor ? me.line : null; if (say) { if (bubble.textContent !== say) bubble.textContent = say; const [x, y] = toScreen(vec.copy(me.pos).setY(me.pos.y + TALL * 1.12)); bubble.className = 'on'; bubble.style.transform = `translate(${Math.max(10, Math.min(innerWidth - bubble.offsetWidth - 10, x - 24))}px, ${Math.max(10, y - bubble.offsetHeight - 4)}px)`; } else bubble.className = '';
}
requestAnimationFrame(frame);
window.__room = { set hour(h) { testHour = h; prefs.clock = h != null || prefs.clock; refresh(); }, get look() { return look; }, prefs, refresh, me, go, app, berry, get done() { return !first && n >= prefs.samples && fade >= 1; }, pick, toScreen, THINGS };
