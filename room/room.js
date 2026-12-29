// Berry's Loft. The room is rendered once with many soft light samples and kept as a picture with depth,
// so an idle desktop costs almost nothing. Berry and a few screens are drawn on top every frame.
const canvas = document.getElementById('c'), tip = document.getElementById('tip'), bubble = document.getElementById('bubble');
const still = new THREE.Scene(), live = new THREE.Scene();
const gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; gl.autoClear = false; gl.toneMapping = THREE.NoToneMapping;
const R = buildRoom(still);
const prefs = { time: 0, clock: false, curtains: true, lamp: false, disc: 0, zoom: 1, shiftX: 0, shiftY: 0, fps: 30, quality: 1, samples: 72, pc: 0, player: 0, notebook: 0 };
const TIMES = [
  { name: 'Golden hour', sun: ['#ffb06a', 7.5], from: [-3.4, 4.6, -8], sky: ['#ffdfc4', 2.7], fill: 0.26, glow: ['#ffe9c8', 2.6], bg: ['#f8dcc6', '#d59a7b'], tint: '#fff0df' },
  { name: 'Daylight', sun: ['#fff1dc', 6.5], from: [2.6, 7, -8], sky: ['#e3eeff', 3.1], fill: 0.4, glow: ['#f5fbff', 3], bg: ['#efe3d8', '#c9b3a4'], tint: '#ffffff' },
  { name: 'Dusk', sun: ['#ff6a4a', 2.6], from: [-5, 2.6, -8], sky: ['#a08bd0', 1.35], fill: 0.16, glow: ['#ff9a7a', 1.5], bg: ['#8a5f7e', '#3d2a4c'], tint: '#d9c0d6' },
  { name: 'Night', sun: ['#7f9dff', 0.9], from: [3, 6, -8], sky: ['#5166a8', 0.5], fill: 0.06, glow: ['#24345f', 1], bg: ['#272b45', '#0d0f1d'], tint: '#a9acd0' },
];
const lin = (c) => new THREE.Color(c);

// ---- lights ----
const lamp = (color, power, x, y, z, reach) => { const l = new THREE.PointLight(color, power, reach, 1.6); l.position.set(x, y, z); still.add(l); return l; };
const shadowed = (size) => { const l = new THREE.DirectionalLight('#fff', 1); l.castShadow = true; l.shadow.mapSize.set(size, size); const c = l.shadow.camera; c.left = c.bottom = -9; c.right = c.top = 9; c.near = 1; c.far = 34; l.shadow.bias = -0.0006; l.shadow.normalBias = 0.025; still.add(l, l.target); l.target.position.set(0.4, 0.6, 0); return l; };
const sun = shadowed(2048), sky = shadowed(1024), ambient = new THREE.HemisphereLight('#fff', '#a9785a', 0.3); still.add(ambient);
const deskLamp = lamp('#ff9a55', 0, -4.2, 1.42, -3.0, 5), discLamp = lamp('#ff6fa6', 0, 0.1, 1.95, -2.7, 5), warm1 = lamp('#ffb070', 0, 3.6, 1.6, 0.6, 7), warm2 = lamp('#ffb070', 0, -3.4, 3.1, 1.8, 6);

