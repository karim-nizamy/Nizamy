import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

const HOUSE_LEVELS = [
  { level: 1, min: 1, icon: '⛺', name: 'بيت البداية',      desc: 'لكل متابع جديد بيته الأول في الجزيرة' },
  { level: 2, min: 3, icon: '🏠', name: 'بيت طوبي دافئ',    desc: 'بعد 3 حلقات تعليق ومشاركة' },
  { level: 3, min: 7, icon: '🏡', name: 'فيلا الصف الذهبي', desc: 'بعد 7 حلقات — تصميم فاخر وإطلالة مميزة' },
  { level: 4, min: 10, icon: '🏰', name: 'قصر المؤسسين',    desc: 'بعد 10 حلقات — أعلى مستوى في الجزيرة' },
];
const IN_APP_BROWSER = /Instagram|FBAN|FBAV/.test(navigator.userAgent);

const SYNODIC_MONTH = 29.530588853;
const REF_NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14, 0);
const WATERFALL_POS = new THREE.Vector3(0, 10, -56);
// Set LIVE_API_URL to your deployed Cloudflare Worker URL (e.g. 'https://nizamy-island-sync.<sub >.workers.dev/live.json')
const LIVE_API_URL = 'https://nizamy-island-sync.tawdeanjuman.workers.dev/live.json';
const LOCAL_LIVE_URL = './assets/live_island.json';
const LIVE_DATA_URL = new URLSearchParams(window.location.search).get('liveUrl') || LIVE_API_URL || LOCAL_LIVE_URL;
const WALK_EYE_HEIGHT = 0.95;
const WALK_SPEED = 2.1;
const SPRINT_SPEED = 4.3;
const WALK_STRIDE = 0.82;
const SPRINT_STRIDE = 0.92;
const BASE_FOV = 44;
const SPRINT_FOV = 48;
const AUTO_STEP_UP = 0.55;
const PLAYER_RADIUS = 0.55;
const MOSQUE_AABB = { minX: -7.96, maxX: 7.96, minZ: -6.11, maxZ: 7.37, minY: 4.5, maxY: 19.0 };
let storyTransparentCleared = false, storyBoundingSphereFit = false;
let boatBoxCollider = null;
let pierDeckWalkable = false;
let waterSplashBuffer = null;
let totalSplashesPlayed = 0;
let joyPointerId = null, lookPointerId = null, lookLastX = 0, lookLastY = 0, joyAutoSprint = false;

function getWalkFov(sprinting = false) {
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  if (aspect >= 1) return sprinting ? 68 : 62;
  const base = THREE.MathUtils.clamp(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(30)) / aspect) * (180 / Math.PI), 70, 86);
  return sprinting ? base + 5 : base;
}

const tStartLoad = performance.now();
const canvas = document.getElementById('scene-canvas');
const loadBar = document.getElementById('load-bar');
const loadStatus = document.getElementById('load-status');
const loaderEl = document.getElementById('loader');

// Reusable scratch objects (zero GC churn inside animate / raycast loops)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _vFwd = new THREE.Vector3();
const _vRight = new THREE.Vector3();
const _vUp = new THREE.Vector3(0, 1, 0);
const _vDown = new THREE.Vector3(0, -1, 0);
const _vNdc = new THREE.Vector2();
const _tmpDummy = new THREE.Object3D();
const _c1 = new THREE.Color();
const _c2 = new THREE.Color();
let isTabHidden = document.hidden;
document.addEventListener('visibilitychange', () => {
  isTabHidden = document.hidden;
  if (!isTabHidden) clock.getDelta(); // discard long pause delta
});

// ---------------------------------------------------------------------------
// 1. Real Astronomical Lunar Phase + Hijri Badge
// ---------------------------------------------------------------------------
function getLunarInfo(date = new Date()) {
  const days = (date.getTime() - REF_NEW_MOON_MS) / 86400000;
  const age = ((days % SYNODIC_MONTH) + SYNODIC_MONTH) % SYNODIC_MONTH;
  const frac = age / SYNODIC_MONTH;
  const hijriDay = Math.max(1, Math.min(30, Math.floor(age) + 1));
  let phaseName = 'محاق'; let emoji = '🌑';
  if (age < 1.8 || age > 27.7) { phaseName = 'محاق'; emoji = '🌑'; }
  else if (age < 6.4) { phaseName = 'هلال متزايد'; emoji = '🌒'; }
  else if (age < 8.4) { phaseName = 'تربيع أول'; emoji = '🌓'; }
  else if (age < 13.8) { phaseName = 'أحدب متزايد'; emoji = '🌔'; }
  else if (age < 16.0) { phaseName = 'بدر'; emoji = '🌕'; }
  else if (age < 21.0) { phaseName = 'أحدب متناقص'; emoji = '🌖'; }
  else if (age < 23.2) { phaseName = 'تربيع أخير'; emoji = '🌗'; }
  else { phaseName = 'هلال متناقص'; emoji = '🌘'; }
  return { age, frac, hijriDay, phaseName, emoji };
}

const lunarInfo = getLunarInfo(new Date());
const moonTxt = `${lunarInfo.emoji} ${lunarInfo.phaseName} (${lunarInfo.hijriDay} هـ)`;
document.getElementById('moon-chip').textContent = moonTxt;
const drMoon = document.getElementById('dr-moon-chip');
if (drMoon) drMoon.textContent = moonTxt;

let waveTargetMs = Date.UTC(2026, 11, 31, 18, 0, 0);
function updateCountdowns() {
  const now = new Date();
  const ramadan2027 = new Date(Date.UTC(2027, 1, 8, 0, 0, 0));
  const daysToRam = Math.max(0, Math.ceil((ramadan2027 - now) / 86400000));
  const ramTxt = `🌙 رمضان 2027: ${daysToRam} يوم`;
  document.getElementById('ramadan-chip').textContent = ramTxt;
  const drRam = document.getElementById('dr-ramadan-chip');
  if (drRam) drRam.textContent = ramTxt;
  const remMs = Math.max(0, waveTargetMs - now.getTime());
  const d = Math.floor(remMs / 86400000);
  const h = Math.floor((remMs % 86400000) / 3600000);
  const waveTxt = `🌊 الموجة القادمة: ${d}ي ${h}س`;
  document.getElementById('wave-chip').textContent = waveTxt;
  const drWave = document.getElementById('dr-wave-chip');
  if (drWave) drWave.textContent = waveTxt;
}
updateCountdowns();

// ---------------------------------------------------------------------------
// 2. Renderer (Adaptive AA & PixelRatio), Scene, Camera & MapControls
// ---------------------------------------------------------------------------
const initialAA = (window.devicePixelRatio || 1) < 2;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: initialAA, powerPreference: 'high-performance', preserveDrawingBuffer: true });
let currentPixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
renderer.setPixelRatio(currentPixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;

let fpsEMA = 60, fpsFrames = 0, lastPerfTime = performance.now();
let lastStoryWebGLReleased = false, storyImgReady = false;
let mobileSprintToggle = false;
let storedArchGroups = null;

function markShadowsDirty() {
  renderer.shadowMap.needsUpdate = true;
}

const scene = new THREE.Scene();
scene.background = new THREE.Color('#6FA4D8');
scene.fog = new THREE.FogExp2('#88B6E0', 0.0009);

const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.25, 4500);
camera.position.set(0, 108, 295);

const controls = new MapControls(camera, canvas);
controls.target.set(0, 8, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.enablePan = true;
controls.screenSpacePanning = false;
controls.zoomToCursor = true;
controls.panSpeed = 1.05;
controls.minDistance = 12;
controls.maxDistance = 360;
controls.maxPolarAngle = Math.PI * 0.46;
controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
controls.update();

// Instant cancel of flyTo whenever user grabs/scrolls controls
let camAnim = null;
controls.addEventListener('start', () => { camAnim = null; });
canvas.addEventListener('wheel', () => { camAnim = null; }, { passive: true });

// ---------------------------------------------------------------------------
// 3. Sky Dome, Pin-Point Stars, 3D Astronomical Moon & Shadow-Casting Lights
// ---------------------------------------------------------------------------
const skyUniforms = {
  uTopColor: { value: new THREE.Color('#2E6EC2') },
  uMidColor: { value: new THREE.Color('#77B1E4') },
  uHorizonColor: { value: new THREE.Color('#CBE0F0') },
};
const skyDome = new THREE.Mesh(
  new THREE.SphereGeometry(2400, 32, 20),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      varying vec3 vWorldDir;
      void main() {
        float h = clamp(vWorldDir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
        col = mix(col, uTopColor, smoothstep(0.22, 0.85, h));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  })
);
scene.add(skyDome);

const starCount = 420;
const starPos = new Float32Array(starCount * 3);
for (let i = 0; i < starCount; i++) {
  const u = (i * 0.61803398875) % 1;
  const v = 0.08 + 0.90 * (((i * 0.38196601) + Math.sin(i * 12.9898) * 0.5 + 0.5) % 1);
  const th = u * Math.PI * 2.0;
  const el = Math.asin(Math.min(1, v));
  starPos[i * 3] = Math.cos(el) * Math.cos(th) * 2050;
  starPos[i * 3 + 1] = Math.sin(el) * 2050;
  starPos[i * 3 + 2] = Math.cos(el) * Math.sin(th) * 2050;
}
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
const starMat = new THREE.PointsMaterial({ color: '#EAF2FF', size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0.0, depthWrite: false });
const starField = new THREE.Points(starGeo, starMat);
scene.add(starField);

const phaseRad = lunarInfo.frac * Math.PI * 2.0;
const moonUniforms = {
  uSunDir: { value: new THREE.Vector3(Math.sin(phaseRad), 0.14, -Math.cos(phaseRad)).normalize() },
  uVis: { value: 0.0 },
};
const moonMesh = new THREE.Mesh(
  new THREE.SphereGeometry(24, 48, 32),
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: moonUniforms,
    vertexShader: `
      varying vec3 vNormalW; varying vec3 vObjPos; varying vec3 vViewDir;
      void main() {
        vObjPos = normalize(position);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir; uniform float uVis;
      varying vec3 vNormalW; varying vec3 vObjPos; varying vec3 vViewDir;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float noise(vec3 p) {
        vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x), mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
          mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x), mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z
        );
      }
      void main() {
        float maria = noise(vObjPos * 2.8) * 0.65 + noise(vObjPos * 6.5) * 0.35;
        float crater = noise(vObjPos * 14.0);
        vec3 albedo = mix(vec3(0.45, 0.44, 0.43), vec3(0.90, 0.88, 0.83), smoothstep(0.32, 0.68, maria));
        albedo *= mix(0.76, 1.05, smoothstep(0.18, 0.72, crater));
        float lit = smoothstep(-0.08, 0.22, dot(normalize(vNormalW), normalize(uSunDir)));
        float rim = pow(1.0 - max(0.0, dot(normalize(vNormalW), normalize(vViewDir))), 3.0);
        vec3 col = albedo * mix(0.08, 1.05, lit) + vec3(0.58, 0.74, 0.96) * rim * 0.35 * lit;
        gl_FragColor = vec4(col, uVis);
        #include <colorspace_fragment>
      }
    `,
  })
);
moonMesh.position.set(105, 155, -960);
scene.add(moonMesh);

// Sun with crisp 2048x2048 PCFSoftShadowMap covering the whole island
const sunLight = new THREE.DirectionalLight('#FFF3DA', 2.95);
sunLight.position.set(120, 220, 140);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.left = -145;
sunLight.shadow.camera.right = 145;
sunLight.shadow.camera.top = 145;
sunLight.shadow.camera.bottom = -145;
sunLight.shadow.camera.near = 10;
sunLight.shadow.camera.far = 650;
sunLight.shadow.bias = -0.0005;
sunLight.shadow.normalBias = 0.04;
scene.add(sunLight);

const hemiLight = new THREE.HemisphereLight('#BCE0FF', '#2C5C38', 0.56);
scene.add(hemiLight);

const moonLight = new THREE.DirectionalLight('#8AB4F8', 0.0);
moonLight.position.set(90, 200, -180);
scene.add(moonLight);

const mosqueLight = new THREE.PointLight('#FFAE54', 0.0, 68, 1.8);
mosqueLight.position.set(0, 13, 6);
scene.add(mosqueLight);

const pierLight = new THREE.PointLight('#FF9E44', 0.0, 48, 1.8);
pierLight.position.set(0, 6.2, 156);
scene.add(pierLight);

// ---------------------------------------------------------------------------
// 4. Zero-Emission Animated Ocean Shader + Shallow Water Ripple Pool
// ---------------------------------------------------------------------------
function shoreRAt(th) {
  return 136.0 * (1.0 + 0.075 * Math.sin(2.0 * th + 0.35) + 0.058 * Math.cos(3.0 * th - 0.85) + 0.036 * Math.sin(5.0 * th + 1.15) + 0.020 * Math.cos(7.0 * th - 0.25));
}

const oceanUniforms = {
  uTime: { value: 0.0 },
  uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.4).normalize() },
  uSunColor: { value: new THREE.Color('#FFF3DA') },
  uDeepColor: { value: new THREE.Color('#0E6882') },
  uShallowColor: { value: new THREE.Color('#28C6C8') },
  uFogColor: { value: new THREE.Color('#88B6E0') },
  uNightMix: { value: 0.0 },
  uStormMix: { value: 0.0 },
};
const oceanMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(4200, 4200, 1, 1),
  new THREE.ShaderMaterial({
    uniforms: oceanUniforms,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime; uniform vec3 uSunDir; uniform vec3 uSunColor;
      uniform vec3 uDeepColor; uniform vec3 uShallowColor; uniform vec3 uFogColor;
      uniform float uNightMix; uniform float uStormMix;
      varying vec3 vWorldPos;
      float shoreR(float th) {
        return 136.0 * (1.0 + 0.075*sin(2.0*th+0.35) + 0.058*cos(3.0*th-0.85) + 0.036*sin(5.0*th+1.15) + 0.020*cos(7.0*th-0.25));
      }
      void main() {
        vec2 p = vWorldPos.xz;
        float r = length(p);
        float th = atan(-p.y, p.x);
        float d = r - shoreR(th);
        float chop = mix(1.0, 1.75, uStormMix);
        float spd = mix(1.0, 1.55, uStormMix);
        float w1 = sin(p.x * 0.12 + uTime * 1.05 * spd) * cos(p.y * 0.10 - uTime * 0.78 * spd);
        float w2 = sin(p.x * 0.27 - p.y * 0.23 + uTime * 1.45 * spd);
        float w3 = sin((p.x * 0.45 - p.y * 0.89) * 0.042 + w1 * 1.6 + uTime * 0.95 * spd);
        vec3 n = normalize(vec3((w1 * 0.044 + w2 * 0.024 + w3 * 0.016) * chop, 1.0, (w1 * 0.036 - w2 * 0.026 - w3 * 0.020) * chop));
        vec3 v = normalize(cameraPosition - vWorldPos);
        vec3 col = mix(uShallowColor, uDeepColor, smoothstep(4.0, 125.0, d));
        float distFade = 1.0 - smoothstep(140.0, 520.0, d);
        float swellBand = smoothstep(0.62, 0.98, w3 * 0.5 + 0.5) * 0.055 * distFade * mix(0.6, 1.15, uStormMix);
        col = mix(col, mix(vec3(0.45, 0.88, 0.94), vec3(0.28, 0.44, 0.56), max(uNightMix, uStormMix)), swellBand * smoothstep(8.0, 42.0, d));
        float waveMod = 1.2 * sin(20.0 * th + uTime * 0.9) + 0.7 * cos(32.0 * th - uTime * 0.7);
        float foam = exp(-pow((d - (2.4 + waveMod)) / 3.5, 2.0)) * 0.72;
        col = mix(col, vec3(0.92, 0.98, 0.99), foam * mix(1.0, 0.26, uNightMix));
        vec3 h = normalize(normalize(uSunDir) + v);
        float spec = pow(max(0.0, dot(n, h)), mix(84.0, 42.0, uStormMix));
        col += uSunColor * spec * mix(0.68, 0.24, max(uNightMix, uStormMix * 0.7));
        float fogF = smoothstep(380.0, 1480.0, length(cameraPosition - vWorldPos));
        col = mix(col, uFogColor, fogF);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  })
);
oceanMesh.rotation.x = -Math.PI / 2;
oceanMesh.position.y = 0.02;
scene.add(oceanMesh);