// ---- camera and render targets ----
const cam = new THREE.PerspectiveCamera(21, 1, 5, 60), AZ = 0.735, EL = 0.6, aim = new THREE.Vector3(0.75, 0.95, 0.2);
let W = 0, Hh = 0, PR = 1, sample, sums = [], depth, front = 0, n = 0, fade = 1, dirty = true;
const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = (m) => { const s = new THREE.Scene(); const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; s.add(q); return s; };
const vs = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const addM = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: 'varying vec2 u; uniform sampler2D t; uniform float k; void main(){ gl_FragColor = min(texture2D(t, u), vec4(30.)) * k; }', uniforms: { t: { value: null }, k: { value: 1 } }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, depthTest: false, depthWrite: false, transparent: true });
const outM = new THREE.ShaderMaterial({ vertexShader: vs, depthTest: true, depthFunc: THREE.AlwaysDepth, uniforms: { a: { value: null }, b: { value: null }, d: { value: null }, f: { value: 1 }, c0: { value: lin('#fff') }, c1: { value: lin('#000') }, p0: { value: lin('#fff') }, p1: { value: lin('#000') }, asp: { value: 1.7 }, mid: { value: new THREE.Vector2(0.5, 0.5) } },
  fragmentShader: `varying vec2 u; uniform sampler2D a, b, d; uniform float f, asp; uniform vec3 c0, c1, p0, p1; uniform vec2 mid;
  vec3 aces(vec3 x){ x *= .82; return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.); }
  void main(){ vec4 s = mix(texture2D(a,u), texture2D(b,u), f); vec2 q = (u-mid)*vec2(asp,1.); float r = smoothstep(.05, 1.05, length(q*vec2(.8,1.)+vec2(0.,-.12)));
    vec3 bg = mix(mix(p0,p1,r), mix(c0,c1,r), f); vec2 g = (u-mid-vec2(.0,-.33))*vec2(asp*.62,2.1); bg *= 1. - .34*exp(-dot(g,g)*7.);
    vec3 col = aces(s.rgb) ; col = mix(bg, col / max(s.a,.001) * step(.001,s.a), clamp(s.a,0.,1.)); col = pow(col, vec3(1./2.2));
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
  cam.updateProjectionMatrix(); cam.updateMatrixWorld(); outM.uniforms.asp.value = cam.aspect; outM.uniforms.mid.value.set(0.5 + prefs.shiftX / 100, 0.5 + prefs.shiftY / 100);
}
const radical = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const vec = new THREE.Vector3();
function setLights(i) {
  const t = TIMES[prefs.time], open = prefs.curtains ? 1 : 0.1, night = prefs.time > 1, on = prefs.lamp || night;
  const a = radical(i + 1, 2) * 6.283, r = Math.sqrt(radical(i + 1, 3)) * 0.42; vec.set(...t.from).add(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0)); sun.position.copy(vec).multiplyScalar(1.5).add(sun.target.position); sun.color.set(t.sun[0]); sun.intensity = t.sun[1] * open;
  const u = radical(i + 1, 5), p = radical(i + 1, 7) * 6.283, y = Math.sqrt(1 - u * 0.93), s = Math.sqrt(1 - y * y); sky.position.set(Math.cos(p) * s, y, Math.sin(p) * s).multiplyScalar(16).add(sky.target.position); sky.color.set(t.sky[0]); sky.intensity = t.sky[1];
  ambient.color.set(t.sky[0]); ambient.intensity = t.fill * 2.4; R.glow.color.set(t.glow[0]).multiplyScalar(t.glow[1]);
  deskLamp.intensity = on ? 9 : 0; R.bulb.emissiveIntensity = on ? 2.4 : 0.15; warm1.intensity = night ? 9 : 0; warm2.intensity = night ? 6 : 0;
  const dc = ['#ff6fa6', '#5fb7ff', '#8dff9a', '#ffd24a'][prefs.disc]; R.disc.color.set(dc).lerp(lin('#fff'), 0.35); R.disc.emissive.set(dc); R.disc.emissiveIntensity = night ? 1.6 : 0.45; discLamp.color.set(dc); discLamp.intensity = night ? 9 : 1.2;
  R.sheer.emissiveIntensity = R.thick.emissiveIntensity = [0.34, 0.24, 0.22, 0.02][prefs.time]; R.curtains.open.visible = prefs.curtains; R.curtains.closed.visible = !prefs.curtains;
}
function refresh() { dirty = true; }
function begin() {
  dirty = false; n = 0; const to = 1 - front; gl.setRenderTarget(sums[to]); gl.setClearColor(0, 0); gl.clear(); gl.setRenderTarget(depth); gl.clear(); setLights(0); gl.render(still, cam);
}
function accumulate() {
  const N = prefs.samples, to = 1 - front; setLights(n);
  const jx = radical(n + 1, 2) - 0.5, jy = radical(n + 1, 3) - 0.5, e = cam.projectionMatrix.elements; e[8] += (jx * 2) / W; e[9] += (jy * 2) / Hh;
  gl.setRenderTarget(sample); gl.setClearColor(0, 0); gl.clear(); gl.render(still, cam); cam.updateProjectionMatrix();
  addM.uniforms.t.value = sample.texture; addM.uniforms.k.value = 1 / N; gl.setRenderTarget(sums[to]); gl.render(addScene, quadCam); gl.setRenderTarget(null);
  if (++n >= N) { front = to; const u = outM.uniforms, t = TIMES[prefs.time]; u.p0.value.copy(first ? lin(t.bg[0]) : u.c0.value); u.p1.value.copy(first ? lin(t.bg[1]) : u.c1.value); u.c0.value.copy(lin(t.bg[0])); u.c1.value.copy(lin(t.bg[1])); fade = first ? 1 : 0; first = false; canvas.classList.add('ready'); }
}

// ---- live layer: Berry, the computer screen, the easel ----
const bc = document.createElement('canvas'), berry = new Penguin(bc, { width: 230, height: 230, scale: 2, dpr: 1.6 }), btex = new THREE.CanvasTexture(bc); btex.colorSpace = THREE.SRGBColorSpace; btex.generateMipmaps = true; btex.minFilter = THREE.LinearMipmapLinearFilter;
const TALL = 1.28, unit = TALL / (118 * 0.74 * 2), sprite = new THREE.Mesh(new THREE.PlaneGeometry(230 * unit, (230 * unit) / Math.cos(EL)).translate(0, ((230 / 2 - 9) * unit) / Math.cos(EL), 0), new THREE.MeshBasicMaterial({ map: btex, transparent: true, alphaTest: 0.02, depthWrite: false })); sprite.rotation.y = AZ; live.add(sprite);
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
function decide(dt) {
  const m = app.linked ? app.mood : me.selfMood || 'idle'; berry.held = false;
  if (app.linked && app.where !== 'room') { if (app.where === 'away') { if (me.target) { go('door'); me.leaving = true; } if (me.at === 'door' && !me.path.length) { me.target = 0; me.leaving = false; } } else me.target = 0; }
  else { if (!me.target) { me.target = 1; if (me.at === 'door') go('hall'); } me.leaving = false; }
  berry.mood = me.leaving ? 'leaving' : m; const talkingNow = app.linked && (app.text || ['listening', 'thinking', 'confused', 'shocked', 'annoyed', 'happy'].includes(m));
  if (me.leaving) return;
  if (m === 'sleeping') { if (me.want !== 'sofa') { me.want = 'sofa'; go('sofa'); } if (me.path.length) berry.mood = 'idle'; return; }
  if (m === 'music') { if (me.want !== 'music') { me.want = 'music'; go('music'); } return; } me.want = null;
  if (talkingNow) return; if (me.path.length || (me.wait -= dt) > 0) return;
  me.wait = 7 + Math.random() * 16; const keys = Object.keys(SPOT).filter((k) => k !== me.at && k !== 'door'); go(keys[(Math.random() * keys.length) | 0]);
  if (!app.linked) { me.selfMood = null; if (track.loud > 0.02 && Math.random() < 0.6) { me.selfMood = 'music'; me.wait = 22; } else if (Math.random() < 0.3) berry.item = ['juice', 'juice', 'beer', 'smoke'][(Math.random() * 4) | 0]; }
}
const right = new THREE.Vector3(Math.cos(AZ), 0, -Math.sin(AZ));
function moveBerry(dt) {
  const pausing = app.linked && !me.leaving && ['listening', 'thinking', 'shocked'].includes(app.mood);
  if (me.path.length && !pausing) {
    if (!me.from) { me.from = me.pos.clone(); me.next = me.path[0]; me.u = 0; const s = SPOT[me.next]; me.to = new THREE.Vector3(s[0], s[2] || 0, s[1]); }
    const dist = Math.max(0.01, me.from.distanceTo(me.to)); me.u = Math.min(1, me.u + (dt * 1.05) / dist); me.pos.lerpVectors(me.from, me.to, me.u); const climb = Math.abs(me.to.y - me.from.y);
    if (climb > 0.1) { const v = Math.max(0, Math.min(1, me.to.y > me.from.y ? (me.u - 0.55) / 0.45 : me.u / 0.45)); me.pos.y = me.from.y + (me.to.y - me.from.y) * v + Math.sin(v * Math.PI) * 0.35; }
    vec.subVectors(me.to, me.from); berry.push(Math.sign(vec.dot(right)) * 1.5, 0); if (me.u >= 1) { me.at = me.next; me.from = null; me.path.shift(); if (climb > 0.1) berry.poke(6); }
  }
  me.shown += (me.target - me.shown) * (1 - Math.exp(-9 * dt)); sprite.visible = me.shown > 0.02; sprite.material.opacity = me.shown; sprite.position.copy(me.pos).addScaledVector(vec.copy(cam.position).sub(me.pos).normalize(), 0.4); // nudged forward so the floor never cuts the feet sprite.material.color.set(TIMES[prefs.time].tint); easel.material.color.set(['#fff0df', '#ffffff', '#a98fb0', '#7f80a6'][prefs.time]);
}

// ---- clicking things ----
let lastOpen = 0; const open = (u) => { const t = performance.now(); if (t - lastOpen < 1500) return; lastOpen = t; window.__opened = u; if (!window.__dry) window.open(u, '_blank'); };
const act = (what) => { const L = window.BERRY_LINK; if (L && app.linked) fetch(`${L.url}/act?key=${L.key}&do=${encodeURIComponent(what)}`, { method: 'POST' }).catch(() => {}); };
const FOLDERS = ['shell:MyComputerFolder', 'shell:Personal', 'shell:Downloads', 'shell:Desktop'], NOTES = [['Notion', 'notion:'], ['OneNote', 'onenote:'], ['To Do', 'ms-to-do:']];
const THINGS = [
  { c: [-4.45, 1.45, -2.45], s: [0.5, 0.7, 1.05], tip: () => 'Open File Explorer', run: () => { open(FOLDERS[prefs.pc] || FOLDERS[0]); go('desk'); } },
  { c: [-4.3, 1.1, -1.72], s: [0.35, 0.2, 0.42], tip: () => 'Open ' + NOTES[prefs.notebook][0], run: () => open(NOTES[prefs.notebook][1]) },
  { c: [-4.48, 1.35, -3.12], s: [0.4, 0.7, 0.4], tip: () => (prefs.lamp ? 'Turn the lamp off' : 'Turn the lamp on'), run: () => { prefs.lamp = !prefs.lamp; refresh(); } },
  { c: [-0.6, 2.05, -4.05], s: [6.9, 2.9, 0.12], tip: () => `${TIMES[prefs.time].name}: change time of day`, run: () => { prefs.clock = false; prefs.time = (prefs.time + 1) % 4; refresh(); } },
  ...[[-4.0, 1.0], [-2.9, 0.6], [-0.75, 0.8], [0.85, 0.75], [2.55, 1.0]].map(([x, w]) => ({ c: [x, 2, -3.78], s: [w, 3.4, 0.12], tip: () => (prefs.curtains ? 'Close the curtains' : 'Open the curtains'), run: () => { prefs.curtains = !prefs.curtains; refresh(); } })),
  { c: [R.pole[0], 1.98, R.pole[1]], s: [0.7, 0.75, 0.5], tip: () => 'Change the glow colour', run: () => { prefs.disc = (prefs.disc + 1) % 4; refresh(); } },
  { c: [0.05, 0.55, 3.45], s: [2.2, 1.15, 0.75], tip: () => (track.title ? `${track.title}${track.artist ? ' by ' + track.artist : ''}. Open Spotify` : 'Open Spotify'), run: () => { open(prefs.player ? 'https://open.spotify.com/' : 'spotify:'); go('music'); } },
  { c: [3.45, 0.75, -3.0], s: [1.0, 1.35, 0.9], tip: () => `Get ${app.name} a beer`, run: () => { go('bar'); berry.item = 'beer'; act('item:beer'); } },
  { c: [3.6, 0.35, 1.45], s: [1.5, 0.5, 1.0], tip: () => `Give ${app.name} a juice`, run: () => { go('table'); berry.item = 'juice'; act('item:juice'); } },
  { c: [R.easel[0], 1.05, R.easel[1]], s: [1.05, 1.1, 0.3], tip: () => 'Next painting', run: () => { artNo = (artNo + 1) % R.easelArt.length; easel.material.map = R.easelArt[artNo]; go('easel'); } },
  { c: [-4.95, 3.05, 2.6], s: [0.15, 1.2, 2.3], tip: () => 'Open Pictures', run: () => open('shell:PicturesLibrary') },
  { c: [-2.08, 0.55, 2.6], s: [0.5, 0.95, 0.85], tip: () => 'Open Documents', run: () => open('shell:Personal') },
  { c: [5.8, 0.6, 0.75], s: [0.55, 1.4, 0.55], tip: () => 'Open Recycle Bin', run: () => open('shell:RecycleBinFolder') },
  { c: [1.35, 0.6, 1.2], s: [1.2, 1.0, 2.7], tip: () => `Send ${app.name} to the sofa`, run: () => { go('sofa'); me.wait = 25; } },
  { c: [-2.32, 0.8, 1.35], s: [0.12, 1.6, 0.95], tip: () => (app.linked && app.where === 'away' ? `Call ${app.name} back` : 'Staff only'), run: () => { if (app.linked && app.where === 'away') act('click'); else go('hall'); } },
].map((t) => ({ ...t, box: new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(...t.c), new THREE.Vector3(...t.s)) }));
const ray = new THREE.Raycaster(), hit = new THREE.Vector3(), headAt = new THREE.Vector3();
const toScreen = (v) => { headAt.copy(v).project(cam); return [((headAt.x + 1) / 2) * innerWidth, ((1 - headAt.y) / 2) * innerHeight]; };
const BERRY = { tip: () => (app.linked ? `Talk to ${app.name}` : `Start the ${app.name} app to talk`), run: () => { if (app.linked) act('click'); else { me.selfMood = 'shocked'; me.wait = 2; setTimeout(() => { me.selfMood = null; }, 1800); } } };
function pick(x, y) {
  if (sprite.visible) { const [ax, ay] = toScreen(me.pos), [, by] = toScreen(vec.copy(me.pos).setY(me.pos.y + TALL)); const h = ay - by; if (Math.abs(x - ax) < h * 0.4 && y < ay + 6 && y > by - 6) return BERRY; }
  ray.setFromCamera({ x: (x / innerWidth) * 2 - 1, y: 1 - (y / innerHeight) * 2 }, cam); let best = null, d = 1e9; for (const t of THINGS) if (ray.ray.intersectBox(t.box, hit)) { const k = hit.distanceTo(cam.position); if (k < d) { d = k; best = t; } } return best;
}
let over = null; const hint = (x, y) => { if (!over) { tip.className = ''; return; } tip.textContent = over.tip(); tip.className = 'on'; tip.style.transform = `translate(${Math.min(innerWidth - tip.offsetWidth - 12, x + 16)}px, ${Math.max(10, y - 40)}px)`; };
const look = (x, y) => { const [ax, ay] = toScreen(vec.copy(me.pos).setY(me.pos.y + 1)); const dx = x - ax, dy = y - ay, l = Math.hypot(dx, dy) || 1, k = Math.min(1, l / 200); berry.lookX = (dx / l) * k; berry.lookY = (dy / l) * k; };
addEventListener('mousemove', (e) => { over = pick(e.clientX, e.clientY); document.body.style.cursor = over ? 'pointer' : 'default'; hint(e.clientX, e.clientY); look(e.clientX, e.clientY); });
addEventListener('mouseout', (e) => { if (!e.relatedTarget) { over = null; tip.className = ''; } });
addEventListener('click', (e) => { const t = pick(e.clientX, e.clientY); if (t) { t.run(); over = t === BERRY ? null : t; hint(e.clientX, e.clientY); } });

// ---- talking to the Berry app ----
if (window.BERRY_LINK) { const es = new EventSource(`${window.BERRY_LINK.url}/events?key=${window.BERRY_LINK.key}`); es.onmessage = (e) => { const m = JSON.parse(e.data); app.linked = true; Object.assign(app, m); if (m.item) berry.item = m.item; if (m.cursor) look(m.cursor[0] * innerWidth, m.cursor[1] * innerHeight); }; es.onerror = () => { app.linked = false; app.text = null; app.where = 'room'; }; }

// ---- Lively ----
window.livelyPropertyListener = (k, v) => { const set = (key, val, redo) => { if (prefs[key] !== val) { prefs[key] = val; if (redo) refresh(); } }; switch (k) { case 'timeOfDay': if (v === 4) { prefs.clock = true; checkClock(); } else { prefs.clock = false; set('time', v, true); } break; case 'curtains': set('curtains', !!v, true); break; case 'lamp': set('lamp', !!v, true); break; case 'zoom': case 'shiftX': case 'shiftY': set(k, v); aimCamera(); refresh(); break; case 'fps': prefs.fps = [30, 60, 24][v] ?? 30; break; case 'quality': prefs.quality = [1, 1.8, 0.5][v] ?? 1; size(); break; case 'pcOpens': prefs.pc = v; break; case 'player': prefs.player = v; break; case 'notebook': prefs.notebook = v in NOTES ? v : 0; break; } };
window.livelyCurrentTrack = (d) => { let t = null; try { t = typeof d === 'string' ? JSON.parse(d) : d; } catch {} track.title = t?.Title || ''; track.artist = t?.Artist || ''; };
window.livelyAudioListener = (a) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += a[i] || 0; track.loud += ((s / (a.length / 4 || 1)) - track.loud) * 0.05; };
let paused = false; window.livelyWallpaperPlaybackChanged = (d) => { try { paused = !!(typeof d === 'string' ? JSON.parse(d) : d).IsPaused; } catch { paused = false; } };
function checkClock() { if (!prefs.clock) return; const h = new Date().getHours(), t = h >= 7 && h < 16 ? 1 : (h >= 16 && h < 18) || h === 6 ? 0 : h >= 18 && h < 20 ? 2 : 3; if (t !== prefs.time) { prefs.time = t; refresh(); } }
setInterval(checkClock, 30000);

addEventListener('resize', size); size(); drawScreen();
let prev = performance.now(), drawn = 0, blinkAt = 3000;
function frame(now) {
  requestAnimationFrame(frame); if (paused || now - drawn < 1000 / prefs.fps - 4) return; drawn = now; const dt = Math.min(0.1, (now - prev) / 1000); prev = now;
  if (dirty) begin(); if (n < prefs.samples) for (let i = 0; i < 2 && n < prefs.samples; i++) accumulate(); if (first) return;
  fade = Math.min(1, fade + dt * 1.6); drawScreen(); decide(dt);
  Object.assign(berry, { talking: app.linked && app.talking, amp: app.linked ? app.amp : null, level: app.level }); if (now > blinkAt) { berry.blinking = now < blinkAt + 130; if (!berry.blinking) blinkAt = now + 2500 + Math.random() * 4000; }
  moveBerry(dt); berry.update(dt); if (sprite.visible) { berry.draw(); btex.needsUpdate = true; }
  const u = outM.uniforms; u.a.value = sums[1 - front].texture; u.b.value = sums[front].texture; u.f.value = n < prefs.samples ? 1 : fade; u.d.value = depth.depthTexture;
  gl.setRenderTarget(null); gl.clear(); gl.render(outScene, quadCam); gl.render(live, cam);
  const say = app.linked && app.where === 'room' && sprite.visible ? app.text : null; if (say) { if (bubble.textContent !== say) bubble.textContent = say; const [x, y] = toScreen(vec.copy(me.pos).setY(me.pos.y + TALL * 1.12)); bubble.className = 'on'; bubble.style.transform = `translate(${Math.max(10, Math.min(innerWidth - bubble.offsetWidth - 10, x - 24))}px, ${Math.max(10, y - bubble.offsetHeight - 4)}px)`; } else bubble.className = '';
}
requestAnimationFrame(frame);
window.__room = { prefs, refresh, me, go, app, berry, get done() { return !first && n >= prefs.samples && fade >= 1; }, pick, toScreen, THINGS };