// Shallow-water ripple ring pool (appears around player feet inside sea)
const ripplePool = [];
for (let i = 0; i < 6; i++) {
  const rm = new THREE.Mesh(
    new THREE.RingGeometry(0.35, 0.52, 28),
    new THREE.MeshBasicMaterial({ color: '#E8FAFF', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
  );
  rm.rotation.x = -Math.PI / 2;
  rm.position.y = 0.06;
  rm.visible = false;
  rm.userData = { age: 99, active: false };
  scene.add(rm);
  ripplePool.push(rm);
}
let rippleTimer = 0;
function spawnRipple(x, z) {
  const r = ripplePool.find((m) => !m.userData.active) || ripplePool[0];
  r.position.set(x, 0.06, z);
  r.scale.set(1, 1, 1);
  r.material.opacity = 0.65;
  r.visible = true;
  r.userData = { age: 0, active: true };
}

// Soft radial gradient sprite texture for street/pier lantern night halos (ZERO squares!)
function makeHaloTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0.0, 'rgba(255,214,132,0.92)');
  g.addColorStop(0.28, 'rgba(255,172,72,0.38)');
  g.addColorStop(0.65, 'rgba(255,140,42,0.08)');
  g.addColorStop(1.0, 'rgba(255,140,42,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
const lanternHaloMat = new THREE.SpriteMaterial({
  map: makeHaloTexture(),
  color: '#FFBA66',
  transparent: true,
  opacity: 0.0,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
const lanternHaloGroup = new THREE.Group();
lanternHaloGroup.visible = false;
scene.add(lanternHaloGroup);

// 8 Stylized 3D Seagulls with Articulated Flapping Wings (Day/Dusk)
const gullGroup = new THREE.Group();
const gullBodyMat = new THREE.MeshStandardMaterial({ color: '#F6F9FC', roughness: 0.55 });
const gullTipMat = new THREE.MeshStandardMaterial({ color: '#4B5E6B', roughness: 0.65 });
const gullBodyGeo = new THREE.ConeGeometry(0.18, 1.05, 6);
gullBodyGeo.rotateX(Math.PI / 2);
const gullWingGeo = new THREE.BufferGeometry();
gullWingGeo.setAttribute('position', new THREE.Float32BufferAttribute([
  0.0, 0.0, 0.28,  1.25, 0.16, -0.05,  0.0, 0.0, -0.26,
  1.25, 0.16, -0.05,  2.15, -0.05, -0.34,  0.0, 0.0, -0.26,
], 3));
gullWingGeo.computeVertexNormals();
const gullTipGeo = new THREE.BufferGeometry();
gullTipGeo.setAttribute('position', new THREE.Float32BufferAttribute([
  1.25, 0.16, -0.05,  2.22, -0.06, -0.36,  1.65, 0.05, -0.26,
], 3));
gullTipGeo.computeVertexNormals();
const gulls = [];
for (let i = 0; i < 8; i++) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(gullBodyGeo, gullBodyMat);
  g.add(body);
  const leftWing = new THREE.Group();
  leftWing.position.set(-0.08, 0.04, 0.0);
  const lwInner = new THREE.Mesh(gullWingGeo, gullBodyMat);
  lwInner.scale.x = -1;
  lwInner.material = gullBodyMat;
  const lwMat = gullBodyMat.clone();
  lwMat.side = THREE.DoubleSide;
  lwInner.material = lwMat;
  const lwTip = new THREE.Mesh(gullTipGeo, gullTipMat.clone());
  lwTip.material.side = THREE.DoubleSide;
  lwTip.scale.x = -1;
  leftWing.add(lwInner, lwTip);

  const rightWing = new THREE.Group();
  rightWing.position.set(0.08, 0.04, 0.0);
  const rwInner = new THREE.Mesh(gullWingGeo, lwMat);
  const rwTip = new THREE.Mesh(gullTipGeo, lwTip.material);
  rightWing.add(rwInner, rwTip);

  g.add(leftWing, rightWing);
  const sc = 0.88 + (i % 3) * 0.2;
  g.scale.setScalar(sc);
  g.userData = {
    rad: 44 + (i * 12) % 62,
    alt: 27 + (i * 6.5) % 22,
    ph: i * (Math.PI * 2 / 8),
    spd: (i % 2 === 0 ? 1 : -1) * (0.14 + (i % 3) * 0.035),
    cy: -42 + (i % 4) * 14,
    flapSpd: 4.8 + (i % 3) * 0.8,
    leftWing,
    rightWing,
  };
  gullGroup.add(g);
  gulls.push(g);
}
scene.add(gullGroup);

// ---------------------------------------------------------------------------
// 4b. Giant Living Horizon Tsunami (NE Horizon — scales with worldState.tsunamiDay)
// ---------------------------------------------------------------------------
const TSUNAMI_DIR = new THREE.Vector3(0.45, 0, -0.893).normalize();
const TSUNAMI_BASE_H = 120;
const TSUNAMI_DAY_TABLE = {
  7: { dist: 860, h: 102, w: 1.38 },
  6: { dist: 740, h: 114, w: 1.28 },
  5: { dist: 625, h: 126, w: 1.18 },
  4: { dist: 520, h: 138, w: 1.10 },
  3: { dist: 425, h: 152, w: 1.02 },
  2: { dist: 350, h: 165, w: 0.94 },
  1: { dist: 270, h: 190, w: 0.88 },
};
const tsunamiUniforms = {
  uTime: { value: 0.0 },
  uFogColor: { value: new THREE.Color('#CBE0F0') },
  uNightMix: { value: 0.0 },
  uStormMix: { value: 0.0 },
};
const tsunamiGroup = new THREE.Group();
(function buildTsunamiWave() {
  const segX = 64, segY = 22;
  const arcHalfW = 580;
  const pos = [];
  const uvs = [];
  const idx = [];
  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY; // 0 = below sea base, 1 = curling crest
    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX; // 0..1 across width
      const s = u * 2.0 - 1.0; // -1..1
      // Smooth cosine taper ALL THE WAY DOWN to 0 at both edges (zero cliff-cut sides!)
      const edgeTaper = Math.pow(Math.max(0, Math.cos(s * Math.PI * 0.5)), 1.25);
      const x = s * arcHalfW;
      const arcCurve = Math.pow(s, 2.0) * 185.0; // concave horizon embrace toward island
      const curlForward = Math.pow(v, 2.0) * 64.0 - Math.pow(Math.max(0, v - 0.78) / 0.22, 2.0) * 20.0;
      const z = arcCurve + curlForward * edgeTaper;
      const crestRipple = (Math.sin(u * Math.PI * 14.0) * 3.0 + Math.cos(u * Math.PI * 25.0) * 1.6) * Math.pow(v, 1.8);
      const rawY = iy === 0 ? -14.0 : (v * TSUNAMI_BASE_H - Math.pow(Math.max(0, v - 0.85) / 0.15, 2.0) * 8.0 + crestRipple);
      const y = iy === 0 ? -14.0 : rawY * edgeTaper;
      pos.push(x, y, z);
      uvs.push(u, v);
    }
  }
  const stride = segX + 1;
  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      idx.push(a, b, d, a, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();

  const mat = new THREE.ShaderMaterial({
    uniforms: tsunamiUniforms,
    side: THREE.DoubleSide,
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec3 p = position;
        float edge = pow(max(0.0, cos((uv.x * 2.0 - 1.0) * 1.570796)), 1.25);
        float sway = sin(uv.x * 18.0 + uTime * 1.35) * 3.2 * uv.y * edge;
        p.y += sin(uv.x * 26.0 - uTime * 1.75) * 1.8 * smoothstep(0.55, 1.0, uv.y) * edge;
        p.z += sway;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uFogColor;
      uniform float uNightMix;
      uniform float uStormMix;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      void main() {
        float n1 = noise(vec2(vUv.x * 24.0, vUv.y * 6.0 - uTime * 0.55));
        float n2 = noise(vec2(vUv.x * 58.0 + 3.1, vUv.y * 14.0 - uTime * 0.95));
        float n3 = noise(vec2(vUv.x * 110.0, vUv.y * 22.0 + uTime * 0.65));
        float streaks = n1 * 0.50 + n2 * 0.32 + n3 * 0.18;

        vec3 dayBase = vec3(0.055, 0.408, 0.510); // matches ocean #0E6882
        vec3 dayMid  = vec3(0.06, 0.48, 0.65);
        vec3 dayLip  = vec3(0.22, 0.78, 0.85);
        vec3 darkBase = vec3(0.027, 0.122, 0.188); // matches storm ocean #071F30
        vec3 darkMid  = vec3(0.05, 0.22, 0.36);
        vec3 darkLip  = vec3(0.18, 0.44, 0.56);

        float dm = clamp(max(uNightMix * 0.92, uStormMix * 0.82), 0.0, 1.0);
        vec3 baseCol = mix(dayBase, darkBase, dm);
        vec3 midCol  = mix(dayMid, darkMid, dm);
        vec3 lipCol  = mix(dayLip, darkLip, dm);

        vec3 col = mix(baseCol, midCol, smoothstep(0.08, 0.56, vUv.y));
        col = mix(col, lipCol, smoothstep(0.56, 0.90, vUv.y));
        col += mix(vec3(0.06, 0.16, 0.20), vec3(0.03, 0.08, 0.12), dm) * smoothstep(0.42, 0.85, streaks) * smoothstep(0.15, 0.90, vUv.y);

        // Organic breaking white seafoam crest & delicate lacy foam trails
        float crestNoise = (n1 - 0.5) * 0.12 + (n2 - 0.5) * 0.06;
        float foamLip = smoothstep(0.81 + crestNoise, 0.95, vUv.y);
        float sprayVeins = smoothstep(0.58, 0.84, streaks) * smoothstep(0.36, 0.86, vUv.y) * 0.40;
        float sideFade = smoothstep(0.0, 0.16, vUv.x) * (1.0 - smoothstep(0.84, 1.0, vUv.x));
        vec3 foamCol = mix(vec3(0.95, 0.99, 1.0), vec3(0.68, 0.80, 0.88), dm * 0.72);
        col = mix(col, foamCol, clamp((foamLip + sprayVeins) * sideFade, 0.0, 0.94));

        // Seamless fade into ocean surface at bottom (y near 0)
        col = mix(baseCol, col, smoothstep(0.02, 0.20, vUv.y));

        // Partial atmospheric haze so tsunami stays dramatic even at Day 7!
        float dist = length(cameraPosition - vWorldPos);
        float fogF = smoothstep(450.0, 1900.0, dist) * 0.34;
        col = mix(col, uFogColor, fogF);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
  const wallMesh = new THREE.Mesh(geo, mat);
  tsunamiGroup.add(wallMesh);

  // Soft white crest mist sprites riding along the middle 75% of the curling crest
  const mistTex = makeHaloTexture();
  const mistMat = new THREE.SpriteMaterial({
    map: mistTex,
    color: '#E6F9FF',
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  for (let i = 0; i < 12; i++) {
    const s = (i / 11) * 1.5 - 0.75;
    const edgeTaper = Math.pow(Math.max(0, Math.cos(s * Math.PI * 0.5)), 1.25);
    const sp = new THREE.Sprite(mistMat);
    sp.position.set(s * arcHalfW * 0.92, (TSUNAMI_BASE_H * 0.96) * edgeTaper, Math.pow(s, 2.0) * 185.0 + 48.0 * edgeTaper);
    const sz = 78 * edgeTaper + 28;
    sp.scale.set(sz * 1.5, sz * 0.55, 1);
    tsunamiGroup.add(sp);
  }
})();
tsunamiGroup.visible = true;
scene.add(tsunamiGroup);

// Dynamic World State containers (orchards, waterfall FX, hidden vote structures, future modules)
const orchardsGroup = new THREE.Group();
const breezeFoliageObjs = [];
scene.add(orchardsGroup);

const waterfallFxGroup = new THREE.Group();
const waterfallMistSprites = [];
let waterfallFlowUniforms = null;
scene.add(waterfallFxGroup);

const voteStructGroup = new THREE.Group();
const voteStructs = { seawall: new THREE.Group(), lighthouse: new THREE.Group(), fortress: new THREE.Group() };
voteStructs.seawall.visible = false;
voteStructs.lighthouse.visible = false;
voteStructs.fortress.visible = false;
voteStructGroup.add(voteStructs.seawall, voteStructs.lighthouse, voteStructs.fortress);
scene.add(voteStructGroup);
let lighthouseBeamGroup = null;
let lighthouseLanternMat = null;

// Future season expansion module registry (loaded dynamically later when enabled in unlockedModules)
const MODULE_REGISTRY = {
  mountain_cave: null,
  tribes_animals: null,
  neighbor_islands: null,
  island_airport: null,
};
const loadedModules = new Set();
function syncUnlockedModules(list = []) {
  if (!Array.isArray(list)) return;
  for (const id of list) {
    if (loadedModules.has(id)) continue;
    const loaderFn = MODULE_REGISTRY[id];
    if (typeof loaderFn === 'function') {
      loadedModules.add(id);
      try { loaderFn(scene); } catch {}
    }
  }
}

const DEFAULT_WORLD_STATE = {
  episode: 1,
  tsunamiDay: 7,
  skyMood: 'day',
  orchardsEnabled: true,
  voteStructures: { seawall: false, lighthouse: false, fortress: false },
  unlockedModules: [],
  announcement: '',
};
let worldState = { ...DEFAULT_WORLD_STATE, voteStructures: { ...DEFAULT_WORLD_STATE.voteStructures } };
let activeSkyMood = 'day';
let lastAppliedSkyMood = null;
let hasAppliedInitialWorld = false;
let stormFlash = 0;
let nextLightningAt = 5.5;

const markerMesh = new THREE.Mesh(
  new THREE.RingGeometry(2.6, 3.3, 32),
  new THREE.MeshBasicMaterial({ color: '#FABE23', side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
);
markerMesh.rotation.x = -Math.PI / 2;
markerMesh.visible = false;
scene.add(markerMesh);

// ---------------------------------------------------------------------------
// 5. Scene State & GLB Loading (Shadows + Dark Daytime Glass + Lantern Halos)
// ---------------------------------------------------------------------------
let plotsData = [];
let basePlotsById = new Map();
let extraOwnerByPlotId = new Map();
let buildingInstancedEntries = [];
let visiblePlotIds = new Set();
let mosqueRoot = null;
let liveState = {
  activePlots: 12,
  mosqueBuilt: true,
  mosqueName: 'مسجد النور',
  landmarks: {
    mosque:    { name: 'مسجد النور',    namedBy: '@ahmed_dev',   subtitle: 'قلب الجزيرة — أوّل معلم مبني' },
    mountain:  { name: 'جبل الصمود',    namedBy: 'متاح للتسمية', subtitle: 'أعلى نقطة تحمي الجزيرة' },
    waterfall: { name: 'شلال الحياة',   namedBy: 'متاح للتسمية', subtitle: 'مصدر المياه العذبة الوحيد' },
    pier:      { name: 'ميناء الجزيرة', namedBy: 'متاح للتسمية', subtitle: 'بوابة وصول السكان الجدد' },
  },
  residents: [],
};
let tickerIdx = 0, tickerTimer = null;
let boatObj = null;
const flagObjs = [];
const palmObjs = [];
const dynamicGlowMats = [];
const houseWindowEntries = []; // { mat, im, entry, darkGlass, warmGlass }
const walkableMeshes = [];
const landmarkMeshes = [];
const smallShadowMeshes = [];
const boulderObstacles = [];
const boulderColliders = [];
let buildingColliders = [];
let staticFountainStreamHidden = false;
let pierRampAdded = false;
let arabianBoatGroup = null;
let oldBoatHidden = false;
let pierWoodMatRef = null;
let fountainDropIM = null;
let fountainRippleIM = null;
let activeFountains = [];
let nameplateTargets = [];
const nameplatePool = [];
const NAMEPLATE_POOL_SIZE = 24;
const MAX_VISIBLE_NAMEPLATES = 20;
let totalTriangles = 0, instancedCount = 0;
let selectedPlot = null;
let currentHour = new Date().getHours() + new Date().getMinutes() / 60;
let currentCityOn = 0;
let manualTimeOverride = false;
const isTouchCapable = () => ('ontouchstart' in window && navigator.maxTouchPoints > 0) || window.matchMedia?.('(pointer: coarse)')?.matches;
const detectDefaultQuality = () => {
  const saved = localStorage.getItem('nizamy_island_quality');
  if (saved === 'high' || saved === 'low') return saved;
  return (isTouchCapable() || window.innerWidth <= 768 || (navigator.hardwareConcurrency || 8) <= 4) ? 'low' : 'high';
};
let qualityMode = detectDefaultQuality();

function getRankForPlot(id) { return id <= 125 ? '👑 مجلس المؤسسين — الصف الأول' : '🏡 سكان الجزيرة'; }
function getDefaultRole(id) { return id <= 125 ? 'مؤسّس في الجزيرة' : 'ساكن في الجزيرة'; }
function setProgress(pct, txt) { loadBar.style.width = `${pct}%`; loadStatus.textContent = txt; }

const dracoLoader = new DRACOLoader();
dracoLoader.setDecoderPath('./vendor/draco/gltf/');
const gltfLoader = new GLTFLoader();
gltfLoader.setDRACOLoader(dracoLoader);

function extractLanternHalosFromMesh(mesh) {
  mesh.updateMatrixWorld(true);
  const pos = mesh.geometry.attributes.position;
  const buckets = new Map();
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    const key = `${Math.round(v.x / 1.4)}_${Math.round(v.y / 1.8)}_${Math.round(v.z / 1.4)}`;
    let b = buckets.get(key);
    if (!b) { b = { sx: 0, sy: 0, sz: 0, n: 0 }; buckets.set(key, b); }
    b.sx += v.x; b.sy += v.y; b.sz += v.z; b.n++;
  }
  for (const b of buckets.values()) {
    const sp = new THREE.Sprite(lanternHaloMat);
    sp.position.set(b.sx / b.n, b.sy / b.n, b.sz / b.n);
    sp.scale.set(3.4, 3.4, 1);
    lanternHaloGroup.add(sp);
  }
}

async function loadWorld() {
  setProgress(15, 'جاري تحميل بيانات القطع...');
  const plotsResp = await fetch('./assets/plots_data.json');
  const plotsJson = await plotsResp.json();
  plotsData = (plotsJson.plots || []).map((p) => ({
    ...p, rank: getRankForPlot(p.id), role: getDefaultRole(p.id),
  }));
  basePlotsById = new Map(plotsData.map((p) => [p.id, p]));

  setProgress(38, 'جاري تحميل تضاريس الجزيرة والمسجد (Draco)...');
  const terrainGltf = await gltfLoader.loadAsync('./assets/island_terrain_and_mosque.glb?v=422');
  terrainGltf.scene.traverse((obj) => {
    if (obj.name && obj.name.includes('Nizamy_Central_Mosque') && !mosqueRoot) mosqueRoot = obj;
    if (!obj.isMesh) return;
    const g = obj.geometry;
    totalTriangles += g.index ? g.index.count / 3 : g.attributes.position.count / 3;
    const fullName = `${obj.parent?.name || ''} ${obj.name || ''}`;

    // Real shadows: terrain & roads receive, vertical structures cast
    if (/Island_Land|Central_Plaza|Roads_And_Rings|Wooden_Pier|Mountain_Realistic|Nizamy_Central_Mosque/.test(fullName)) {
      obj.receiveShadow = true;
    }
    if (/Mountain_Realistic|Nizamy_Central_Mosque|Coastal_Palm|Organic_Tree|Plaza_Shrub|Hill_Shrub|Boulder|Wooden_Pier|Street_Lanterns/.test(fullName)) {
      obj.castShadow = true;
    }
    if (/Plaza_Shrub|Hill_Shrub|Street_Lanterns/.test(fullName)) {
      smallShadowMeshes.push(obj);
    }
    if (/Nizamy_Central_Mosque/.test(fullName)) {
      obj.userData.landmarkKey = 'mosque';
      landmarkMeshes.push(obj);
    } else if (/Mountain_Realistic/.test(fullName)) {
      obj.userData.landmarkKey = 'mountain';
      landmarkMeshes.push(obj);
    } else if (/Waterfall_Curved_Flow|Plunge_Pool_Realistic/.test(fullName)) {
      obj.userData.landmarkKey = 'waterfall';
      landmarkMeshes.push(obj);
    } else if (/Wooden_Pier|Pier_Boat|Pier_Flag/.test(fullName)) {
      obj.userData.landmarkKey = 'pier';
      landmarkMeshes.push(obj);
    }
    if (/Island_Land|Central_Plaza|Roads_And_Rings|Wooden_Pier|Mountain_Realistic|Bridge/.test(fullName)) {
      obj.userData.surfaceTag = /Wooden_Pier|Bridge/.test(fullName) ? 'wood'
        : (/Central_Plaza|Roads_And_Rings/.test(fullName) ? 'stone'
        : (/Mountain_Realistic/.test(fullName) ? 'rock' : 'grass'));
      walkableMeshes.push(obj);
    }
    if (/Boulder/.test(fullName)) boulderObstacles.push(obj);

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    mats.forEach((m) => {
      if (!m) return;
      const nm = (m.name || '').toLowerCase();
      if (/wooden_pier/.test(fullName.toLowerCase()) && !pierWoodMatRef && !nm.includes('lantern') && !nm.includes('flag')) {
        pierWoodMatRef = m;
      }
      if (nm.includes('mosque_window') || nm.includes('mosque_arcade') || nm.includes('lantern_glow')) {
        m.color = new THREE.Color(nm.includes('lantern') ? '#26383B' : '#1C3538');
        m.roughness = 0.12;
        m.metalness = 0.18;
        m.emissive = new THREE.Color(nm.includes('lantern') ? '#FFB458' : '#FFA448');
        m.emissiveIntensity = 0.0;
        dynamicGlowMats.push({ mat: m, dayColor: nm.includes('lantern') ? '#26383B' : '#1C3538', nightColor: '#FFA852', max: nm.includes('lantern') ? 2.4 : 1.7 });
        if (nm.includes('lantern')) extractLanternHalosFromMesh(obj);
      } else if (nm.includes('plaza_gold') || nm.includes('plaza_emerald')) {
        m.emissive = new THREE.Color(nm.includes('emerald') ? '#15A86E' : '#F2C246');
        m.emissiveIntensity = 0.0;
        dynamicGlowMats.push({ mat: m, dayColor: null, nightColor: null, max: nm.includes('emerald') ? 0.8 : 1.6 });
      } else if (nm.includes('waterfall') || nm.includes('stream') || nm.includes('water') || nm.includes('pool')) {
        m.emissive = new THREE.Color('#000000');
        m.emissiveIntensity = 0.0;
        m.roughness = 0.11;
      }
      if (m.name === 'Mat_Island_Terrain_Web' || m.name === 'Mat_Mountain_Web') m.vertexColors = true;
    });

    if (obj.name.includes('Pier_Boat') || obj.parent?.name?.includes('Pier_Boat')) {
      const oldB = obj.parent?.name?.includes('Pier_Boat') ? obj.parent : obj;
      oldB.visible = false;
      oldBoatHidden = true;
    }
    if (obj.name.includes('Pier_Flag')) flagObjs.push(obj);
    if (obj.name.includes('Coastal_Palm') || obj.name.includes('Organic_Tree')) palmObjs.push({ obj, baseZ: obj.rotation.z, ph: palmObjs.length * 0.7 });
  });
  scene.add(terrainGltf.scene);
  terrainGltf.scene.updateMatrixWorld(true);

  // Precompute solid 3D cylinder colliders for every boulder
  const _bBox = new THREE.Box3();
  const _bCtr = new THREE.Vector3();
  const _bSz = new THREE.Vector3();
  for (const bo of boulderObstacles) {
    _bBox.setFromObject(bo);
    _bBox.getCenter(_bCtr);
    _bBox.getSize(_bSz);
    boulderColliders.push({
      x: _bCtr.x, z: _bCtr.z,
      r: Math.max(_bSz.x, _bSz.z) * 0.44,
      minY: _bBox.min.y - 0.5, maxY: _bBox.max.y + 1.5,
    });
  }

  // Build smooth wooden ramp + steps onto the pier & replace old boat with Arabian sailboat
  buildPierRampAndBoat(pierWoodMatRef);
  buildAppleOrchardsAndArbors();
  buildWaterfallFlowAndMist(terrainGltf.scene);
  buildVoteStructures();
  applyWorldState(worldState, false);
  initNameplatePool();

  setProgress(68, 'جاري تحميل النماذج الفردية وبناء InstancedMesh...');
  const archGltf = await gltfLoader.loadAsync('./assets/archetypes.glb');
  const archGroups = { villa: [], cottage: [], cottage_sand: [], tree: [], fountain: [] };
  archGltf.scene.updateMatrixWorld(true);
  archGltf.scene.traverse((obj) => {
    if (!obj.isMesh) return;
    let p = obj, foundKey = null;
    while (p) {
      for (const k of ['cottage_sand', 'cottage', 'villa', 'tree', 'fountain']) {
        if (p.name === `Archetype_${k}` || p.name.startsWith(`Archetype_${k}.`)) { foundKey = k; break; }
      }
      if (foundKey) break;
      p = p.parent;
    }
    if (foundKey) archGroups[foundKey].push(obj);
  });
  storedArchGroups = archGroups;

  const byKind = { villa: [], cottage: [], cottage_sand: [], tree: [], fountain: [] };
  plotsData.forEach((pl) => { if (byKind[pl.kind]) byKind[pl.kind].push(pl); });

  const dummy = new THREE.Object3D();
  const darkGlass = new THREE.Color('#1C3538');
  const warmGlass = new THREE.Color('#FFB86C');

  for (const kind of Object.keys(byKind)) {
    const list = byKind[kind];
    const prims = archGroups[kind];
    if (!list.length || !prims.length) continue;

    for (const srcMesh of prims) {
      const nmRaw = srcMesh.material?.name || '';
      const nm = nmRaw.toLowerCase();
      // Hide static frozen fountain droplets — replaced with smooth continuous animated arcs!
      if (kind === 'fountain' && nm.includes('fountain_water_stream')) {
        staticFountainStreamHidden = true;
        continue;
      }

      const mat = srcMesh.material.clone();
      const isWin = nm.includes('interior_glow') || nm.includes('cottage_glow');
      const isWater = nm.includes('water') || nm.includes('pool');

      if (isWater) {
        mat.emissive = new THREE.Color('#000000');
        mat.emissiveIntensity = 0.0;
        mat.roughness = 0.10;
      }
      if (isWin) {
        mat.color = new THREE.Color('#FFFFFF');
        mat.roughness = 0.10;
        mat.metalness = 0.16;
        mat.emissive = new THREE.Color('#FFB058');
        mat.emissiveIntensity = 0.0;
        // Modulate emissive radiance per instance via instanceColor so 65% glow warm at night, 0% by day!
        mat.onBeforeCompile = (shader) => {
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <emissivemap_fragment>',
            `#include <emissivemap_fragment>
            #ifdef USE_INSTANCING_COLOR
              totalEmissiveRadiance *= vColor;
            #endif`
          );
        };
      }

      const im = new THREE.InstancedMesh(srcMesh.geometry, mat, list.length);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.castShadow = !isWater;
      im.receiveShadow = true;
      im.count = 0; // packed in applyLiveData so zero hidden plots are ever drawn!
      const triCount = srcMesh.geometry.index ? srcMesh.geometry.index.count / 3 : srcMesh.geometry.attributes.position.count / 3;
      totalTriangles += triCount * list.length;

      for (let i = 0; i < list.length; i++) {
        if (isWin) im.setColorAt(i, darkGlass);
      }
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      scene.add(im);
      const entry = { im, list, visibleList: [], kind, isWater };
      buildingInstancedEntries.push(entry);
      if (isWin) houseWindowEntries.push({ mat, im, entry, darkGlass, warmGlass });
      instancedCount += list.length;
    }
  }

  // Lightweight animated water streams + basin ripples for visible fountains ONLY
  const maxFountains = Math.max(1, byKind.fountain.length);
  const dropGeo = new THREE.SphereGeometry(0.062, 6, 5);
  const dropMat = new THREE.MeshStandardMaterial({
    color: '#CBEFF8',
    roughness: 0.12,
    metalness: 0.08,
    transparent: true,
    opacity: 0.86,
    emissive: '#000000',
    emissiveIntensity: 0.0,
  });
  fountainDropIM = new THREE.InstancedMesh(dropGeo, dropMat, maxFountains * 24);
  fountainDropIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  fountainDropIM.castShadow = false;
  fountainDropIM.receiveShadow = false;
  fountainDropIM.count = 0;
  scene.add(fountainDropIM);

  const fRipGeo = new THREE.RingGeometry(0.28, 0.36, 20);
  fRipGeo.rotateX(-Math.PI / 2);
  const fRipMat = new THREE.MeshBasicMaterial({
    color: '#E4FAFF',
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  fountainRippleIM = new THREE.InstancedMesh(fRipGeo, fRipMat, maxFountains * 2);
  fountainRippleIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  fountainRippleIM.castShadow = false;
  fountainRippleIM.receiveShadow = false;
  fountainRippleIM.count = 0;
  scene.add(fountainRippleIM);

  setProgress(88, 'جاري تحميل البيانات الحيّة...');
  await fetchAndApplyLiveData();
  setInterval(fetchAndApplyLiveData, 60000);

  setProgress(95, 'ضبط الجودة والظلال ودورة اليوم...');
  applyQualityMode(qualityMode, false);
  if (!activeSkyMood) {
    applyTimeOfDay(currentHour);
    syncTimeUI(currentHour);
  } else {
    applySkyMood(activeSkyMood);
  }
  setInterval(() => {
    if (!manualTimeOverride && !isTabHidden && !activeSkyMood) {
      const n = new Date();
      applyTimeOfDay(n.getHours() + n.getMinutes() / 60);
      syncTimeUI(currentHour);
    }
  }, 30000);

  const loadMs = Math.round(performance.now() - tStartLoad);
  window.__NIZAMY_STATS = {
    plots: plotsData.length,
    activePlots: liveState.activePlots,
    totalTriangles: Math.round(totalTriangles),
    instancedDraws: instancedCount,
    loadTimeMs: loadMs,
    lanternHaloCount: lanternHaloGroup.children.length,
    lunarAgeDays: Number(lunarInfo.age.toFixed(2)),
    lunarPhase: lunarInfo.phaseName,
  };
  window.__NIZAMY_READY = true;
  setProgress(100, 'أهلاً بيك في جزيرة نظامي!');
  setTimeout(() => loaderEl.classList.add('hidden'), 200);
}

// ---------------------------------------------------------------------------
// 6. Live JSON Sync (Residential Main Homes + extraProperties)
// ---------------------------------------------------------------------------
function updateTickerUI() {
  const tickerEl = document.getElementById('live-ticker');
  if (!tickerEl) return;
  const list = (liveState.residents || []).filter((r) => visiblePlotIds.has(Number(r.plotId)));
  if (!list.length) {
    tickerEl.innerHTML = `<span class="dot">🟢</span> الجزيرة جاهزة — مستنية أوّل مؤسّس يبني بيت #1`;
    return;
  }
  const r = list[tickerIdx % list.length];
  const pl = basePlotsById.get(Number(r.plotId));
  const kw = pl?.kind === 'villa' ? 'فيلا' : 'بيت';
  tickerEl.innerHTML = `<span class="dot">🟢</span> انضم دلوقتي: <span class="handle">${r.handle}</span> — ${kw} #${r.plotId} (${r.role || 'مؤسّس'})`;
  tickerIdx = (tickerIdx + 1) % list.length;
}

function renderVoteWidget(vote, reelUrl) {
  if (!vote) return;
  document.getElementById('vote-question').textContent = vote.question || '';
  document.getElementById('vote-total').textContent = (vote.totalVotes || 0).toLocaleString('en-US');
  document.getElementById('vote-options').innerHTML = (vote.options || []).map((o) => `
    <div class="vote-opt">
      <div class="vote-opt-row"><span><b>${o.key})</b> ${o.label}</span><span>${o.percent}%</span></div>
      <div class="vote-track"><div class="vote-fill" style="width:${Math.max(0, Math.min(100, o.percent || 0))}%"></div></div>
    </div>
  `).join('');
  if (reelUrl) document.getElementById('vote-reel-link').href = reelUrl;
}

function applyLiveData(live) {
  if (!live || typeof live !== 'object') return;
  liveState = { ...liveState, ...live };
  const active = Math.max(0, Math.min(1000, Number(liveState.activePlots ?? 0)));
  liveState.activePlots = active;

  extraOwnerByPlotId = new Map();
  visiblePlotIds = new Set();
  const isRes = (p) => p && (p.kind === 'villa' || p.kind === 'cottage' || p.kind === 'cottage_sand');

  if (Array.isArray(liveState.residents) && active > 0) {
    liveState.residents.forEach((r) => {
      const pl = basePlotsById.get(Number(r.plotId));
      if (!pl) return;
      pl.name = r.name || pl.name;
      pl.handle = r.handle || pl.handle;
      pl.role = r.role || getDefaultRole(pl.id);
      pl.rank = r.tier || getRankForPlot(pl.id);
      pl.episodesCount = Math.max(1, Number(r.episodesCount ?? 1));
      pl.extraProperties = Array.isArray(r.extraProperties) ? r.extraProperties : [];
    });
    liveState.residents.slice(0, active).forEach((r) => {
      const pid = Number(r.plotId);
      const pl = basePlotsById.get(pid);
      if (!pl) return;
      visiblePlotIds.add(pid);
      (r.extraProperties || []).forEach((ep) => {
        const eid = Number(ep.plotId);
        if (basePlotsById.has(eid)) {
          visiblePlotIds.add(eid);
          extraOwnerByPlotId.set(eid, { ownerPlot: pl, extra: ep });
        }
      });
    });
  }
  let curRes = [...visiblePlotIds].filter((id) => isRes(basePlotsById.get(id))).length;
  if (active > curRes) {
    for (const p of plotsData) {
      if (curRes >= active) break;
      if (isRes(p) && !visiblePlotIds.has(p.id)) { visiblePlotIds.add(p.id); curRes++; }
    }
  }

  document.getElementById('built-counter').textContent = `اتبنَى ${active.toLocaleString('en-US')} من 1,000 بيت`;
  if (live.waveTargetIso) {
    const parsed = Date.parse(live.waveTargetIso);
    if (!Number.isNaN(parsed)) { waveTargetMs = parsed; updateCountdowns(); }
  }

  const mBuilt = Boolean(liveState.mosqueBuilt);
  if (mosqueRoot) mosqueRoot.visible = mBuilt;
  mosqueLight.visible = mBuilt;
  const mBtn = document.getElementById('mosque-btn');
  if (mBtn) mBtn.textContent = mBuilt ? '★ المسجد' : 'ساحة المسجد — مستنية أوّل مؤسّس';

  // Pack ONLY visible plots into slots 0..visibleList.length-1 (zero hidden draws!)
  for (const entry of buildingInstancedEntries) {
    const { im, list } = entry;
    const visList = [];
    for (let i = 0; i < list.length; i++) {
      const pl = list[i];
      if (!visiblePlotIds.has(pl.id)) continue;
      const slot = visList.length;
      visList.push(pl);
      _tmpDummy.position.set(pl.x, pl.z, -pl.y);
      _tmpDummy.rotation.set(0, THREE.MathUtils.degToRad(pl.rotDeg), 0);
      const sc = 0.94 + ((pl.id * 17) % 13) / 100.0;
      _tmpDummy.scale.set(sc, sc, sc);
      _tmpDummy.updateMatrix();
      im.setMatrixAt(slot, _tmpDummy.matrix);
    }
    entry.visibleList = visList;
    im.count = visList.length;
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere?.();
  }

  // Track visible fountains for continuous animated parabolic water arcs
  activeFountains = [];
  buildingColliders = [];
  nameplateTargets = [];
  for (const id of visiblePlotIds) {
    const pl = basePlotsById.get(id);
    if (!pl) continue;
    if (pl.kind === 'fountain') activeFountains.push(pl);
    buildingColliders.push({
      x: pl.x, z: -pl.y,
      r: pl.kind === 'villa' ? 2.85 : (pl.kind === 'tree' ? 1.25 : 2.25),
      minY: pl.z - 1.0, maxY: pl.z + 12.0,
    });
    if (!extraOwnerByPlotId.has(id) && (pl.kind === 'villa' || pl.kind === 'cottage' || pl.kind === 'cottage_sand')) {
      const isFounder = pl.id <= 125;
      nameplateTargets.push({
        type: 'plot',
        plot: pl,
        x: pl.x, y: pl.z + (pl.kind === 'villa' ? 6.2 : 4.5), z: -pl.y,
        label: isFounder ? `👑 \u2066${pl.handle}\u2069` : `\u2066${pl.handle}\u2069`,
        isFounder,
        isMosque: false,
      });
    }
  }
  if (mBuilt) {
    const mInfo = (liveState.landmarks && liveState.landmarks.mosque) || {};
    nameplateTargets.push({
      type: 'mosque',
      plot: null,
      x: 0, y: 19.6, z: 0,
      label: `🕌 ${mInfo.name || 'مسجد النور'}`,
      isFounder: false,
      isMosque: true,
    });
  }
  if (fountainDropIM) fountainDropIM.count = activeFountains.length * 24;
  if (fountainRippleIM) fountainRippleIM.count = activeFountains.length * 2;

  refreshWindowColors();
  if (live.worldState && typeof live.worldState === 'object') {
    applyWorldState(live.worldState, false);
  }
  markShadowsDirty();

  updateTickerUI();
  if (!tickerTimer) tickerTimer = setInterval(updateTickerUI, 4000);
  renderVoteWidget(liveState.activeVote, liveState.latestReelUrl);
}

function refreshWindowColors() {
  for (const h of houseWindowEntries) {
    const vList = h.entry.visibleList || [];
    h.mat.emissiveIntensity = 1.75 * currentCityOn;
    if (h.im.instanceColor) {
      lerpColorInto(_c1, '#1C3538', '#FFB86C', currentCityOn);
      for (let i = 0; i < vList.length; i++) {
        const isLit = ((vList[i].id * 2654435761) >>> 0) % 100 < 65;
        h.im.setColorAt(i, (isLit && currentCityOn > 0.01) ? _c1 : h.darkGlass);
      }
      h.im.instanceColor.needsUpdate = true;
    }
  }
}

function applyQualityMode(mode, persist = true) {
  qualityMode = mode === 'low' ? 'low' : 'high';
  if (persist) localStorage.setItem('nizamy_island_quality', qualityMode);
  const dpr = window.devicePixelRatio || 1;
  // Never drop below 1.0 manually; adaptive fpsEMA can lower further (0.85) only if < 35fps
  currentPixelRatio = qualityMode === 'low' ? Math.max(1.0, Math.min(dpr, 1.25)) : Math.max(1.0, Math.min(dpr, 1.5));
  renderer.setPixelRatio(currentPixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);

  const shadowSize = qualityMode === 'low' ? 1024 : 2048;
  if (sunLight.shadow.mapSize.x !== shadowSize) {
    if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
    sunLight.shadow.mapSize.set(shadowSize, shadowSize);
  }
  const castSmall = qualityMode === 'high';
  for (const m of smallShadowMeshes) m.castShadow = castSmall;
  for (const en of buildingInstancedEntries) {
    if (en.kind === 'tree' || en.kind === 'fountain') en.im.castShadow = !en.isWater && castSmall;
  }

  document.getElementById('q-high-btn')?.classList.toggle('active', qualityMode === 'high');
  document.getElementById('q-low-btn')?.classList.toggle('active', qualityMode === 'low');
  const qTop = document.getElementById('quality-top-btn');
  if (qTop) qTop.textContent = qualityMode === 'high' ? '⚡ جودة: عالية' : '⚡ جودة: خفيفة';
  markShadowsDirty();
}

function buildPierRampAndBoat(baseWoodMat) {
  const woodMat = baseWoodMat ? baseWoodMat.clone() : new THREE.MeshStandardMaterial({ color: '#7D5434', roughness: 0.82, metalness: 0.04 });
  if (woodMat.color) woodMat.color.multiplyScalar(1.0);
  const trimWoodMat = new THREE.MeshStandardMaterial({ color: '#A67247', roughness: 0.72, metalness: 0.05 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#53351F', roughness: 0.88, metalness: 0.04 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: '#C8B08A', roughness: 0.92 });

  // Measure real beach height & pier deck height so ramp joins both seamlessly
  const pierStartZ = 132.15;
  const beachZ = 123.6;
  const gDeck = sampleGround(0, 134.5, 6.0);
  const gBeach = sampleGround(0, beachZ, 6.0);
  const deckY = (gDeck.y > 0.3 && gDeck.y < 3.5) ? gDeck.y : 1.45;
  const beachY = (gBeach.y > -0.2 && gBeach.y < 3.0) ? gBeach.y : 0.65;
  const dz = (pierStartZ + 0.35) - beachZ;
  const dy = deckY - beachY;
  const rampLen = Math.hypot(dz, dy);
  const slopeAngle = Math.atan2(dy, dz);

  // Invisible smooth wooden ramp surface for raycast walking (zero step snag, surface='wood')
  const rampWalkGeo = new THREE.PlaneGeometry(4.3, rampLen + 0.6);
  rampWalkGeo.rotateX(-Math.PI / 2);
  const rampWalk = new THREE.Mesh(rampWalkGeo, new THREE.MeshBasicMaterial({ visible: false }));
  rampWalk.position.set(0, (beachY + deckY) * 0.5 + 0.02, (beachZ + pierStartZ + 0.35) * 0.5);
  rampWalk.rotation.x = -slopeAngle;
  rampWalk.userData.surfaceTag = 'wood';
  rampWalk.updateMatrixWorld(true);
  scene.add(rampWalk);
  walkableMeshes.push(rampWalk);

  // Visible wooden ramp + 8 beveled planks, stringers, posts & rope handrails
  const rampGroup = new THREE.Group();
  const steps = 8;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const pz = beachZ + dz * t;
    const py = beachY + dy * t;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.14, (rampLen / steps) + 0.14), i % 2 === 0 ? woodMat : trimWoodMat);
    plank.position.set(0, py - 0.04, pz);
    plank.rotation.x = -slopeAngle;
    plank.castShadow = true; plank.receiveShadow = true;
    plank.userData.landmarkKey = 'pier';
    rampGroup.add(plank);
    landmarkMeshes.push(plank);
  }
  for (const sx of [-2.05, 2.05]) {
    const str = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, rampLen + 0.4), darkWoodMat);
    str.position.set(sx, (beachY + deckY) * 0.5 - 0.12, (beachZ + pierStartZ + 0.35) * 0.5);
    str.rotation.x = -slopeAngle;
    str.castShadow = true; str.receiveShadow = true;
    rampGroup.add(str);

    for (const t of [0.04, 0.5, 0.96]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.05, 8), darkWoodMat);
      post.position.set(sx, beachY + dy * t + 0.48, beachZ + dz * t);
      post.castShadow = true;
      rampGroup.add(post);
    }
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, rampLen + 0.1, 6), ropeMat);
    rail.position.set(sx, (beachY + deckY) * 0.5 + 0.94, (beachZ + pierStartZ + 0.35) * 0.5);
    rail.rotation.x = Math.PI / 2 - slopeAngle;
    rampGroup.add(rail);
  }
  scene.add(rampGroup);
  pierRampAdded = true;

  // Seamless full-length walkable wooden pier deck plane (z = 131.8..160.3, surface='wood')
  const pierDeckGeo = new THREE.PlaneGeometry(4.4, 29.0);
  pierDeckGeo.rotateX(-Math.PI / 2);
  const pierDeckWalk = new THREE.Mesh(pierDeckGeo, new THREE.MeshBasicMaterial({ visible: false }));
  pierDeckWalk.position.set(0, deckY + 0.02, 146.1);
  pierDeckWalk.userData.surfaceTag = 'wood';
  pierDeckWalk.updateMatrixWorld(true);
  scene.add(pierDeckWalk);
  walkableMeshes.push(pierDeckWalk);
  pierDeckWalkable = true;

  // Upgraded Arabian Wooden Sailboat (curved double-ended hull, thwarts, mast, lateen sail & bow lantern)
  const boat = new THREE.Group();
  boat.position.set(5.4, 0.06, 154.6);
  boat.rotation.y = 0.14;

  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, -3.1);
  hullShape.quadraticCurveTo(1.28, -1.6, 1.26, 0.0);
  hullShape.quadraticCurveTo(1.22, 1.65, 0, 3.25);
  hullShape.quadraticCurveTo(-1.22, 1.65, -1.26, 0.0);
  hullShape.quadraticCurveTo(-1.28, -1.6, 0, -3.1);

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, { depth: 0.72, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.12, bevelSegments: 3 });
  hullGeo.rotateX(Math.PI / 2);
  const hullMesh = new THREE.Mesh(hullGeo, woodMat);
  hullMesh.position.y = 0.52;
  hullMesh.castShadow = true; hullMesh.receiveShadow = true;
  hullMesh.userData.landmarkKey = 'pier';
  boat.add(hullMesh);
  landmarkMeshes.push(hullMesh);

  // Raised gunwale rim + interior deck & 3 wooden seating benches (thwarts)
  const deckGeo = new THREE.ExtrudeGeometry(hullShape, { depth: 0.08, bevelEnabled: false });
  deckGeo.rotateX(Math.PI / 2);
  const deckMesh = new THREE.Mesh(deckGeo, trimWoodMat);
  deckMesh.scale.set(0.84, 1, 0.86);
  deckMesh.position.y = 0.54;
  deckMesh.receiveShadow = true;
  boat.add(deckMesh);

  for (const bz of [-1.25, 0.0, 1.2]) {
    const bw = bz === 0 ? 2.15 : 1.72;
    const bench = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.10, 0.42), darkWoodMat);
    bench.position.set(0, 0.72, bz);
    bench.castShadow = true;
    boat.add(bench);
  }
  const railGeo = new THREE.ExtrudeGeometry(hullShape, { depth: 0.10, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.05, bevelSegments: 1 });
  railGeo.rotateX(Math.PI / 2);
  const gunwale = new THREE.Mesh(railGeo, darkWoodMat);
  gunwale.scale.set(1.06, 1, 1.03);
  gunwale.position.y = 0.70;
  gunwale.castShadow = true;
  boat.add(gunwale);

  // Mast + angled lateen spar + graceful cream-white triangular sail
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.095, 4.9, 8), darkWoodMat);
  mast.position.set(0, 2.95, 0.25);
  mast.castShadow = true;
  boat.add(mast);

  const spar = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.052, 4.8, 7), trimWoodMat);
  spar.position.set(0, 3.85, 0.1);
  spar.rotation.x = 0.92;
  spar.castShadow = true;
  boat.add(spar);

  const sailGeo = new THREE.BufferGeometry();
  sailGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    0.0, 5.25, -1.65,   // high peak
    0.0, 2.15,  1.95,   // forward tack
    0.26, 1.65, -0.55,  // curved belly clew
    0.0, 5.25, -1.65,
    0.26, 1.65, -0.55,
    0.0, 1.48, -1.55,   // aft edge
  ], 3));
  sailGeo.computeVertexNormals();
  const sailMat = new THREE.MeshStandardMaterial({ color: '#F6EEDD', roughness: 0.75, side: THREE.DoubleSide });
  const sailMesh = new THREE.Mesh(sailGeo, sailMat);
  sailMesh.castShadow = true;
  sailMesh.userData.landmarkKey = 'pier';
  boat.add(sailMesh);
  landmarkMeshes.push(sailMesh);

  // Small brass bow lantern (warm night glow + radial halo)
  const bPost = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.85, 6), darkWoodMat);
  bPost.position.set(0, 1.05, 2.55);
  boat.add(bPost);
  const bLanMat = new THREE.MeshStandardMaterial({ color: '#26383B', roughness: 0.18, emissive: '#FFB458', emissiveIntensity: 0.0 });
  dynamicGlowMats.push({ mat: bLanMat, dayColor: '#26383B', nightColor: '#FFA852', max: 2.3 });
  const bLan = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), bLanMat);
  bLan.position.set(0, 1.52, 2.55);
  boat.add(bLan);
  const bHalo = new THREE.Sprite(lanternHaloMat);
  bHalo.position.set(0, 1.52, 2.55);
  bHalo.scale.set(2.4, 2.4, 1);
  bHalo.userData.isBoatHalo = true;
  boat.add(bHalo);

  scene.add(boat);
  boat.updateMatrixWorld(true);
  boatBoxCollider = new THREE.Box3(
    new THREE.Vector3(3.85, -1.0, 151.1),
    new THREE.Vector3(6.95, 5.5, 158.1)
  );
  arabianBoatGroup = boat;
  boatObj = boat;
}

// ---------------------------------------------------------------------------
// 5b. Apple Orchards & Wooden Grape Arbors + Animated Waterfall & Vote Structures
// ---------------------------------------------------------------------------
function hasPlotNear(x, z, minDist = 4.6) {
  for (let i = 0; i < plotsData.length; i++) {
    const p = plotsData[i];
    if (Math.hypot(p.x - x, -p.y - z) < minDist) return true;
  }
  return false;
}

function buildAppleOrchardsAndArbors() {
  if (orchardsGroup.children.length) return;
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#6E472B', roughness: 0.9 });
  const leafDark = new THREE.MeshStandardMaterial({ color: '#1F6B36', roughness: 0.82 });
  const leafMid = new THREE.MeshStandardMaterial({ color: '#2E8E43', roughness: 0.78 });
  const appleMat = new THREE.MeshStandardMaterial({ color: '#E02D2D', roughness: 0.38 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#8A5A33', roughness: 0.84 });
  const grapeMat = new THREE.MeshStandardMaterial({ color: '#7231AD', roughness: 0.48 });
  const vineLeaf = new THREE.MeshStandardMaterial({ color: '#2F7E34', roughness: 0.8 });

  // Apple trees flanking the waterfall zone (z = -38..-50, keeping clear of plots & river)
  const treeSpots = [
    [-16.5, -45.5, 1.05], [-23.0, -40.5, 0.96], [-13.5, -39.0, 0.92],
    [16.5, -45.5, 1.04],  [23.0, -40.5, 0.98],  [13.5, -39.0, 0.94],
  ];
  for (let i = 0; i < treeSpots.length; i++) {
    const [tx, tz, sc] = treeSpots[i];
    if (hasPlotNear(tx, tz, 4.2)) continue;
    const g = sampleGround(tx, tz, 20.0);
    const ty = g.inWater ? 3.8 : g.y;
    const tree = new THREE.Group();
    tree.position.set(tx, ty - 0.12, tz);
    tree.scale.setScalar(sc);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 2.5, 7), trunkMat);
    trunk.position.y = 1.25;
    trunk.castShadow = true; trunk.receiveShadow = true;
    tree.add(trunk);

    const crown = new THREE.Group();
    crown.position.y = 2.6;
    const c1 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.75, 1), leafDark);
    c1.scale.set(1.05, 0.82, 1.05);
    c1.position.y = 0.25; c1.castShadow = true;
    const c2 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.25, 1), leafMid);
    c2.position.set(0.75, 0.85, 0.35); c2.castShadow = true;
    const c3 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.15, 1), leafMid);
    c3.position.set(-0.7, 0.72, -0.3); c3.castShadow = true;
    crown.add(c1, c2, c3);

    // Bright red apples clearly visible on outer surface of canopy
    const appleOffsets = [
      [1.35, 0.35, 1.25], [-1.30, 0.55, 1.15], [0.25, 1.42, 1.38],
      [-0.65, 0.12, -1.62], [1.62, 0.88, -0.45], [-1.35, 1.15, 0.25],
      [0.72, -0.05, 1.55], [0.85, 1.55, 0.72], [-0.45, 0.45, 1.65],
    ];
    for (const [ax, ay, az] of appleOffsets) {
      const ap = new THREE.Mesh(new THREE.SphereGeometry(0.27, 8, 7), appleMat);
      ap.position.set(ax, ay, az);
      crown.add(ap);
    }
    tree.add(crown);
    orchardsGroup.add(tree);
    breezeFoliageObjs.push({ obj: crown, baseZ: 0, ph: i * 1.1 + 0.3, amp: 0.038 });
  }

  // Wooden grape arbors beside the waterfall
  const arborSpots = [[-19.5, -49.0, 0.28], [19.5, -49.0, -0.28]];
  for (let i = 0; i < arborSpots.length; i++) {
    const [ax, az, rot] = arborSpots[i];
    if (hasPlotNear(ax, az, 4.4)) continue;
    const g = sampleGround(ax, az, 20.0);
    const ay = g.inWater ? 4.0 : g.y;
    const arb = new THREE.Group();
    arb.position.set(ax, ay - 0.14, az);
    arb.rotation.y = rot;

    for (const px of [-2.2, 2.2]) {
      for (const pz of [-1.45, 1.45]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 3.0, 6), woodMat);
        post.position.set(px, 1.5, pz);
        post.castShadow = true;
        arb.add(post);
      }
    }
    for (const rz of [-1.45, 1.45]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.18, 0.22), woodMat);
      beam.position.set(0, 3.0, rz);
      beam.castShadow = true;
      arb.add(beam);
    }
    for (let r = -2.1; r <= 2.11; r += 0.7) {
      const rafter = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.12, 3.35), woodMat);
      rafter.position.set(r, 3.12, 0);
      arb.add(rafter);
    }
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.36, 3.2), vineLeaf);
    canopy.position.set(0, 3.30, 0);
    canopy.castShadow = true;
    arb.add(canopy);

    // Hanging purple grape clusters visible along both front & sides
    const grapeSpots = [[-1.6, 1.15], [-0.4, 1.25], [0.8, 1.15], [1.65, 0.4], [-1.5, -0.4], [0.2, -0.6], [-0.9, 0.3], [1.0, 0.0]];
    for (const [gx, gz] of grapeSpots) {
      const cl = new THREE.Group();
      cl.position.set(gx, 2.86, gz);
      for (let k = 0; k < 4; k++) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.20 - k * 0.025, 7, 6), grapeMat);
        b.position.set((k % 2 === 1 ? 0.12 : -0.08), -k * 0.20, k === 2 ? 0.08 : 0);
        cl.add(b);
      }
      arb.add(cl);
      breezeFoliageObjs.push({ obj: cl, baseZ: 0, ph: gx + gz + i, amp: 0.055 });
    }
    orchardsGroup.add(arb);
  }
  orchardsGroup.visible = Boolean(worldState.orchardsEnabled);
}

function buildWaterfallFlowAndMist(terrainScene) {
  if (waterfallFxGroup.children.length) return;
  let wfBox = null;
  terrainScene.traverse((o) => {
    if (o.isMesh && /Waterfall_Curved_Flow/.test(`${o.parent?.name || ''} ${o.name || ''}`)) {
      const b = new THREE.Box3().setFromObject(o);
      wfBox = wfBox ? wfBox.union(b) : b;
    }
  });
  const basePos = wfBox
    ? new THREE.Vector3((wfBox.min.x + wfBox.max.x) * 0.5, wfBox.min.y, (wfBox.min.z + wfBox.max.z) * 0.5)
    : WATERFALL_POS.clone().add(new THREE.Vector3(0, -6, 0));
  const wfH = wfBox ? Math.max(8, wfBox.max.y - wfBox.min.y) : 14;
  const wfW = wfBox ? Math.max(4, Math.min(12, wfBox.max.x - wfBox.min.x)) : 6.2;

  waterfallFlowUniforms = { uTime: { value: 0.0 } };
  const curtainMat = new THREE.ShaderMaterial({
    uniforms: waterfallFlowUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float y = vUv.y * 2.2 + uTime * 2.4;
        float s1 = smoothstep(0.35, 0.92, sin(vUv.x * 26.0) * 0.5 + 0.5);
        float s2 = smoothstep(0.28, 0.92, sin(y * 5.2 + vUv.x * 14.0) * 0.5 + 0.5);
        float edgeFade = smoothstep(0.0, 0.16, vUv.x) * (1.0 - smoothstep(0.84, 1.0, vUv.x));
        float endFade = smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.86, 1.0, vUv.y));
        float alpha = (s1 * s2 * 0.44 + smoothstep(0.0, 0.25, 1.0 - vUv.y) * 0.16) * edgeFade * endFade;
        gl_FragColor = vec4(vec3(0.86, 0.97, 1.0), alpha);
      }
    `,
  });
  const curtain = new THREE.Mesh(new THREE.PlaneGeometry(wfW * 0.85, wfH * 0.94), curtainMat);
  curtain.position.set(basePos.x, basePos.y + wfH * 0.5, wfBox ? wfBox.max.z + 0.45 : basePos.z + 2.2);
  waterfallFxGroup.add(curtain);

  const mistTex = makeHaloTexture();
  for (let i = 0; i < 8; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: mistTex,
      color: '#E6F8FF',
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    }));
    const ox = (i / 7 - 0.5) * wfW * 1.15;
    sp.position.set(basePos.x + ox, basePos.y + 1.0 + (i % 3) * 0.65, (wfBox ? wfBox.max.z + 1.2 : basePos.z + 3.0) + (i % 2) * 1.2);
    sp.scale.set(4.5, 3.0, 1);
    sp.userData = { baseY: sp.position.y, ph: i * 0.85, baseOp: 0.22 + (i % 3) * 0.06 };
    waterfallFxGroup.add(sp);
    waterfallMistSprites.push(sp);
  }
}

function buildVoteStructures() {
  if (voteStructs.seawall.children.length) return;
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#7D8785', roughness: 0.90 });
  const darkStone = new THREE.MeshStandardMaterial({ color: '#4E5859', roughness: 0.94 });
  const emeraldMat = new THREE.MeshStandardMaterial({ color: '#0A7A4C', roughness: 0.55 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#F2F5F7', roughness: 0.65 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#FABE23', roughness: 0.35, metalness: 0.6 });

  const baseAng = Math.atan2(TSUNAMI_DIR.x, TSUNAMI_DIR.z);

  // 1) Seawall (Option أ): curved protective stone wall facing NE tsunami
  const wallSegs = 13;
  for (let i = 0; i < wallSegs; i++) {
    const t = (i / (wallSegs - 1)) * 2.0 - 1.0;
    const ang = baseAng + t * 0.38;
    const r = 128.0;
    const x = Math.sin(ang) * r;
    const z = Math.cos(ang) * r;
    const g = sampleGround(x, z, 15.0);
    const y = Math.max(0.1, g.y);

    const seg = new THREE.Group();
    seg.position.set(x, y - 0.5, z);
    seg.rotation.y = ang;
    const body = new THREE.Mesh(new THREE.BoxGeometry(8.4, 7.8, 3.6), stoneMat);
    body.position.y = 3.9; body.castShadow = true; body.receiveShadow = true;
    const buttress = new THREE.Mesh(new THREE.BoxGeometry(2.1, 6.2, 2.2), darkStone);
    buttress.position.set(0, 3.1, 2.2); buttress.castShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.9, 4.1), darkStone);
    cap.position.y = 8.0;
    seg.add(body, buttress, cap);
    voteStructs.seawall.add(seg);
  }

  // 2) Lighthouse (Option ب): coastal warning tower with rotating warm light beams
  {
    const ang = baseAng - 0.62;
    const r = 114.0;
    const x = Math.sin(ang) * r;
    const z = Math.cos(ang) * r;
    const g = sampleGround(x, z, 18.0);
    const lh = voteStructs.lighthouse;
    lh.position.set(x, Math.max(0.5, g.y) - 0.4, z);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 5.2, 4.0, 12), darkStone);
    base.position.y = 2.0; base.castShadow = true; base.receiveShadow = true;
    lh.add(base);

    const stripes = [
      [3.8, 3.3, 4.8, whiteMat, 6.4],
      [3.3, 2.9, 4.2, emeraldMat, 10.9],
      [2.9, 2.5, 4.2, whiteMat, 15.1],
      [2.5, 2.2, 3.8, emeraldMat, 19.1],
    ];
    for (const [rt, rb, h, mat, py] of stripes) {
      const tier = new THREE.Mesh(new THREE.CylinderGeometry(rb, rt, h, 14), mat);
      tier.position.y = py; tier.castShadow = true; tier.receiveShadow = true;
      lh.add(tier);
    }
    const gallery = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 2.7, 0.7, 14), darkStone);
    gallery.position.y = 21.3;
    lh.add(gallery);

    lighthouseLanternMat = new THREE.MeshStandardMaterial({
      color: '#FFF3C4', emissive: '#FFBE4F', emissiveIntensity: 2.2, roughness: 0.2,
    });
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 2.6, 12), lighthouseLanternMat);
    lantern.position.y = 22.8;
    lh.add(lantern);

    const dome = new THREE.Mesh(new THREE.ConeGeometry(2.3, 2.6, 12), goldMat);
    dome.position.y = 25.4;
    lh.add(dome);

    lighthouseBeamGroup = new THREE.Group();
    lighthouseBeamGroup.position.y = 22.8;
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#FFE38A', transparent: true, opacity: 0.16,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    const coneGeo = new THREE.ConeGeometry(7.5, 52, 16, 1, true);
    coneGeo.rotateZ(Math.PI / 2);
    coneGeo.translate(26, 0, 0);
    const b1 = new THREE.Mesh(coneGeo, beamMat);
    const b2 = new THREE.Mesh(coneGeo, beamMat);
    b2.rotation.y = Math.PI;
    lighthouseBeamGroup.add(b1, b2);
    lh.add(lighthouseBeamGroup);
  }

  // 3) Fortress (Option ج): stone keep with 4 corner towers & battlements
  {
    const ang = baseAng - 0.36;
    const r = 110.0;
    const x = Math.sin(ang) * r;
    const z = Math.cos(ang) * r;
    const g = sampleGround(x, z, 18.0);
    const ft = voteStructs.fortress;
    ft.position.set(x, Math.max(0.5, g.y) - 0.5, z);
    ft.rotation.y = ang;

    const keep = new THREE.Mesh(new THREE.BoxGeometry(11.0, 9.5, 9.5), stoneMat);
    keep.position.y = 4.75; keep.castShadow = true; keep.receiveShadow = true;
    ft.add(keep);

    for (const cx of [-5.8, 5.8]) {
      for (const cz of [-5.0, 5.0]) {
        const tow = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.4, 13.5, 10), darkStone);
        tow.position.set(cx, 6.75, cz); tow.castShadow = true; tow.receiveShadow = true;
        const top = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.2, 1.1, 10), stoneMat);
        top.position.set(cx, 13.8, cz);
        ft.add(tow, top);
      }
    }
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 6.0, 6), darkStone);
    pole.position.set(0, 12.5, 0);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.8, 0.14), emeraldMat);
    flag.position.set(1.6, 14.5, 0);
    flagObjs.push(flag);
    ft.add(pole, flag);
  }
}

function formatTsunamiBadgeText(day) {
  if (day <= 0) return '';
  if (day === 1) return '🌊 الموجة الكبيرة: متبقي ليلة واحدة';
  if (day === 2) return '🌊 الموجة الكبيرة: متبقي ليلتان';
  return `🌊 الموجة الكبيرة: متبقي ${day} ليالي`;
}

function updateTsunamiForDay(day) {
  const d = Math.max(0, Math.min(7, Math.round(Number(day) || 0)));
  const badge = document.getElementById('tsunami-badge');
  if (d <= 0) {
    tsunamiGroup.visible = false;
    if (badge) { badge.classList.remove('visible', 'urgent'); badge.textContent = ''; }
    return;
  }
  const cfg = TSUNAMI_DAY_TABLE[d] || TSUNAMI_DAY_TABLE[7];
  tsunamiGroup.visible = true;
  tsunamiGroup.position.copy(TSUNAMI_DIR).multiplyScalar(cfg.dist);
  tsunamiGroup.position.y = -2.0;
  tsunamiGroup.lookAt(0, -2.0, 0);
  tsunamiGroup.scale.set(cfg.w, cfg.h / TSUNAMI_BASE_H, cfg.w);
  if (badge) {
    badge.textContent = formatTsunamiBadgeText(d);
    badge.classList.add('visible');
    badge.classList.toggle('urgent', d <= 2);
  }
}

function applySkyMood(mood) {
  const valid = ['day', 'dusk', 'storm', 'night'].includes(mood) ? mood : 'day';
  activeSkyMood = valid;
  if (valid === 'storm') {
    currentHour = 19.2;
    oceanUniforms.uStormMix.value = 1.0;
    tsunamiUniforms.uStormMix.value = 1.0;
    skyUniforms.uTopColor.value.set('#0B182E');
    skyUniforms.uMidColor.value.set('#1C314F');
    skyUniforms.uHorizonColor.value.set('#334D6B');
    scene.background.set('#223854');
    scene.fog.color.set('#2A425E');
    oceanUniforms.uFogColor.value.set('#2A425E');
    tsunamiUniforms.uFogColor.value.set('#2A425E');
    oceanUniforms.uNightMix.value = 0.55;
    tsunamiUniforms.uNightMix.value = 0.45;
    oceanUniforms.uDeepColor.value.set('#071F30');
    oceanUniforms.uShallowColor.value.set('#134659');
    oceanUniforms.uSunColor.value.set('#96B4D8');
    sunLight.position.set(110, 180, 120);
    sunLight.color.set('#9BB5D6');
    sunLight.intensity = 0.68;
    sunLight.castShadow = true;
    hemiLight.color.set('#5C789C');
    hemiLight.groundColor.set('#17262A');
    hemiLight.intensity = 0.46;
    moonLight.intensity = 0.22;
    starMat.opacity = 0.0;
    moonMesh.visible = false;
    renderer.toneMappingExposure = 0.90;
    currentCityOn = 0.58;
    mosqueLight.intensity = 155;
    pierLight.intensity = 85;
    dynamicGlowMats.forEach((d) => {
      d.mat.emissiveIntensity = d.max * currentCityOn;
      if (d.dayColor && d.nightColor) d.mat.color.copy(lerpColorInto(_c2, d.dayColor, d.nightColor, currentCityOn));
    });
    refreshWindowColors();
    lanternHaloMat.opacity = currentCityOn * 0.55;
    lanternHaloGroup.visible = true;
    gullGroup.visible = false;
    syncTimeUI(19.2);
    markShadowsDirty();
    return;
  }

  oceanUniforms.uStormMix.value = 0.0;
  tsunamiUniforms.uStormMix.value = 0.0;
  const hourMap = { day: 12.5, dusk: 17.6, night: 22.0 };
  const h = hourMap[valid] ?? 12.5;
  applyTimeOfDay(h);
  syncTimeUI(h);
}

function applyWorldState(ws = {}, forceMood = false) {
  if (!ws || typeof ws !== 'object') return;
  const vs = ws.voteStructures && typeof ws.voteStructures === 'object' ? ws.voteStructures : {};
  worldState = {
    episode: Number(ws.episode) || worldState.episode || 1,
    tsunamiDay: ws.tsunamiDay !== undefined ? Math.max(0, Math.min(7, Math.round(Number(ws.tsunamiDay) || 0))) : worldState.tsunamiDay,
    skyMood: ['day', 'dusk', 'storm', 'night'].includes(ws.skyMood) ? ws.skyMood : (worldState.skyMood || 'day'),
    orchardsEnabled: typeof ws.orchardsEnabled === 'boolean' ? ws.orchardsEnabled : worldState.orchardsEnabled,
    voteStructures: {
      seawall: typeof vs.seawall === 'boolean' ? vs.seawall : false,
      lighthouse: typeof vs.lighthouse === 'boolean' ? vs.lighthouse : false,
      fortress: typeof vs.fortress === 'boolean' ? vs.fortress : false,
    },
    unlockedModules: Array.isArray(ws.unlockedModules) ? ws.unlockedModules : [],
    announcement: typeof ws.announcement === 'string' ? ws.announcement : '',
  };

  orchardsGroup.visible = Boolean(worldState.orchardsEnabled);
  voteStructs.seawall.visible = Boolean(worldState.voteStructures.seawall);
  voteStructs.lighthouse.visible = Boolean(worldState.voteStructures.lighthouse);
  voteStructs.fortress.visible = Boolean(worldState.voteStructures.fortress);
  updateTsunamiForDay(worldState.tsunamiDay);
  syncUnlockedModules(worldState.unlockedModules);

  if (forceMood || !hasAppliedInitialWorld || worldState.skyMood !== lastAppliedSkyMood) {
    lastAppliedSkyMood = worldState.skyMood;
    hasAppliedInitialWorld = true;
    manualTimeOverride = false;
    applySkyMood(worldState.skyMood);
  }
  markShadowsDirty();
}

function initNameplatePool() {
  const layer = document.getElementById('nameplates-layer');
  if (!layer || nameplatePool.length) return;
  for (let i = 0; i < NAMEPLATE_POOL_SIZE; i++) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'nameplate';
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const t = el._target;
      if (!t) return;
      if (t.type === 'mosque') selectLandmark('mosque');
      else if (t.plot) showPlotCard(t.plot);
    });
    layer.appendChild(el);
    nameplatePool.push({ el, lastText: '', lastCls: '', lastVis: false });
  }
}

const _npDistScratch = [];
function updateFloatingNameplates() {
  if (!nameplatePool.length) return;
  if (!nameplateTargets.length) {
    for (const np of nameplatePool) { if (np.lastVis) { np.el.style.display = 'none'; np.lastVis = false; } }
    return;
  }

  _npDistScratch.length = 0;
  for (let i = 0; i < nameplateTargets.length; i++) {
    const t = nameplateTargets[i];
    const isSel = selectedPlot && t.plot && t.plot.id === selectedPlot.id;
    const dx = t.x - camera.position.x, dy = t.y - camera.position.y, dz = t.z - camera.position.z;
    const d2 = dx * dx + dy * dy + dz * dz;
    _npDistScratch.push({ t, d2, prio: isSel ? -1e9 : (t.isMosque ? -1e6 : d2) });
  }
  _npDistScratch.sort((a, b) => a.prio - b.prio);

  const w = window.innerWidth, h = window.innerHeight;
  const placedBoxes = [];
  let used = 0;
  for (let i = 0; i < _npDistScratch.length && used < MAX_VISIBLE_NAMEPLATES; i++) {
    const { t, d2 } = _npDistScratch[i];
    const isSel = selectedPlot && t.plot && t.plot.id === selectedPlot.id;
    const dist = Math.sqrt(d2);
    if (!isSel && !t.isMosque && dist > (walkMode ? 68 : 220)) continue;

    _v1.set(t.x, t.y, t.z).project(camera);
    if (_v1.z < -1 || _v1.z > 1) continue;
    const sx = (_v1.x * 0.5 + 0.5) * w;
    const sy = (-_v1.y * 0.5 + 0.5) * h;
    if (sx < -60 || sx > w + 60 || sy < -30 || sy > h + 30) continue;

    // Screen-space collision culling: keep Mosque & selected house always visible, skip overlapping pills!
    const estW = t.isMosque ? 116 : Math.max(84, t.label.length * 6.8 + 18);
    const estH = t.isMosque ? 30 : 25;
    const bx1 = sx - estW * 0.5 - 4, bx2 = sx + estW * 0.5 + 4;
    const by1 = sy - estH - 4, by2 = sy + 4;
    if (!isSel && !t.isMosque) {
      let collides = false;
      for (let j = 0; j < placedBoxes.length; j++) {
        const b = placedBoxes[j];
        if (bx1 < b.x2 && bx2 > b.x1 && by1 < b.y2 && by2 > b.y1) { collides = true; break; }
      }
      if (collides) continue;
    }
    placedBoxes.push({ x1: bx1, y1: by1, x2: bx2, y2: by2 });

    const fadeMax = walkMode ? 68 : 220;
    const fadeMin = walkMode ? 32 : 120;
    const alpha = isSel ? 1.0 : (t.isMosque ? 0.96 : THREE.MathUtils.clamp(1.0 - (dist - fadeMin) / (fadeMax - fadeMin), 0.18, 0.95));

    const np = nameplatePool[used++];
    np.el._target = t;
    if (!np.lastVis) { np.el.style.display = 'block'; np.lastVis = true; }
    if (np.lastText !== t.label) { np.el.textContent = t.label; np.lastText = t.label; }
    const cls = `nameplate${t.isFounder ? ' founder' : ''}${t.isMosque ? ' mosque' : ''}${isSel ? ' selected' : ''}`;
    if (np.lastCls !== cls) { np.el.className = cls; np.lastCls = cls; }
    np.el.style.opacity = alpha.toFixed(2);
    np.el.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-50%, -100%)`;
  }
  for (let i = used; i < nameplatePool.length; i++) {
    const np = nameplatePool[i];
    if (np.lastVis) { np.el.style.display = 'none'; np.lastVis = false; }
  }
}

async function fetchAndApplyLiveData() {
  try {
    const resp = await fetch(LIVE_DATA_URL, { cache: 'no-store' });
    if (resp.ok) { applyLiveData(await resp.json()); return; }
    throw new Error(`HTTP ${resp.status}`);
  } catch (err) {
    if (LIVE_DATA_URL !== LOCAL_LIVE_URL) {
      try {
        const fb = await fetch(LOCAL_LIVE_URL, { cache: 'no-store' });
        if (fb.ok) { applyLiveData(await fb.json()); return; }
      } catch {}
    }
    console.warn('Live refresh skipped:', err?.message || err);
  }
}

function getHouseLevel(pl) {
  const eps = Math.max(1, Number(pl?.episodesCount ?? 1));
  let cur = HOUSE_LEVELS[0];
  for (const lv of HOUSE_LEVELS) {
    if (eps >= lv.min) cur = lv;
  }
  const next = HOUSE_LEVELS.find((lv) => lv.min > eps) || null;
  const left = next ? next.min - eps : 0;
  let progressText = `${cur.icon} ${cur.name} · أعلى مستوى في الجزيرة`;
  if (next) {
    const word = left === 1 ? 'حلقة' : (left === 2 ? 'حلقتين' : `${left} حلقات`);
    progressText = `${cur.icon} ${cur.name} · بعد ${word} يترقّى ل${next.name}`;
  }
  return { eps, cur, next, left, progressText };
}

function renderHouseLevelsList(activeLevel = 0) {
  const ul = document.getElementById('levels-list');
  if (!ul) return;
  ul.innerHTML = HOUSE_LEVELS.map((lv) => `
    <li class="lv-item${lv.level === activeLevel ? ' mine' : ''}">
      <span class="lv-icon">${lv.icon}</span>
      <div><div class="lv-name">${lv.name}</div><div class="lv-desc">${lv.desc}</div></div>
      <span class="lv-req">${lv.min === 1 ? 'البداية' : `${lv.min}+ حلقات`}</span>
    </li>
  `).join('');
}

function setHelpTab(tab) {
  const isLv = tab === 'levels';
  document.getElementById('tab-levels')?.classList.toggle('active', isLv);
  document.getElementById('tab-controls')?.classList.toggle('active', !isLv);
  document.getElementById('pane-levels')?.classList.toggle('active', isLv);
  document.getElementById('pane-controls')?.classList.toggle('active', !isLv);
}

function openHelpModal(tab = 'controls') {
  const curLv = selectedPlot ? getHouseLevel(selectedPlot).cur.level : 0;
  renderHouseLevelsList(curLv);
  setHelpTab(tab);
  document.getElementById('help-modal').classList.add('open');
}

function closeToolsDrawer() {
  document.getElementById('tools-drawer')?.classList.remove('open');
  document.getElementById('drawer-backdrop')?.classList.remove('open');
}
function toggleToolsDrawer() {
  const dr = document.getElementById('tools-drawer');
  const open = !dr.classList.contains('open');
  dr.classList.toggle('open', open);
  document.getElementById('drawer-backdrop')?.classList.toggle('open', open);
  document.getElementById('landmarks-menu')?.classList.remove('open');
}

document.getElementById('tools-btn')?.addEventListener('click', toggleToolsDrawer);
document.getElementById('tools-close')?.addEventListener('click', closeToolsDrawer);
document.getElementById('drawer-backdrop')?.addEventListener('click', closeToolsDrawer);

const lmMenuEl = document.getElementById('landmarks-menu');
document.getElementById('landmarks-btn')?.addEventListener('click', (e) => {
  e.stopPropagation();
  lmMenuEl?.classList.toggle('open');
});
document.addEventListener('click', (e) => {
  if (lmMenuEl && !lmMenuEl.contains(e.target) && e.target.id !== 'landmarks-btn') {
    lmMenuEl.classList.remove('open');
  }
});

document.getElementById('lm-close').addEventListener('click', () => document.getElementById('landmark-card').classList.remove('open'));
document.querySelectorAll('.q-btn[data-quality]').forEach((btn) => {
  btn.addEventListener('click', () => applyQualityMode(btn.dataset.quality, true));
});
document.getElementById('quality-top-btn')?.addEventListener('click', () => {
  applyQualityMode(qualityMode === 'high' ? 'low' : 'high', true);
});

const helpModalEl = document.getElementById('help-modal');
renderHouseLevelsList(0);
document.getElementById('help-btn').addEventListener('click', () => openHelpModal('levels'));
document.getElementById('help-close-btn')?.addEventListener('click', () => helpModalEl.classList.remove('open'));
document.getElementById('tab-levels')?.addEventListener('click', () => setHelpTab('levels'));
document.getElementById('tab-controls')?.addEventListener('click', () => setHelpTab('controls'));
document.getElementById('help-start-btn').addEventListener('click', () => {
  localStorage.setItem('nizamy_island_help_seen', '1');
  helpModalEl.classList.remove('open');
  unlockAudioOnce();
});
document.getElementById('pc-level-btn')?.addEventListener('click', () => openHelpModal('levels'));

// ---------------------------------------------------------------------------
// 7. 24-Hour Day Cycle (Crisp Noon Shadows, Warm Sunset, Zero Day Glow, Halos)
// ---------------------------------------------------------------------------
function smoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}
function lerpColor(h1, h2, t) { return new THREE.Color(h1).lerp(new THREE.Color(h2), t); }
function lerpColorInto(out, h1, h2, t) { return out.set(h1).lerp(_c2.set(h2), t); }

const CYCLE_KEYS = [
  { h: 0.0,  elev: -20, az: 160, sunCol: '#8DA8E0', sunI: 0.0,  top: '#061024', mid: '#0A1A3C', hor: '#0F2042', night: 1.0,  hemi: 0.19, hemiSky: '#152542', hemiGnd: '#0A1324', moonI: 0.28, exp: 0.78 },
  { h: 4.5,  elev: -10, az: 112, sunCol: '#8DA8E0', sunI: 0.0,  top: '#08142E', mid: '#14244A', hor: '#1A2B54', night: 0.94, hemi: 0.22, hemiSky: '#152542', hemiGnd: '#0A1324', moonI: 0.28, exp: 0.80 },
  { h: 5.4,  elev: -4,  az: 105, sunCol: '#F09CA8', sunI: 0.0,  top: '#18244E', mid: '#564E7C', hor: '#E0929D', night: 0.70, hemi: 0.36, hemiSky: '#6D6898', hemiGnd: '#1B2432', moonI: 0.18, exp: 0.88 },
  { h: 6.2,  elev: 6,   az: 92,  sunCol: '#FFAD78', sunI: 1.25, top: '#2C4982', mid: '#9A6F8C', hor: '#FFAE82', night: 0.30, hemi: 0.50, hemiSky: '#C49AB0', hemiGnd: '#2E3A2C', moonI: 0.05, exp: 0.96 },
  { h: 7.0,  elev: 16,  az: 78,  sunCol: '#FFCE8C', sunI: 2.35, top: '#326AB4', mid: '#9AB2D2', hor: '#FFCA92', night: 0.04, hemi: 0.58, hemiSky: '#CFE2FA', hemiGnd: '#325A34', moonI: 0.0,  exp: 1.00 },
  { h: 9.5,  elev: 42,  az: 48,  sunCol: '#FFEBD0', sunI: 2.80, top: '#2C6DC2', mid: '#78B2E4', hor: '#CBE1F0', night: 0.0,  hemi: 0.58, hemiSky: '#BCE0FF', hemiGnd: '#2C5C38', moonI: 0.0,  exp: 1.02 },
  { h: 12.5, elev: 56,  az: -32, sunCol: '#FFF4DF', sunI: 2.95, top: '#2665BA', mid: '#70ACE2', hor: '#C8DFEE', night: 0.0,  hemi: 0.56, hemiSky: '#BCE0FF', hemiGnd: '#2B5334', moonI: 0.0,  exp: 1.02 },
  { h: 16.0, elev: 28,  az: -64, sunCol: '#FFE0AE', sunI: 2.55, top: '#2E62AE', mid: '#8EAED2', hor: '#F2CFA4', night: 0.0,  hemi: 0.60, hemiSky: '#D5DDF0', hemiGnd: '#2F5234', moonI: 0.0,  exp: 1.00 },
  { h: 17.6, elev: 11,  az: -84, sunCol: '#FFA458', sunI: 2.45, top: '#27447C', mid: '#B5746C', hor: '#FFA362', night: 0.12, hemi: 0.62, hemiSky: '#DFB098', hemiGnd: '#343D2C', moonI: 0.04, exp: 0.98 },
  { h: 18.8, elev: -3,  az: -98, sunCol: '#E6684E', sunI: 0.30, top: '#101C3F', mid: '#3A325C', hor: '#8E4B50', night: 0.72, hemi: 0.28, hemiSky: '#243254', hemiGnd: '#0F1826', moonI: 0.20, exp: 0.84 },
  { h: 20.0, elev: -18, az: -118,sunCol: '#8AB4F8', sunI: 0.0,  top: '#071228', mid: '#0C1E42', hor: '#112246', night: 1.0,  hemi: 0.20, hemiSky: '#152542', hemiGnd: '#0A1324', moonI: 0.28, exp: 0.78 },
  { h: 24.0, elev: -20, az: -200,sunCol: '#8DA8E0', sunI: 0.0,  top: '#061024', mid: '#0A1A3C', hor: '#0F2042', night: 1.0,  hemi: 0.19, hemiSky: '#152542', hemiGnd: '#0A1324', moonI: 0.28, exp: 0.78 },
];

function applyTimeOfDay(hour) {
  currentHour = ((hour % 24) + 24) % 24;
  let k0 = CYCLE_KEYS[0], k1 = CYCLE_KEYS[CYCLE_KEYS.length - 1];
  for (let i = 0; i < CYCLE_KEYS.length - 1; i++) {
    if (currentHour >= CYCLE_KEYS[i].h && currentHour <= CYCLE_KEYS[i + 1].h) {
      k0 = CYCLE_KEYS[i]; k1 = CYCLE_KEYS[i + 1]; break;
    }
  }
  const u = smoothstep(k0.h, k1.h, currentHour);
  const elev = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(k0.elev, k1.elev, u));
  const az = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(k0.az, k1.az, u));
  const sunDir = _v1.set(Math.cos(elev) * Math.sin(az), Math.max(-0.2, Math.sin(elev)), Math.cos(elev) * Math.cos(az));
  sunLight.position.copy(sunDir).multiplyScalar(280);
  sunLight.color.copy(lerpColorInto(_c1, k0.sunCol, k1.sunCol, u));
  sunLight.intensity = THREE.MathUtils.lerp(k0.sunI, k1.sunI, u);
  sunLight.castShadow = sunLight.intensity > 0.08;

  const nightMix = THREE.MathUtils.lerp(k0.night, k1.night, u);
  const horCol = lerpColorInto(_c1, k0.hor, k1.hor, u);
  skyUniforms.uTopColor.value.copy(lerpColorInto(_c2, k0.top, k1.top, u));
  skyUniforms.uMidColor.value.copy(lerpColorInto(_c2, k0.mid, k1.mid, u));
  skyUniforms.uHorizonColor.value.copy(horCol);
  starMat.opacity = smoothstep(0.35, 0.95, nightMix) * 0.85;

  scene.background.copy(horCol);
  scene.fog.color.copy(horCol);
  oceanUniforms.uFogColor.value.copy(horCol);
  oceanUniforms.uNightMix.value = nightMix;
  oceanUniforms.uStormMix.value = 0.0;
  tsunamiUniforms.uFogColor.value.copy(horCol);
  tsunamiUniforms.uNightMix.value = nightMix;
  tsunamiUniforms.uStormMix.value = 0.0;
  oceanUniforms.uDeepColor.value.copy(lerpColorInto(_c2, '#0E6882', '#061A36', nightMix));
  oceanUniforms.uShallowColor.value.copy(lerpColorInto(_c2, '#28C6C8', '#0C4658', nightMix));
  oceanUniforms.uSunDir.value.copy(nightMix > 0.6 ? moonLight.position : sunLight.position).normalize();
  if (nightMix > 0.6) oceanUniforms.uSunColor.value.set('#B8D0F4');
  else oceanUniforms.uSunColor.value.copy(sunLight.color);

  hemiLight.intensity = THREE.MathUtils.lerp(k0.hemi, k1.hemi, u);
  hemiLight.color.copy(lerpColorInto(_c2, k0.hemiSky, k1.hemiSky, u));
  hemiLight.groundColor.copy(lerpColorInto(_c2, k0.hemiGnd, k1.hemiGnd, u));
  moonLight.intensity = THREE.MathUtils.lerp(k0.moonI, k1.moonI, u);
  renderer.toneMappingExposure = THREE.MathUtils.lerp(k0.exp, k1.exp, u);

  const moonVis = currentHour >= 12 ? smoothstep(17.9, 19.2, currentHour) : (1.0 - smoothstep(5.4, 6.6, currentHour));
  moonUniforms.uVis.value = moonVis;
  moonMesh.visible = moonVis > 0.03;

  // STRICT DAYTIME OFF: 06:00 -> 18:00 completely unlit dark reflective glass #1C3538!
  const cityOn = currentHour >= 12 ? smoothstep(18.0, 19.2, currentHour) : (1.0 - smoothstep(5.2, 6.0, currentHour));
  currentCityOn = cityOn;
  mosqueLight.intensity = 240 * cityOn;
  pierLight.intensity = 120 * cityOn;

  dynamicGlowMats.forEach((d) => {
    d.mat.emissiveIntensity = d.max * cityOn;
    if (d.dayColor && d.nightColor) d.mat.color.copy(lerpColorInto(_c2, d.dayColor, d.nightColor, cityOn));
  });
  refreshWindowColors();

  // Soft radial lantern glow halos (visible ONLY at dusk/night, ZERO daytime glow)
  lanternHaloMat.opacity = cityOn * 0.55;
  lanternHaloGroup.visible = cityOn > 0.02;
  if (arabianBoatGroup) {
    arabianBoatGroup.traverse((c) => { if (c.userData?.isBoatHalo) c.visible = cityOn > 0.02; });
  }
  gullGroup.visible = cityOn < 0.72;
  markShadowsDirty();
}

function syncTimeUI(h) {
  const hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
  const clk = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  let lbl = '🌙 الليل';
  if (h >= 4.8 && h < 6.2) lbl = '🌄 الفجر';
  else if (h >= 6.2 && h < 9.5) lbl = '🌅 الشروق';
  else if (h >= 9.5 && h < 16.5) lbl = '☀️ الظهر';
  else if (h >= 16.5 && h < 19.0) lbl = '🌇 الغروب';

  for (const [cid, sid, lid] of [['time-clock', 'time-slider', 'time-label'], ['dr-time-clock', 'dr-time-slider', 'dr-time-label']]) {
    const c = document.getElementById(cid), s = document.getElementById(sid), l = document.getElementById(lid);
    if (c) c.textContent = clk;
    if (s) s.value = h.toFixed(2);
    if (l) l.textContent = lbl;
  }
}

['time-slider', 'dr-time-slider'].forEach((id) => {
  document.getElementById(id)?.addEventListener('input', (e) => {
    manualTimeOverride = true;
    activeSkyMood = null;
    const h = parseFloat(e.target.value);
    applyTimeOfDay(h); syncTimeUI(h);
  });
});
document.querySelectorAll('.t-btn[data-hour]').forEach((b) => b.addEventListener('click', () => {
  manualTimeOverride = true;
  activeSkyMood = null;
  const h = parseFloat(b.dataset.hour);
  applyTimeOfDay(h); syncTimeUI(h);
}));
document.querySelectorAll('.time-now-trigger').forEach((b) => b.addEventListener('click', () => {
  manualTimeOverride = false;
  activeSkyMood = null;
  const n = new Date();
  const h = n.getHours() + n.getMinutes() / 60;
  applyTimeOfDay(h); syncTimeUI(h);
}));

// ---------------------------------------------------------------------------
// 8. Independent Landmarks, 360° House Orbit, Search & Live-Angle Story Card
// ---------------------------------------------------------------------------
const LANDMARKS = {
  mosque:    { pos: new THREE.Vector3(26, 20, 52),  target: new THREE.Vector3(0, 8, 0),    icon: '🕌' },
  mountain:  { pos: new THREE.Vector3(46, 38, -14), target: new THREE.Vector3(0, 17, -76), icon: '⛰️' },
  waterfall: { pos: new THREE.Vector3(26, 20, -18), target: new THREE.Vector3(0, 12, -58), icon: '💧' },
  pier:      { pos: new THREE.Vector3(22, 13, 186), target: new THREE.Vector3(0, 2.5, 148), icon: '⚓' },
};

function selectLandmark(key) {
  const cfg = LANDMARKS[key];
  if (!cfg) return;
  const info = (liveState.landmarks && liveState.landmarks[key]) || {};
  document.getElementById('plot-card').classList.remove('open');
  markerMesh.visible = false;

  let title = `${cfg.icon} ${info.name || key}`;
  let namedBy = info.namedBy || 'متاح للتسمية';
  let subtitle = info.subtitle || '';
  if (key === 'mosque' && !liveState.mosqueBuilt) {
    title = '🕌 ساحة المسجد';
    namedBy = 'متاح للتسمية';
    subtitle = 'مستنية أوّل مؤسّس يبني المسجد باسمه';
  }
  const safeNamedBy = String(namedBy)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/@[A-Za-z0-9._-]+/g, (m) => `<span dir="ltr" style="unicode-bidi:isolate">${m}</span>`);
  document.getElementById('lm-title').textContent = title;
  document.getElementById('lm-named-by').innerHTML = `🏷️ التسمية / المسؤول:&nbsp;${safeNamedBy}`;
  document.getElementById('lm-sub').textContent = subtitle;
  document.getElementById('landmark-card').classList.add('open');
  flyTo(cfg.pos, cfg.target, 950);
}

function flyTo(pos, target, duration = null) {
  if (walkMode) exitWalkMode();
  const dist = controls.target.distanceTo(target);
  const autoDur = THREE.MathUtils.clamp(1.2 + dist / 180, 1.2, 2.6) * 1000;
  camAnim = {
    startPos: camera.position.clone(),
    startTgt: controls.target.clone(),
    endPos: pos.clone(),
    endTgt: target.clone(),
    lift: Math.min(dist * 0.22, 48),
    t0: performance.now(),
    dur: duration || autoDur,
  };
}

function showPlotCard(pl, focusedExtra = null, updateHash = true) {
  selectedPlot = pl;
  document.getElementById('landmark-card').classList.remove('open');
  document.getElementById('landmarks-menu')?.classList.remove('open');
  document.getElementById('pc-name').textContent = pl.name;
  document.getElementById('pc-handle').textContent = pl.handle;
  document.getElementById('pc-rank').textContent = pl.rank || getRankForPlot(pl.id);
  document.getElementById('pc-id').textContent = `بيت #${pl.id}`;
  document.getElementById('pc-role').textContent = `🛠️ ${pl.role || getDefaultRole(pl.id)}`;
  const lvInfo = getHouseLevel(pl);
  const lvBtn = document.getElementById('pc-level-btn');
  if (lvBtn) lvBtn.textContent = lvInfo.progressText;
  const shareBtn = document.getElementById('pc-share');
  if (shareBtn) shareBtn.textContent = '🔗 شارك البيت';

  const propsListEl = document.getElementById('pc-props-list');
  const mainLabel = pl.kind === 'villa' ? `🏡 فيلا #${pl.id}` : `🏡 بيت #${pl.id}`;
  const extras = Array.isArray(pl.extraProperties) ? pl.extraProperties : [];
  propsListEl.innerHTML = [
    `<button class="pc-prop-chip" type="button" data-focus-id="${pl.id}">${mainLabel}</button>`,
    ...extras.map((ep) => `<button class="pc-prop-chip" type="button" data-focus-id="${ep.plotId}">${ep.type === 'fountain' ? '⛲' : '🫒'} ${ep.label}</button>`),
  ].join('');
  propsListEl.querySelectorAll('[data-focus-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const fp = basePlotsById.get(Number(btn.dataset.focusId));
      if (fp) flyToFrontOfPlot(fp);
    });
  });

  document.getElementById('plot-card').classList.remove('expanded');
  const dTog = document.getElementById('pc-details-toggle');
  if (dTog) dTog.textContent = 'تفاصيل ▾';
  document.getElementById('plot-card').classList.add('open');
  if (updateHash) {
    const cleanU = (pl.handle || '').replace(/^@/, '').trim();
    const h = cleanU ? `#u=${encodeURIComponent(cleanU)}` : `#n=${pl.id}`;
    history.replaceState(null, '', location.pathname + location.search + h);
  }
  const focusPl = focusedExtra ? (basePlotsById.get(Number(focusedExtra.plotId)) || pl) : pl;
  flyToFrontOfPlot(focusPl);
}

function chooseBestViewAngle(pl) {
  const baseRot = THREE.MathUtils.degToRad(pl.rotDeg || 0);
  const px = pl.x, pz = -pl.y;
  let bestAng = baseRot, bestScore = Infinity;
  for (let k = 0; k < 8; k++) {
    const ang = baseRot + k * (Math.PI / 4);
    const dx = Math.sin(ang), dz = Math.cos(ang);
    let blockers = 0;
    for (let i = 0; i < buildingColliders.length; i++) {
      const c = buildingColliders[i];
      if (Math.hypot(c.x - px, c.z - pz) < 0.8) continue;
      const along = (c.x - px) * dx + (c.z - pz) * dz;
      if (along < 1.5 || along > 14.5) continue;
      const perp = Math.abs((c.x - px) * dz - (c.z - pz) * dx);
      if (perp < c.r + 1.2) blockers++;
    }
    const score = blockers * 10 + Math.min(k, 8 - k);
    if (score < bestScore) { bestScore = score; bestAng = ang; }
  }
  return bestAng;
}

function flyToFrontOfPlot(pl) {
  markerMesh.position.set(pl.x, pl.z + 0.35, -pl.y);
  markerMesh.visible = true;
  const bestAng = chooseBestViewAngle(pl);
  const frontDir = _v1.set(Math.sin(bestAng), 0, Math.cos(bestAng)).normalize();
  const dist = 16.5;
  const tgt = new THREE.Vector3(pl.x, pl.z + 2.2, -pl.y);
  // Shift camera target downward on mobile portrait so the house sits clearly ABOVE the Bottom Sheet!
  if (window.innerWidth < 768 && window.innerHeight > window.innerWidth) {
    tgt.y -= 0.14 * 2 * dist * Math.tan(camera.fov * Math.PI / 360);
  }
  const camP = new THREE.Vector3(pl.x, pl.z + 2.2, -pl.y).addScaledVector(frontDir, dist).add(new THREE.Vector3(0, 7.6, 0));
  flyTo(camP, tgt);
}

function applyUrlHash() {
  const h = new URLSearchParams((location.hash || '').slice(1));
  const u = (h.get('u') || '').trim().toLowerCase().replace(/^@/, '');
  const n = Number(h.get('n') || 0);
  if (u) {
    const found = plotsData.find((p) => visiblePlotIds.has(p.id) && !extraOwnerByPlotId.has(p.id) && (p.handle || '').toLowerCase().replace(/^@/, '') === u);
    if (found) showPlotCard(found, null, false);
  } else if (n > 0) {
    const pl = basePlotsById.get(n);
    if (pl && visiblePlotIds.has(pl.id)) showPlotCard(pl, null, false);
  }
}
window.addEventListener('hashchange', applyUrlHash);

document.getElementById('pc-details-toggle')?.addEventListener('click', () => {
  const card = document.getElementById('plot-card');
  const exp = card.classList.toggle('expanded');
  const btn = document.getElementById('pc-details-toggle');
  if (btn) btn.textContent = exp ? 'إخفاء ▴' : 'تفاصيل ▾';
});
document.getElementById('pc-close').addEventListener('click', () => {
  selectedPlot = null;
  document.getElementById('plot-card').classList.remove('open', 'expanded');
  markerMesh.visible = false;
  history.replaceState(null, '', location.pathname + location.search);
});
document.getElementById('pc-share')?.addEventListener('click', async () => {
  if (!selectedPlot) return;
  const url = location.href;
  try {
    if (navigator.share) await navigator.share({ title: `بيت ${selectedPlot.name} في جزيرة نظامي`, url });
    else {
      await navigator.clipboard.writeText(url);
      const b = document.getElementById('pc-share');
      if (b) { b.textContent = '✅ تم نسخ رابط بيتك'; setTimeout(() => { b.textContent = '🔗 شارك البيت'; }, 2200); }
    }
  } catch {}
});
document.getElementById('pc-prev').addEventListener('click', () => {
  if (!selectedPlot) return;
  const ids = [...visiblePlotIds].filter((id) => !extraOwnerByPlotId.has(id)).sort((a, b) => a - b);
  if (ids.length) showPlotCard(basePlotsById.get(ids[(ids.indexOf(selectedPlot.id) - 1 + ids.length) % ids.length]));
});
document.getElementById('pc-next').addEventListener('click', () => {
  if (!selectedPlot) return;
  const ids = [...visiblePlotIds].filter((id) => !extraOwnerByPlotId.has(id)).sort((a, b) => a - b);
  if (ids.length) showPlotCard(basePlotsById.get(ids[(ids.indexOf(selectedPlot.id) + 1) % ids.length]));
});

const searchInput = document.getElementById('search-input');
const searchRes = document.getElementById('search-results');
searchInput.addEventListener('input', () => {
  const q = searchInput.value.trim().toLowerCase().replace(/^@/, '');
  if (!q) { searchRes.classList.remove('open'); return; }
  const matches = plotsData.filter((p) =>
    visiblePlotIds.has(p.id) && !extraOwnerByPlotId.has(p.id) &&
    (p.name.toLowerCase().includes(q) || p.handle.toLowerCase().includes(q) || String(p.id) === q)
  ).slice(0, 8);
  searchRes.innerHTML = matches.length ? matches.map((p) =>
    `<div class="search-item" data-id="${p.id}"><span><b>${p.name}</b> • #${p.id}</span><span class="h">${p.handle}</span></div>`
  ).join('') : `<div class="search-item"><span>مفيش بيت بالاسم ده لسه — شارك في آخر ريل عشان نبنيه!</span></div>`;
  searchRes.classList.add('open');
  searchRes.querySelectorAll('.search-item[data-id]').forEach((el) => {
    el.addEventListener('click', () => {
      const pl = basePlotsById.get(Number(el.dataset.id));
      if (pl) { showPlotCard(pl); searchRes.classList.remove('open'); searchInput.value = pl.name; }
    });
  });
});

document.querySelectorAll('[data-landmark]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.getElementById('landmarks-menu')?.classList.remove('open');
    selectLandmark(btn.dataset.landmark);
  });
});

// Isolated 3D Pedestal Story Card (Offscreen WebGL 880×880 -> 1080×1920 Safe Zone + Immediate GPU Dispose!)
function renderIsolatedHousePedestal(pl, size = 880) {
  const offCv = document.createElement('canvas');
  offCv.width = size; offCv.height = size;
  let offR = null;
  storyTransparentCleared = false;
  storyBoundingSphereFit = false;
  try {
    offR = new THREE.WebGLRenderer({ canvas: offCv, alpha: true, antialias: true, preserveDrawingBuffer: true });
    offR.setClearColor(0x000000, 0);
    offR.setSize(size, size, false);
    offR.outputColorSpace = THREE.SRGBColorSpace;
    offR.toneMapping = THREE.ACESFilmicToneMapping;
    offR.toneMappingExposure = 1.08;
    storyTransparentCleared = true;

    const sc = new THREE.Scene();
    sc.background = null;
    sc.add(new THREE.HemisphereLight('#9FD8C8', '#1C352C', 1.15));
    const key = new THREE.DirectionalLight('#FFE5B8', 2.45);
    key.position.set(10, 14, 12);
    sc.add(key);
    const rim = new THREE.DirectionalLight('#0BE78A', 0.95);
    rim.position.set(-10, 7, -9);
    sc.add(rim);
    const warmFront = new THREE.PointLight('#FFB86C', 14, 16);
    warmFront.position.set(0, 2.5, 5.2);
    sc.add(warmFront);

    // Subject group (pedestal + gold rim + house) for exact BoundingSphere framing
    const subjectGrp = new THREE.Group();

    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(4.5, 4.9, 0.85, 48),
      [
        new THREE.MeshStandardMaterial({ color: '#133529', roughness: 0.72 }),
        new THREE.MeshStandardMaterial({ color: '#2E6A4C', roughness: 0.85 }),
        new THREE.MeshStandardMaterial({ color: '#0B2018', roughness: 0.8 }),
      ]
    );
    ped.position.y = -0.425;
    subjectGrp.add(ped);

    const goldRim = new THREE.Mesh(
      new THREE.TorusGeometry(4.52, 0.11, 14, 56),
      new THREE.MeshStandardMaterial({ color: '#FABE23', roughness: 0.32, metalness: 0.68 })
    );
    goldRim.rotation.x = Math.PI / 2;
    goldRim.position.y = -0.02;
    subjectGrp.add(goldRim);

    const prims = (storedArchGroups && storedArchGroups[pl.kind]) || [];
    const houseGrp = new THREE.Group();
    for (const srcMesh of prims) {
      const m = srcMesh.material.clone();
      const nm = (m.name || '').toLowerCase();
      if (nm.includes('interior_glow') || nm.includes('cottage_glow') || nm.includes('window')) {
        m.emissive = new THREE.Color('#FFB86C');
        m.emissiveIntensity = 2.2;
        m.color = new THREE.Color('#FFE4B0');
      }
      houseGrp.add(new THREE.Mesh(srcMesh.geometry, m));
    }
    const b = new THREE.Box3().setFromObject(houseGrp);
    const ctr = b.getCenter(new THREE.Vector3());
    const sz = b.getSize(new THREE.Vector3());
    const fitScale = 5.2 / Math.max(sz.x, sz.z, sz.y * 0.9, 1);
    houseGrp.scale.setScalar(fitScale);
    houseGrp.position.set(-ctr.x * fitScale, -b.min.y * fitScale, -ctr.z * fitScale);
    houseGrp.rotation.y = 0.42;
    subjectGrp.add(houseGrp);
    sc.add(subjectGrp);

    // Frame full house + golden pedestal using BoundingSphere * 1.35 margin (ZERO clipping!)
    const sp = new THREE.Box3().setFromObject(subjectGrp).getBoundingSphere(new THREE.Sphere());
    const fovDeg = 34;
    const camDist = (sp.radius * 1.35) / Math.sin(THREE.MathUtils.degToRad(fovDeg) * 0.5);
    const cam = new THREE.PerspectiveCamera(fovDeg, 1, 0.2, 120);
    const dir = new THREE.Vector3(0, 0.42, 0.91).normalize();
    cam.position.copy(sp.center).addScaledVector(dir, camDist);
    cam.lookAt(sp.center);
    storyBoundingSphereFit = true;

    offR.render(sc, cam);

    const out = document.createElement('canvas');
    out.width = size; out.height = size;
    const octx = out.getContext('2d');
    octx.clearRect(0, 0, size, size);
    octx.drawImage(offCv, 0, 0);
    return out;
  } finally {
    if (offR) {
      offR.dispose();
      offR.forceContextLoss?.();
      lastStoryWebGLReleased = true;
    }
  }
}

function drawRoundedPill(ctx, text, cx, cy, font, padX, bg, fg, h) {
  ctx.font = font;
  const w = ctx.measureText(text).width + padX * 2;
  ctx.fillStyle = bg;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(cx - w / 2, cy - h / 2, w, h, h / 2);
  else ctx.rect(cx - w / 2, cy - h / 2, w, h);
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.fillText(text, cx, cy + 2);
}

async function openIsolatedStoryCard(pl) {
  if (!pl) return;
  storyImgReady = false;
  lastStoryWebGLReleased = false;
  const modal = document.getElementById('story-modal');
  const img = document.getElementById('story-img');
  const loadingEl = document.getElementById('story-loading');
  const igHint = document.getElementById('story-ig-hint');
  img.removeAttribute('src');
  loadingEl.style.display = 'grid';
  igHint.style.display = IN_APP_BROWSER ? 'block' : 'none';
  modal.classList.add('open');

  try { await document.fonts.ready; } catch {}
  await new Promise((r) => setTimeout(r, 30));

  const W = 1080, H = 1920;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.direction = 'rtl';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Deep emerald night gradient + soft stars
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#040E0B'); bg.addColorStop(0.45, '#0A281E'); bg.addColorStop(0.85, '#0D3829'); bg.addColorStop(1, '#061812');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 95; i++) {
    const sx = ((i * 73.13 + 19) % 100) / 100 * W;
    const sy = ((i * 41.77 + 7) % 100) / 100 * (H * 0.45);
    ctx.fillStyle = `rgba(220,255,240,${0.25 + (i % 5) * 0.14})`;
    ctx.beginPath(); ctx.arc(sx, sy, 1 + (i % 3) * 0.8, 0, Math.PI * 2); ctx.fill();
  }

  // Instagram Story Safe Zone: y = 270..1580
  const glow = ctx.createRadialGradient(W / 2, 770, 60, W / 2, 770, 500);
  glow.addColorStop(0, 'rgba(11,231,138,0.34)'); glow.addColorStop(0.55, 'rgba(250,190,35,0.14)'); glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 270, W, 1020);

  ctx.fillStyle = '#FFE8A3';
  ctx.font = '900 56px Cairo, sans-serif';
  ctx.fillText('جزيرة نظامي', W / 2, 315);

  // Offscreen 3D Pedestal Render (880×880)
  const pic = renderIsolatedHousePedestal(pl, 880);
  ctx.drawImage(pic, 100, 355, 880, 880);

  // Name pill
  let nameFs = 58;
  ctx.font = `900 ${nameFs}px Cairo, sans-serif`;
  while (ctx.measureText(pl.name).width > 820 && nameFs > 38) { nameFs -= 4; ctx.font = `900 ${nameFs}px Cairo, sans-serif`; }
  drawRoundedPill(ctx, pl.name, W / 2, 1278, ctx.font, 48, '#FABE23', '#151208', nameFs + 34);

  ctx.fillStyle = '#B9FCE0';
  ctx.font = '800 36px Cairo, sans-serif';
  ctx.fillText(`\u2066${pl.handle}\u2069  •  بيت #${pl.id} من 1,000`, W / 2, 1368);

  const lv = getHouseLevel(pl);
  drawRoundedPill(ctx, `${pl.rank || '👑 مؤسّس'}  •  ${lv.cur.icon} ${lv.cur.name}`, W / 2, 1446, '800 30px Cairo, sans-serif', 32, 'rgba(11,231,138,0.18)', '#ECFEF6', 58);

  ctx.fillStyle = '#ECFEF6';
  ctx.font = '800 32px Cairo, sans-serif';
  ctx.fillText('لكل متابع بيت في الجزيرة — فين بيتك؟', W / 2, 1522);
  ctx.fillStyle = '#7CFFBF';
  ctx.font = '800 26px Cairo, sans-serif';
  ctx.fillText('karim-nizamy.github.io/Nizamy/island', W / 2, 1568);

  const dataUrl = cv.toDataURL('image/jpeg', 0.92);
  img.src = dataUrl;
  loadingEl.style.display = 'none';
  storyImgReady = true;

  const fname = `nizamy_island_${pl.id}.jpg`;
  const dlLink = document.getElementById('story-download');
  if (dlLink) { dlLink.href = dataUrl; dlLink.download = fname; }

  document.getElementById('story-share').onclick = async () => {
    try {
      const blob = await (await fetch(dataUrl)).blob();
      const file = new File([blob], fname, { type: 'image/jpeg' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: `بيتي في جزيرة نظامي #${pl.id}` });
      } else if (navigator.share) {
        await navigator.share({ title: `بيتي في جزيرة نظامي #${pl.id}`, url: location.href });
      } else {
        await navigator.clipboard.writeText(location.href);
        document.getElementById('story-share').textContent = '✅ تم نسخ الرابط';
      }
    } catch {}
  };
}

document.getElementById('pc-story').addEventListener('click', () => openIsolatedStoryCard(selectedPlot));
document.getElementById('story-close')?.addEventListener('click', () => document.getElementById('story-modal').classList.remove('open'));

// ---------------------------------------------------------------------------
// 9. Realistic Walk Mode Physics (Slope <=38°, Solid Wall-Slide, Shallow Sea)
// ---------------------------------------------------------------------------
const isTouchDevice = () => ('ontouchstart' in window && navigator.maxTouchPoints > 0);
let walkMode = false;
const walkKeys = {};
let walkYaw = 0, walkPitch = 0.04;
let walkFootY = 4.5, jumpVelocity = 0, isGrounded = true;
const JUMP_VELOCITY = 4.6, WALK_GRAVITY = -14.0;
let lastWDownTime = 0, doubleTapSprint = false, isSprinting = false;
let stepDistanceAccum = 0, headBobPhase = 0, headBobOffset = 0, totalStepsPlayed = 0;
let joyVec = { x: 0, y: 0 };
let currentSurface = 'stone', playerInWater = false;
const raycaster = new THREE.Raycaster();
const pointerDownPos = { x: 0, y: 0 };

function sampleGround(x, z, refFootY = 6.0) {
  const th = Math.atan2(-z, x);
  const r = Math.hypot(x, z);
  const shoreR = shoreRAt(th);
  let best = { y: -1.0, normalY: 1.0, surface: 'water' };
  if (walkableMeshes.length) {
    // Cast downward from refFootY + 0.70m to avoid overhead rails/lanterns or getting stuck beneath deck edges
    _v1.set(x, refFootY + 0.70, z);
    raycaster.set(_v1, _vDown);
    let hits = raycaster.intersectObjects(walkableMeshes, false);
    if (!hits.length) {
      _v1.set(x, Math.max(45, refFootY + 4.0), z);
      raycaster.set(_v1, _vDown);
      hits = raycaster.intersectObjects(walkableMeshes, false);
    }
    if (hits.length) {
      const h = hits[0];
      const n = h.face ? _v2.copy(h.face.normal).transformDirection(h.object.matrixWorld).normalize() : _vUp;
      best = { y: h.point.y, normalY: Math.abs(n.y), surface: h.object.userData.surfaceTag || 'grass' };
    }
  }
  const inWater = (best.y < 0.08 && best.surface !== 'wood') || (r > shoreR - 1.2 && best.surface !== 'wood');
  if (inWater) {
    best.surface = 'water';
    best.y = Math.max(-0.32, best.y);
  }
  return { ...best, inWater, r, shoreR };
}

function hitsSolidObstacle(nx, nz, footY) {
  // 1) Outer deep-ocean safety limit (max 20m beyond sandy shore!)
  const th = Math.atan2(-nz, nx);
  const r = Math.hypot(nx, nz);
  if (r > shoreRAt(th) + 20.0) return true;

  // 2) Solid Mosque AABB + playerRadius (blocks walking & mid-air jumping!)
  if (liveState.mosqueBuilt) {
    const pad = PLAYER_RADIUS;
    if (nx > MOSQUE_AABB.minX - pad && nx < MOSQUE_AABB.maxX + pad &&
        nz > MOSQUE_AABB.minZ - pad && nz < MOSQUE_AABB.maxZ + pad &&
        footY < MOSQUE_AABB.maxY && footY + 1.6 > MOSQUE_AABB.minY) {
      return true;
    }
  }

  // 2b) Solid Arabian Sailboat AABB beside the pier
  if (boatBoxCollider) {
    const pad = PLAYER_RADIUS;
    if (nx > boatBoxCollider.min.x - pad && nx < boatBoxCollider.max.x + pad &&
        nz > boatBoxCollider.min.z - pad && nz < boatBoxCollider.max.z + pad &&
        footY < boatBoxCollider.max.y && footY + 1.6 > boatBoxCollider.min.y) {
      return true;
    }
  }

  // 3) Solid 3D cylinders for all visible buildings, fountains & trees (blocks walking & jumping!)
  for (let i = 0; i < buildingColliders.length; i++) {
    const c = buildingColliders[i];
    if (footY > c.maxY || footY + 1.6 < c.minY) continue;
    const dx = nx - c.x, dz = nz - c.z;
    const minD = c.r + PLAYER_RADIUS;
    if (dx * dx + dz * dz < minD * minD) return true;
  }

  // 4) Solid 3D cylinders for boulders
  for (let i = 0; i < boulderColliders.length; i++) {
    const b = boulderColliders[i];
    if (footY > b.maxY || footY + 1.6 < b.minY) continue;
    const dx = nx - b.x, dz = nz - b.z;
    const minD = b.r + PLAYER_RADIUS;
    if (dx * dx + dz * dz < minD * minD) return true;
  }
  return false;
}

function isPositionBlocked(nx, nz, refFootY, checkSlope = true) {
  if (hitsSolidObstacle(nx, nz, refFootY)) return true;
  if (checkSlope) {
    const g = sampleGround(nx, nz, refFootY);
    if (!g.inWater) {
      const deltaY = g.y - refFootY;
      // AUTO_STEP_UP = 0.55m: freely climb curbs, pier edges, grass bumps & stairs without jumping!
      if (deltaY <= AUTO_STEP_UP) return false;
      const slopeDeg = THREE.MathUtils.radToDeg(Math.acos(Math.min(1, g.normalY)));
      if (slopeDeg > 45.0 || deltaY > 0.78) return true;
    }
  }
  return false;
}

function pushOutSolid(posObj, footY) {
  for (let pass = 0; pass < 3; pass++) {
    if (liveState.mosqueBuilt) {
      const pad = PLAYER_RADIUS;
      const minX = MOSQUE_AABB.minX - pad, maxX = MOSQUE_AABB.maxX + pad;
      const minZ = MOSQUE_AABB.minZ - pad, maxZ = MOSQUE_AABB.maxZ + pad;
      if (posObj.x > minX && posObj.x < maxX && posObj.z > minZ && posObj.z < maxZ && footY < MOSQUE_AABB.maxY) {
        const dL = posObj.x - minX, dR = maxX - posObj.x, dB = posObj.z - minZ, dF = maxZ - posObj.z;
        const m = Math.min(dL, dR, dB, dF);
        if (m === dL) posObj.x = minX - 0.02;
        else if (m === dR) posObj.x = maxX + 0.02;
        else if (m === dB) posObj.z = minZ - 0.02;
        else posObj.z = maxZ + 0.02;
      }
    }
    if (boatBoxCollider) {
      const pad = PLAYER_RADIUS;
      const minX = boatBoxCollider.min.x - pad, maxX = boatBoxCollider.max.x + pad;
      const minZ = boatBoxCollider.min.z - pad, maxZ = boatBoxCollider.max.z + pad;
      if (posObj.x > minX && posObj.x < maxX && posObj.z > minZ && posObj.z < maxZ && footY < boatBoxCollider.max.y) {
        const dL = posObj.x - minX, dR = maxX - posObj.x, dB = posObj.z - minZ, dF = maxZ - posObj.z;
        const m = Math.min(dL, dR, dB, dF);
        if (m === dL) posObj.x = minX - 0.02;
        else if (m === dR) posObj.x = maxX + 0.02;
        else if (m === dB) posObj.z = minZ - 0.02;
        else posObj.z = maxZ + 0.02;
      }
    }
    for (let i = 0; i < buildingColliders.length; i++) {
      const c = buildingColliders[i];
      if (footY > c.maxY || footY + 1.6 < c.minY) continue;
      const dx = posObj.x - c.x, dz = posObj.z - c.z;
      const d = Math.hypot(dx, dz), minD = c.r + PLAYER_RADIUS;
      if (d < minD) {
        const inv = d > 1e-4 ? 1 / d : 1;
        const ux = d > 1e-4 ? dx * inv : 0, uz = d > 1e-4 ? dz * inv : 1;
        posObj.x = c.x + ux * (minD + 0.02);
        posObj.z = c.z + uz * (minD + 0.02);
      }
    }
    for (let i = 0; i < boulderColliders.length; i++) {
      const b = boulderColliders[i];
      if (footY > b.maxY || footY + 1.6 < b.minY) continue;
      const dx = posObj.x - b.x, dz = posObj.z - b.z;
      const d = Math.hypot(dx, dz), minD = b.r + PLAYER_RADIUS;
      if (d < minD) {
        const inv = d > 1e-4 ? 1 / d : 1;
        const ux = d > 1e-4 ? dx * inv : 0, uz = d > 1e-4 ? dz * inv : 1;
        posObj.x = b.x + ux * (minD + 0.02);
        posObj.z = b.z + uz * (minD + 0.02);
      }
    }
  }
}

function triggerWalkJump() {
  if (walkMode && isGrounded) {
    jumpVelocity = JUMP_VELOCITY;
    isGrounded = false;
  }
}

function requestLookLock() {
  if (walkMode && !isTouchDevice() && document.pointerLockElement !== canvas) {
    try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch {}
  }
}
function enterWalkMode() {
  walkMode = true; camAnim = null; controls.enabled = false;
  closeToolsDrawer();
  document.getElementById('landmarks-menu')?.classList.remove('open');
  document.body.classList.add('walk-mode');
  document.getElementById('walk-hud').classList.add('open');
  document.getElementById('walk-toggle').classList.add('active');
  const g = sampleGround(0, 34, 6.0);
  walkFootY = g.y; jumpVelocity = 0; isGrounded = true;
  joyPointerId = null; lookPointerId = null; joyAutoSprint = false;
  camera.fov = getWalkFov(false); camera.updateProjectionMatrix();
  camera.position.set(0, walkFootY + WALK_EYE_HEIGHT, 34);
  walkYaw = 0; walkPitch = 0.06;
  camera.rotation.order = 'YXZ'; camera.rotation.set(walkPitch, walkYaw, 0);
  requestLookLock();
}
function exitWalkMode() {
  walkMode = false; jumpVelocity = 0; isGrounded = true;
  doubleTapSprint = false; mobileSprintToggle = false; joyAutoSprint = false;
  joyPointerId = null; lookPointerId = null;
  isSprinting = false; headBobOffset = 0; stepDistanceAccum = 0;
  document.getElementById('walk-sprint-btn')?.classList.remove('active');
  document.body.classList.remove('walk-mode');
  if (camera.fov !== BASE_FOV) { camera.fov = BASE_FOV; camera.updateProjectionMatrix(); }
  if (document.pointerLockElement === canvas) { try { document.exitPointerLock?.(); } catch {} }
  controls.enabled = true;
  document.getElementById('walk-hud').classList.remove('open');
  document.getElementById('walk-toggle').classList.remove('active');
  camera.position.set(0, 108, 295); controls.target.set(0, 8, 0); controls.update();
}
document.getElementById('walk-toggle').addEventListener('click', () => walkMode ? exitWalkMode() : enterWalkMode());
document.getElementById('exit-walk-btn').addEventListener('click', exitWalkMode);
document.getElementById('walk-exit-pill')?.addEventListener('click', exitWalkMode);
document.getElementById('walk-sprint-btn')?.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  mobileSprintToggle = !mobileSprintToggle;
  e.currentTarget.classList.toggle('active', mobileSprintToggle);
});
document.getElementById('walk-jump-btn')?.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  e.stopPropagation();
  triggerWalkJump();
});

window.addEventListener('keydown', (e) => {
  if (!e.repeat && e.code === 'KeyW' && walkMode) {
    const now = performance.now();
    if (now - lastWDownTime <= 280) doubleTapSprint = true;
    lastWDownTime = now;
  }
  walkKeys[e.code] = true;
  if (e.code === 'Space' && walkMode) {
    e.preventDefault();
    triggerWalkJump();
  }
  if (e.code === 'Escape' && walkMode && document.pointerLockElement === canvas) { try { document.exitPointerLock?.(); } catch {} }
});
window.addEventListener('keyup', (e) => {
  walkKeys[e.code] = false;
  if (e.code === 'KeyW') doubleTapSprint = false;
});

document.addEventListener('mousemove', (e) => {
  if (!walkMode || document.pointerLockElement !== canvas) return;
  walkYaw -= e.movementX * 0.0024;
  walkPitch = Math.max(-0.55, Math.min(0.72, walkPitch - e.movementY * 0.0022));
});

canvas.addEventListener('pointerdown', (e) => {
  camAnim = null;
  pointerDownPos.x = e.clientX; pointerDownPos.y = e.clientY;
  if (walkMode) {
    if (!isTouchDevice() && e.pointerType === 'mouse' && document.pointerLockElement !== canvas) {
      requestLookLock();
    } else if (e.pointerId !== joyPointerId && lookPointerId === null) {
      lookPointerId = e.pointerId;
      lookLastX = e.clientX; lookLastY = e.clientY;
    }
  }
});
canvas.addEventListener('pointerup', (e) => {
  if (walkMode) {
    if (e.pointerId === lookPointerId) lookPointerId = null;
    return;
  }
  if (Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > 6) return;
  const rect = canvas.getBoundingClientRect();
  _vNdc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(_vNdc, camera);

  // Check nearest visible building OR landmark mesh (Mosque, Mountain, Waterfall, Pier)
  const bHits = raycaster.intersectObjects(buildingInstancedEntries.map((en) => en.im).filter((im) => im.count > 0), false);
  const lHits = raycaster.intersectObjects(landmarkMeshes.filter((m) => m.visible && (!mosqueRoot || m.userData.landmarkKey !== 'mosque' || mosqueRoot.visible)), false);

  let bestBuilding = null;
  for (const hit of bHits) {
    const entry = buildingInstancedEntries.find((en) => en.im === hit.object);
    if (!entry || hit.instanceId == null) continue;
    const pl = entry.visibleList[hit.instanceId];
    if (!pl) continue;
    bestBuilding = { dist: hit.distance, pl };
    break;
  }
  const bestLandmark = lHits.length ? { dist: lHits[0].distance, key: lHits[0].object.userData.landmarkKey } : null;

  if (bestBuilding && (!bestLandmark || bestBuilding.dist <= bestLandmark.dist)) {
    const ex = extraOwnerByPlotId.get(bestBuilding.pl.id);
    showPlotCard(ex ? ex.ownerPlot : bestBuilding.pl, ex ? ex.extra : null);
  } else if (bestLandmark?.key) {
    selectLandmark(bestLandmark.key);
  }
});
window.addEventListener('pointermove', (e) => {
  if (!walkMode || e.pointerId !== lookPointerId || document.pointerLockElement === canvas) return;
  walkYaw -= (e.clientX - lookLastX) * 0.0044;
  walkPitch = Math.max(-0.55, Math.min(0.72, walkPitch - (e.clientY - lookLastY) * 0.0034));
  lookLastX = e.clientX; lookLastY = e.clientY;
});
const releaseLook = (e) => { if (e.pointerId === lookPointerId) lookPointerId = null; };
window.addEventListener('pointerup', releaseLook);
window.addEventListener('pointercancel', releaseLook);

// Dedicated Multi-Touch Joystick (bound STRICTLY to joyPointerId — unaffected by look or jump fingers!)
const joy = document.getElementById('touch-joystick');
const knob = document.getElementById('joystick-knob');
function updateJoyFromEvent(e) {
  const r = joy.getBoundingClientRect();
  const maxR = Math.max(28, r.width * 0.34);
  const dx = Math.max(-maxR, Math.min(maxR, e.clientX - (r.left + r.width / 2)));
  const dy = Math.max(-maxR, Math.min(maxR, e.clientY - (r.top + r.height / 2)));
  knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  joyVec.x = dx / maxR;
  joyVec.y = dy / maxR;
  joyAutoSprint = joyVec.y <= -0.90;
}
joy.addEventListener('pointerdown', (e) => {
  if (joyPointerId !== null) return;
  e.preventDefault(); e.stopPropagation();
  joyPointerId = e.pointerId;
  try { joy.setPointerCapture?.(e.pointerId); } catch {}
  updateJoyFromEvent(e);
});
joy.addEventListener('pointermove', (e) => {
  if (e.pointerId !== joyPointerId) return;
  e.preventDefault(); e.stopPropagation();
  updateJoyFromEvent(e);
});
const releaseJoy = (e) => {
  if (e.pointerId !== joyPointerId) return;
  joyPointerId = null;
  knob.style.transform = 'translate(-50%, -50%)';
  joyVec.x = 0; joyVec.y = 0;
  joyAutoSprint = false;
};
joy.addEventListener('pointerup', releaseJoy);
joy.addEventListener('pointercancel', releaseJoy);

// ---------------------------------------------------------------------------
// 10. Nature Audio (Zero Oscillators) + Surface-Aware Real Footsteps (OGG)
// ---------------------------------------------------------------------------
let audioCtx = null, soundEnabled = true;
let masterGain = null, oceanGain = null, wfGain = null;
const stepBuffers = { stone: [], grass: [], wood: [], rock: [], water: [] };
const lastStepIdx = {};

async function loadFootstepBuffers() {
  if (!audioCtx) return;
  const tasks = [];
  for (const s of ['stone', 'grass', 'wood', 'rock', 'water']) {
    if (stepBuffers[s].length) continue;
    for (let i = 1; i <= 5; i++) {
      tasks.push((async () => {
        try {
          const resp = await fetch(`./assets/sfx/step_${s}_${i}.ogg`);
          if (!resp.ok) return;
          const decoded = await audioCtx.decodeAudioData(await resp.arrayBuffer());
          stepBuffers[s].push(decoded);
        } catch {}
      })());
    }
  }
  if (!waterSplashBuffer) {
    tasks.push((async () => {
      try {
        const resp = await fetch('./assets/sfx/water_splash.ogg');
        if (resp.ok) waterSplashBuffer = await audioCtx.decodeAudioData(await resp.arrayBuffer());
      } catch {}
    })());
  }
  await Promise.all(tasks);
}

function playWaterSplash() {
  totalSplashesPlayed++;
  if (!audioCtx || !soundEnabled || audioCtx.state !== 'running' || !masterGain || !waterSplashBuffer) return;
  const src = audioCtx.createBufferSource();
  src.buffer = waterSplashBuffer;
  src.playbackRate.value = 0.94 + Math.random() * 0.12;
  const g = audioCtx.createGain();
  g.gain.value = 0.36;
  src.connect(g).connect(masterGain);
  src.start();
}

function playFootstep(surface, sprintBoost = false) {
  totalStepsPlayed++;
  if (!audioCtx || !soundEnabled || audioCtx.state !== 'running' || !masterGain) return;
  const arr = (stepBuffers[surface]?.length ? stepBuffers[surface] : stepBuffers.stone);
  if (!arr || !arr.length) return;
  let idx = Math.floor(Math.random() * arr.length);
  if (arr.length > 1 && idx === lastStepIdx[surface]) idx = (idx + 1 + Math.floor(Math.random() * (arr.length - 1))) % arr.length;
  lastStepIdx[surface] = idx;
  const src = audioCtx.createBufferSource();
  src.buffer = arr[idx];
  src.playbackRate.value = 0.96 + Math.random() * 0.08;
  const g = audioCtx.createGain();
  const baseVol = surface === 'water' ? 0.30 : (surface === 'grass' ? 0.23 : 0.26);
  g.gain.value = baseVol * (0.92 + Math.random() * 0.16) * (sprintBoost ? 1.15 : 1.0);
  src.connect(g).connect(masterGain);
  src.start();
}

function initNatureAudio() {
  if (audioCtx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  audioCtx = new AC();
  masterGain = audioCtx.createGain();
  masterGain.gain.value = soundEnabled ? 1.0 : 0.0;
  masterGain.connect(audioCtx.destination);

  const bufSize = audioCtx.sampleRate * 4;
  const noiseBuf = audioCtx.createBuffer(1, bufSize, audioCtx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < bufSize; i++) {
    const white = Math.random() * 2 - 1;
    data[i] = (last + 0.025 * white) / 1.025; last = data[i]; data[i] *= 2.4;
  }

  const srcOcean = audioCtx.createBufferSource(); srcOcean.buffer = noiseBuf; srcOcean.loop = true;
  const fOcean = audioCtx.createBiquadFilter(); fOcean.type = 'lowpass'; fOcean.frequency.value = 320;
  oceanGain = audioCtx.createGain(); oceanGain.gain.value = 0.08;
  srcOcean.connect(fOcean).connect(oceanGain).connect(masterGain); srcOcean.start();

  const srcWf = audioCtx.createBufferSource(); srcWf.buffer = noiseBuf; srcWf.loop = true;
  const fWf = audioCtx.createBiquadFilter(); fWf.type = 'bandpass'; fWf.frequency.value = 680; fWf.Q.value = 0.6;
  wfGain = audioCtx.createGain(); wfGain.gain.value = 0.035;
  srcWf.connect(fWf).connect(wfGain).connect(masterGain); srcWf.start();

  loadFootstepBuffers();
}

function unlockAudioOnce() {
  if (!soundEnabled) return;
  initNatureAudio();
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  if (masterGain && audioCtx) masterGain.gain.setTargetAtTime(1.0, audioCtx.currentTime, 0.15);
}
try { unlockAudioOnce(); } catch {}
window.addEventListener('pointerdown', unlockAudioOnce, { once: true });
window.addEventListener('keydown', unlockAudioOnce, { once: true });

document.getElementById('audio-btn').addEventListener('click', async (e) => {
  soundEnabled = !soundEnabled;
  e.target.textContent = soundEnabled ? '🔊' : '🔇';
  if (!soundEnabled) {
    if (audioCtx && masterGain) {
      masterGain.gain.setValueAtTime(0.0, audioCtx.currentTime);
      await audioCtx.suspend().catch(() => {});
    }
  } else {
    initNatureAudio();
    if (audioCtx) {
      await audioCtx.resume().catch(() => {});
      masterGain.gain.setTargetAtTime(1.0, audioCtx.currentTime, 0.15);
    }
  }
});

// ---------------------------------------------------------------------------
// 11. Main Animation Loop
// ---------------------------------------------------------------------------
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  if (isTabHidden) return;
  const dt = Math.min(0.05, clock.getDelta());
  const elapsed = clock.elapsedTime;
  oceanUniforms.uTime.value = elapsed;
  tsunamiUniforms.uTime.value = elapsed;
  if (waterfallFlowUniforms) waterfallFlowUniforms.uTime.value = elapsed;

  if (boatObj) { boatObj.position.y = Math.sin(elapsed * 1.4) * 0.09; boatObj.rotation.z = Math.sin(elapsed * 1.1) * 0.03; }
  flagObjs.forEach((fl, i) => { fl.rotation.y = Math.sin(elapsed * 3.8 + i) * 0.22; });
  palmObjs.forEach((p) => { p.obj.rotation.z = p.baseZ + Math.sin(elapsed * 1.2 + p.ph) * 0.028; });
  for (let i = 0; i < breezeFoliageObjs.length; i++) {
    const bf = breezeFoliageObjs[i];
    bf.obj.rotation.z = bf.baseZ + Math.sin(elapsed * 1.45 + bf.ph) * bf.amp;
  }
  for (let i = 0; i < waterfallMistSprites.length; i++) {
    const sp = waterfallMistSprites[i];
    const u = sp.userData;
    sp.position.y = u.baseY + Math.sin(elapsed * 1.1 + u.ph) * 0.35;
    sp.material.opacity = u.baseOp * (0.78 + 0.28 * Math.sin(elapsed * 1.8 + u.ph));
  }
  if (lighthouseBeamGroup && voteStructs.lighthouse.visible) {
    lighthouseBeamGroup.rotation.y = elapsed * 0.55;
  }
  // Subtle distant storm lightning flash when skyMood === 'storm'
  if (activeSkyMood === 'storm') {
    if (elapsed >= nextLightningAt) {
      stormFlash = 0.85;
      nextLightningAt = elapsed + 5.2 + Math.random() * 4.0;
    }
    if (stormFlash > 0.01) {
      stormFlash = Math.max(0, stormFlash - dt * 3.4);
      hemiLight.intensity = 0.46 + stormFlash * 0.65;
      skyUniforms.uMidColor.value.set('#1C314F').lerp(_c2.set('#7AA2D6'), stormFlash * 0.55);
      skyUniforms.uHorizonColor.value.set('#334D6B').lerp(_c2.set('#96B8E0'), stormFlash * 0.48);
    }
  }

  // Continuous parabolic fountain water streams + expanding basin ripples (visible fountains only)
  if (fountainDropIM && activeFountains.length) {
    let di = 0, ri = 0;
    for (let f = 0; f < activeFountains.length; f++) {
      const fp = activeFountains[f];
      const sc = 0.94 + ((fp.id * 17) % 13) / 100.0;
      const fx = fp.x, fy = fp.z, fz = -fp.y;
      const rot = THREE.MathUtils.degToRad(fp.rotDeg || 0);
      for (let s = 0; s < 4; s++) {
        const ang = rot + s * (Math.PI * 0.5);
        const ca = Math.cos(ang), sa = Math.sin(ang);
        for (let k = 0; k < 6; k++) {
          const u = ((elapsed * 1.35 + k / 6 + s * 0.13 + f * 0.27) % 1.0);
          const rad = (0.20 + u * 0.72) * sc;
          const yOff = (1.52 - u * u * 0.84 + Math.sin(u * Math.PI) * 0.18) * sc;
          const dSc = sc * (0.72 + Math.sin(u * Math.PI) * 0.42);
          _tmpDummy.position.set(fx + ca * rad, fy + yOff, fz + sa * rad);
          _tmpDummy.rotation.set(0, ang, 0);
          _tmpDummy.scale.set(dSc * 0.85, dSc * 1.35, dSc * 0.85);
          _tmpDummy.updateMatrix();
          fountainDropIM.setMatrixAt(di++, _tmpDummy.matrix);
        }
      }
      for (let r = 0; r < 2; r++) {
        const ru = ((elapsed * 0.65 + r * 0.5 + f * 0.21) % 1.0);
        const rs = (0.85 + ru * 1.95) * sc;
        _tmpDummy.position.set(fx, fy + 0.71 * sc, fz);
        _tmpDummy.rotation.set(0, 0, 0);
        _tmpDummy.scale.set(rs, 1, rs);
        _tmpDummy.updateMatrix();
        fountainRippleIM.setMatrixAt(ri++, _tmpDummy.matrix);
      }
    }
    fountainDropIM.instanceMatrix.needsUpdate = true;
    fountainRippleIM.instanceMatrix.needsUpdate = true;
  }

  if (gullGroup.visible) {
    gulls.forEach((g) => {
      const u = g.userData, a = u.ph + elapsed * u.spd;
      g.position.set(Math.cos(a) * u.rad, u.alt + Math.sin(elapsed * 1.5 + u.ph) * 2.1, u.cy + Math.sin(a) * u.rad * 0.78);
      g.rotation.y = Math.atan2(-Math.sin(a) * u.spd, Math.cos(a) * 0.78 * u.spd);
      g.rotation.z = u.spd > 0 ? 0.18 : -0.18;
      // Smooth periodic flap mixed with gentle glides
      const glideMix = 0.35 + 0.65 * Math.max(0, Math.sin(elapsed * 0.55 + u.ph));
      const flap = Math.sin(elapsed * u.flapSpd + u.ph) * 0.48 * glideMix;
      u.leftWing.rotation.z = -flap;
      u.rightWing.rotation.z = flap;
    });
  }

  // Update shallow-water ripples
  for (const rm of ripplePool) {
    if (!rm.userData.active) continue;
    rm.userData.age += dt;
    const t = rm.userData.age / 1.4;
    if (t >= 1) { rm.visible = false; rm.userData.active = false; }
    else { const s = 1 + t * 5.2; rm.scale.set(s, s, 1); rm.material.opacity = 0.55 * (1 - t); }
  }

  if (markerMesh.visible) {
    const s = 1.0 + Math.sin(elapsed * 4.0) * 0.12;
    markerMesh.scale.set(s, s, 1);
  }

  // Smooth Fly-To tween with gentle parabolic lift (canceled instantly by user input!)
  if (camAnim) {
    const t = Math.min(1, (performance.now() - camAnim.t0) / camAnim.dur);
    const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    camera.position.lerpVectors(camAnim.startPos, camAnim.endPos, e);
    camera.position.y += Math.sin(Math.PI * t) * (camAnim.lift || 0);
    controls.target.lerpVectors(camAnim.startTgt, camAnim.endTgt, e);
    if (t >= 1) camAnim = null;
  }

  if (walkMode) {
    _vFwd.set(-Math.sin(walkYaw), 0, -Math.cos(walkYaw));
    _vRight.set(Math.cos(walkYaw), 0, -Math.sin(walkYaw));
    const mvF = (walkKeys.KeyW || walkKeys.ArrowUp ? 1 : 0) - (walkKeys.KeyS || walkKeys.ArrowDown ? 1 : 0) - joyVec.y;
    const mvR = (walkKeys.KeyD || walkKeys.ArrowRight ? 1 : 0) - (walkKeys.KeyA || walkKeys.ArrowLeft ? 1 : 0) + joyVec.x;
    isSprinting = (mvF > 0.1) && (doubleTapSprint || mobileSprintToggle || joyAutoSprint || !!walkKeys.ShiftLeft || !!walkKeys.ShiftRight);

    const tgtFov = getWalkFov(isSprinting);
    if (Math.abs(camera.fov - tgtFov) > 0.04) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, tgtFov, Math.min(1, dt * 8.0));
      camera.updateProjectionMatrix();
    }

    const mvMag = Math.hypot(mvF, mvR);
    const nF = mvMag > 1 ? mvF / mvMag : mvF;
    const nR = mvMag > 1 ? mvR / mvMag : mvR;
    const spd = (isSprinting ? SPRINT_SPEED : WALK_SPEED) * dt;
    const dx = (_vFwd.x * nF + _vRight.x * nR) * spd;
    const dz = (_vFwd.z * nF + _vRight.z * nR) * spd;

    const preX = camera.position.x, preZ = camera.position.z;
    let nx = preX, nz = preZ;
    const checkSlope = isGrounded;
    if (Math.hypot(dx, dz) > 1e-5) {
      if (!isPositionBlocked(nx + dx, nz + dz, walkFootY, checkSlope)) { nx += dx; nz += dz; }
      else if (!isPositionBlocked(nx + dx, nz, walkFootY, checkSlope)) { nx += dx; }
      else if (!isPositionBlocked(nx, nz + dz, walkFootY, checkSlope)) { nz += dz; }
    }
    camera.position.x = nx; camera.position.z = nz;
    pushOutSolid(camera.position, walkFootY);
    const moveDist = Math.hypot(camera.position.x - preX, camera.position.z - preZ);

    const wasInWater = playerInWater;
    const prevFootY = walkFootY;
    const g = sampleGround(camera.position.x, camera.position.z, walkFootY);
    currentSurface = g.surface;
    playerInWater = g.inWater;

    if (!isGrounded) {
      jumpVelocity += WALK_GRAVITY * dt;
      walkFootY += jumpVelocity * dt;
      if (walkFootY <= g.y) {
        walkFootY = g.y;
        jumpVelocity = 0;
        isGrounded = true;
        pushOutSolid(camera.position, walkFootY);
        if (playerInWater) { playWaterSplash(); spawnRipple(camera.position.x, camera.position.z); }
        else playFootstep(currentSurface, false);
      }
      headBobOffset = THREE.MathUtils.lerp(headBobOffset, 0, Math.min(1, dt * 10));
    } else {
      if (!wasInWater && playerInWater && prevFootY - g.y > 0.35) {
        playWaterSplash();
        spawnRipple(camera.position.x, camera.position.z);
      }
      walkFootY = THREE.MathUtils.lerp(walkFootY, g.y, 0.24);
      if (moveDist > 0.0005 && mvMag > 0.05) {
        const stride = isSprinting ? SPRINT_STRIDE : WALK_STRIDE;
        stepDistanceAccum += moveDist;
        headBobPhase += (moveDist / stride) * Math.PI;
        const bobAmp = isSprinting ? 0.055 : 0.032;
        headBobOffset = THREE.MathUtils.lerp(headBobOffset, (Math.abs(Math.sin(headBobPhase)) - 0.5) * 2.0 * bobAmp, 0.35);
        while (stepDistanceAccum >= stride) {
          stepDistanceAccum -= stride;
          playFootstep(currentSurface, isSprinting);
          if (playerInWater) spawnRipple(camera.position.x, camera.position.z);
        }
      } else {
        headBobOffset = THREE.MathUtils.lerp(headBobOffset, 0, Math.min(1, dt * 12));
      }
    }

    camera.position.y = walkFootY + WALK_EYE_HEIGHT + headBobOffset;
    camera.rotation.set(walkPitch, walkYaw, 0);
  } else {
    const panSpd = 65.0 * dt;
    camera.getWorldDirection(_vFwd); _vFwd.y = 0; _vFwd.normalize();
    _vRight.crossVectors(_vFwd, _vUp).normalize();
    const pF = (walkKeys.ArrowUp ? 1 : 0) - (walkKeys.ArrowDown ? 1 : 0);
    const pR = (walkKeys.ArrowRight ? 1 : 0) - (walkKeys.ArrowLeft ? 1 : 0);
    if (pF || pR) {
      camAnim = null;
      _v1.set(0, 0, 0).addScaledVector(_vFwd, pF * panSpd).addScaledVector(_vRight, pR * panSpd);
      camera.position.add(_v1); controls.target.add(_v1);
      const td = Math.hypot(controls.target.x, controls.target.z);
      if (td > 185) {
        const rat = 185 / td;
        const sx = controls.target.x * (rat - 1), sz = controls.target.z * (rat - 1);
        controls.target.x += sx; controls.target.z += sz;
        camera.position.x += sx; camera.position.z += sz;
      }
    }
    controls.update();
  }

  if (audioCtx && soundEnabled && audioCtx.state === 'running' && oceanGain && wfGain) {
    const distWf = camera.position.distanceTo(WATERFALL_POS);
    wfGain.gain.setTargetAtTime(Math.max(0.01, 0.12 * (1 - Math.min(1, distWf / 220))), audioCtx.currentTime, 0.2);
    const distShore = Math.max(0, Math.abs(Math.hypot(camera.position.x, camera.position.z) - 135));
    const swell = 0.85 + 0.22 * Math.sin(elapsed * 0.42);
    const waterBoost = (walkMode && playerInWater) ? 1.85 : 1.0;
    oceanGain.gain.setTargetAtTime((0.06 + 0.06 * (1 - Math.min(1, distShore / 180))) * swell * waterBoost, audioCtx.currentTime, 0.2);
  }

  renderer.render(scene, camera);
  updateFloatingNameplates();

  // Lightweight adaptive FPS monitor (drops pixelRatio smoothly down to 0.85 if < 35fps)
  const nowP = performance.now();
  const fdt = nowP - lastPerfTime;
  lastPerfTime = nowP;
  if (fdt > 0 && fdt < 250) {
    fpsEMA = fpsEMA * 0.92 + (1000 / fdt) * 0.08;
    fpsFrames++;
    if (fpsFrames % 90 === 0 && fpsEMA < 35 && currentPixelRatio > 0.85) {
      currentPixelRatio = Math.max(0.85, Number((currentPixelRatio - 0.15).toFixed(2)));
      renderer.setPixelRatio(currentPixelRatio);
    }
  }
}

const onViewportChange = () => {
  camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
  if (walkMode) camera.fov = getWalkFov(isSprinting);
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
};
window.addEventListener('resize', onViewportChange);
window.addEventListener('orientationchange', onViewportChange);

// Clean verification hooks
window.__setTimeOfDay = (h) => { applyTimeOfDay(h); syncTimeUI(h); renderer.render(scene, camera); };
window.__setCamera = (px, py, pz, tx, ty, tz) => {
  if (walkMode) exitWalkMode();
  camAnim = null;
  camera.position.set(px, py, pz); controls.target.set(tx, ty, tz); controls.update();
  renderer.render(scene, camera);
  updateFloatingNameplates();
};
window.__getCameraTarget = () => ({ x: Number(controls.target.x.toFixed(1)), y: Number(controls.target.y.toFixed(1)), z: Number(controls.target.z.toFixed(1)) });
window.__getActiveFlyTarget = () => camAnim ? ({ x: Number(camAnim.endTgt.x.toFixed(1)), y: Number(camAnim.endTgt.y.toFixed(1)), z: Number(camAnim.endTgt.z.toFixed(1)) }) : null;
window.__getRealismState = () => ({
  shadowMapEnabled: renderer.shadowMap.enabled,
  sunCastShadow: sunLight.castShadow,
  lanternHaloCount: lanternHaloGroup.children.length,
  lanternHalosVisible: lanternHaloGroup.visible,
  dayWinEmissiveMax: Math.max(0, ...houseWindowEntries.map((h) => h.mat.emissiveIntensity)),
  walkEyeHeight: WALK_EYE_HEIGHT,
  collisionBlocksVilla1: isPositionBlocked(basePlotsById.get(1)?.x || 0, -(basePlotsById.get(1)?.y || 0), 4.5),
  collisionAllowsRoad: !isPositionBlocked(0, 34, 4.5),
});
window.__getUpgradeState = () => {
  const uniqueKinds = new Set();
  let packedVisibleInstances = 0;
  let totalBuildingSlots = 0;
  for (const en of buildingInstancedEntries) {
    if (!uniqueKinds.has(en.kind)) {
      uniqueKinds.add(en.kind);
      packedVisibleInstances += en.im.count;
      totalBuildingSlots += en.list.length;
    }
  }
  const lmKeys = [...new Set(landmarkMeshes.map((m) => m.userData.landmarkKey))];
  return {
    shadowMapAutoUpdate: renderer.shadowMap.autoUpdate,
    shadowMapSize: sunLight.shadow.mapSize.x,
    pixelRatio: renderer.getPixelRatio(),
    antialias: renderer.getContext().getContextAttributes()?.antialias === true,
    qualityMode,
    packedVisibleInstances,
    totalBuildingSlots,
    staticFountainStreamHidden,
    activeFountains: activeFountains.length,
    fountainDropCount: fountainDropIM ? fountainDropIM.count : 0,
    landmarkMeshCount: landmarkMeshes.length,
    landmarkKeys: lmKeys,
    walkMode,
    isGrounded,
    isSprinting,
    walkSpeed: WALK_SPEED,
    sprintSpeed: SPRINT_SPEED,
    cameraFov: Number(camera.fov.toFixed(2)),
    totalStepsPlayed,
    stepDistanceAccum: Number(stepDistanceAccum.toFixed(3)),
    walkFootY: Number(walkFootY.toFixed(3)),
    cameraX: Number(camera.position.x.toFixed(3)),
    cameraY: Number(camera.position.y.toFixed(3)),
    cameraZ: Number(camera.position.z.toFixed(3)),
    currentSurface,
    pierRampAdded,
    arabianBoatVisible: Boolean(arabianBoatGroup?.visible),
    oldBoatHidden,
    qualityTopBtnText: document.getElementById('quality-top-btn')?.textContent || '',
    visibleNameplates: nameplatePool.filter((n) => n.lastVis).length,
    nameplateSamples: nameplatePool.filter((n) => n.lastVis).slice(0, 5).map((n) => n.lastText),
    controlsType: 'MapControls',
    selectedPlotId: selectedPlot?.id || null,
    selectedPlotLevel: selectedPlot ? getHouseLevel(selectedPlot).cur.name : null,
    storyTransparentCleared,
    storyBoundingSphereFit,
    plotCardExpanded: document.getElementById('plot-card').classList.contains('expanded'),
    joyPointerId,
    lookPointerId,
    walkYaw: Number(walkYaw.toFixed(3)),
    totalSplashesPlayed,
    pierDeckWalkable,
    boatCollisionBlocks: hitsSolidObstacle(5.4, 154.6, 0.2),
    lastStoryWebGLReleased,
    storyImgReady,
    mobileSprintToggle,
    fpsEMA: Number(fpsEMA.toFixed(1)),
    currentPixelRatio,
    landmarkCardOpen: document.getElementById('landmark-card').classList.contains('open'),
    landmarkCardTitle: document.getElementById('lm-title').textContent,
    landmarkCardNamedBy: document.getElementById('lm-named-by').textContent,
    worldState,
    tsunamiVisible: tsunamiGroup.visible,
    tsunamiDay: worldState.tsunamiDay,
    skyMood: activeSkyMood || worldState.skyMood,
    gullCount: gulls.length,
    orchardsVisible: orchardsGroup.visible,
    orchardCount: orchardsGroup.children.length,
    voteStructuresVisible: {
      seawall: voteStructs.seawall.visible,
      lighthouse: voteStructs.lighthouse.visible,
      fortress: voteStructs.fortress.visible,
    },
    tsunamiBadgeText: document.getElementById('tsunami-badge')?.textContent || '',
  };
};
window.__applyWorldState = (ws) => { applyWorldState(ws, true); renderer.render(scene, camera); };
window.__openStoryCard = () => openIsolatedStoryCard(selectedPlot || basePlotsById.get(1));
window.__openHelpModal = openHelpModal;
window.__applyUrlHash = applyUrlHash;
window.__selectLandmark = selectLandmark;
window.__setQualityMode = (m) => applyQualityMode(m, false);
window.__enterWalkMode = enterWalkMode;
window.__triggerWalkJump = triggerWalkJump;
window.__setWalkPos = (x, z, yaw = 0) => {
  if (!walkMode) enterWalkMode();
  const g = sampleGround(x, z, 6.0);
  walkFootY = g.y; jumpVelocity = 0; isGrounded = true;
  stepDistanceAccum = 0; headBobOffset = 0;
  camera.position.set(x, walkFootY + WALK_EYE_HEIGHT, z);
  walkYaw = yaw; walkPitch = 0.04;
  camera.rotation.set(walkPitch, walkYaw, 0);
  renderer.render(scene, camera);
};
window.__applyLiveData = (d) => { applyLiveData(d); renderer.render(scene, camera); };

loadWorld().then(() => { applyUrlHash(); animate(); }).catch((err) => {
  console.error('Failed to load Nizamy Island:', err);
  loadStatus.textContent = 'حدث خطأ أثناء تحميل الجزيرة';
});
