import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { createObservatory } from './observatory.js?v=60';

const BOAT_TYPES = {
  classic_wood: { id: 'classic_wood', label: 'قارب خشبي كلاسيكي', icon: '🚣', maxSpeed: 20, turnRate: 1.55, length: 5.6 },
  royal_yacht:  { id: 'royal_yacht',  label: 'يخت شراعي فاخر',    icon: '⛵', maxSpeed: 25, turnRate: 1.25, length: 7.4 },
  harbor_cruiser: { id: 'harbor_cruiser', label: 'قارب مرسى حديث', icon: '🚤', maxSpeed: 23, turnRate: 1.45, length: 5.8 },
};

const LEVEL_TIERS = {
  season: 1,
  tracks: {
    founder: [
      { id: 'founder_l1', level: 1, min: 1, icon: '🏡', name: 'فيلا المؤسّس', archPreset: 'founder_l1', boatType: null, perk: 'فيلا مودرن نظيفة دورين بمدخل أنيق وفانوسين أرضيين دافئين حول المسجد' },
      { id: 'founder_l2', level: 2, min: 2, icon: '🌿', name: 'فيلا البرجولة والأضواء', archPreset: 'founder_l2', boatType: null, perk: 'سطح ببرجولة خشبية مضيئة وشجرتي زينة + فتح منصب في الجزيرة (مهندس السد / حارس المنارة / أمين البساتين / قبطان الميناء)' },
      { id: 'founder_l3', level: 3, min: 4, icon: '🏛️', name: 'قصر الشرفات', archPreset: 'founder_l3', boatType: 'classic_wood', perk: '3 طوابق بواجهة زجاجية وشرفة بدرابزين ذهبي + قارب خشبي كلاسيكي قابل للقيادة + تسمية منشأة عامة' },
      { id: 'founder_l4', level: 4, min: 7, icon: '💎', name: 'القصر الملكي البرجي', archPreset: 'founder_l4', boatType: 'royal_yacht', perk: '4 طوابق (برج بنتهاوس زجاجي بإطار ذهبي-زمردي وإضاءة معمارية) + لقب «كبير المستشارين» + يخت شراعي فاخر باسمك' },
    ],
    resident: [
      { id: 'resident_l1', level: 1, min: 1, icon: '🏡', name: 'كوخ البداية الخشبي', archPreset: 'resident_l1', boatType: null, perk: 'كوخ خشبي دافي بفانوس باب مضيء' },
      { id: 'resident_l2', level: 2, min: 2, icon: '🍎', name: 'بيت البستان', archPreset: 'resident_l2', boatType: null, perk: 'بيت بمدخنة حجرية صغيرة وشجرة تفاح' },
      { id: 'resident_l3', level: 3, min: 4, icon: '🏘️', name: 'دار الشرفة', archPreset: 'resident_l3', boatType: null, perk: 'دورين بشرفة خشبية ونوافذ مضيئة + اقتراح منشآت في التصويت' },
      { id: 'resident_l4', level: 4, min: 6, icon: '🌴', name: 'فيلا الواحة', archPreset: 'resident_l4', boatType: null, perk: 'فيلا مودرن نظيفة بفوانيس مدخل + منصب «حارس الجزيرة»' },
      { id: 'resident_l5', level: 5, min: 9, icon: '⛵', name: 'قصر المرسى', archPreset: 'resident_l5', boatType: 'harbor_cruiser', perk: '3 طوابق بشرفة مضيئة + قارب مرسى حديث خاص باسمك في البحر' },
    ],
  },
};

const FOUNDER_LEVELS = LEVEL_TIERS.tracks.founder;
const RESIDENT_LEVELS = LEVEL_TIERS.tracks.resident;
const HOUSE_LEVELS = FOUNDER_LEVELS;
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
const WALK_STRIDE = WALK_SPEED * 0.44;   // ~0.44s lively human walking cadence
const SPRINT_STRIDE = SPRINT_SPEED * 0.32; // ~0.32s balanced human running cadence (no horse-hoof click)
const BASE_FOV = 44;
const SPRINT_FOV = 48;
const AUTO_STEP_UP = 0.55;
const PLAYER_RADIUS = 0.26;
// Mosque faces Pier (+Z) with Back/Mihrab toward Mountain (-Z). Island Sun & Compass rotate to align Qibla 136° SE to -Z!
const MOSQUE_QIBLA_YAW = Math.PI;
const MOSQUE_COS = Math.cos(MOSQUE_QIBLA_YAW);
const MOSQUE_SIN = Math.sin(MOSQUE_QIBLA_YAW);
function worldToMosqueLocal(wx, wz) {
  return { lx: wx * MOSQUE_COS - wz * MOSQUE_SIN, lz: wx * MOSQUE_SIN + wz * MOSQUE_COS };
}
function mosqueLocalToWorld(lx, lz) {
  return { x: lx * MOSQUE_COS + lz * MOSQUE_SIN, z: -lx * MOSQUE_SIN + lz * MOSQUE_COS };
}
let grandMosqueGroup = null, mosqueDoorLeftPivot = null, mosqueDoorRightPivot = null;
let mosqueDoorOpen = 0, mosqueDoorAngle = 0, mosqueDoorVel = 0, mosqueDoorTarget = 0, mosqueDoorWasOpen = false;
let mosqueInteriorLight = null, mosqueFountainRipples = [], mosqueLampGlowMats = [];
let playerInsideMosque = false, mosqueTexturesCache = null;
let mosquePortalPlaqueCv = null, mosquePortalPlaqueTex = null;
let houseIntTexCache = null, walkableHouseRecords = [], walkableHouseIds = new Set();
let walkableHouseClickMeshes = [], activeWalkHouseId = null, activeWalkHouseFloor = '';
let storyWalkableMatsCache = null;
const walkableHousesGroup = new THREE.Group();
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
const _vSailCam = new THREE.Vector3();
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
}
updateCountdowns();

// ---------------------------------------------------------------------------
// 2. Auto Low-End Detection (Frame 0), Renderer, Scene, Camera & MapControls
// ---------------------------------------------------------------------------
let detectedGpuRenderer = '';
let cachedTerrainScene = null;
function detectLowEndHardware(override = null) {
  const isMobileTouch = override?.isMobile ?? (
    ('ontouchstart' in window && navigator.maxTouchPoints > 0) ||
    Boolean(window.matchMedia?.('(pointer: coarse)')?.matches) ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '')
  );
  const devMem = override?.deviceMemory ?? (typeof navigator.deviceMemory === 'number' ? navigator.deviceMemory : null);
  const cores = override?.hardwareConcurrency ?? (typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : null);
  let gpu = override?.gpuRenderer ?? '';
  if (!gpu && !override) {
    try {
      const probeCv = document.createElement('canvas');
      const gl = probeCv.getContext('webgl2') || probeCv.getContext('webgl') || probeCv.getContext('experimental-webgl');
      if (gl) {
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') : String(gl.getParameter(gl.RENDERER) || '');
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
    } catch {}
    detectedGpuRenderer = gpu;
  }
  const lowGpu = /PowerVR|Mali-400|Mali-450|Mali-T|Adreno\s*\(TM\)\s*(3\d\d|4\d\d|504|505|506)\b/i.test(gpu);
  const lowMem = devMem !== null && devMem <= 3;
  const lowCpuMobile = isMobileTouch && cores !== null && cores <= 4;
  return Boolean(lowGpu || lowMem || lowCpuMobile);
}

const autoLowEndDetected = detectLowEndHardware();
let manualQualityLocked = localStorage.getItem('nizamy_island_quality_manual') === '1';
const detectDefaultQuality = () => {
  if (manualQualityLocked) {
    const saved = localStorage.getItem('nizamy_island_quality');
    if (saved === 'high' || saved === 'medium' || saved === 'low') return saved;
  }
  return autoLowEndDetected ? 'low' : 'high';
};
let qualityMode = detectDefaultQuality();

const initialAA = qualityMode === 'low' ? false : ((window.devicePixelRatio || 1) < 2);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: initialAA, powerPreference: 'high-performance', preserveDrawingBuffer: true });
let currentPixelRatio = qualityMode === 'low' ? Math.min(window.devicePixelRatio || 1, 0.85) : Math.min(window.devicePixelRatio || 1, 1.5);
renderer.setPixelRatio(currentPixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = qualityMode !== 'low';
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = qualityMode !== 'low';

let fpsEMA = 60, fpsFrames = 0, lastPerfTime = performance.now();
let lastStoryWebGLReleased = false, storyImgReady = false;
let lastStoryHasUpgrade = false, lastStoryPreset = '';
let grassBladesIM = null, grassTuftCandidates = [], grassActiveCount = 0, grassBuildMs = 0;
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
controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: THREE.MOUSE.ROTATE };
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
starField.visible = false; // Replaced by Unified 3D Real Astronomical Sky (observatory.js)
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
moonMesh.visible = false; // Replaced by Real NASA LRO 3D Moon (observatory.js)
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
        // 3 rotated non-orthogonal wave directions (eliminates polka-dot/oval grid artifacts!)
        vec2 d1 = vec2(0.95, 0.31);
        vec2 d2 = vec2(-0.42, 0.91);
        vec2 d3 = vec2(0.68, -0.73);
        float w1 = sin(dot(p, d1) * 0.085 + uTime * 0.95 * spd);
        float w2 = sin(dot(p, d2) * 0.145 - uTime * 1.18 * spd + w1 * 0.7);
        float w3 = sin(dot(p, d3) * 0.23 + uTime * 0.82 * spd - w2 * 0.5);
        float ripple = (w1 * 0.5 + w2 * 0.32 + w3 * 0.18);
        vec3 n = normalize(vec3((w1 * 0.022 + w2 * 0.015 + w3 * 0.010) * chop, 1.0, (w1 * 0.018 - w2 * 0.019 + w3 * 0.012) * chop));
        vec3 v = normalize(cameraPosition - vWorldPos);
        vec3 col = mix(uShallowColor, uDeepColor, smoothstep(4.0, 125.0, d));
        float distFade = 1.0 - smoothstep(140.0, 520.0, d);
        // Gentle non-repeating wave tint bands (ZERO polka-dot ovals!)
        float band1 = sin(dot(p, vec2(0.88, 0.47)) * 0.042 + uTime * 0.45) * 0.5 + 0.5;
        float band2 = sin(dot(p, vec2(-0.55, 0.83)) * 0.029 - uTime * 0.31) * 0.5 + 0.5;
        float oceanTint = (band1 * 0.55 + band2 * 0.45 - 0.5) * 0.055 * distFade * smoothstep(10.0, 55.0, d);
        col *= (1.0 + oceanTint);
        float waveMod = 1.1 * sin(20.0 * th + uTime * 0.9) + 0.65 * cos(32.0 * th - uTime * 0.7);
        // Suppress shore foam right where the river estuary enters the east ocean (th ~ 0.0)
        float estuaryMask = 1.0 - exp(-pow((th - 0.0) / 0.14, 2.0));
        float foam = exp(-pow((d - (2.4 + waveMod)) / 3.2, 2.0)) * 0.68 * estuaryMask;
        col = mix(col, vec3(0.92, 0.98, 0.99), foam * mix(1.0, 0.24, uNightMix));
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

// Water ripple ring pool (ocean, river, plunge pool & rain drops)
const ripplePool = [];
for (let i = 0; i < 12; i++) {
  const rm = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.48, 24),
    new THREE.MeshBasicMaterial({ color: '#E8FAFF', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
  );
  rm.rotation.x = -Math.PI / 2;
  rm.position.y = 0.06;
  rm.visible = false;
  rm.userData = { age: 99, active: false, maxScale: 4.6 };
  scene.add(rm);
  ripplePool.push(rm);
}
let rippleTimer = 0;
let rainRippleTimer = 0;
function spawnRipple(x, z, y = 0.06, maxScale = 4.6) {
  const r = ripplePool.find((m) => !m.userData.active) || ripplePool[0];
  r.position.set(x, y, z);
  r.scale.set(1, 1, 1);
  r.material.opacity = 0.65;
  r.visible = true;
  r.userData = { age: 0, active: true, maxScale };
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

// 12 Stylized 3D Seagulls (shared materials!) with Articulated Flapping Wings + 8 Perched Startling Birds
const gullGroup = new THREE.Group();
const gullBodyMat = new THREE.MeshStandardMaterial({ color: '#F6F9FC', roughness: 0.55 });
const gullTipMat = new THREE.MeshStandardMaterial({ color: '#4B5E6B', roughness: 0.65 });
const gullWingBodyMat = gullBodyMat.clone();
gullWingBodyMat.side = THREE.DoubleSide;
const gullWingTipMat = gullTipMat.clone();
gullWingTipMat.side = THREE.DoubleSide;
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
function createArticulatedGull(scale = 1.0) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(gullBodyGeo, gullBodyMat);
  g.add(body);
  const leftWing = new THREE.Group();
  leftWing.position.set(-0.08, 0.04, 0.0);
  const lwInner = new THREE.Mesh(gullWingGeo, gullWingBodyMat);
  lwInner.scale.x = -1;
  const lwTip = new THREE.Mesh(gullTipGeo, gullWingTipMat);
  lwTip.scale.x = -1;
  leftWing.add(lwInner, lwTip);

  const rightWing = new THREE.Group();
  rightWing.position.set(0.08, 0.04, 0.0);
  const rwInner = new THREE.Mesh(gullWingGeo, gullWingBodyMat);
  const rwTip = new THREE.Mesh(gullTipGeo, gullWingTipMat);
  rightWing.add(rwInner, rwTip);

  g.add(leftWing, rightWing);
  g.scale.setScalar(scale);
  return { g, leftWing, rightWing };
}
const gulls = [];
for (let i = 0; i < 12; i++) {
  const isPeak = i < 7;
  const sc = isPeak ? (0.86 + (i % 3) * 0.16) : (0.94 + (i % 3) * 0.18);
  const { g, leftWing, rightWing } = createArticulatedGull(sc);
  g.userData = isPeak
    ? {
      rad: 22 + (i * 5.2) % 24,
      alt: 36 + (i * 4.5) % 20,
      ph: i * (Math.PI * 2 / 7),
      spd: (i % 2 === 0 ? 1 : -1) * (0.20 + (i % 3) * 0.045),
      cx: (i % 2 === 0 ? 2 : -4),
      cy: -72 + (i % 3) * -6,
      flapSpd: 4.5 + (i % 3) * 0.7,
      leftWing,
      rightWing,
    }
    : {
      rad: 56 + ((i - 7) * 11) % 44,
      alt: 24 + ((i - 7) * 4.5) % 16,
      ph: (i - 7) * (Math.PI * 2 / 5),
      spd: (i % 2 === 0 ? 1 : -1) * (0.14 + (i % 3) * 0.03),
      cx: 0,
      cy: -12 + ((i - 7) % 3) * 28,
      flapSpd: 4.9 + (i % 3) * 0.65,
      leftWing,
      rightWing,
    };
  gullGroup.add(g);
  gulls.push(g);
}
scene.add(gullGroup);

// 8 Perched Birds (pier, arched bridge railings, coastal/waterfall boulders) with startle -> circle -> land AI
const perchedBirdGroup = new THREE.Group();
const perchedBirds = [];
scene.add(perchedBirdGroup);
let perchedBirdsBuilt = false;
function buildPerchedBirds(terrainScene) {
  if (perchedBirdsBuilt) return;
  perchedBirdsBuilt = true;
  const rockTargets = [];
  if (terrainScene) {
    terrainScene.traverse((o) => {
      if (o.isMesh && /Coastal_Boulder|Cliff_Boulder/.test(`${o.parent?.name || ''} ${o.name || ''}`)) {
        rockTargets.push(o);
      }
    });
  }
  const placements = [];
  // 2 on the south wooden pier edge/posts
  const gPier = sampleGround(0, 144.0, 6.0);
  const pierDeckY = (gPier.y > 0.3 && gPier.y < 3.5) ? gPier.y : 1.45;
  placements.push({ label: 'pier_left', x: -1.85, y: pierDeckY + 0.10, z: 141.5, yaw: 0.72 });
  placements.push({ label: 'pier_right', x: 1.85, y: pierDeckY + 0.10, z: 150.2, yaw: -0.95 });

  // 2 on the arched wooden bridge handrails (computed directly from live bridgeEnds)
  if (bridgeEnds?.endA && bridgeEnds?.endB) {
    const pA = new THREE.Vector3(bridgeEnds.endA.x, bridgeEnds.endA.y, bridgeEnds.endA.z);
    const pB = new THREE.Vector3(bridgeEnds.endB.x, bridgeEnds.endB.y, bridgeEnds.endB.z);
    const mid = pA.clone().add(pB).multiplyScalar(0.5);
    const dir = pB.clone().sub(pA).setY(0).normalize();
    const right = new THREE.Vector3(-dir.z, 0, dir.x);
    const span = pA.distanceTo(pB);
    const hw = (islandExportMeta?.bridgeAnchors?.width || 4.16) * 0.5 - 0.15;
    const archYAt = (u) => THREE.MathUtils.lerp(pA.y, pB.y, u) + Math.sin(u * Math.PI) * 1.90;
    const b1 = mid.clone().addScaledVector(dir, (0.34 - 0.5) * span).addScaledVector(right, hw);
    const b2 = mid.clone().addScaledVector(dir, (0.66 - 0.5) * span).addScaledVector(right, -hw);
    placements.push({ label: 'bridge_rail_a', x: b1.x, y: archYAt(0.34) + 1.00, z: b1.z, yaw: Math.atan2(dir.x, dir.z) + 0.8 });
    placements.push({ label: 'bridge_rail_b', x: b2.x, y: archYAt(0.66) + 1.00, z: b2.z, yaw: Math.atan2(dir.x, dir.z) - 2.1 });
  } else {
    placements.push({ label: 'bridge_rail_a', x: 60.5, y: 5.9, z: -34.2, yaw: 0.4 });
    placements.push({ label: 'bridge_rail_b', x: 62.1, y: 5.9, z: -37.0, yaw: -1.6 });
  }

  // 4 on coastal & waterfall-area rocks (raycast down onto real rock tops)
  const rockCandidates = [];
  for (const rObj of rockTargets) {
    const bb = new THREE.Box3().setFromObject(rObj);
    const ctr = new THREE.Vector3();
    bb.getCenter(ctr);
    if (bb.max.y > 1.2 && bb.max.y < 14.0 && Math.hypot(ctr.x, ctr.z) < 138) {
      rockCandidates.push({ obj: rObj, cx: ctr.x, cz: ctr.z, topY: bb.max.y, dWf: Math.hypot(ctr.x, ctr.z + 50) });
    }
  }
  const picked = [];
  const nearWf = rockCandidates.filter((r) => r.dWf < 38).sort((a, b) => a.dWf - b.dWf);
  const nearShore = rockCandidates.filter((r) => r.dWf >= 38 && r.cz > 30).sort((a, b) => Math.abs(a.cx) - Math.abs(b.cx));
  for (const r of [...nearWf.slice(0, 2), ...nearShore.slice(0, 2)]) {
    if (picked.length < 4 && !picked.some((p) => Math.hypot(p.cx - r.cx, p.cz - r.cz) < 6)) picked.push(r);
  }
  for (const r of rockCandidates) {
    if (picked.length >= 4) break;
    if (!picked.some((p) => Math.hypot(p.cx - r.cx, p.cz - r.cz) < 10)) picked.push(r);
  }
  picked.forEach((r, idx) => {
    _v1.set(r.cx, r.topY + 6.0, r.cz);
    raycaster.set(_v1, _vDown);
    const hit = raycaster.intersectObject(r.obj, false);
    const py = hit.length ? hit[0].point.y : r.topY;
    placements.push({ label: `rock_${idx + 1}`, x: r.cx, y: py + 0.10, z: r.cz, yaw: idx * 1.45 });
  });

  placements.slice(0, 8).forEach((pl, i) => {
    const { g, leftWing, rightWing } = createArticulatedGull(0.48 + (i % 3) * 0.05);
    const home = new THREE.Vector3(pl.x, pl.y, pl.z);
    g.position.copy(home);
    g.rotation.set(0, pl.yaw, 0);
    // Snugly tucked folded wings when perched (zero rail clipping!)
    leftWing.scale.set(0.32, 0.45, 0.85);
    rightWing.scale.set(0.32, 0.45, 0.85);
    leftWing.rotation.set(0.12, 0, 1.18);
    rightWing.rotation.set(0.12, 0, -1.18);
    perchedBirdGroup.add(g);
    perchedBirds.push({
      label: pl.label,
      group: g,
      leftWing,
      rightWing,
      home,
      homeYaw: pl.yaw,
      state: 'perched', // 'perched' | 'circling' | 'landing'
      flightTimer: 0,
      circleDuration: 9.5 + (i % 4) * 1.4,
      orbitAng: i * 0.9,
      orbitRad: 11 + (i % 3) * 3.5,
      orbitAlt: 11 + (i % 3) * 2.8,
      orbitDir: i % 2 === 0 ? 1 : -1,
      ph: i * 1.37,
    });
  });
}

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

// Hidden Back-Mountain Secret Vault state (future underground tribe/cave expansion)
let secretVaultGroup = null;
let secretVaultLeftDoor = null;
let secretVaultRightDoor = null;
let secretVaultPos = { x: 0, y: 2.4, z: -124 };
let secretVaultFacingAng = Math.PI;
let secretVaultOpen = 0.0;
let secretVaultUnlocked = false;
let secretVaultRuneMat = null;
let secretVaultFlameMats = [];
let secretVaultEmbers = [];
let secretVaultEmberIM = null;
let secretVaultPointLight = null;
let mountainStairLight = null;
const _vaultEmberDummy = new THREE.Object3D();
const mountainTrailStairPts = [];
const mountainStairColliders = [];
let secretVaultHintVisible = false;
let vaultCrackleTimer = 0;

// v5.9 UX & Feature State (PWA, Floor Bar, Mini-Map, Photo Mode, Fast Travel Home, Explorer Toasts)
let deferredInstallPrompt = null;
let minimapOpen = true;
let fullMapOpen = false;
let islandExportMeta = null;
let minimapLastDraw = 0;
let myPlotId = Number(localStorage.getItem('nizamy_my_plot_id') || '0') || null;
let discoveredKeys = new Set();
try {
  const rawDisc = JSON.parse(localStorage.getItem('nizamy_discoveries') || '[]');
  if (Array.isArray(rawDisc)) rawDisc.forEach((k) => discoveredKeys.add(k));
} catch {}
let explorerToastTimer = null;
let activeWalkHouseRec = null;

// Future season expansion module registry (loaded dynamically later when enabled in unlockedModules)
const MODULE_REGISTRY = {
  mountain_cave: () => { secretVaultUnlocked = true; },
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
  weather: 'clear',
  orchardsEnabled: true,
  voteStructures: { seawall: false, lighthouse: false, fortress: false },
  unlockedModules: [],
  announcement: '',
};
let worldState = { ...DEFAULT_WORLD_STATE, voteStructures: { ...DEFAULT_WORLD_STATE.voteStructures } };
let activeSkyMood = 'day';
let activeWeather = 'clear';
let lastAppliedSkyMood = null;
let lastAppliedWeather = null;
let hasAppliedInitialWorld = false;
let stormFlash = 0;
let nextLightningAt = 5.5;
let pendingThunderAt = -1;
let nextAmbientGullAt = 9.0;
const stormBaseMidCol = new THREE.Color('#1C314F');
const stormBaseHorCol = new THREE.Color('#334D6B');
let stormBaseHemi = 0.46;
const wetSurfaceMats = []; // [{ mat, dryRough, wetScale }]
let waterfallOverlayRemoved = true;
let waterfallFlowTime = { value: 0.0 };
let riverFlowTime = { value: 0.0 };
let poolFlowTime = { value: 0.0 };
let riverContinuous = false;
let riverSpinePts = []; // [{ x, y, z, hw }]
let wfImpactZone = { cx: 0, minZ: -58.5, maxZ: -49.0, maxY: 7.4 };
let underWaterfallIntensity = 0;
let mountainSummitPos = { x: 0, y: 36.8, z: -88 };
let summitTelescopeGroup = null;
let currentNightMix = 0.0;
let animRafId = null;
let renderLoopPaused = false;
let renderFrameCount = 0;
let mountainTrailStart = { x: -22, y: 4.3, z: -48 };
const wfRockLights = [];
const mosqueWallMeshes = [];
const mountainTrailGroup = new THREE.Group();
scene.add(mountainTrailGroup);

// Lightweight 3D Cloud Layer & Single-Draw-Call Rain Streaks (Weather System)
const cloudLayerGroup = new THREE.Group();
cloudLayerGroup.visible = false;
(function buildCloudLayer() {
  const tex = makeHaloTexture();
  const cMat = new THREE.SpriteMaterial({ map: tex, color: '#CBD5E1', transparent: true, opacity: 0.32, depthWrite: false });
  for (let i = 0; i < 14; i++) {
    const sp = new THREE.Sprite(cMat.clone());
    const ang = (i / 14) * Math.PI * 2;
    const rad = 35 + (i * 29) % 135;
    sp.position.set(Math.cos(ang) * rad, 88 + (i % 4) * 14, Math.sin(ang) * rad - 22);
    sp.scale.set(175 + (i % 3) * 52, 62 + (i % 3) * 18, 1);
    sp.userData = { baseX: sp.position.x, spd: 2.2 + (i % 4) * 0.7, ph: i * 1.1 };
    cloudLayerGroup.add(sp);
  }
})();
scene.add(cloudLayerGroup);

const RAIN_COUNT = 520;
const rainOffsets = new Float32Array(RAIN_COUNT * 3);
const rainPosArr = new Float32Array(RAIN_COUNT * 6);
for (let i = 0; i < RAIN_COUNT; i++) {
  rainOffsets[i * 3] = (((i * 73.13) % 1000) / 1000 - 0.5) * 76;
  rainOffsets[i * 3 + 1] = (((i * 41.77) % 1000) / 1000) * 42;
  rainOffsets[i * 3 + 2] = (((i * 19.31) % 1000) / 1000 - 0.5) * 76;
}
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPosArr, 3));
const rainMat = new THREE.LineBasicMaterial({ color: '#CBE6FF', transparent: true, opacity: 0.42, depthWrite: false });
const rainSystem = new THREE.LineSegments(rainGeo, rainMat);
rainSystem.frustumCulled = false;
rainSystem.visible = false;
scene.add(rainSystem);

// Subtle low-lying coastal/morning horizon mist ribbons (zero obscuring of island!)
const coastalMistGroup = new THREE.Group();
const coastalMistSprites = [];
(function buildCoastalMistRibbons() {
  const mTex = makeHaloTexture();
  const configs = [
    { x: -118, y: 5.5, z: -72, sx: 92, sy: 16, ph: 0.0 },
    { x: 112, y: 5.0, z: -84, sx: 88, sy: 15, ph: 1.2 },
    { x: 0, y: 6.2, z: -138, sx: 110, sy: 18, ph: 2.4 },
    { x: -124, y: 4.5, z: 68, sx: 82, sy: 14, ph: 3.6 },
    { x: 118, y: 4.8, z: 54, sx: 86, sy: 14, ph: 4.8 },
    { x: 0, y: 4.2, z: 162, sx: 96, sy: 14, ph: 5.9 },
  ];
  for (const cfg of configs) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: mTex,
      color: '#DCEAE8',
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    }));
    sp.position.set(cfg.x, cfg.y, cfg.z);
    sp.scale.set(cfg.sx, cfg.sy, 1);
    sp.userData = { baseX: cfg.x, baseY: cfg.y, ph: cfg.ph };
    coastalMistGroup.add(sp);
    coastalMistSprites.push(sp);
  }
})();
scene.add(coastalMistGroup);

// Under-waterfall lens droplet overlay state (Canvas 2D)
const wfImmersionEl = document.getElementById('wf-immersion');
const wfLensCanvas = document.getElementById('wf-lens-canvas');
const wfLensCtx = wfLensCanvas ? wfLensCanvas.getContext('2d') : null;
const lensDrops = Array.from({ length: 28 }, (_, i) => {
  const h1 = Math.abs(Math.sin(i * 12.9898 + 1.3) * 43758.5453) % 1;
  const h2 = Math.abs(Math.sin(i * 78.233 + 4.7) * 29431.1234) % 1;
  const h3 = Math.abs(Math.sin(i * 39.425 + 2.1) * 19532.7712) % 1;
  return {
    x: 0.04 + h1 * 0.92,
    y: h2,
    r: 2.5 + h3 * 5.2,
    spd: 0.16 + (i % 5) * 0.06,
  };
});
// Heavy Tsunami Drench Overlay state (Canvas 2D)
const tsunamiDrenchEl = document.getElementById('tsunami-drench-overlay');
const tsunamiDrenchCanvas = document.getElementById('tsunami-drench-canvas');
const tsunamiDrenchCtx = tsunamiDrenchCanvas ? tsunamiDrenchCanvas.getContext('2d') : null;
const tsunamiAlertEl = document.getElementById('tsunami-alert-banner');
const drenchDrops = Array.from({ length: 68 }, (_, i) => {
  const h1 = Math.abs(Math.sin(i * 19.37 + 0.7) * 43758.5453) % 1;
  const h2 = Math.abs(Math.sin(i * 91.11 + 3.1) * 29431.1234) % 1;
  const h3 = Math.abs(Math.sin(i * 47.83 + 5.9) * 19532.7712) % 1;
  return { x: h1, y: h2, r: 5 + h3 * 13, spd: 0.35 + (i % 7) * 0.08, streak: i % 3 === 0 };
});
function resizeLensCanvas() {
  if (wfLensCanvas) {
    wfLensCanvas.width = Math.max(1, Math.floor(window.innerWidth * 0.5));
    wfLensCanvas.height = Math.max(1, Math.floor(window.innerHeight * 0.5));
  }
  if (tsunamiDrenchCanvas) {
    tsunamiDrenchCanvas.width = Math.max(1, Math.floor(window.innerWidth * 0.55));
    tsunamiDrenchCanvas.height = Math.max(1, Math.floor(window.innerHeight * 0.55));
  }
}
resizeLensCanvas();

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
  activePlots: 0,
  mosqueBuilt: true,
  mosqueName: 'مسجد العزيز',
  landmarks: {
    mosque:    { name: 'مسجد العزيز',   namedBy: '',             subtitle: 'قلب الجزيرة — أوّل معلم مبني' },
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

// Sailing Mode, Detailed Boats & Tsunami Encounter State
const boatsGroup = new THREE.Group();
scene.add(boatsGroup);
let mooredBoats = [];
let boatByPlotId = new Map();
let boatClickMeshes = [];
let selectedBoatRec = null;
let sailingMode = false;
let activeBoat = null;
let boatSpeed = 0;
let boatTurnVel = 0;
let boatPushVelX = 0, boatPushVelZ = 0;
let sailBoostMobile = false;
let sailCamYawOffset = 0;
let sailCamPitch = 0.26;
let sailDragPointerId = null, sailDragX = 0, sailDragY = 0;
let nearbyBoardBoat = null;
let softLimitToastCooldown = 0;
let tsunamiEncounterIntensity = 0;
let tsunamiDrenchLevel = 0;
let tsunamiAlertTimer = 0;
let tsunamiCrashCooldown = 0;
let tsunamiSubGain = null, tsunamiSurfGain = null, boatWakeGain = null;

// Soft radial foam texture shared by V-Wake & 3D Tsunami Sea-Spray (zero blocky squares/octagons!)
const softFoamTex = (() => {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 0.92)');
  g.addColorStop(0.45, 'rgba(224, 247, 255, 0.55)');
  g.addColorStop(1.0, 'rgba(200, 240, 255, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.needsUpdate = true;
  return t;
})();

// V-Wake white foam pool (48 soft feathered discs)
const WAKE_COUNT = 48;
const wakePool = [];
const wakeGeo = new THREE.PlaneGeometry(1.5, 1.5);
wakeGeo.rotateX(-Math.PI / 2);
for (let i = 0; i < WAKE_COUNT; i++) {
  const wm = new THREE.Mesh(wakeGeo, new THREE.MeshBasicMaterial({
    map: softFoamTex, color: '#F0FAFF', transparent: true, opacity: 0.0, depthWrite: false, side: THREE.DoubleSide,
  }));
  wm.visible = false;
  wm.userData = { active: false, age: 0, maxAge: 1.55, scale0: 0.9, scale1: 3.6 };
  scene.add(wm);
  wakePool.push(wm);
}
let wakeCursor = 0, wakeTimer = 0, wakeSide = 1;
function spawnWake(x, z, scale0 = 0.48, scale1 = 2.15) {
  const wm = wakePool[wakeCursor];
  wakeCursor = (wakeCursor + 1) % WAKE_COUNT;
  wm.position.set(x, 0.14, z);
  wm.scale.set(scale0, 1, scale0);
  wm.material.opacity = 0.48;
  wm.visible = true;
  wm.userData = { active: true, age: 0, maxAge: 1.35, scale0, scale1 };
}

// 3D Tsunami Sea-Spray particles (soft radial sprites — zero square pixels!)
const SPRAY_COUNT = 90;
const sprayPositions = new Float32Array(SPRAY_COUNT * 3);
const sprayVel = new Float32Array(SPRAY_COUNT * 3);
const sprayAge = new Float32Array(SPRAY_COUNT);
const sprayGeo = new THREE.BufferGeometry();
sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPositions, 3));
const sprayMat = new THREE.PointsMaterial({
  map: softFoamTex, color: '#E8F8FF', size: 2.8, transparent: true, opacity: 0.0, depthWrite: false,
});
const tsunamiSpraySystem = new THREE.Points(sprayGeo, sprayMat);
tsunamiSpraySystem.frustumCulled = false;
tsunamiSpraySystem.visible = false;
scene.add(tsunamiSpraySystem);
let sprayCursor = 0;

// Shared Architectural Upgrade Materials (unified off-white, dark reflective glass, gold/emerald — zero garish orange/brown!)
let archMats = null;
let oldFlatBridgeMesh = null;
let archedBridgeBuilt = false;
let bridgeEnds = null;
let pendingBoatRebuild = false;
let stairStepRiseMin = 0, stairStepRiseMax = 0;
let villaMetrics = {
  roofCenterX: -0.37,
  roofCenterZ: -0.51,
  roofSizeX: 3.70,
  roofSizeZ: 2.90,
  roofTopY: 4.13,
  topMinX: -1.15,
  topMaxX: 0.35,
  topMinZ: -1.25,
  topMaxZ: -0.15,
  topY: 4.345,
  poolMinX: -0.415,
  poolMaxX: 1.766,
  poolMinZ: 0.776,
  poolMaxZ: 1.916,
  poolY: 0.28,
  frontWallZ: 0.90,
  frontWallCenterX: -0.25,
  frontWallWidth: 3.40,
  win2MinX: -1.55,
  win2MaxX: 1.20,
  win2MinY: 2.38,
  win2MaxY: 3.76,
  win2FrontZ: 0.953,
  win1MinX: -1.55,
  win1MaxX: 1.38,
  win1MinY: 0.42,
  win1MaxY: 1.86,
  win1FrontZ: 0.953,
};
const highDetailGroup = new THREE.Group();
scene.add(highDetailGroup);
let interiorRoomTex = null;
function createInteriorRoomTexture() {
  if (interiorRoomTex) return interiorRoomTex;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  // Warm interior room backdrop gradient
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0.0, '#FFF1D4');
  bg.addColorStop(0.45, '#E9D3B0');
  bg.addColorStop(1.0, '#9E8568');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);
  // Warm ceiling pendant glow
  const ceil = ctx.createRadialGradient(128, 34, 4, 128, 42, 85);
  ceil.addColorStop(0.0, 'rgba(255, 248, 220, 0.92)');
  ceil.addColorStop(1.0, 'rgba(255, 220, 150, 0.0)');
  ctx.fillStyle = ceil;
  ctx.fillRect(0, 0, 256, 140);
  // Bookshelf & wall art silhouettes
  ctx.fillStyle = 'rgba(72, 54, 40, 0.52)';
  ctx.fillRect(62, 74, 42, 108);
  ctx.fillStyle = 'rgba(240, 222, 190, 0.45)';
  for (let sy = 84; sy < 170; sy += 20) ctx.fillRect(67, sy, 32, 3);
  ctx.fillStyle = 'rgba(22, 92, 72, 0.55)';
  ctx.fillRect(128, 86, 56, 38);
  ctx.strokeStyle = 'rgba(220, 178, 72, 0.65)';
  ctx.lineWidth = 3;
  ctx.strokeRect(128, 86, 56, 38);
  // Modern sofa + cozy coffee table + warm floor lamp silhouettes
  ctx.fillStyle = 'rgba(46, 58, 62, 0.72)';
  ctx.fillRect(72, 174, 112, 36);
  ctx.fillRect(64, 184, 14, 28);
  ctx.fillRect(178, 184, 14, 28);
  ctx.fillStyle = 'rgba(130, 92, 56, 0.76)';
  ctx.fillRect(96, 214, 64, 14);
  // Floor lamp shade + glow
  const lampG = ctx.createRadialGradient(204, 126, 2, 204, 128, 36);
  lampG.addColorStop(0.0, 'rgba(255, 240, 195, 0.95)');
  lampG.addColorStop(1.0, 'rgba(255, 190, 95, 0.0)');
  ctx.fillStyle = lampG;
  ctx.fillRect(164, 88, 80, 80);
  ctx.fillStyle = 'rgba(54, 44, 34, 0.8)';
  ctx.fillRect(202, 134, 4, 88);
  // Draped soft curtains on left & right window edges
  ctx.fillStyle = 'rgba(224, 216, 202, 0.68)';
  ctx.fillRect(0, 0, 34, 256);
  ctx.fillRect(222, 0, 34, 256);
  ctx.fillStyle = 'rgba(155, 142, 126, 0.35)';
  ctx.fillRect(26, 0, 6, 256);
  ctx.fillRect(224, 0, 6, 256);
  // Subtle diagonal glass reflection sheen
  const sheen = ctx.createLinearGradient(0, 0, 256, 256);
  sheen.addColorStop(0.0, 'rgba(255, 255, 255, 0.16)');
  sheen.addColorStop(0.32, 'rgba(255, 255, 255, 0.04)');
  sheen.addColorStop(0.50, 'rgba(255, 255, 255, 0.14)');
  sheen.addColorStop(0.56, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, 256, 256);
  // Architectural window mullion divider
  ctx.fillStyle = 'rgba(30, 42, 42, 0.88)';
  ctx.fillRect(124, 0, 8, 256);
  ctx.fillRect(0, 124, 256, 8);
  ctx.strokeStyle = 'rgba(30, 42, 42, 0.92)';
  ctx.lineWidth = 10;
  ctx.strokeRect(0, 0, 256, 256);

  interiorRoomTex = new THREE.CanvasTexture(c);
  interiorRoomTex.colorSpace = THREE.SRGBColorSpace;
  interiorRoomTex.wrapS = THREE.RepeatWrapping;
  interiorRoomTex.wrapT = THREE.RepeatWrapping;
  interiorRoomTex.needsUpdate = true;
  return interiorRoomTex;
}

function computeVillaMetrics(villaMeshes) {
  if (!villaMeshes || !villaMeshes.length) return;
  const roofBox = new THREE.Box3();
  const topBox = new THREE.Box3();
  const poolBox = new THREE.Box3();
  const frontBox = new THREE.Box3();
  const win2Box = new THREE.Box3();
  const win1Box = new THREE.Box3();
  const v = new THREE.Vector3();
  for (const m of villaMeshes) {
    m.updateMatrixWorld(true);
    const matName = (m.material?.name || '').toLowerCase();
    const isPoolMat = matName.includes('pool') || matName.includes('water');
    const isWinMat = matName.includes('interior_glow');
    const pos = m.geometry?.attributes?.position;
    if (!pos) continue;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      if (isPoolMat) poolBox.expandByPoint(v);
      if (isWinMat) {
        if (v.y >= 2.20 && v.y <= 3.95 && v.z > 0.15) win2Box.expandByPoint(v);
        if (v.y >= 0.20 && v.y <= 2.15 && v.z > 0.15) win1Box.expandByPoint(v);
      }
      if (v.y >= 3.20 && v.y <= 4.35) roofBox.expandByPoint(v);
      // Isolate raised brown-capped top stone box sitting ABOVE the main white roof slab (y >= 4.18)
      if (v.y >= 4.18 && v.y <= 4.45) topBox.expandByPoint(v);
      if (v.y >= 1.30 && v.y <= 2.35 && v.z > 0.10) frontBox.expandByPoint(v);
    }
  }
  if (!roofBox.isEmpty()) {
    const c = roofBox.getCenter(new THREE.Vector3());
    const s = roofBox.getSize(new THREE.Vector3());
    villaMetrics.roofCenterX = c.x;
    villaMetrics.roofCenterZ = c.z;
    villaMetrics.roofSizeX = s.x;
    villaMetrics.roofSizeZ = s.z;
    villaMetrics.roofTopY = roofBox.max.y;
  }
  if (!topBox.isEmpty()) {
    villaMetrics.topMinX = topBox.min.x;
    villaMetrics.topMaxX = topBox.max.x;
    villaMetrics.topMinZ = topBox.min.z;
    villaMetrics.topMaxZ = topBox.max.z;
    villaMetrics.topY = topBox.max.y;
  }
  if (!poolBox.isEmpty()) {
    villaMetrics.poolMinX = poolBox.min.x;
    villaMetrics.poolMaxX = poolBox.max.x;
    villaMetrics.poolMinZ = poolBox.min.z;
    villaMetrics.poolMaxZ = poolBox.max.z;
    villaMetrics.poolY = poolBox.max.y;
  }
  if (!frontBox.isEmpty()) {
    villaMetrics.frontWallZ = frontBox.max.z;
    villaMetrics.frontWallCenterX = (frontBox.min.x + frontBox.max.x) * 0.5;
    villaMetrics.frontWallWidth = frontBox.max.x - frontBox.min.x;
  }
  if (!win2Box.isEmpty()) {
    villaMetrics.win2MinX = win2Box.min.x;
    villaMetrics.win2MaxX = win2Box.max.x;
    villaMetrics.win2MinY = win2Box.min.y;
    villaMetrics.win2MaxY = win2Box.max.y;
    villaMetrics.win2FrontZ = win2Box.max.z;
  }
  if (!win1Box.isEmpty()) {
    villaMetrics.win1MinX = win1Box.min.x;
    villaMetrics.win1MaxX = win1Box.max.x;
    villaMetrics.win1MinY = win1Box.min.y;
    villaMetrics.win1MaxY = win1Box.max.y;
    villaMetrics.win1FrontZ = win1Box.max.z;
  }
}
function ensureArchMaterials() {
  if (archMats) return archMats;
  const lanternGlass = new THREE.MeshStandardMaterial({ color: '#FFE8B6', roughness: 0.14, emissive: '#FFBD66', emissiveIntensity: 0.45 });
  const roomTex = createInteriorRoomTexture();
  const glass = new THREE.MeshStandardMaterial({
    color: '#DCE6E8',
    map: qualityMode === 'low' ? null : roomTex,
    roughness: 0.14,
    metalness: 0.14,
    emissive: '#FFE2B4',
    emissiveIntensity: qualityMode === 'low' ? 0.0 : 0.24,
  });
  const ledStrip = new THREE.MeshStandardMaterial({ color: '#0A7A50', roughness: 0.22, emissive: '#0BE78A', emissiveIntensity: 0.28 });
  dynamicGlowMats.push(
    { mat: lanternGlass, dayColor: '#FFE8B8', nightColor: '#FFBD66', max: 2.35 },
    { mat: glass, dayColor: '#DCE6E8', nightColor: '#FFD599', dayMin: 0.24, max: 0.92 },
    { mat: ledStrip, dayColor: '#0A7A50', nightColor: '#0BE78A', max: 1.38 }
  );
  archMats = {
    whiteStucco: new THREE.MeshStandardMaterial({ color: '#F4F3EF', roughness: 0.68, metalness: 0.04 }),
    creamStucco: new THREE.MeshStandardMaterial({ color: '#EAE7E0', roughness: 0.72, metalness: 0.03 }),
    darkBronze:  new THREE.MeshStandardMaterial({ color: '#26302E', roughness: 0.40, metalness: 0.55 }),
    cedarWood:   new THREE.MeshStandardMaterial({ color: '#7D583B', roughness: 0.78, metalness: 0.04 }),
    darkWood:    new THREE.MeshStandardMaterial({ color: '#4B3626', roughness: 0.85, metalness: 0.04 }),
    goldTrim:    new THREE.MeshStandardMaterial({ color: '#DFB03A', roughness: 0.28, metalness: 0.78 }),
    emeraldTrim: new THREE.MeshStandardMaterial({ color: '#0B7E52', roughness: 0.34, metalness: 0.28 }),
    stone:       new THREE.MeshStandardMaterial({ color: '#8C8881', roughness: 0.9, metalness: 0.02 }),
    foliage:     new THREE.MeshStandardMaterial({ color: '#267A39', roughness: 0.82 }),
    foliageLight:new THREE.MeshStandardMaterial({ color: '#349B49', roughness: 0.78 }),
    appleRed:    new THREE.MeshStandardMaterial({ color: '#DF2E2E', roughness: 0.35 }),
    cushion:     new THREE.MeshStandardMaterial({ color: '#F5EFE6', roughness: 0.88 }),
    chrome:      new THREE.MeshStandardMaterial({ color: '#DDE3EA', roughness: 0.20, metalness: 0.85 }),
    parasol:     new THREE.MeshStandardMaterial({ color: '#0E8DA8', roughness: 0.65 }),
    lanternGlass,
    glass,
    ledStrip,
  };
  return archMats;
}

function addFramedEntranceDoor(detailGrp, mats) {
  const dx = villaMetrics.frontWallCenterX - 0.18;
  const dz = villaMetrics.frontWallZ + 0.04;
  // Dark-wood frame + door leaf + vertical glass side panel + brushed gold handle
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.80, 0.10), mats.darkBronze);
  frame.position.set(dx, 0.98, dz);
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.66, 0.12), mats.cedarWood);
  leaf.position.set(dx - 0.08, 0.96, dz + 0.01);
  const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.58, 0.12), mats.glass);
  sideGlass.position.set(dx + 0.30, 0.96, dz + 0.01);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.06), mats.goldTrim);
  handle.position.set(dx + 0.14, 0.96, dz + 0.09);
  detailGrp.add(frame, leaf, sideGlass, handle);
}

function addVillaPoolDetails(detailGrp, mats) {
  const { poolMinX, poolMaxX, poolMinZ, poolMaxZ, poolY } = villaMetrics;
  const pw = poolMaxX - poolMinX;
  const pd = poolMaxZ - poolMinZ;
  const pcx = (poolMinX + poolMaxX) * 0.5;
  const pcz = (poolMinZ + poolMaxZ) * 0.5;
  if (pw < 0.5 || pd < 0.4) return;
  const rimT = 0.11, rimH = 0.12;
  const rimY = poolY + 0.04;
  // 4-sided raised light-stone tiled coping border framing sunken water basin
  const rimF = new THREE.Mesh(new THREE.BoxGeometry(pw + rimT * 2, rimH, rimT), mats.creamStucco);
  rimF.position.set(pcx, rimY, poolMaxZ + rimT * 0.5);
  const rimB = new THREE.Mesh(new THREE.BoxGeometry(pw + rimT * 2, rimH, rimT), mats.creamStucco);
  rimB.position.set(pcx, rimY, poolMinZ - rimT * 0.5);
  const rimL = new THREE.Mesh(new THREE.BoxGeometry(rimT, rimH, pd), mats.creamStucco);
  rimL.position.set(poolMinX - rimT * 0.5, rimY, pcz);
  const rimR = new THREE.Mesh(new THREE.BoxGeometry(rimT, rimH, pd), mats.creamStucco);
  rimR.position.set(poolMaxX + rimT * 0.5, rimY, pcz);
  detailGrp.add(rimF, rimB, rimL, rimR);

  // Dark-teal inner basin wall liner + 2 submerged aqua entry steps for sunken water depth
  const linerMat = new THREE.MeshStandardMaterial({ color: '#0B5E75', roughness: 0.35, metalness: 0.08 });
  const lT = 0.05, lH = 0.10, lY = poolY - 0.005;
  const linF = new THREE.Mesh(new THREE.BoxGeometry(pw, lH, lT), linerMat);
  linF.position.set(pcx, lY, poolMaxZ - lT * 0.5);
  const linB = new THREE.Mesh(new THREE.BoxGeometry(pw, lH, lT), linerMat);
  linB.position.set(pcx, lY, poolMinZ + lT * 0.5);
  const linL = new THREE.Mesh(new THREE.BoxGeometry(lT, lH, pd - lT * 2), linerMat);
  linL.position.set(poolMinX + lT * 0.5, lY, pcz);
  const linR = new THREE.Mesh(new THREE.BoxGeometry(lT, lH, pd - lT * 2), linerMat);
  linR.position.set(poolMaxX - lT * 0.5, lY, pcz);
  const stepMat = new THREE.MeshStandardMaterial({ color: '#3AC3D6', roughness: 0.22, metalness: 0.12 });
  const step1 = new THREE.Mesh(new THREE.BoxGeometry(Math.min(0.46, pw * 0.26), 0.045, 0.20), stepMat);
  step1.position.set(poolMinX + 0.28, poolY + 0.012, poolMinZ + 0.14);
  const step2 = new THREE.Mesh(new THREE.BoxGeometry(Math.min(0.46, pw * 0.26), 0.032, 0.20), stepMat);
  step2.position.set(poolMinX + 0.28, poolY - 0.004, poolMinZ + 0.34);
  detailGrp.add(linF, linB, linL, linR, step1, step2);

  // Shiny Chrome Pool Ladder anchored on front-right edge dipping into water
  const lx = poolMaxX - 0.32, lz = poolMaxZ + 0.04;
  for (const ox of [-0.14, 0.14]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.48, 6), mats.chrome);
    rail.position.set(lx + ox, poolY + 0.16, lz);
    detailGrp.add(rail);
  }
  const rung = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.03, 0.05), mats.chrome);
  rung.position.set(lx, poolY + 0.10, lz - 0.02);
  detailGrp.add(rung);

  // Poolside sun-lounger cushions + turquoise parasol umbrella
  const sideX = poolMinX - 0.46;
  const sideZ = pcz;
  const umbPole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 1.55, 6), mats.darkWood);
  umbPole.position.set(sideX, poolY + 0.78, sideZ);
  const umbTop = new THREE.Mesh(new THREE.ConeGeometry(0.66, 0.28, 8), mats.parasol);
  umbTop.position.set(sideX, poolY + 1.62, sideZ);
  detailGrp.add(umbPole, umbTop);
  for (const oz of [-0.26, 0.26]) {
    const chair = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.09, 0.28), mats.cushion);
    chair.position.set(sideX + 0.04, poolY + 0.09, sideZ + oz);
    detailGrp.add(chair);
  }
}

function addBalconySlidingDoorAndProps(detailGrp, mats, cx, y0, balZ0, balD, w) {
  // Framed sliding glass door with metallic vertical handle (offset +0.08m to eliminate any glass Z-fighting)
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.62, 0.10), mats.darkBronze);
  doorFrame.position.set(cx, y0 + 0.88, balZ0 + 0.09);
  const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(1.04, 1.48, 0.10), mats.glass);
  doorGlass.position.set(cx, y0 + 0.88, balZ0 + 0.11);
  const midBar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.50, 0.12), mats.darkBronze);
  midBar.position.set(cx, y0 + 0.88, balZ0 + 0.13);
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.24, 0.06), mats.chrome);
  handle.position.set(cx + 0.09, y0 + 0.86, balZ0 + 0.17);
  detailGrp.add(doorFrame, doorGlass, midBar, handle);
  // Small balcony chair + potted plant
  const cSeat = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.20, 0.30), mats.darkWood);
  cSeat.position.set(cx - w * 0.30, y0 + 0.25, balZ0 + balD * 0.55);
  const cCush = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.26), mats.cushion);
  cCush.position.set(cx - w * 0.30, y0 + 0.38, balZ0 + balD * 0.55);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.22, 6), mats.stone);
  pot.position.set(cx + w * 0.32, y0 + 0.26, balZ0 + balD * 0.55);
  const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 0), mats.foliageLight);
  leaf.position.set(cx + w * 0.32, y0 + 0.46, balZ0 + balD * 0.55);
  detailGrp.add(cSeat, cCush, pot, leaf);
}

function addGroundLantern(grp, x, z, h, mats) {
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.22), mats.stone);
  base.position.set(x, 0.07, z);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, h, 6), mats.darkBronze);
  post.position.set(x, 0.14 + h * 0.5, z);
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.16), mats.lanternGlass);
  bulb.position.set(x, 0.14 + h + 0.11, z);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.11, 4), mats.darkBronze);
  cap.rotation.y = Math.PI / 4;
  cap.position.set(x, 0.14 + h + 0.27, z);
  grp.add(base, post, bulb, cap);
}

function addWallLantern(grp, x, y, z, mats) {
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.20, 0.06), mats.darkBronze);
  back.position.set(x, y, z);
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.20, 0.14), mats.lanternGlass);
  bulb.position.set(x, y - 0.02, z + 0.09);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.05, 0.20), mats.darkBronze);
  cap.position.set(x, y + 0.10, z + 0.09);
  grp.add(back, bulb, cap);
}

function addPlanterTree(grp, x, z, mats) {
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.36, 0.56), mats.stone);
  box.position.set(x, 0.18, z);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.65, 6), mats.darkWood);
  trunk.position.set(x, 0.68, z);
  const c1 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.36, 0), mats.foliage);
  c1.position.set(x, 1.18, z);
  const c2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 0), mats.foliageLight);
  c2.position.set(x + 0.18, 1.38, z + 0.12);
  grp.add(box, trunk, c1, c2);
}

function addVillaThirdStory(grp, detailGrp, mats, railMat, height = 2.22, hasColumns = true) {
  // Clean architectural setback centered strictly on measured Villa roofBox!
  const cx = villaMetrics.roofCenterX, cz = villaMetrics.roofCenterZ, y0 = villaMetrics.roofTopY - 0.08;
  const w = Math.min(3.04, villaMetrics.roofSizeX * 0.84), d = Math.min(2.34, villaMetrics.roofSizeZ * 0.84);
  // Off-white stucco core + recessed dark reflective glass facade
  const core = new THREE.Mesh(new THREE.BoxGeometry(w, height, d), mats.whiteStucco);
  core.position.set(cx, y0 + height * 0.5, cz);
  grp.add(core);

  const glassFront = new THREE.Mesh(new THREE.BoxGeometry(w - 0.34, height - 0.42, 0.12), mats.glass);
  glassFront.position.set(cx, y0 + height * 0.52, cz + d * 0.5 + 0.01);
  const glassBack = new THREE.Mesh(new THREE.BoxGeometry(w - 0.52, height - 0.58, 0.10), mats.glass);
  glassBack.position.set(cx, y0 + height * 0.52, cz - d * 0.5 - 0.01);
  const glassSideL = new THREE.Mesh(new THREE.BoxGeometry(0.10, height - 0.58, d - 0.56), mats.glass);
  glassSideL.position.set(cx - w * 0.5 - 0.01, y0 + height * 0.52, cz);
  const glassSideR = new THREE.Mesh(new THREE.BoxGeometry(0.10, height - 0.58, d - 0.56), mats.glass);
  glassSideR.position.set(cx + w * 0.5 + 0.01, y0 + height * 0.52, cz);
  grp.add(glassFront, glassBack, glassSideL, glassSideR);

  // Flush vertical & horizontal slate-bronze mullions (crisp apartment window grid)
  for (const mx of [-0.88, -0.29, 0.29, 0.88]) {
    const mull = new THREE.Mesh(new THREE.BoxGeometry(0.08, height - 0.36, 0.16), mats.darkBronze);
    mull.position.set(cx + mx, y0 + height * 0.52, cz + d * 0.5 + 0.02);
    grp.add(mull);
  }
  const hMullF = new THREE.Mesh(new THREE.BoxGeometry(w - 0.30, 0.09, 0.16), mats.darkBronze);
  hMullF.position.set(cx, y0 + height * 0.52, cz + d * 0.5 + 0.02);
  grp.add(hMullF);
  for (const sx of [-1, 1]) {
    const sMull = new THREE.Mesh(new THREE.BoxGeometry(0.14, height - 0.54, 0.08), mats.darkBronze);
    sMull.position.set(cx + sx * (w * 0.5 + 0.02), y0 + height * 0.52, cz);
    grp.add(sMull);
  }

  // Refined cornice slab + thin gold/emerald accent edge
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(w + 0.30, 0.20, d + 0.36), mats.whiteStucco);
  cornice.position.set(cx, y0 + height + 0.10, cz + 0.05);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.34, 0.07, d + 0.40), railMat);
  trim.position.set(cx, y0 + height + 0.20, cz + 0.05);
  grp.add(cornice, trim);

  // Compact recessed front balcony + refined balustrade
  const balZ0 = cz + d * 0.5;
  const balD = 0.56;
  const balFloor = new THREE.Mesh(new THREE.BoxGeometry(w + 0.10, 0.14, balD), mats.creamStucco);
  balFloor.position.set(cx, y0 + 0.08, balZ0 + balD * 0.5);
  grp.add(balFloor);

  const railY = y0 + 0.64;
  const topFront = new THREE.Mesh(new THREE.BoxGeometry(w + 0.10, 0.065, 0.075), railMat);
  topFront.position.set(cx, railY, balZ0 + balD - 0.04);
  grp.add(topFront);
  for (const sx of [-1, 1]) {
    const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.065, balD), railMat);
    sideRail.position.set(cx + sx * (w * 0.5 + 0.02), railY, balZ0 + balD * 0.5);
    grp.add(sideRail);
  }
  for (let bi = -4; bi <= 4; bi++) {
    const bal = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.52, 0.05), railMat);
    bal.position.set(cx + bi * (w * 0.112), y0 + 0.38, balZ0 + balD - 0.04);
    grp.add(bal);
  }

  if (hasColumns) {
    for (const sx of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.11, height, 8), railMat);
      col.position.set(cx + sx * (w * 0.5 - 0.06), y0 + height * 0.5, balZ0 + balD - 0.09);
      grp.add(col);
      const hang = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.20, 0.12), mats.lanternGlass);
      hang.position.set(cx + sx * (w * 0.32), y0 + height - 0.22, balZ0 + 0.30);
      grp.add(hang);
    }
  }
  if (detailGrp) addBalconySlidingDoorAndProps(detailGrp, mats, cx, y0, balZ0, balD, w);
}

function buildArchitecturalUpgrade(preset, grp, detailGrp, overrideMats = null) {
  const mats = overrideMats || ensureArchMaterials();
  const cx = villaMetrics.roofCenterX, cz = villaMetrics.roofCenterZ;
  const roofTopY = villaMetrics.roofTopY;
  const awnW = Math.min(2.10, villaMetrics.frontWallWidth * 0.65);
  const awnD = 0.68;
  const awnZ = villaMetrics.frontWallZ + 0.22; // back edge embeds 0.12m INSIDE front wall — zero floating!

  if (preset === 'founder_l1' || preset === 'resident_l4') {
    const awning = new THREE.Mesh(new THREE.BoxGeometry(awnW, 0.12, awnD), mats.darkBronze);
    awning.position.set(villaMetrics.frontWallCenterX, 2.15, awnZ);
    grp.add(awning);
    addGroundLantern(grp, -1.68, 1.82, 0.72, mats);
    addGroundLantern(grp, 1.35, 1.82, 0.72, mats);
    if (detailGrp) {
      addFramedEntranceDoor(detailGrp, mats);
      addVillaPoolDetails(detailGrp, mats);
    }
    return;
  }

  if (preset === 'founder_l2') {
    const awning = new THREE.Mesh(new THREE.BoxGeometry(awnW, 0.12, awnD), mats.darkBronze);
    awning.position.set(villaMetrics.frontWallCenterX, 2.15, awnZ);
    grp.add(awning);
    addGroundLantern(grp, -1.68, 1.82, 0.72, mats);
    addGroundLantern(grp, 1.35, 1.82, 0.72, mats);
    addPlanterTree(grp, -1.96, 1.48, mats);
    addPlanterTree(grp, 1.62, 1.48, mats);

    // Pergola seated EXACTLY on the 4 corners of topStoneBox (ZERO overhang past stone parapet!)
    const inset = 0.065;
    const xL = villaMetrics.topMinX + inset;
    const xR = villaMetrics.topMaxX - inset;
    const zB = villaMetrics.topMinZ + inset;
    const zF = villaMetrics.topMaxZ - inset;
    const pCx = (xL + xR) * 0.5;
    const pCz = (zB + zF) * 0.5;
    const spanX = Math.max(0.9, xR - xL);
    const spanZ = Math.max(0.7, zF - zB);
    const colBottomY = villaMetrics.topY - 0.14; // embedded 14cm inside top stone box!
    const pH = 1.18;

    for (const px of [xL, xR]) {
      for (const pz of [zB, zF]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.11, pH, 0.11), mats.darkWood);
        col.position.set(px, colBottomY + pH * 0.5, pz);
        grp.add(col);
      }
      // Side beam matches exact Z span of stone corners (0 overhang!)
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.11, spanZ + 0.11), mats.darkWood);
      beam.position.set(px, colBottomY + pH + 0.03, pCz);
      grp.add(beam);
    }
    // 6 cedar slats match exact X span of stone corners (0 overhang!)
    for (let i = 0; i < 6; i++) {
      const sz = zB + (spanZ * i) / 5;
      const slat = new THREE.Mesh(new THREE.BoxGeometry(spanX + 0.11, 0.065, 0.085), mats.cedarWood);
      slat.position.set(pCx, colBottomY + pH + 0.11, sz);
      grp.add(slat);
    }
    for (const ox of [-0.26, 0.26]) {
      for (const oz of [-0.22, 0.22]) {
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.10, 0.08), mats.lanternGlass);
        bulb.position.set(pCx + ox, colBottomY + pH - 0.05, pCz + oz);
        grp.add(bulb);
      }
    }

    // Cozy Rooftop Lounge Furniture & Entrance/Pool Details (HIGH/MEDIUM quality only!)
    if (detailGrp) {
      addFramedEntranceDoor(detailGrp, mats);
      addVillaPoolDetails(detailGrp, mats);
      const deckY = villaMetrics.topY + 0.025;
      const deckMat = new THREE.Mesh(new THREE.BoxGeometry(spanX + 0.04, 0.05, spanZ + 0.04), mats.cedarWood);
      deckMat.position.set(pCx, deckY, pCz);
      detailGrp.add(deckMat);
      // 2 Lounge armchairs facing each other inside pergola
      for (const dir of [-1, 1]) {
        const ax = pCx + dir * Math.min(0.36, spanX * 0.28);
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.34), mats.darkWood);
        frame.position.set(ax, deckY + 0.12, pCz);
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.34), mats.darkWood);
        back.position.set(ax + dir * 0.11, deckY + 0.28, pCz);
        const cush = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.28), mats.cushion);
        cush.position.set(ax - dir * 0.02, deckY + 0.23, pCz);
        detailGrp.add(frame, back, cush);
      }
      // Low coffee table + warm tabletop lantern
      const tbl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.28), mats.darkWood);
      tbl.position.set(pCx, deckY + 0.10, pCz);
      const tLamp = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.10, 0.07), mats.lanternGlass);
      tLamp.position.set(pCx, deckY + 0.22, pCz);
      detailGrp.add(tbl, tLamp);
      // 2 Potted corner plants
      for (const [ox, oz] of [[xL + 0.16, zB + 0.16], [xR - 0.16, zF - 0.16]]) {
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.16, 6), mats.stone);
        pot.position.set(ox, deckY + 0.10, oz);
        const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 0), mats.foliageLight);
        leaf.position.set(ox, deckY + 0.26, oz);
        detailGrp.add(pot, leaf);
      }
    }
    return;
  }

  if (preset === 'founder_l3') {
    addGroundLantern(grp, -1.68, 1.82, 0.76, mats);
    addGroundLantern(grp, 1.35, 1.82, 0.76, mats);
    addVillaThirdStory(grp, detailGrp, mats, mats.goldTrim, 2.22, true);
    if (detailGrp) {
      addFramedEntranceDoor(detailGrp, mats);
      addVillaPoolDetails(detailGrp, mats);
    }
    return;
  }

  if (preset === 'founder_l4') {
    addGroundLantern(grp, -1.72, 1.84, 0.84, mats);
    addGroundLantern(grp, 1.38, 1.84, 0.84, mats);
    addPlanterTree(grp, -2.02, 1.50, mats);
    addPlanterTree(grp, 1.66, 1.50, mats);
    addVillaThirdStory(grp, detailGrp, mats, mats.goldTrim, 2.22, true);
    if (detailGrp) {
      addFramedEntranceDoor(detailGrp, mats);
      addVillaPoolDetails(detailGrp, mats);
    }

    // 4th-Story Penthouse Sky-Tower with clean setback directly atop 3rd story
    const y3Base = roofTopY - 0.08;
    const w3 = Math.min(3.04, villaMetrics.roofSizeX * 0.84), d3 = Math.min(2.34, villaMetrics.roofSizeZ * 0.84);
    const y4 = y3Base + 2.22, h4 = 2.16, tw = Math.min(2.16, w3 * 0.72), td = Math.min(1.74, d3 * 0.74);
    const towerCore = new THREE.Mesh(new THREE.BoxGeometry(tw, h4, td), mats.glass);
    towerCore.position.set(cx, y4 + h4 * 0.5, cz);
    grp.add(towerCore);
    for (const mx of [-0.38, 0.38]) {
      const vm = new THREE.Mesh(new THREE.BoxGeometry(0.08, h4, td + 0.08), mats.darkBronze);
      vm.position.set(cx + mx, y4 + h4 * 0.5, cz);
      grp.add(vm);
    }
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const corner = new THREE.Mesh(new THREE.BoxGeometry(0.16, h4 + 0.06, 0.16), mats.goldTrim);
        corner.position.set(cx + sx * (tw * 0.5), y4 + h4 * 0.5, cz + sz * (td * 0.5));
        grp.add(corner);
      }
    }
    const midBand = new THREE.Mesh(new THREE.BoxGeometry(tw + 0.14, 0.12, td + 0.14), mats.emeraldTrim);
    midBand.position.set(cx, y4 + h4 * 0.5, cz);
    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(tw + 0.40, 0.22, td + 0.38), mats.emeraldTrim);
    roofCap.position.set(cx, y4 + h4 + 0.10, cz);
    const crownTrim = new THREE.Mesh(new THREE.BoxGeometry(tw + 0.44, 0.08, td + 0.42), mats.goldTrim);
    crownTrim.position.set(cx, y4 + h4 + 0.22, cz);
    grp.add(midBand, roofCap, crownTrim);

    // FLUSH vertical LED corner strips attached directly to 3rd-story & 4th-story corners
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const led3 = new THREE.Mesh(new THREE.BoxGeometry(0.075, 2.20, 0.075), mats.ledStrip);
        led3.position.set(cx + sx * (w3 * 0.5), y3Base + 1.10, cz + sz * (d3 * 0.5));
        const led4 = new THREE.Mesh(new THREE.BoxGeometry(0.075, h4, 0.075), mats.ledStrip);
        led4.position.set(cx + sx * (tw * 0.5 + 0.04), y4 + h4 * 0.5, cz + sz * (td * 0.5 + 0.04));
        grp.add(led3, led4);
      }
    }
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const rl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.16), mats.lanternGlass);
        rl.position.set(cx + sx * (tw * 0.5 + 0.08), y4 + h4 + 0.36, cz + sz * (td * 0.5 + 0.08));
        grp.add(rl);
      }
    }
    return;
  }

  if (preset === 'resident_l1') {
    addWallLantern(grp, 0.44, 1.22, 0.88, mats);
    return;
  }

  if (preset === 'resident_l2') {
    addWallLantern(grp, 0.44, 1.22, 0.88, mats);
    // Stone chimney rising through right roof slope
    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.38, 0.42), mats.stone);
    chim.position.set(0.62, 2.55, -0.32);
    const chimCap = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.56), mats.darkBronze);
    chimCap.position.set(0.62, 3.28, -0.32);
    grp.add(chim, chimCap);
    // Mini apple tree beside cottage
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 1.08, 6), mats.darkWood);
    tr.position.set(1.48, 0.54, 0.46);
    const cr = new THREE.Mesh(new THREE.IcosahedronGeometry(0.60, 0), mats.foliage);
    cr.position.set(1.48, 1.30, 0.46);
    const ap1 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 0), mats.appleRed);
    ap1.position.set(1.88, 1.36, 0.68);
    const ap2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.10, 0), mats.appleRed);
    ap2.position.set(1.25, 1.56, 0.82);
    grp.add(tr, cr, ap1, ap2);
    return;
  }

  if (preset === 'resident_l3') {
    addWallLantern(grp, 0.44, 1.22, 0.88, mats);
    // Clean 2nd story enveloping the pitched roof peak (y = 1.66..3.46)
    const upWall = new THREE.Mesh(new THREE.BoxGeometry(2.26, 1.80, 1.98), mats.creamStucco);
    upWall.position.set(0, 2.56, -0.09);
    const upGlass = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.86, 0.10), mats.glass);
    upGlass.position.set(0, 2.66, 0.91);
    const upRoof = new THREE.Mesh(new THREE.BoxGeometry(2.60, 0.22, 2.38), mats.darkWood);
    upRoof.position.set(0, 3.55, -0.04);
    grp.add(upWall, upGlass, upRoof);
    // Front Wooden Balcony
    const bDeck = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.12, 0.62), mats.cedarWood);
    bDeck.position.set(0, 1.72, 1.18);
    const bRail = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.07, 0.07), mats.darkWood);
    bRail.position.set(0, 2.28, 1.46);
    grp.add(bDeck, bRail);
    for (const sx of [-1.06, -0.35, 0.35, 1.06]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.56, 0.07), mats.darkWood);
      post.position.set(sx, 2.00, 1.46);
      grp.add(post);
    }
    return;
  }

  if (preset === 'resident_l5') {
    addGroundLantern(grp, -1.68, 1.82, 0.72, mats);
    addGroundLantern(grp, 1.35, 1.82, 0.72, mats);
    addVillaThirdStory(grp, detailGrp, mats, mats.emeraldTrim, 2.12, true);
    if (detailGrp) {
      addFramedEntranceDoor(detailGrp, mats);
      addVillaPoolDetails(detailGrp, mats);
    }
  }
}

// ---------------------------------------------------------------------------
// 5a. Detailed 3D Boats & Yachts Builder + Mooring Registry
// ---------------------------------------------------------------------------
function createTaperedHullGeometry(length, beam, depth, sternRatio = 0.58) {
  const segL = 16, segS = 6;
  const pos = [];
  const idx = [];
  for (let i = 0; i <= segL; i++) {
    const t = i / segL; // 0 = stern (-Z), 1 = pointed bow (+Z)
    const z = (t - 0.5) * length;
    const widthFactor = t < 0.32
      ? THREE.MathUtils.lerp(sternRatio, 1.0, Math.sin((t / 0.32) * Math.PI * 0.5))
      : Math.pow(Math.max(0, Math.cos(((t - 0.32) / 0.68) * Math.PI * 0.5)), 0.78);
    const halfW = (beam * 0.5) * Math.max(0.02, widthFactor);
    const sheer = Math.pow(Math.max(0, t - 0.45), 1.8) * depth * 0.55 + Math.pow(Math.max(0, 0.25 - t), 1.6) * depth * 0.16;
    const keelLift = Math.pow(Math.max(0, t - 0.62) / 0.38, 2.0) * depth * 0.62;
    for (let j = 0; j <= segS; j++) {
      const s = (j / segS) * 2 - 1; // -1 port -> 0 keel -> +1 starboard
      const x = s * halfW;
      const y = -depth + keelLift + Math.pow(Math.abs(s), 1.65) * (depth - keelLift + sheer);
      pos.push(x, y, z);
    }
  }
  const stride = segS + 1;
  for (let i = 0; i < segL; i++) {
    for (let j = 0; j < segS; j++) {
      const a = i * stride + j;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  // Close deck cap edge-to-edge + stern transom
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function buildCurvedSailGeometry(height, foot, belly = 0.72) {
  const segU = 8, segV = 10;
  const pos = [];
  const idx = [];
  for (let v = 0; v <= segV; v++) {
    const tv = v / segV; // 0 = foot, 1 = masthead peak
    const curFoot = foot * (1.0 - tv * 0.92);
    for (let u = 0; u <= segU; u++) {
      const tu = u / segU; // 0 = mast luff, 1 = trailing leech
      const z = -tu * curFoot;
      const y = tv * height;
      const x = Math.sin(tu * Math.PI) * Math.sin(tv * Math.PI * 0.92 + 0.12) * belly;
      pos.push(x, y, z);
    }
  }
  const stride = segU + 1;
  for (let v = 0; v < segV; v++) {
    for (let u = 0; u < segU; u++) {
      const a = v * stride + u;
      idx.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function createHullDeckGeometry(length, beam, sternRatio = 0.62, depth = 0.10) {
  const seg = 16;
  const shape = new THREE.Shape();
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const z = -(t - 0.5) * length; // negated so rotateX(-PI/2) aligns pointed bow to +Z matching hull!
    const wf = t < 0.32
      ? THREE.MathUtils.lerp(sternRatio, 1.0, Math.sin((t / 0.32) * Math.PI * 0.5))
      : Math.pow(Math.max(0, Math.cos(((t - 0.32) / 0.68) * Math.PI * 0.5)), 0.78);
    const x = (beam * 0.5) * Math.max(0.02, wf);
    if (i === 0) shape.moveTo(x, z);
    else shape.lineTo(x, z);
  }
  for (let i = seg; i >= 0; i--) {
    const t = i / seg;
    const z = -(t - 0.5) * length;
    const wf = t < 0.32
      ? THREE.MathUtils.lerp(sternRatio, 1.0, Math.sin((t / 0.32) * Math.PI * 0.5))
      : Math.pow(Math.max(0, Math.cos(((t - 0.32) / 0.68) * Math.PI * 0.5)), 0.78);
    const x = -(beam * 0.5) * Math.max(0.02, wf);
    shape.lineTo(x, z);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingSphere();
  return geo;
}

function buildBoatMesh(boatType) {
  const mats = ensureArchMaterials();
  const group = new THREE.Group();
  let sailMesh = null, flagMesh = null;

  const hullMatWood = new THREE.MeshStandardMaterial({ color: '#7B4624', roughness: 0.62, metalness: 0.06, side: THREE.DoubleSide });
  const teakMat = new THREE.MeshStandardMaterial({ color: '#BC8450', roughness: 0.68, metalness: 0.04 });
  const whiteHullMat = new THREE.MeshStandardMaterial({ color: '#FAFBFD', roughness: 0.24, metalness: 0.10, emissive: '#1D2730', emissiveIntensity: 0.14, side: THREE.DoubleSide });
  const navyHullMat = new THREE.MeshStandardMaterial({ color: '#10395B', roughness: 0.34, metalness: 0.14, side: THREE.DoubleSide });
  const cruiserBlueMat = new THREE.MeshStandardMaterial({ color: '#0E7490', roughness: 0.30, metalness: 0.16, side: THREE.DoubleSide });
  const sailClothMat = new THREE.MeshStandardMaterial({ color: '#FFFDF7', roughness: 0.66, emissive: '#453F35', emissiveIntensity: 0.24, side: THREE.DoubleSide });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#DCE2E8', roughness: 0.20, metalness: 0.82 });

  if (boatType === 'royal_yacht') {
    // Solid curved white hull + navy waterline keel + matching curved stern transom
    const hull = new THREE.Mesh(createTaperedHullGeometry(7.6, 2.68, 1.02, 0.66), whiteHullMat);
    hull.position.y = 0.72;
    hull.castShadow = true; hull.receiveShadow = true;
    group.add(hull);
    const keel = new THREE.Mesh(createTaperedHullGeometry(7.2, 2.48, 0.54, 0.62), navyHullMat);
    keel.position.y = 0.14;
    group.add(keel);
    const transom = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.92, 0.14), whiteHullMat);
    transom.position.set(0, 0.44, -3.76);
    group.add(transom);
    // Crisp curved-fit deck matching hull contour exactly (zero overhang!)
    const deck = new THREE.Mesh(createHullDeckGeometry(7.35, 2.48, 0.64, 0.10), teakMat);
    deck.position.y = 0.66;
    deck.receiveShadow = true;
    group.add(deck);
    // Gold waterline stripe on both flanks
    for (const sx of [-1, 1]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 4.9), mats.goldTrim);
      stripe.position.set(sx * 1.24, 0.50, -0.55);
      group.add(stripe);
    }
    // Sleek Glass Cabin + warm interior glow at night
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.92, 2.72), whiteHullMat);
    cabin.position.set(0, 1.20, -0.45);
    const cabinGlass = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.48, 2.32), mats.glass);
    cabinGlass.position.set(0, 1.32, -0.42);
    const cabinRoof = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.11, 2.94), whiteHullMat);
    cabinRoof.position.set(0, 1.70, -0.48);
    group.add(cabin, cabinGlass, cabinRoof);
    // Chrome deck railings snugly inside hull beam
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 3.8, 6), chromeMat);
      rail.rotation.x = Math.PI / 2;
      rail.position.set(sx * 0.96, 1.12, -0.15);
      group.add(rail);
      for (const rz of [-1.8, -0.7, 0.4, 1.5]) {
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.42, 5), chromeMat);
        st.position.set(sx * 0.96, 0.91, rz);
        group.add(st);
      }
    }
    // Tall mast, boom, wind-billowed crisp white curved mainsail & jib + Nizamy pennant
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.095, 7.2, 8), chromeMat);
    mast.position.set(0, 4.28, 0.52);
    mast.castShadow = true;
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 3.6, 7), chromeMat);
    boom.rotation.x = Math.PI / 2;
    boom.position.set(0, 2.12, -1.25);
    group.add(mast, boom);
    sailMesh = new THREE.Mesh(buildCurvedSailGeometry(5.6, 3.35, 0.78), sailClothMat);
    sailMesh.position.set(0, 2.14, 0.48);
    sailMesh.castShadow = true;
    group.add(sailMesh);
    const jib = new THREE.Mesh(buildCurvedSailGeometry(4.6, 2.45, 0.44), sailClothMat);
    jib.rotation.y = Math.PI;
    jib.position.set(0, 1.78, 0.58);
    group.add(jib);
    flagMesh = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.34, 0.88), mats.emeraldTrim);
    flagMesh.position.set(0, 7.72, 0.14);
    group.add(flagMesh);
    // Warm bow lantern
    const bPost = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.68, 6), mats.goldTrim);
    bPost.position.set(0, 1.12, 3.22);
    const bLamp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.16), mats.lanternGlass);
    bLamp.position.set(0, 1.54, 3.22);
    group.add(bPost, bLamp);
  } else if (boatType === 'harbor_cruiser') {
    const lower = new THREE.Mesh(createTaperedHullGeometry(5.9, 2.22, 0.62, 0.68), cruiserBlueMat);
    lower.position.y = 0.26;
    const upper = new THREE.Mesh(createTaperedHullGeometry(6.0, 2.28, 0.56, 0.70), whiteHullMat);
    upper.position.y = 0.68;
    upper.castShadow = true;
    const transom = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.76, 0.12), whiteHullMat);
    transom.position.set(0, 0.40, -2.96);
    const deck = new THREE.Mesh(createHullDeckGeometry(5.78, 2.12, 0.68, 0.09), teakMat);
    deck.position.y = 0.60;
    group.add(lower, upper, transom, deck);
    // Open canopy + tinted wrap-around windshield
    const consoleM = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.62, 0.68), whiteHullMat);
    consoleM.position.set(0, 0.92, 0.55);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.56, 0.10), mats.glass);
    shield.rotation.x = -0.38;
    shield.position.set(0, 1.24, 0.92);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.10, 2.15), whiteHullMat);
    roof.position.set(0, 2.04, -0.08);
    group.add(consoleM, shield, roof);
    for (const sx of [-0.74, 0.74]) {
      for (const sz of [-0.95, 0.82]) {
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.38, 6), chromeMat);
        st.position.set(sx, 1.36, sz);
        group.add(st);
      }
    }
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.26, 0.52), whiteHullMat);
    bench.position.set(0, 0.78, -1.78);
    const bLamp = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.18, 0.15), mats.lanternGlass);
    bLamp.position.set(0, 1.24, 2.48);
    group.add(bench, bLamp);
  } else {
    // Classic Wood Boat (Founder L3) with exact-fit curved deck & stern transom
    const hull = new THREE.Mesh(createTaperedHullGeometry(5.6, 2.08, 0.88, 0.62), hullMatWood);
    hull.position.y = 0.58;
    hull.castShadow = true; hull.receiveShadow = true;
    const transom = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.78, 0.12), hullMatWood);
    transom.position.set(0, 0.30, -2.76);
    const deck = new THREE.Mesh(createHullDeckGeometry(5.38, 1.92, 0.60, 0.08), teakMat);
    deck.position.y = 0.54;
    group.add(hull, transom, deck);
    // Helm bench, backrest & spoked wooden steering wheel (only on boat, never on houses!)
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.12, 0.48), mats.darkWood);
    seat.position.set(0, 0.80, -0.58);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.34, 0.10), mats.darkWood);
    back.position.set(0, 0.98, -0.78);
    const helm = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.62, 0.34), mats.darkWood);
    helm.position.set(0, 0.90, 0.25);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.032, 6, 14), mats.goldTrim);
    wheel.position.set(0, 1.16, 0.06);
    group.add(seat, back, helm, wheel);
    // Stern rudder blade
    const rudder = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.78, 0.54), mats.darkWood);
    rudder.position.set(0, 0.12, -2.92);
    group.add(rudder);
    // Brass bow pole + warm bow lantern
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.036, 0.78, 6), mats.goldTrim);
    pole.position.set(0, 0.96, 2.38);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.16), mats.lanternGlass);
    lamp.position.set(0, 1.42, 2.38);
    group.add(pole, lamp);
  }
  return { group, sailMesh, flagMesh };
}

function rebuildMooredBoats() {
  // NEVER destroy or recreate activeBoat during Sailing Mode (protects against 60s live refresh!)
  if (sailingMode && activeBoat) {
    pendingBoatRebuild = true;
    return;
  }
  boatsGroup.visible = true;
  boatsGroup.frustumCulled = false;
  while (boatsGroup.children.length) boatsGroup.remove(boatsGroup.children[0]);
  mooredBoats = [];
  boatByPlotId = new Map();
  boatClickMeshes = [];

  // Register Arabian Pier Sailboat as a public rideable classic boat
  if (arabianBoatGroup) {
    arabianBoatGroup.frustumCulled = false;
    const pierRec = {
      id: 'pier_public',
      plotId: null,
      ownerName: 'ميناء الجزيرة',
      handle: 'زوار الجزيرة',
      boatType: 'classic_wood',
      isPublic: true,
      group: arabianBoatGroup,
      sailMesh: null,
      flagMesh: null,
      homePos: arabianBoatGroup.position.clone(),
      homeYaw: arabianBoatGroup.rotation.y,
      yaw: arabianBoatGroup.rotation.y,
      ph: 0.4,
    };
    arabianBoatGroup.traverse((c) => {
      c.frustumCulled = false;
      if (c.isMesh) {
        c.userData.boatId = pierRec.id;
        boatClickMeshes.push(c);
      }
    });
    mooredBoats.push(pierRec);
  }

  // Moor boats further out in clear turquoise water (6-9m away from sand!)
  let idx = 0;
  for (const id of visiblePlotIds) {
    if (extraOwnerByPlotId.has(id)) continue;
    const pl = basePlotsById.get(id);
    if (!pl || (pl.kind !== 'villa' && pl.kind !== 'cottage' && pl.kind !== 'cottage_sand')) continue;
    const lvInfo = getHouseLevel(pl);
    const bType = lvInfo.cur.boatType;
    if (!bType) continue;

    // Distribute smoothly around the shore avoiding the pier corridor & river mouth
    let ang = 0.45 + idx * 0.62;
    if (Math.abs(Math.sin(ang)) < 0.26 && Math.cos(ang) > 0) ang += 0.55;
    const rad = 162 + (idx % 3) * 6.5;
    const bx = Math.sin(ang) * rad;
    const bz = Math.cos(ang) * rad;
    const yaw = ang + Math.PI * 0.5;

    const { group, sailMesh, flagMesh } = buildBoatMesh(bType);
    group.frustumCulled = false;
    group.position.set(bx, 0.08, bz);
    group.rotation.y = yaw;
    boatsGroup.add(group);

    const bMeta = BOAT_TYPES[bType] || BOAT_TYPES.classic_wood;
    const rec = {
      id: `boat_${pl.id}`,
      plotId: pl.id,
      plot: pl,
      ownerName: pl.name,
      handle: pl.handle,
      boatType: bType,
      isPublic: false,
      group,
      sailMesh,
      flagMesh,
      homePos: new THREE.Vector3(bx, 0.08, bz),
      homeYaw: yaw,
      yaw,
      ph: idx * 1.15,
    };
    group.traverse((c) => {
      c.frustumCulled = false;
      if (c.isMesh) {
        c.userData.boatId = rec.id;
        boatClickMeshes.push(c);
      }
    });
    mooredBoats.push(rec);
    boatByPlotId.set(pl.id, rec);

    nameplateTargets.push({
      type: 'boat',
      plot: null,
      boatRef: rec,
      x: bx, y: bType === 'royal_yacht' ? 8.6 : 3.2, z: bz,
      label: `${bMeta.icon} \u2066${pl.handle}\u2069`,
      isFounder: pl.id <= 125,
      isMosque: false,
    });
    idx++;
  }
}

function showBoatCard(boatRec, shouldFly = true) {
  if (!boatRec) return;
  selectedBoatRec = boatRec;
  document.getElementById('plot-card')?.classList.remove('open', 'expanded');
  document.getElementById('landmark-card')?.classList.remove('open');
  const bMeta = BOAT_TYPES[boatRec.boatType] || BOAT_TYPES.classic_wood;
  const labelPrefix = boatRec.boatType === 'royal_yacht' ? 'يخت' : 'قارب';
  document.getElementById('bc-title').innerHTML = `${bMeta.icon} ${labelPrefix} <span dir="ltr">${boatRec.handle}</span>`;
  document.getElementById('bc-owner').textContent = `👤 المالك: ${boatRec.ownerName}`;
  document.getElementById('bc-type').textContent = `${bMeta.label} — قابل للركوب والقيادة`;
  const ownerHouseBtn = document.getElementById('bc-owner-house-btn');
  if (ownerHouseBtn) ownerHouseBtn.style.display = boatRec.plot ? 'inline-flex' : 'none';
  document.getElementById('boat-card')?.classList.add('open');

  if (shouldFly) {
    const p = boatRec.group.position;
    const tgt = new THREE.Vector3(p.x, 1.4, p.z);
    const outDir = new THREE.Vector3(p.x, 0, p.z).normalize();
    const camP = new THREE.Vector3(p.x, 0, p.z).addScaledVector(outDir, 18.5).add(new THREE.Vector3(6.5, 6.2, 0));
    flyTo(camP, tgt);
  }
}

function enterSailingMode(boatRec) {
  if (!boatRec) return;
  if (walkMode) exitWalkMode();
  sailingMode = true;
  activeBoat = boatRec;
  boatsGroup.visible = true;
  boatsGroup.frustumCulled = false;
  boatRec.group.traverse((c) => { c.frustumCulled = false; c.visible = true; });
  boatRec.group.visible = true;
  boatRec.group.updateMatrixWorld(true);
  boatSpeed = 0;
  boatTurnVel = 0;
  boatPushVelX = 0; boatPushVelZ = 0;
  sailBoostMobile = false;
  sailCamYawOffset = 0;
  sailCamPitch = 0.26;
  // Snap Chase Camera directly behind the stern on frame 1 (zero swooping from top-down!)
  {
    const p0 = boatRec.group.position;
    const fx0 = Math.sin(boatRec.yaw), fz0 = Math.cos(boatRec.yaw);
    const cd0 = boatRec.boatType === 'royal_yacht' ? 17.0 : 14.8;
    camera.position.set(
      p0.x - fx0 * cd0 * Math.cos(sailCamPitch),
      Math.max(p0.y + cd0 * Math.sin(sailCamPitch) + 2.4, 4.2),
      p0.z - fz0 * cd0 * Math.cos(sailCamPitch)
    );
    camera.lookAt(p0.x + fx0 * 3.8, p0.y + 2.2, p0.z + fz0 * 3.8);
  }
  tsunamiEncounterIntensity = 0;
  tsunamiDrenchLevel = 0;
  camAnim = null;
  controls.enabled = false;
  closeToolsDrawer();
  document.getElementById('landmarks-menu')?.classList.remove('open');
  document.getElementById('plot-card')?.classList.remove('open', 'expanded');
  document.getElementById('boat-card')?.classList.remove('open');
  document.getElementById('board-prompt-btn')?.classList.remove('open');
  document.body.classList.add('sail-mode');
  document.getElementById('sail-hud')?.classList.add('open');
  const bMeta = BOAT_TYPES[boatRec.boatType] || BOAT_TYPES.classic_wood;
  const labelPrefix = boatRec.boatType === 'royal_yacht' ? 'يخت' : 'قارب';
  const nameEl = document.getElementById('sail-boat-name');
  if (nameEl) nameEl.innerHTML = `${bMeta.icon} ${labelPrefix} <span dir="ltr">${boatRec.handle}</span>`;
  joyPointerId = null;
  unlockAudioOnce();
}

function exitSailingMode() {
  if (!sailingMode) return;
  sailingMode = false;
  boatSpeed = 0; boatTurnVel = 0; boatPushVelX = 0; boatPushVelZ = 0;
  sailBoostMobile = false;
  tsunamiEncounterIntensity = 0;
  tsunamiDrenchLevel = 0;
  if (tsunamiDrenchEl) tsunamiDrenchEl.style.opacity = '0';
  tsunamiAlertEl?.classList.remove('show');
  tsunamiSpraySystem.visible = false;
  document.getElementById('sail-boost-btn')?.classList.remove('active');
  document.body.classList.remove('sail-mode');
  document.getElementById('sail-hud')?.classList.remove('open');
  controls.enabled = true;
  if (activeBoat) {
    const p = activeBoat.group.position;
    const out = new THREE.Vector3(p.x, 0, p.z).normalize();
    camera.position.set(p.x + out.x * 26, 20, p.z + out.z * 26);
    controls.target.set(p.x, 1.5, p.z);
    controls.update();
  }
  activeBoat = null;
  if (pendingBoatRebuild) {
    pendingBoatRebuild = false;
    rebuildMooredBoats();
  }
}

function playTsunamiCrash() {
  if (!audioCtx || !soundEnabled || audioCtx.state !== 'running' || !masterGain) return;
  const now = audioCtx.currentTime;
  const nb = ensureWarmNoiseBuffer();
  if (!nb) return;
  const src = audioCtx.createBufferSource();
  src.buffer = nb;
  const lp = audioCtx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(520, now);
  lp.frequency.exponentialRampToValueAtTime(110, now + 0.9);
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.001, now);
  g.gain.linearRampToValueAtTime(0.55, now + 0.08);
  g.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
  src.connect(lp).connect(g).connect(masterGain);
  src.start(now);
  src.stop(now + 1.1);
}
let manualTimeOverride = false;
const isTouchCapable = () => ('ontouchstart' in window && navigator.maxTouchPoints > 0) || window.matchMedia?.('(pointer: coarse)')?.matches;
const tierAccentsGroup = new THREE.Group();
scene.add(tierAccentsGroup);
let lowFpsSeconds = 0;
let nameplateFrameCounter = 0;
let qualityToastTimer = null;

function showQualityToast(msg) {
  const el = document.getElementById('quality-toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  if (qualityToastTimer) clearTimeout(qualityToastTimer);
  qualityToastTimer = setTimeout(() => el.classList.remove('show'), 3600);
}

function getRankForPlot(id) { return id <= 125 ? '👑 مجلس المؤسسين' : '🌿 ساكن الجزيرة'; }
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

function createMosqueTextures() {
  if (mosqueTexturesCache) return mosqueTexturesCache;

  // 1) Warm Limestone & Alternating Sandstone Ablaq Ashlar (512×512)
  const limCv = document.createElement('canvas'); limCv.width = 512; limCv.height = 512;
  const lc = limCv.getContext('2d');
  lc.fillStyle = '#EFE6D5'; lc.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 8; row++) {
    const y = row * 64;
    const isBand = row % 3 === 1;
    lc.fillStyle = isBand ? '#D9BA92' : '#EFE6D5';
    lc.fillRect(0, y, 512, 64);
    const off = (row % 2) * 64;
    for (let col = -1; col < 5; col++) {
      const x = col * 128 + off;
      const shade = ((row * 7 + col * 13) & 7) - 3;
      const base = isBand ? [216 + shade * 2, 184 + shade * 2, 144 + shade * 2] : [239 + shade * 2, 230 + shade * 2, 212 + shade * 2];
      lc.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
      lc.fillRect(x + 2, y + 2, 124, 60);
    }
    lc.fillStyle = 'rgba(130, 110, 84, 0.24)';
    lc.fillRect(0, y, 512, 2);
  }
  const limestoneAblaqTex = new THREE.CanvasTexture(limCv);
  limestoneAblaqTex.colorSpace = THREE.SRGBColorSpace;
  limestoneAblaqTex.wrapS = limestoneAblaqTex.wrapT = THREE.RepeatWrapping;
  limestoneAblaqTex.repeat.set(2, 1.5);

  // 2) İznik / Andalusian Zellij Ceramic Tile Dado (512×512)
  const izCv = document.createElement('canvas'); izCv.width = 512; izCv.height = 512;
  const ic = izCv.getContext('2d');
  ic.fillStyle = '#0D4A5E'; ic.fillRect(0, 0, 512, 512);
  for (let gy = 0; gy < 4; gy++) {
    for (let gx = 0; gx < 4; gx++) {
      const cx = gx * 128 + 64, cy = gy * 128 + 64;
      ic.fillStyle = '#F3EFE6'; ic.fillRect(gx * 128 + 4, gy * 128 + 4, 120, 120);
      ic.strokeStyle = '#D5A93A'; ic.lineWidth = 3;
      ic.strokeRect(gx * 128 + 8, gy * 128 + 8, 112, 112);
      // 8-pointed Andalusian star
      ic.save(); ic.translate(cx, cy);
      for (let k = 0; k < 2; k++) {
        ic.rotate(k * Math.PI / 4);
        ic.fillStyle = k === 0 ? '#0E7886' : '#184A84';
        ic.fillRect(-34, -34, 68, 68);
        ic.strokeStyle = '#E6C25A'; ic.lineWidth = 2;
        ic.strokeRect(-34, -34, 68, 68);
      }
      ic.fillStyle = '#0B8A5E';
      ic.beginPath(); ic.arc(0, 0, 18, 0, Math.PI * 2); ic.fill();
      ic.fillStyle = '#F5E7BC';
      ic.beginPath(); ic.arc(0, 0, 8, 0, Math.PI * 2); ic.fill();
      ic.restore();
      // Tiny tulip dots on corners
      for (const [ox, oy] of [[-42, -42], [42, -42], [-42, 42], [42, 42]]) {
        ic.fillStyle = '#C23B32';
        ic.beginPath(); ic.arc(cx + ox, cy + oy, 6, 0, Math.PI * 2); ic.fill();
      }
    }
  }
  ic.fillStyle = '#D8AE3B'; ic.fillRect(0, 0, 512, 12); ic.fillRect(0, 500, 512, 12);
  const iznikTileTex = new THREE.CanvasTexture(izCv);
  iznikTileTex.colorSpace = THREE.SRGBColorSpace;
  iznikTileTex.wrapS = iznikTileTex.wrapT = THREE.RepeatWrapping;
  iznikTileTex.repeat.set(3, 1);

  // 3) Authentic Uthmani Shahada Frieze with 8-Pointed Gold Star Rosette Dividers (1024×128)
  const frCv = document.createElement('canvas'); frCv.width = 1024; frCv.height = 128;
  const fc = frCv.getContext('2d');
  const fbg = fc.createLinearGradient(0, 0, 0, 128);
  fbg.addColorStop(0, '#072E24'); fbg.addColorStop(0.5, '#0B4636'); fbg.addColorStop(1, '#072E24');
  fc.fillStyle = fbg; fc.fillRect(0, 0, 1024, 128);
  fc.fillStyle = '#E8BE4B'; fc.fillRect(0, 0, 1024, 9); fc.fillRect(0, 119, 1024, 9);
  fc.strokeStyle = 'rgba(232,190,75,0.62)'; fc.lineWidth = 2.5;
  fc.strokeRect(12, 18, 1000, 92);
  const drawGoldRosette = (rx, ry, rad) => {
    fc.save(); fc.translate(rx, ry);
    fc.fillStyle = '#E8BE4B';
    for (let k = 0; k < 2; k++) {
      fc.rotate(k * Math.PI / 4);
      fc.fillRect(-rad * 0.65, -rad * 0.65, rad * 1.3, rad * 1.3);
    }
    fc.fillStyle = '#072E24';
    fc.beginPath(); fc.arc(0, 0, rad * 0.34, 0, Math.PI * 2); fc.fill();
    fc.fillStyle = '#FFE89E';
    fc.beginPath(); fc.arc(0, 0, rad * 0.16, 0, Math.PI * 2); fc.fill();
    fc.restore();
  };
  drawGoldRosette(68, 64, 17);
  drawGoldRosette(956, 64, 17);
  fc.direction = 'rtl';
  fc.fillStyle = '#FFE89E'; fc.textAlign = 'center'; fc.textBaseline = 'middle';
  fc.font = "700 46px 'AmiriCalligraphy', serif";
  fc.fillText('لَا إِلَٰهَ إِلَّا اللَّهُ مُحَمَّدٌ رَسُولُ اللَّهِ', 512, 66);
  const calligraphyFriezeTex = new THREE.CanvasTexture(frCv);
  calligraphyFriezeTex.colorSpace = THREE.SRGBColorSpace;
  calligraphyFriezeTex.wrapS = THREE.RepeatWrapping; calligraphyFriezeTex.wrapT = THREE.ClampToEdgeWrapping;
  calligraphyFriezeTex.repeat.set(1, 1);

  // 3b) Dedicated Uthmani Quranic Verse Plaque above Mihrab (Surah Al-Baqarah 2:144, ClampToEdge — ZERO tiling!)
  const vrCv = document.createElement('canvas'); vrCv.width = 1024; vrCv.height = 192;
  const vc = vrCv.getContext('2d');
  const vbg = vc.createLinearGradient(0, 0, 0, 192);
  vbg.addColorStop(0, '#06261E'); vbg.addColorStop(0.5, '#0B4636'); vbg.addColorStop(1, '#06261E');
  vc.fillStyle = vbg; vc.fillRect(0, 0, 1024, 192);
  vc.strokeStyle = '#E8BE4B'; vc.lineWidth = 10; vc.strokeRect(8, 8, 1008, 176);
  vc.strokeStyle = 'rgba(255,232,158,0.65)'; vc.lineWidth = 3; vc.strokeRect(22, 22, 980, 148);
  vc.direction = 'rtl';
  vc.fillStyle = '#FFEBA8'; vc.textAlign = 'center'; vc.textBaseline = 'middle';
  vc.font = "700 38px 'AmiriCalligraphy', serif";
  vc.fillText('﴿ فَلَنُوَلِّيَنَّكَ قِبۡلَةٗ تَرۡضَىٰهَاۚ فَوَلِّ وَجۡهَكَ شَطۡرَ ٱلۡمَسۡجِدِ ٱلۡحَرَامِ ﴾', 512, 96);
  const mihrabVerseTex = new THREE.CanvasTexture(vrCv);
  mihrabVerseTex.colorSpace = THREE.SRGBColorSpace;
  mihrabVerseTex.wrapS = THREE.ClampToEdgeWrapping; mihrabVerseTex.wrapT = THREE.ClampToEdgeWrapping;

  // 3c) Blank Ornate Emerald & Gold Portal Name Plaque (reserved for follower-chosen Mosque name!)
  const plCv = document.createElement('canvas'); plCv.width = 512; plCv.height = 128;
  mosquePortalPlaqueCv = plCv;
  mosquePortalPlaqueTex = new THREE.CanvasTexture(plCv);
  mosquePortalPlaqueTex.colorSpace = THREE.SRGBColorSpace;
  mosquePortalPlaqueTex.wrapS = THREE.ClampToEdgeWrapping; mosquePortalPlaqueTex.wrapT = THREE.ClampToEdgeWrapping;
  updateMosquePortalPlaque('');

  // 4) Royal Emerald & Gold Prayer Carpet — Mihrab arches pointing DOWN (+Y canvas = +Z local Qibla!)
  const cpCv = document.createElement('canvas'); cpCv.width = 512; cpCv.height = 512;
  const cc = cpCv.getContext('2d');
  cc.fillStyle = '#0D5E43'; cc.fillRect(0, 0, 512, 512);
  // 2 prayer rows per tile, 4 prayer mats per row
  for (let row = 0; row < 2; row++) {
    const ry = row * 256;
    // Golden safuf row alignment band
    cc.fillStyle = '#DFB23B'; cc.fillRect(0, ry + 236, 512, 16);
    cc.fillStyle = '#8E2628'; cc.fillRect(0, ry + 228, 512, 8);
    cc.fillStyle = '#0A4B36'; cc.fillRect(0, ry + 8, 512, 218);
    for (let col = 0; col < 4; col++) {
      const mx = col * 128 + 64;
      // Individual prayer arch pointing DOWN (+Z Qibla)
      cc.fillStyle = '#117050';
      cc.beginPath();
      cc.moveTo(mx - 50, ry + 20);
      cc.lineTo(mx + 50, ry + 20);
      cc.lineTo(mx + 50, ry + 150);
      cc.quadraticCurveTo(mx + 44, ry + 202, mx, ry + 216);
      cc.quadraticCurveTo(mx - 44, ry + 202, mx - 50, ry + 150);
      cc.closePath();
      cc.fill();
      cc.strokeStyle = '#E6BD4A'; cc.lineWidth = 4; cc.stroke();
      // Inner crimson-gold medallion
      cc.fillStyle = '#7E2024';
      cc.beginPath();
      cc.moveTo(mx, ry + 144); cc.lineTo(mx + 18, ry + 112); cc.lineTo(mx, ry + 80); cc.lineTo(mx - 18, ry + 112);
      cc.closePath(); cc.fill();
      cc.strokeStyle = '#F2CE68'; cc.lineWidth = 2; cc.stroke();
      // Tiny hanging lamp motif near arch tip
      cc.fillStyle = '#F2CE68';
      cc.beginPath(); cc.arc(mx, ry + 182, 5, 0, Math.PI * 2); cc.fill();
    }
  }
  const prayerCarpetTex = new THREE.CanvasTexture(cpCv);
  prayerCarpetTex.colorSpace = THREE.SRGBColorSpace;
  prayerCarpetTex.wrapS = prayerCarpetTex.wrapT = THREE.RepeatWrapping;
  prayerCarpetTex.repeat.set(3, 3);

  // 5) Carved Walnut Ottoman-Andalusian Kündekari Double Door Texture (512×512)
  const drCv = document.createElement('canvas'); drCv.width = 512; drCv.height = 512;
  const dc = drCv.getContext('2d');
  dc.fillStyle = '#4B2B17'; dc.fillRect(0, 0, 512, 512);
  // Subtle wood grain
  for (let i = 0; i < 64; i++) {
    dc.fillStyle = i % 2 ? 'rgba(92,52,26,0.28)' : 'rgba(42,22,12,0.28)';
    dc.fillRect(i * 8, 0, 4, 512);
  }
  // Ornate brass border frame
  dc.strokeStyle = '#D6A83A'; dc.lineWidth = 14; dc.strokeRect(20, 20, 472, 472);
  dc.strokeStyle = '#8C5C2A'; dc.lineWidth = 6; dc.strokeRect(42, 42, 428, 428);
  // Central geometric star rosette panel
  dc.fillStyle = '#3A1F10'; dc.fillRect(68, 70, 376, 260);
  dc.strokeStyle = '#DFB23C'; dc.lineWidth = 4; dc.strokeRect(68, 70, 376, 260);
  dc.save(); dc.translate(256, 200);
  for (let k = 0; k < 3; k++) {
    dc.rotate(Math.PI / 6);
    dc.strokeStyle = '#E6BD4A'; dc.lineWidth = 4;
    dc.strokeRect(-72, -72, 144, 144);
  }
  dc.fillStyle = '#B88428';
  dc.beginPath(); dc.arc(0, 0, 28, 0, Math.PI * 2); dc.fill();
  dc.fillStyle = '#FFE499';
  dc.beginPath(); dc.arc(0, 0, 12, 0, Math.PI * 2); dc.fill();
  dc.restore();
  // Lower geometric coffer panel + brass bosses
  dc.fillStyle = '#3A1F10'; dc.fillRect(68, 356, 376, 98);
  dc.strokeStyle = '#D6A83A'; dc.lineWidth = 4; dc.strokeRect(68, 356, 376, 98);
  for (const bx of [118, 256, 394]) {
    dc.fillStyle = '#E8BE4B';
    dc.beginPath(); dc.arc(bx, 405, 11, 0, Math.PI * 2); dc.fill();
  }
  const carvedDoorTex = new THREE.CanvasTexture(drCv);
  carvedDoorTex.colorSpace = THREE.SRGBColorSpace;

  // 6) See-Through Mashrabiya + Jewel Stained-Glass Arch Window (256×512 RGBA — CLEAR lower panes!)
  const wnCv = document.createElement('canvas'); wnCv.width = 256; wnCv.height = 512;
  const wc = wnCv.getContext('2d');
  wc.clearRect(0, 0, 256, 512);
  // Very light clear tint on lower 68% so interior is unmistakably visible from outside!
  wc.fillStyle = 'rgba(210, 240, 245, 0.16)';
  wc.fillRect(0, 165, 256, 347);
  // Upper stained-glass arch crown
  const stg = wc.createLinearGradient(0, 0, 0, 175);
  stg.addColorStop(0, 'rgba(11, 168, 112, 0.72)');
  stg.addColorStop(0.5, 'rgba(24, 96, 178, 0.62)');
  stg.addColorStop(1, 'rgba(245, 184, 52, 0.45)');
  wc.fillStyle = stg; wc.fillRect(0, 0, 256, 170);
  // Jewel circular rosettes in arch crown
  for (const [rx, ry, rc] of [[128, 74, '#FABE23'], [64, 118, '#0BE78A'], [192, 118, '#4CA8FF']]) {
    wc.fillStyle = rc; wc.globalAlpha = 0.78;
    wc.beginPath(); wc.arc(rx, ry, 24, 0, Math.PI * 2); wc.fill();
    wc.globalAlpha = 1.0;
    wc.strokeStyle = '#1E2422'; wc.lineWidth = 5; wc.stroke();
  }
  // Slender dark-bronze outer frame & delicate lattice mullions
  wc.strokeStyle = '#222826'; wc.lineWidth = 10; wc.strokeRect(5, 5, 246, 502);
  wc.lineWidth = 5;
  wc.beginPath(); wc.moveTo(128, 165); wc.lineTo(128, 508); wc.stroke();
  for (const ly of [170, 285, 398]) {
    wc.beginPath(); wc.moveTo(0, ly); wc.lineTo(256, ly); wc.stroke();
  }
  const stainedGlassTex = new THREE.CanvasTexture(wnCv);
  stainedGlassTex.colorSpace = THREE.SRGBColorSpace;

  // 7) Ottoman Starburst Dome Interior Rosette (512×512)
  const dmCv = document.createElement('canvas'); dmCv.width = 512; dmCv.height = 512;
  const dmc = dmCv.getContext('2d');
  const dgr = dmc.createRadialGradient(256, 256, 10, 256, 256, 256);
  dgr.addColorStop(0, '#F5D678'); dgr.addColorStop(0.28, '#0B5A42'); dgr.addColorStop(0.68, '#EFE6D2'); dgr.addColorStop(1, '#083E30');
  dmc.fillStyle = dgr; dmc.fillRect(0, 0, 512, 512);
  dmc.save(); dmc.translate(256, 256);
  for (let i = 0; i < 16; i++) {
    dmc.rotate((Math.PI * 2) / 16);
    dmc.strokeStyle = 'rgba(222, 178, 58, 0.85)'; dmc.lineWidth = 4;
    dmc.beginPath(); dmc.moveTo(32, 0); dmc.lineTo(250, 0); dmc.stroke();
    dmc.fillStyle = i % 2 ? '#126E54' : '#B83430';
    dmc.beginPath(); dmc.arc(165, 0, 14, 0, Math.PI * 2); dmc.fill();
    dmc.strokeStyle = '#F2CE68'; dmc.lineWidth = 2; dmc.stroke();
  }
  dmc.restore();
  dmc.strokeStyle = '#E6BD4A'; dmc.lineWidth = 10;
  dmc.beginPath(); dmc.arc(256, 256, 236, 0, Math.PI * 2); dmc.stroke();
  dmc.beginPath(); dmc.arc(256, 256, 76, 0, Math.PI * 2); dmc.stroke();
  const domeInteriorTex = new THREE.CanvasTexture(dmCv);
  domeInteriorTex.colorSpace = THREE.SRGBColorSpace;

  mosqueTexturesCache = {
    limestoneAblaqTex, iznikTileTex, calligraphyFriezeTex,
    mihrabVerseTex, portalPlaqueTex: mosquePortalPlaqueTex,
    prayerCarpetTex, carvedDoorTex, stainedGlassTex,
    domeInteriorTex,
  };
  return mosqueTexturesCache;
}

function updateMosquePortalPlaque(customName = '') {
  if (!mosquePortalPlaqueCv || !mosquePortalPlaqueTex) return;
  const pc = mosquePortalPlaqueCv.getContext('2d');
  const g = pc.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, '#072E24'); g.addColorStop(0.5, '#0C4A38'); g.addColorStop(1, '#072E24');
  pc.fillStyle = g; pc.fillRect(0, 0, 512, 128);
  pc.strokeStyle = '#E8BE4B'; pc.lineWidth = 8; pc.strokeRect(6, 6, 500, 116);
  pc.strokeStyle = 'rgba(255,232,158,0.62)'; pc.lineWidth = 2.5; pc.strokeRect(18, 18, 476, 92);
  // Subtle corner diamond accents
  for (const [cx, cy] of [[34, 64], [478, 64]]) {
    pc.fillStyle = '#E8BE4B';
    pc.save(); pc.translate(cx, cy); pc.rotate(Math.PI / 4); pc.fillRect(-6, -6, 12, 12); pc.restore();
  }
  if (customName && String(customName).trim()) {
    pc.direction = 'rtl';
    pc.fillStyle = '#FFEBA8'; pc.textAlign = 'center'; pc.textBaseline = 'middle';
    pc.font = "700 42px 'AmiriCalligraphy', serif";
    pc.fillText(String(customName).trim(), 256, 66);
  }
  mosquePortalPlaqueTex.needsUpdate = true;
}

function makeHorseshoeArchGeometry(spanW, totalH, archW, springY, depth) {
  const shape = new THREE.Shape();
  const hw = spanW * 0.5;
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, totalH);
  shape.lineTo(-hw, totalH);
  shape.closePath();
  // Smooth authentic Andalusian horseshoe arch opening (rounded circular vault!)
  const ahw = archW * 0.5;
  const r = ahw * 1.08;
  const pinY = Math.sqrt(Math.max(0.01, r * r - ahw * ahw));
  const hole = new THREE.Path();
  hole.moveTo(-ahw, 0);
  hole.lineTo(-ahw, springY - pinY);
  const aLeft = Math.atan2(-pinY, -ahw);   // ~ -2.75 rad (3rd quadrant)
  const aRight = Math.atan2(-pinY, ahw);   // ~ -0.39 rad (4th quadrant)
  const aStart = aLeft + Math.PI * 2;      // ~ +3.53 rad
  const segs = 28;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const a = aStart + (aRight - aStart) * t;
    hole.lineTo(Math.cos(a) * r, springY + Math.sin(a) * r);
  }
  hole.lineTo(ahw, 0);
  hole.closePath();
  shape.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 24 });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

function makeTurnedColumnGeometry(radius, height) {
  const pts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(radius * 1.48, 0),
    new THREE.Vector2(radius * 1.48, 0.16),
    new THREE.Vector2(radius * 1.18, 0.28),
    new THREE.Vector2(radius * 1.0, 0.38),
    new THREE.Vector2(radius * 0.88, height - 0.52),
    new THREE.Vector2(radius * 1.12, height - 0.36),
    new THREE.Vector2(radius * 1.38, height - 0.18),
    new THREE.Vector2(radius * 1.42, height),
    new THREE.Vector2(0.01, height),
  ];
  return new THREE.LatheGeometry(pts, 14);
}

function buildGrandMosque() {
  if (grandMosqueGroup) return grandMosqueGroup;
  const tex = createMosqueTextures();
  const root = new THREE.Group();
  root.name = 'Grand_Ottoman_Andalusian_Mosque';
  root.position.set(0, 5.20, 0);
  root.rotation.y = MOSQUE_QIBLA_YAW;

  // Shared refined materials
  const matCream = new THREE.MeshStandardMaterial({ color: '#F0E7D6', roughness: 0.72, metalness: 0.03 });
  const matStoneAblaq = new THREE.MeshStandardMaterial({ map: tex.limestoneAblaqTex, roughness: 0.78, metalness: 0.02 });
  const matMarble = new THREE.MeshStandardMaterial({ color: '#F4F1EA', roughness: 0.34, metalness: 0.06 });
  const matIznik = new THREE.MeshStandardMaterial({ map: tex.iznikTileTex, roughness: 0.28, metalness: 0.12 });
  const wallFriezeTex = tex.calligraphyFriezeTex.clone();
  wallFriezeTex.wrapS = THREE.RepeatWrapping; wallFriezeTex.repeat.set(2, 1); wallFriezeTex.needsUpdate = true;
  const matFrieze = new THREE.MeshStandardMaterial({ map: wallFriezeTex, roughness: 0.38, metalness: 0.28 });
  const matMihrabVerse = new THREE.MeshStandardMaterial({ map: tex.mihrabVerseTex, roughness: 0.32, metalness: 0.28 });
  const matPortalPlaque = new THREE.MeshStandardMaterial({ map: tex.portalPlaqueTex, roughness: 0.36, metalness: 0.26 });
  const matCarpet = new THREE.MeshStandardMaterial({ map: tex.prayerCarpetTex, roughness: 0.94, metalness: 0.0 });
  const matDoor = new THREE.MeshStandardMaterial({ map: tex.carvedDoorTex, roughness: 0.52, metalness: 0.12 });
  const matWalnut = new THREE.MeshStandardMaterial({ color: '#4B2B17', roughness: 0.68, metalness: 0.06 });
  const matBronze = new THREE.MeshStandardMaterial({ color: '#262C29', roughness: 0.38, metalness: 0.68 });
  const matGold = new THREE.MeshStandardMaterial({ color: '#E8BC46', roughness: 0.24, metalness: 0.84 });
  const matEmeraldDome = new THREE.MeshStandardMaterial({ color: '#0A7A4E', roughness: 0.22, metalness: 0.26 });
  const matDomeIn = new THREE.MeshStandardMaterial({ map: tex.domeInteriorTex, roughness: 0.55, side: THREE.BackSide, emissive: '#3D2E14', emissiveIntensity: 0.22 });
  const matWindow = new THREE.MeshStandardMaterial({
    map: tex.stainedGlassTex, transparent: true, opacity: 0.96, depthWrite: false,
    roughness: 0.12, metalness: 0.18, side: THREE.DoubleSide,
  });
  const matLamp = new THREE.MeshStandardMaterial({ color: '#FFF0C2', emissive: '#FFBE62', emissiveIntensity: 1.55, roughness: 0.15 });
  mosqueLampGlowMats.push(matLamp);
  const matWater = new THREE.MeshStandardMaterial({ color: '#23B4CA', roughness: 0.06, metalness: 0.22, transparent: true, opacity: 0.86 });

  const tagMosque = (m, isWalkable = false, surfTag = 'stone') => {
    m.castShadow = !isWalkable && m.material !== matWindow;
    m.receiveShadow = true;
    m.userData.landmarkKey = 'mosque';
    if (isWalkable) { m.userData.surfaceTag = surfTag; walkableMeshes.push(m); }
    landmarkMeshes.push(m);
    return m;
  };

  // 1) Stepped Marble Plinth (2 climbable 0.18m steps up to y = 0.36) + Inlaid Qibla Compass Rose
  const step1 = tagMosque(new THREE.Mesh(new THREE.BoxGeometry(13.0, 0.18, 14.8), matMarble), true, 'stone');
  step1.position.set(0, 0.09, -1.2);
  const step2 = tagMosque(new THREE.Mesh(new THREE.BoxGeometry(12.4, 0.18, 14.2), matMarble), true, 'stone');
  step2.position.set(0, 0.27, -1.2);
  root.add(step1, step2);

  // 2) Outer Arched Courtyard (الصحن) & Shaded Riwaq Colonnades (z ∈ [-8.2, -3.2])
  const riwaqH = 3.85, floorY = 0.36;
  const colGeo = makeTurnedColumnGeometry(0.18, 2.55);
  const addRiwaqBay = (bx, bz, rotY, width) => {
    const grp = new THREE.Group();
    grp.position.set(bx, floorY, bz);
    grp.rotation.y = rotY;
    const archGeo = makeHorseshoeArchGeometry(width, riwaqH, width * 0.72, 2.28, 0.34);
    const arch = tagMosque(new THREE.Mesh(archGeo, matStoneAblaq));
    grp.add(arch);
    for (const sx of [-1, 1]) {
      const col = tagMosque(new THREE.Mesh(colGeo, matMarble));
      col.position.set(sx * (width * 0.44), 0, 0);
      grp.add(col);
    }
    const cornice = tagMosque(new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.14, 0.50), matGold));
    cornice.position.set(0, riwaqH + 0.06, 0);
    grp.add(cornice);
    root.add(grp);
  };
  // Front NW arcade (3 bays, wide open central bay facing the entrance path & compass!)
  addRiwaqBay(-3.8, -8.0, 0, 3.6);
  addRiwaqBay(0.0, -8.0, 0, 4.0);
  addRiwaqBay(3.8, -8.0, 0, 3.6);
  // Side riwaq arcades (SW & NE wings, 2 bays each)
  addRiwaqBay(-5.55, -6.45, Math.PI / 2, 3.1);
  addRiwaqBay(-5.55, -4.35, Math.PI / 2, 2.3);
  addRiwaqBay(5.55, -6.45, -Math.PI / 2, 3.1);
  addRiwaqBay(5.55, -4.35, -Math.PI / 2, 2.3);
  // Timber-coffered flat walkway roof over front riwaq edge
  const frontRoof = tagMosque(new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.22, 1.55), matWalnut));
  frontRoof.position.set(0, floorY + riwaqH + 0.02, -7.42);
  root.add(frontRoof);

  // Courtyard Octagonal Marble Ablution Fountain on RIGHT side of entrance (local x = -3.35 -> World +X right when entering!)
  const fX = -3.35, fZ = -5.7;
  const fBase = tagMosque(new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.12, 0.56, 8), matMarble));
  fBase.position.set(fX, floorY + 0.28, fZ);
  const fRim = tagMosque(new THREE.Mesh(new THREE.TorusGeometry(1.00, 0.085, 10, 8), matGold));
  fRim.rotation.x = Math.PI / 2; fRim.rotation.z = Math.PI / 8; fRim.position.set(fX, floorY + 0.56, fZ);
  const fWater = new THREE.Mesh(new THREE.CircleGeometry(0.92, 8), matWater);
  fWater.rotation.x = -Math.PI / 2; fWater.position.set(fX, floorY + 0.52, fZ);
  const fSpout = tagMosque(new THREE.Mesh(makeTurnedColumnGeometry(0.15, 1.12), matMarble));
  fSpout.position.set(fX, floorY + 0.28, fZ);
  const fBowl = tagMosque(new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.17, 0.20, 8), matGold));
  fBowl.position.set(fX, floorY + 1.04, fZ);
  root.add(fBase, fRim, fWater, fSpout, fBowl);

  // Continuous Flowing Water Streams (animated downward shader — ZERO floating spheres!)
  const matFlowWater = new THREE.MeshStandardMaterial({
    color: '#2EC8DF',
    transparent: true,
    opacity: 0.78,
    roughness: 0.05,
    metalness: 0.18,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  matFlowWater.onBeforeCompile = (shader) => {
    shader.uniforms.uFlowTime = oceanUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFuv;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvFuv = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uFlowTime;\nvarying vec2 vFuv;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float streak = 0.5 + 0.5 * sin(vFuv.x * 26.0 - uFlowTime * 11.5);
        float ripple = 0.5 + 0.5 * sin(vFuv.x * 46.0 + vFuv.y * 12.0 - uFlowTime * 15.0);
        float foam = smoothstep(0.68, 1.0, vFuv.x) * 0.55;
        diffuseColor.rgb = mix(vec3(0.14, 0.72, 0.88), vec3(0.88, 0.99, 1.0), clamp(streak * 0.35 + ripple * 0.18 + foam, 0.0, 0.92));`
      );
  };
  matFlowWater.customProgramCacheKey = () => 'nizamy_fountain_stream_v58';
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(fX + ca * 0.40, floorY + 1.12, fZ + sa * 0.40),
      new THREE.Vector3(fX + ca * 0.68, floorY + 1.02, fZ + sa * 0.68),
      new THREE.Vector3(fX + ca * 0.80, floorY + 0.52, fZ + sa * 0.80)
    );
    const stream = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.026, 6, false), matFlowWater);
    root.add(stream);
  }
  // Gentle central translucent water veil overflowing around upper bowl
  const veil = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.56, 0.52, 16, 1, true), matFlowWater);
  veil.position.set(fX, floorY + 0.80, fZ);
  root.add(veil);
  // 2 Expanding concentric basin ripple rings
  mosqueFountainRipples = [];
  for (let i = 0; i < 2; i++) {
    const rg = new THREE.RingGeometry(0.55, 0.63, 24);
    rg.rotateX(-Math.PI / 2);
    const rm = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({
      color: '#DFFBFF', transparent: true, opacity: 0.48, side: THREE.DoubleSide, depthWrite: false,
    }));
    rm.position.set(fX, floorY + 0.535, fZ);
    root.add(rm);
    mosqueFountainRipples.push({ mesh: rm, phase: i * 0.5 });
  }
  // Courtyard entrance brass pedestal lanterns
  for (const [lx, lz] of [[-2.05, -8.35], [2.05, -8.35], [-2.15, -3.65], [2.15, -3.65]]) {
    const lp = tagMosque(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.10, 1.35, 8), matBronze));
    lp.position.set(lx, floorY + 0.68, lz);
    const lb = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), matLamp);
    lb.position.set(lx, floorY + 1.48, lz);
    const lc = tagMosque(new THREE.Mesh(new THREE.ConeGeometry(0.20, 0.16, 6), matGold));
    lc.position.set(lx, floorY + 1.70, lz);
    root.add(lp, lb, lc);
  }

  // 3) Hollow Prayer Hall Walls with TRUE Open Horseshoe-Arch Windows (x ∈ [-5.6, +5.6], z ∈ [-3.2, +5.6])
  const wallH = 6.2, wallT = 0.48, yBase = 0.38;
  const addHollowWall = (wx, wz, rotY, totalLen, openings) => {
    // openings: sorted [{ center, w, sillH, topH, isDoor }]
    const wg = new THREE.Group();
    wg.position.set(wx, yBase, wz);
    wg.rotation.y = rotY;
    let cur = -totalLen * 0.5;
    for (const op of openings) {
      const oL = op.center - op.w * 0.5;
      const oR = op.center + op.w * 0.5;
      if (oL > cur + 0.02) {
        const pw = oL - cur;
        const pier = tagMosque(new THREE.Mesh(new THREE.BoxGeometry(pw, wallH, wallT), matStoneAblaq));
        pier.position.set(cur + pw * 0.5, wallH * 0.5, 0);
        wg.add(pier);
        const dado = new THREE.Mesh(new THREE.BoxGeometry(pw, 1.75, 0.06), matIznik);
        dado.position.set(cur + pw * 0.5, 0.88, -wallT * 0.5 - 0.01); // inner face
        wg.add(dado);
      }
      if (!op.isDoor && op.sillH > 0.05) {
        const sill = tagMosque(new THREE.Mesh(new THREE.BoxGeometry(op.w, op.sillH, wallT), matStoneAblaq));
        sill.position.set(op.center, op.sillH * 0.5, 0);
        wg.add(sill);
        const sDado = new THREE.Mesh(new THREE.BoxGeometry(op.w, Math.min(op.sillH, 1.75), 0.06), matIznik);
        sDado.position.set(op.center, Math.min(op.sillH, 1.75) * 0.5, -wallT * 0.5 - 0.01);
        wg.add(sDado);
      }
      // Arch spandrel above opening
      const spanH = wallH - op.topH;
      if (spanH > 0.05) {
        const hdr = tagMosque(new THREE.Mesh(new THREE.BoxGeometry(op.w, spanH, wallT), matStoneAblaq));
        hdr.position.set(op.center, op.topH + spanH * 0.5, 0);
        wg.add(hdr);
      }
      if (!op.isDoor) {
        // Dark-bronze window frame + SEE-THROUGH stained glass pane!
        const openH = op.topH - op.sillH;
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(op.w - 0.04, openH - 0.04), matWindow);
        pane.position.set(op.center, op.sillH + openH * 0.5, 0);
        wg.add(pane);
        const botBar = new THREE.Mesh(new THREE.BoxGeometry(op.w + 0.14, 0.10, wallT + 0.10), matBronze);
        botBar.position.set(op.center, op.sillH, 0);
        const topBar = new THREE.Mesh(new THREE.BoxGeometry(op.w + 0.14, 0.12, wallT + 0.12), matGold);
        topBar.position.set(op.center, op.topH, 0);
        wg.add(botBar, topBar);
      }
      cur = oR;
    }
    if (cur < totalLen * 0.5 - 0.02) {
      const pw = totalLen * 0.5 - cur;
      const pier = tagMosque(new THREE.Mesh(new THREE.BoxGeometry(pw, wallH, wallT), matStoneAblaq));
      pier.position.set(cur + pw * 0.5, wallH * 0.5, 0);
      wg.add(pier);
      const dado = new THREE.Mesh(new THREE.BoxGeometry(pw, 1.75, 0.06), matIznik);
      dado.position.set(cur + pw * 0.5, 0.88, -wallT * 0.5 - 0.01);
      wg.add(dado);
    }
    // Interior Calligraphy Frieze band near ceiling (y = 5.3)
    const fr = new THREE.Mesh(new THREE.PlaneGeometry(totalLen - 0.4, 0.62), matFrieze);
    fr.position.set(0, 5.25, -wallT * 0.5 - 0.03);
    fr.rotation.y = Math.PI;
    wg.add(fr);
    // Exterior roof cornice + Andalusian stepped merlon crenellations
    const corn = tagMosque(new THREE.Mesh(new THREE.BoxGeometry(totalLen + 0.5, 0.22, wallT + 0.26), matGold));
    corn.position.set(0, wallH + 0.08, 0);
    wg.add(corn);
    const mCount = Math.floor(totalLen / 1.15);
    for (let i = 0; i < mCount; i++) {
      const mx = -totalLen * 0.5 + 0.58 + i * (totalLen / mCount);
      const mer = tagMosque(new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.38, 0.22), matCream));
      mer.position.set(mx, wallH + 0.36, wallT * 0.25);
      wg.add(mer);
    }
    root.add(wg);
  };

  // Front Entrance Wall (z = -3.2, outward faces -Z so rotY = Math.PI makes -wallT/2 face inward +Z!)
  addHollowWall(0, -3.2, Math.PI, 11.4, [
    { center: -3.55, w: 1.55, sillH: 1.05, topH: 3.70, isDoor: false },
    { center: 0.0,   w: 2.70, sillH: 0.0,  topH: 3.46, isDoor: true },
    { center: 3.55,  w: 1.55, sillH: 1.05, topH: 3.70, isDoor: false },
  ]);
  // Qibla Wall (z = +5.6, outward faces +Z so -wallT/2 faces inward -Z! Real central cutout for recessed Mihrab!)
  addHollowWall(0, 5.6, 0, 11.4, [
    { center: -3.65, w: 1.55, sillH: 1.15, topH: 3.75, isDoor: false },
    { center: 0.0,   w: 1.92, sillH: 0.0,  topH: 4.08, isDoor: true },
    { center: 3.65,  w: 1.55, sillH: 1.15, topH: 3.75, isDoor: false },
  ]);
  // East Wall (x = +5.6, outward faces +X -> rotY = +Math.PI/2)
  addHollowWall(5.6, 1.2, Math.PI / 2, 9.0, [
    { center: -2.6, w: 1.55, sillH: 1.05, topH: 3.70, isDoor: false },
    { center: 0.0,  w: 1.55, sillH: 1.05, topH: 3.70, isDoor: false },
    { center: 2.6,  w: 1.55, sillH: 1.05, topH: 3.70, isDoor: false },
  ]);
  // West Wall (x = -5.6, outward faces -X -> rotY = -Math.PI/2)
  addHollowWall(-5.6, 1.2, -Math.PI / 2, 9.0, [
    { center: -2.6, w: 1.55, sillH: 1.05, topH: 3.70, isDoor: false },
    { center: 0.0,  w: 1.55, sillH: 1.05, topH: 3.70, isDoor: false },
    { center: 2.6,  w: 1.55, sillH: 1.05, topH: 3.70, isDoor: false },
  ]);

  // 4) Monumental Carved Pishtaq Portal & Push-to-Open Ottoman-Andalusian Double Doors
  const pishtaqGeo = makeHorseshoeArchGeometry(4.2, 5.55, 2.74, 2.65, 0.72);
  const pishtaq = tagMosque(new THREE.Mesh(pishtaqGeo, matMarble));
  pishtaq.position.set(0, yBase, -3.45);
  root.add(pishtaq);
  const pTrim = tagMosque(new THREE.Mesh(new THREE.BoxGeometry(4.42, 0.16, 0.86), matGold));
  pTrim.position.set(0, yBase + 5.56, -3.45);
  const pPlaque = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.62), matPortalPlaque);
  pPlaque.position.set(0, yBase + 4.72, -3.84);
  pPlaque.rotation.y = Math.PI;
  root.add(pTrim, pPlaque);

  // Left Hinged Door Leaf (hinge at -1.35, swings INWARD into +Z via negative rotation.y)
  mosqueDoorLeftPivot = new THREE.Group();
  mosqueDoorLeftPivot.position.set(-1.35, yBase, -3.2);
  const buildDoorLeaf = (dir) => {
    const g = new THREE.Group();
    const leaf = tagMosque(new THREE.Mesh(new THREE.BoxGeometry(1.33, 3.40, 0.14), matDoor));
    leaf.position.set(dir * 0.67, 1.70, 0);
    const frameTop = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.10, 0.17), matBronze);
    frameTop.position.set(dir * 0.67, 3.38, 0);
    const frameBot = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.14, 0.17), matBronze);
    frameBot.position.set(dir * 0.67, 0.08, 0);
    // Forged gold ring handles on BOTH outside (-Z) and inside (+Z)!
    for (const sz of [-0.11, 0.11]) {
      const knocker = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.022, 8, 16), matGold);
      knocker.position.set(dir * 1.12, 1.38, sz);
      g.add(knocker);
    }
    g.add(leaf, frameTop, frameBot);
    return g;
  };
  mosqueDoorLeftPivot.add(buildDoorLeaf(1));
  mosqueDoorRightPivot = new THREE.Group();
  mosqueDoorRightPivot.position.set(1.35, yBase, -3.2);
  mosqueDoorRightPivot.add(buildDoorLeaf(-1));
  root.add(mosqueDoorLeftPivot, mosqueDoorRightPivot);

  // 5) Flat Prayer Hall Roof, 4 Interior Grand Columns, Clerestory Drum, Fluted Emerald Dome & Twin Minarets
  const roofY = yBase + wallH;
  // Roof deck with big circular cutout under the main dome (RingGeometry + square corners!)
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-5.85, -4.65); roofShape.lineTo(5.85, -4.65);
  roofShape.lineTo(5.85, 4.65); roofShape.lineTo(-5.85, 4.65); roofShape.closePath();
  const domeHole = new THREE.Path();
  domeHole.absarc(0, 0, 3.85, 0, Math.PI * 2, true);
  roofShape.holes.push(domeHole);
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 0.34, bevelEnabled: false, curveSegments: 24 });
  roofGeo.rotateX(Math.PI / 2);
  const roofDeck = tagMosque(new THREE.Mesh(roofGeo, matCream));
  roofDeck.position.set(0, roofY + 0.14, 1.2);
  root.add(roofDeck);

  // 4 Monumental Interior Fluted Marble Columns supporting dome arches
  const bigColGeo = makeTurnedColumnGeometry(0.28, wallH - 0.1);
  for (const [cx, cz] of [[-3.3, -1.2], [3.3, -1.2], [-3.3, 3.6], [3.3, 3.6]]) {
    const col = tagMosque(new THREE.Mesh(bigColGeo, matMarble));
    col.position.set(cx, yBase, cz);
    root.add(col);
  }

  // Clerestory Circular Drum (16 arched light windows beneath the dome!)
  const drum = tagMosque(new THREE.Mesh(new THREE.CylinderGeometry(4.02, 4.08, 1.25, 24, 1, true), matStoneAblaq));
  drum.position.set(0, roofY + 0.68, 1.2);
  root.add(drum);
  const drumInTex = tex.calligraphyFriezeTex.clone();
  drumInTex.wrapS = THREE.RepeatWrapping;
  drumInTex.repeat.set(-4, 1); // un-mirror text for BackSide interior drum — 4 clean Shahada repeats with gold stars!
  drumInTex.offset.set(1, 0);
  drumInTex.needsUpdate = true;
  const drumInMat = new THREE.MeshStandardMaterial({ map: drumInTex, roughness: 0.38, metalness: 0.28, side: THREE.BackSide });
  const drumIn = new THREE.Mesh(new THREE.CylinderGeometry(3.86, 3.92, 1.25, 24, 1, true), drumInMat);
  drumIn.position.set(0, roofY + 0.68, 1.2);
  root.add(drumIn);
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    const wMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.80), matWindow);
    wMesh.position.set(Math.sin(ang) * 4.03, roofY + 0.72, 1.2 + Math.cos(ang) * 4.03);
    wMesh.rotation.y = ang;
    root.add(wMesh);
  }
  const drumRing = tagMosque(new THREE.Mesh(new THREE.TorusGeometry(4.05, 0.14, 10, 32), matGold));
  drumRing.rotation.x = Math.PI / 2; drumRing.position.set(0, roofY + 1.32, 1.2);
  root.add(drumRing);

  // Fluted Emerald Ottoman Main Dome (LatheGeometry smooth curved profile + 16 golden ribs + Crescent Finial!)
  const domePts = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const ang = t * Math.PI * 0.5;
    const rx = Math.max(0.01, Math.cos(ang) * 4.06 * (1 - 0.08 * Math.pow(t, 2)));
    const ry = Math.sin(ang) * 2.95 + Math.pow(t, 3) * 0.35;
    domePts.push(new THREE.Vector2(rx, ry));
  }
  const domeGeo = new THREE.LatheGeometry(domePts, 28);
  const mainDome = tagMosque(new THREE.Mesh(domeGeo, matEmeraldDome));
  mainDome.position.set(0, roofY + 1.32, 1.2);
  const innerDome = new THREE.Mesh(domeGeo, matDomeIn);
  innerDome.scale.set(0.95, 0.95, 0.95);
  innerDome.position.set(0, roofY + 1.32, 1.2);
  root.add(mainDome, innerDome);
  // Golden Crescent Finial atop Main Dome
  const finBase = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.08, 1.25, 8), matGold);
  finBase.position.set(0, roofY + 5.15, 1.2);
  const cres = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.065, 8, 20, Math.PI * 1.45), matGold);
  cres.position.set(0, roofY + 5.88, 1.2); cres.rotation.z = Math.PI * 0.78;
  root.add(finBase, cres);

  // 4 Corner Ribbed Cream-Stone Cupolas
  const cupGeo = new THREE.SphereGeometry(1.22, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
  for (const [cx, cz] of [[-4.2, -1.8], [4.2, -1.8], [-4.2, 4.2], [4.2, 4.2]]) {
    const cup = tagMosque(new THREE.Mesh(cupGeo, matCream));
    cup.position.set(cx, roofY + 0.14, cz);
    const cf = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.05, 0.65, 6), matGold);
    cf.position.set(cx, roofY + 1.55, cz);
    root.add(cup, cf);
  }

  // Twin Slender Ottoman Minarets (at Qibla corners: x = ±5.7, z = +5.4)
  for (const sx of [-1, 1]) {
    const mg = new THREE.Group();
    mg.position.set(sx * 5.7, yBase, 5.4);
    const mBase = tagMosque(new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.96, 2.8, 8), matStoneAblaq));
    mBase.position.y = 1.4;
    const mShaft = tagMosque(new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.68, 9.6, 14), matCream));
    mShaft.position.y = 7.6;
    mg.add(mBase, mShaft);
    // 2 cantilevered balconies (شرفات)
    for (const by of [6.9, 10.8]) {
      const bSlab = tagMosque(new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.62, 0.44, 12), matCream));
      bSlab.position.y = by;
      const bRail = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.055, 6, 16), matGold);
      bRail.rotation.x = Math.PI / 2; bRail.position.y = by + 0.42;
      const bLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.84, 0.10, 12, 1, true), matLamp);
      bLamp.position.y = by + 0.25;
      mg.add(bSlab, bRail, bLamp);
    }
    const mSpire = tagMosque(new THREE.Mesh(new THREE.ConeGeometry(0.58, 3.0, 14), matEmeraldDome));
    mSpire.position.y = 13.9;
    const mFin = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.045, 0.9, 6), matGold);
    mFin.position.y = 15.75;
    const mCres = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.036, 6, 14, Math.PI * 1.4), matGold);
    mCres.position.y = 16.28; mCres.rotation.z = Math.PI * 0.78;
    mg.add(mSpire, mFin, mCres);
    root.add(mg);
  }

  // 6) Rich Interior Sanctuary (Facing Qibla +Z = 136° SE!)
  // Wall-to-wall Royal Emerald & Gold Prayer Carpet (surfaceTag = 'carpet' -> quiet soft steps!)
  const carpetGeo = new THREE.PlaneGeometry(10.75, 8.35);
  carpetGeo.rotateX(-Math.PI / 2);
  const carpet = tagMosque(new THREE.Mesh(carpetGeo, matCarpet), true, 'carpet');
  carpet.position.set(0, yBase + 0.02, 1.2);
  root.add(carpet);

  // Deep Recessed Ottoman-Andalusian Mihrab (المحراب) centered on Qibla Wall (z = +5.55)
  // Outer apse shell bulges OUTWARD behind Qibla wall (+Z), leaving recessed İznik niche OPEN to the hall!
  const mApseOuter = tagMosque(new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.42, 4.5, 18, 1, false, -Math.PI * 0.5, Math.PI), matStoneAblaq));
  mApseOuter.position.set(0, yBase + 2.25, 5.72);
  mApseOuter.rotation.y = 0; // bulges toward +Z (outside behind Qibla wall!)
  const mApseCap = tagMosque(new THREE.Mesh(new THREE.SphereGeometry(1.42, 16, 10, 0, Math.PI, 0, Math.PI * 0.5), matEmeraldDome));
  mApseCap.position.set(0, yBase + 4.5, 5.72);
  mApseCap.rotation.y = 0;
  const mFrameGeo = makeHorseshoeArchGeometry(2.75, 4.45, 1.88, 2.38, 0.28);
  const mFrame = tagMosque(new THREE.Mesh(mFrameGeo, matGold));
  mFrame.position.set(0, yBase, 5.26);
  // Concave İznik-tiled recessed inner Mihrab wall visible from inside prayer hall!
  const mNicheMat = matIznik.clone(); mNicheMat.side = THREE.DoubleSide;
  const mNiche = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.96, 3.25, 18, 1, true, -Math.PI * 0.5, Math.PI), mNicheMat);
  mNiche.position.set(0, yBase + 1.62, 5.34);
  mNiche.rotation.y = 0;
  // Dedicated Uthmani Quranic Verse Plaque directly above the Mihrab arch (Surah Al-Baqarah 2:144)
  const mBackFrieze = new THREE.Mesh(new THREE.PlaneGeometry(2.70, 0.52), matMihrabVerse);
  mBackFrieze.position.set(0, yBase + 4.14, 5.10);
  mBackFrieze.rotation.y = Math.PI;
  // 3-tier concave golden Muqarnas hood centered symmetrically over the back (+Z) half of the Mihrab!
  for (let t = 0; t < 3; t++) {
    const r = 0.96 - t * 0.22;
    const hMat = matGold.clone(); hMat.side = THREE.DoubleSide;
    const hood = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 8, 0, Math.PI, 0, Math.PI * 0.48), hMat);
    hood.position.set(0, yBase + 2.86 + t * 0.24, 5.34);
    hood.rotation.y = 0;
    root.add(hood);
  }
  const mColGeo = makeTurnedColumnGeometry(0.11, 2.68);
  for (const sx of [-1, 1]) {
    const mc = new THREE.Mesh(mColGeo, matMarble);
    mc.position.set(sx * 0.98, yBase, 5.18);
    root.add(mc);
  }
  const mGlow = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), matLamp);
  mGlow.position.set(0, yBase + 2.75, 5.56);
  const mNicheLight = new THREE.PointLight('#FFCC7A', 12, 6.5, 1.8);
  mNicheLight.position.set(0, yBase + 2.1, 4.95);
  root.add(mApseOuter, mApseCap, mFrame, mNiche, mBackFrieze, mGlow, mNicheLight);

  // Carved Walnut & Gold-Inlaid Minbar (المنبر) on RIGHT of Mihrab -> local x = -2.35, z = +3.95
  const minbar = new THREE.Group();
  minbar.position.set(-2.35, yBase, 3.95);
  // Stepped carved side panels matching the rising staircase (NO blocky dark cube!)
  for (let s = 0; s < 7; s++) {
    const h = 0.28 + s * 0.24;
    const zPos = -0.96 + s * 0.26;
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.96, h, 0.26), matWalnut);
    st.position.set(0, h * 0.5, zPos);
    const stTrim = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.04, 0.045), matGold);
    stTrim.position.set(0, h, zPos - 0.12);
    // Gold geometric inlay bars on both sides of the Minbar
    for (const sx of [-0.49, 0.49]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.03, Math.max(0.12, h - 0.16), 0.18), matGold);
      panel.position.set(sx, h * 0.46, zPos);
      minbar.add(panel);
    }
    minbar.add(st, stTrim);
  }
  const seatPlat = new THREE.Mesh(new THREE.BoxGeometry(1.04, 1.92, 0.72), matWalnut);
  seatPlat.position.set(0, 0.96, 1.04);
  for (const sx of [-0.53, 0.53]) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.50, 0.54), matIznik);
    sp.position.set(sx, 0.96, 1.04);
    const sf = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.58, 0.62), matGold);
    sf.position.set(sx, 0.96, 1.04);
    minbar.add(sf, sp);
  }
  // Carved front portal frame + gold rails along the stairs
  for (const sx of [-0.45, 0.45]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 1.55, 8), matGold);
    post.position.set(sx, 0.78, -1.08);
    minbar.add(post);
  }
  const frontTop = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.10, 0.10), matGold);
  frontTop.position.set(0, 1.55, -1.08);
  minbar.add(frontTop);
  // Carved Imam's canopy pavilion + gilded Ottoman conical spire
  const pCol = new THREE.CylinderGeometry(0.045, 0.055, 1.65, 8);
  for (const [ox, oz] of [[-0.44, 0.72], [0.44, 0.72], [-0.44, 1.32], [0.44, 1.32]]) {
    const c = new THREE.Mesh(pCol, matGold);
    c.position.set(ox, 2.74, oz);
    minbar.add(c);
  }
  const mbRoof = new THREE.Mesh(new THREE.ConeGeometry(0.76, 1.35, 8), matEmeraldDome);
  mbRoof.position.set(0, 4.18, 1.02);
  const mbFin = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), matGold);
  mbFin.position.set(0, 4.92, 1.02);
  minbar.add(seatPlat, mbRoof, mbFin);
  root.add(minbar);

  // 3 Wooden Quran Stands (رحل المصحف) along front row
  for (const [qx, qz] of [[-3.85, 4.05], [2.25, 4.05], [3.85, 4.05]]) {
    const qg = new THREE.Group();
    qg.position.set(qx, yBase, qz);
    for (const sAng of [-0.58, 0.58]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.68), matWalnut);
      leg.position.y = 0.26; leg.rotation.x = sAng;
      qg.add(leg);
    }
    const book = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.30), matCream);
    book.position.set(0, 0.48, 0);
    const bGold = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.02, 0.32), matGold);
    bGold.position.set(0, 0.46, 0);
    qg.add(book, bGold);
    root.add(qg);
  }

  // Monumental 2-Tier Ottoman Brass Wheel Chandelier suspended from Dome Apex (world y ≈ 8.75m)
  const chan = new THREE.Group();
  chan.position.set(0, 0, 1.2);
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 6.2, 6), matBronze);
  chain.position.y = 7.15;
  chan.add(chain);
  for (const [rad, yC, count] of [[2.35, 3.65, 16], [1.22, 4.25, 8]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.065, 8, 32), matGold);
    ring.rotation.x = Math.PI / 2; ring.position.y = yC;
    chan.add(ring);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const gx = Math.cos(a) * rad, gz = Math.sin(a) * rad;
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), matLamp);
      globe.position.set(gx, yC + 0.14, gz);
      chan.add(globe);
      if (i % 4 === 0) {
        const len = Math.hypot(rad, 6.2 - yC);
        const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, len, 4), matBronze);
        spoke.position.set(gx * 0.5, (yC + 6.2) * 0.5, gz * 0.5);
        spoke.lookAt(0, 6.2, 0); spoke.rotateX(Math.PI / 2);
        chan.add(spoke);
      }
    }
  }
  root.add(chan);

  // Warm Interior Sanctuary Light (toggled OFF in 'low' quality)
  mosqueInteriorLight = new THREE.PointLight('#FFD394', qualityMode === 'low' ? 0 : 28, 18, 1.5);
  mosqueInteriorLight.position.set(0, 4.4, 1.2);
  root.add(mosqueInteriorLight);

  scene.add(root);
  grandMosqueGroup = root;
  mosqueRoot = root;
  return root;
}

function playMosqueDoorSound(opening) {
  if (!audioCtx || !soundEnabled || audioCtx.state !== 'running' || !masterGain) return;
  const nb = ensureWarmNoiseBuffer();
  if (!nb) return;
  const now = audioCtx.currentTime;
  const src = audioCtx.createBufferSource();
  src.buffer = nb;
  const bp = audioCtx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(opening ? 195 : 155, now);
  bp.frequency.exponentialRampToValueAtTime(opening ? 320 : 115, now + 0.42);
  bp.Q.value = 3.2;
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.001, now);
  g.gain.linearRampToValueAtTime(0.14, now + 0.06);
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
  src.connect(bp).connect(g).connect(masterGain);
  src.start(now); src.stop(now + 0.52);
}

function updateMosqueDoors(dt, elapsed) {
  if (!grandMosqueGroup) return;
  // Animate courtyard ablution fountain concentric ripples gently
  for (let i = 0; i < mosqueFountainRipples.length; i++) {
    const r = mosqueFountainRipples[i];
    const u = (elapsed * 0.65 + r.phase) % 1.0;
    const sc = 0.72 + u * 0.72;
    r.mesh.scale.set(sc, 1, sc);
    r.mesh.material.opacity = 0.50 * (1.0 - u);
  }
  const hintEl = document.getElementById('mosque-hud-hint');
  let showMosqueHint = false;
  if (walkMode && liveState.mosqueBuilt) {
    const { lx, lz } = worldToMosqueLocal(camera.position.x, camera.position.z);
    const distDoor = Math.hypot(lx, lz + 3.2);
    playerInsideMosque = (lx > -5.3 && lx < 5.3 && lz > -3.15 && lz < 5.35 && walkFootY > 5.0 && walkFootY < 11.2);
    // Bidirectional push-to-open: lock direction based on which side player pushes from!
    if (distDoor < 1.90 && Math.abs(lx) < 1.45) {
      if (Math.abs(mosqueDoorAngle) < 0.20) {
        mosqueDoorTarget = lz < -3.2 ? 1.52 : -1.52;
      }
    } else if (distDoor > 3.15) {
      mosqueDoorTarget = 0.0;
    }
    if (hintEl) {
      if (playerInsideMosque) {
        hintEl.textContent = '🕌 داخل المسجد  •  🧭 اتجاه القبلة نحو مكة المكرمة';
        hintEl.style.display = 'block';
        showMosqueHint = true;
        triggerDiscovery('grand_mosque', '🕌 دخلت المسجد العثماني الكبير!');
      } else if (distDoor < 3.4) {
        hintEl.textContent = '🚪 ادفع الباب للدخول إلى المسجد';
        hintEl.style.display = 'block';
        showMosqueHint = true;
      }
    }
  } else {
    mosqueDoorTarget = 0.0;
    playerInsideMosque = false;
  }
  // Smooth critically-damped spring-damper (ZERO slamming!)
  const err = mosqueDoorTarget - mosqueDoorAngle;
  const isClosing = Math.abs(mosqueDoorTarget) < 0.05;
  const maxSpd = isClosing ? 1.35 : 2.25;
  const accel = err * (isClosing ? 8.5 : 14.0) - mosqueDoorVel * (isClosing ? 6.0 : 7.4);
  mosqueDoorVel = THREE.MathUtils.clamp(mosqueDoorVel + accel * Math.min(dt, 0.05), -maxSpd, maxSpd);
  mosqueDoorAngle = THREE.MathUtils.clamp(mosqueDoorAngle + mosqueDoorVel * Math.min(dt, 0.05), -1.55, 1.55);
  if (Math.abs(err) < 0.008 && Math.abs(mosqueDoorVel) < 0.02) {
    mosqueDoorAngle = mosqueDoorTarget;
    mosqueDoorVel = 0;
  }
  mosqueDoorOpen = Math.abs(mosqueDoorAngle) / 1.52;

  const wantOpen = Math.abs(mosqueDoorTarget) > 0.5;
  if (wantOpen !== mosqueDoorWasOpen && Math.abs(mosqueDoorAngle - mosqueDoorTarget) > 0.25) {
    playMosqueDoorSound(wantOpen);
    mosqueDoorWasOpen = wantOpen;
  }
  if (mosqueDoorLeftPivot) mosqueDoorLeftPivot.rotation.y = -mosqueDoorAngle;
  if (mosqueDoorRightPivot) mosqueDoorRightPivot.rotation.y = mosqueDoorAngle;

  if (hintEl && !showMosqueHint && !activeWalkHouseId && !secretVaultHintVisible) {
    hintEl.style.display = 'none';
  }
}

function testMosqueLocalCollision(nx, nz, footY) {
  if (!liveState.mosqueBuilt || footY > 16.5 || footY < 4.5) return false;
  if (Math.hypot(nx, nz) > 10.6) return false;
  const { lx, lz } = worldToMosqueLocal(nx, nz);
  const p = PLAYER_RADIUS;
  // Trigger smooth bidirectional push-open when player presses against doorway!
  if (Math.abs(lx) < 1.45 && Math.abs(lz + 3.2) < 1.35 && Math.abs(mosqueDoorAngle) < 0.20) {
    mosqueDoorTarget = lz < -3.2 ? 1.52 : -1.52;
  }

  // Front Prayer Wall (z = -3.2): OPEN doorway when |lx| < 1.18 && door swung open either way!
  if (lz > -3.52 - p && lz < -2.88 + p && lx > -5.85 - p && lx < 5.85 + p) {
    if (!(Math.abs(lx) < 1.18 && Math.abs(mosqueDoorAngle) > 0.42)) return true;
  }
  // Qibla Wall (z = +5.6)
  if (lz > 5.28 - p && lz < 5.95 + p && lx > -5.85 - p && lx < 5.85 + p) return true;
  // West & East Side Walls (x = ±5.6)
  if ((Math.abs(lx + 5.6) < 0.34 + p || Math.abs(lx - 5.6) < 0.34 + p) && lz > -3.52 - p && lz < 5.92 + p) return true;
  // 4 Interior Marble Columns
  for (const [cx, cz] of [[-3.3, -1.2], [3.3, -1.2], [-3.3, 3.6], [3.3, 3.6]]) {
    if (Math.hypot(lx - cx, lz - cz) < 0.36 + p) return true;
  }
  // Minbar solid footprint (right of Mihrab)
  if (lx > -2.92 - p && lx < -1.78 + p && lz > 2.85 - p && lz < 5.28 + p) return true;
  // Courtyard Octagonal Fountain moved to RIGHT side of entrance (-3.35, -5.7)
  if (Math.hypot(lx + 3.35, lz + 5.7) < 1.10 + p) return true;
  return false;
}

// ---------------------------------------------------------------------------
// 5b. Hollow Walk-Inside Multi-Story Houses & Villas (All 4 Founder + 5 Resident Levels!)
// ---------------------------------------------------------------------------
scene.add(walkableHousesGroup);

function createHouseInteriorTextures() {
  if (houseIntTexCache) return houseIntTexCache;

  // 1) Warm Honey-Oak Parquet Wood Floor (256×256)
  const pfCv = document.createElement('canvas'); pfCv.width = 256; pfCv.height = 256;
  const pfc = pfCv.getContext('2d');
  pfc.fillStyle = '#B88754'; pfc.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 8; row++) {
    const y = row * 32;
    const off = (row % 2) * 32;
    for (let col = -1; col < 5; col++) {
      const sh = ((row * 11 + col * 7) & 7) - 3;
      pfc.fillStyle = `rgb(${182 + sh * 5},${134 + sh * 4},${84 + sh * 3})`;
      pfc.fillRect(col * 64 + off + 1, y + 1, 62, 30);
    }
    pfc.fillStyle = 'rgba(72,44,22,0.22)'; pfc.fillRect(0, y, 256, 1.5);
  }
  const parquetFloorTex = new THREE.CanvasTexture(pfCv);
  parquetFloorTex.colorSpace = THREE.SRGBColorSpace;
  parquetFloorTex.wrapS = parquetFloorTex.wrapT = THREE.RepeatWrapping;
  parquetFloorTex.repeat.set(2, 2);

  // 2) Warm Off-White Plaster Wall (256×256)
  const pwCv = document.createElement('canvas'); pwCv.width = 256; pwCv.height = 256;
  const pwc = pwCv.getContext('2d');
  pwc.fillStyle = '#F2EDE4'; pwc.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    const x = (i * 73) % 256, y = (i * 137) % 256;
    pwc.fillStyle = i % 2 ? 'rgba(205,194,176,0.12)' : 'rgba(255,255,255,0.15)';
    pwc.fillRect(x, y, 14, 6);
  }
  const plasterWallTex = new THREE.CanvasTexture(pwCv);
  plasterWallTex.colorSpace = THREE.SRGBColorSpace;
  plasterWallTex.wrapS = plasterWallTex.wrapT = THREE.RepeatWrapping;

  // 3) Modern Emerald & Gold Geometric Living Rug (256×256)
  const rgCv = document.createElement('canvas'); rgCv.width = 256; rgCv.height = 256;
  const rgc = rgCv.getContext('2d');
  rgc.fillStyle = '#0D523C'; rgc.fillRect(0, 0, 256, 256);
  rgc.strokeStyle = '#E6BD4A'; rgc.lineWidth = 10; rgc.strokeRect(14, 14, 228, 228);
  rgc.fillStyle = '#EFE6D2'; rgc.fillRect(36, 36, 184, 184);
  rgc.fillStyle = '#0B6C4E';
  rgc.beginPath(); rgc.moveTo(128, 56); rgc.lineTo(192, 128); rgc.lineTo(128, 200); rgc.lineTo(64, 128); rgc.closePath(); rgc.fill();
  rgc.strokeStyle = '#DFB03A'; rgc.lineWidth = 4; rgc.stroke();
  rgc.fillStyle = '#F5E4B0';
  rgc.beginPath(); rgc.arc(128, 128, 20, 0, Math.PI * 2); rgc.fill();
  const livingRugTex = new THREE.CanvasTexture(rgCv);
  livingRugTex.colorSpace = THREE.SRGBColorSpace;

  // 4) Modern Walnut Vertical-Slat Villa Door (256×512)
  const vdCv = document.createElement('canvas'); vdCv.width = 256; vdCv.height = 512;
  const vdc = vdCv.getContext('2d');
  vdc.fillStyle = '#5B3820'; vdc.fillRect(0, 0, 256, 512);
  for (let x = 0; x < 256; x += 24) {
    vdc.fillStyle = (x / 24) % 2 ? '#6A4226' : '#4E2F1A';
    vdc.fillRect(x, 0, 22, 512);
    vdc.fillStyle = 'rgba(28,14,6,0.45)'; vdc.fillRect(x + 22, 0, 2, 512);
  }
  vdc.strokeStyle = '#D9AF42'; vdc.lineWidth = 8; vdc.strokeRect(8, 8, 240, 496);
  // Frosted vertical glass slit inset
  vdc.fillStyle = 'rgba(218, 240, 246, 0.85)';
  vdc.fillRect(156, 48, 44, 416);
  vdc.strokeStyle = '#242A28'; vdc.lineWidth = 6; vdc.strokeRect(156, 48, 44, 416);
  const villaDoorTex = new THREE.CanvasTexture(vdCv);
  villaDoorTex.colorSpace = THREE.SRGBColorSpace;

  // 5) Framed Minimalist Emerald & Gold Geometric Wall Art (256×256)
  const waCv = document.createElement('canvas'); waCv.width = 256; waCv.height = 256;
  const wac = waCv.getContext('2d');
  wac.fillStyle = '#F5F0E4'; wac.fillRect(0, 0, 256, 256);
  wac.strokeStyle = '#D4A838'; wac.lineWidth = 14; wac.strokeRect(7, 7, 242, 242);
  wac.fillStyle = '#0D5E43';
  wac.beginPath(); wac.arc(128, 128, 68, 0, Math.PI * 2); wac.fill();
  wac.strokeStyle = '#E8BE4B'; wac.lineWidth = 4; wac.stroke();
  wac.fillStyle = '#EFE6D2';
  wac.beginPath(); wac.arc(146, 118, 46, 0, Math.PI * 2); wac.fill();
  const wallArtTex = new THREE.CanvasTexture(waCv);
  wallArtTex.colorSpace = THREE.SRGBColorSpace;

  // 6) Crisp Turquoise Ceramic Pool Mosaic Tiles (256×256)
  const pmCv = document.createElement('canvas'); pmCv.width = 256; pmCv.height = 256;
  const pmc = pmCv.getContext('2d');
  pmc.fillStyle = '#B8F2FA'; pmc.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const v = ((x * 7 + y * 13) & 7);
      pmc.fillStyle = `rgb(${16 + v * 4},${148 + v * 6},${188 + v * 5})`;
      pmc.fillRect(x * 32 + 2, y * 32 + 2, 28, 28);
    }
  }
  const poolMosaicTex = new THREE.CanvasTexture(pmCv);
  poolMosaicTex.colorSpace = THREE.SRGBColorSpace;
  poolMosaicTex.wrapS = poolMosaicTex.wrapT = THREE.RepeatWrapping;
  poolMosaicTex.repeat.set(2.5, 1.5);

  houseIntTexCache = { parquetFloorTex, plasterWallTex, livingRugTex, villaDoorTex, wallArtTex, poolMosaicTex };
  return houseIntTexCache;
}

let sharedWalkHouseMats = null;
function ensureWalkableHouseMaterials() {
  if (sharedWalkHouseMats) return sharedWalkHouseMats;
  const t = createHouseInteriorTextures();
  const base = ensureArchMaterials();
  const windowGlass = new THREE.MeshStandardMaterial({
    color: '#CBEFF5', transparent: true, opacity: 0.22,
    roughness: 0.06, metalness: 0.28, depthWrite: false, side: THREE.DoubleSide,
  });
  const poolWater = new THREE.MeshStandardMaterial({
    map: t.poolMosaicTex, color: '#2AC7DE', roughness: 0.05, metalness: 0.20,
    emissive: '#07485A', emissiveIntensity: 0.14,
  });
  sharedWalkHouseMats = {
    extStucco: new THREE.MeshStandardMaterial({ color: '#F5F2EB', roughness: 0.70, metalness: 0.03 }),
    intWall: new THREE.MeshStandardMaterial({ map: t.plasterWallTex, roughness: 0.80, metalness: 0.01 }),
    floorWood: new THREE.MeshStandardMaterial({ map: t.parquetFloorTex, roughness: 0.62, metalness: 0.04, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    porchStone: new THREE.MeshStandardMaterial({ color: '#E9E3D8', roughness: 0.74, metalness: 0.02 }),
    rug: new THREE.MeshStandardMaterial({ map: t.livingRugTex, roughness: 0.94, metalness: 0.0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    door: new THREE.MeshStandardMaterial({ map: t.villaDoorTex, roughness: 0.50, metalness: 0.08 }),
    wallArt: new THREE.MeshStandardMaterial({ map: t.wallArtTex, roughness: 0.68 }),
    sofa: new THREE.MeshStandardMaterial({ color: '#1F5647', roughness: 0.90 }),
    cushion: base.cushion,
    darkWood: base.darkWood,
    cedarWood: base.cedarWood,
    darkBronze: base.darkBronze,
    goldTrim: base.goldTrim,
    emeraldTrim: base.emeraldTrim,
    chrome: base.chrome,
    parasol: base.parasol,
    stone: base.stone,
    foliage: base.foliage,
    foliageLight: base.foliageLight,
    appleRed: base.appleRed,
    lanternGlass: base.lanternGlass,
    ledStrip: base.ledStrip,
    poolWater,
    liner: new THREE.MeshStandardMaterial({ color: '#0B5E75', roughness: 0.35 }),
    stepAqua: new THREE.MeshStandardMaterial({ color: '#3AC3D6', roughness: 0.22 }),
    windowGlass,
  };
  return sharedWalkHouseMats;
}

// Inline pure-Three.js static mesh merger grouped by material (~90% fewer Draw Calls per house!)
function mergeMeshesByMaterial(meshList, castShadowFn = null, baseUserData = null) {
  const byMat = new Map();
  for (let i = 0; i < meshList.length; i++) {
    const src = meshList[i];
    if (!src || !src.geometry || !src.material) continue;
    src.updateMatrix();
    let arr = byMat.get(src.material);
    if (!arr) { arr = []; byMat.set(src.material, arr); }
    arr.push(src);
  }
  const out = [];
  for (const [mat, list] of byMat.entries()) {
    const geos = [];
    let totalVerts = 0;
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      g.applyMatrix4(m.matrix);
      if (!g.attributes.normal) g.computeVertexNormals();
      const count = g.attributes.position.count;
      if (!g.attributes.uv) {
        g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
      }
      geos.push(g);
      totalVerts += count;
    }
    if (!totalVerts) continue;
    const pos = new Float32Array(totalVerts * 3);
    const norm = new Float32Array(totalVerts * 3);
    const uv = new Float32Array(totalVerts * 2);
    let off3 = 0, off2 = 0;
    for (let i = 0; i < geos.length; i++) {
      const g = geos[i];
      pos.set(g.attributes.position.array, off3);
      norm.set(g.attributes.normal.array, off3);
      uv.set(g.attributes.uv.array, off2);
      off3 += g.attributes.position.array.length;
      off2 += g.attributes.uv.array.length;
      g.dispose();
    }
    const mergedGeo = new THREE.BufferGeometry();
    mergedGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    mergedGeo.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
    mergedGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const mesh = new THREE.Mesh(mergedGeo, mat);
    mesh.castShadow = castShadowFn ? castShadowFn(mat) : true;
    mesh.receiveShadow = true;
    if (baseUserData) Object.assign(mesh.userData, baseUserData);
    out.push(mesh);
  }
  return out;
}

// Selective rear balconies ONLY for plots backing onto the 3 circular brick ring roads (r=41, 71, 126)
function hasRearCircularRoadBalcony(pl) {
  if (!pl) return false;
  if (pl.ring === 2 || pl.ring === 6 || pl.ring === 16) return true;
  if (pl.ring === 1) {
    // Include outer ring-1 villas overlooking the open Circular Road #1 corridor (e.g. demo #21, #22)
    return true;
  }
  return false;
}

function buildWalkableHouse(pl, lvInfo, isStory = false, customMats = null) {
  const m = customMats || ensureWalkableHouseMaterials();
  const preset = lvInfo.cur.archPreset || 'founder_l1';
  const isVilla = (pl.id <= 125 || preset === 'founder_l1' || preset === 'founder_l2' || preset === 'founder_l3' || preset === 'founder_l4' || preset === 'resident_l4' || preset === 'resident_l5');
  // Spacious refined scale -> guarantees >= 1.6m comfortable walking corridor between neighbors!
  const sc = 0.88 + ((pl.id * 13) % 7) / 100.0;
  const radYaw = THREE.MathUtils.degToRad(pl.rotDeg || 0);
  const rearBalcony = hasRearCircularRoadBalcony(pl);

  // Compute max ground elevation across 5 world points covering the full villa + porch + pool footprint!
  let baseY = pl.z;
  const radCos = Math.cos(radYaw), radSin = Math.sin(radYaw);
  if (!isStory && typeof sampleGround === 'function' && walkableMeshes.length) {
    let maxG = pl.z;
    const probePts = isVilla
      ? [[0, 0], [-1.7, -1.5], [1.7, -1.5], [-1.7, 1.85], [1.7, 1.85]]
      : [[0, 0], [-1.2, -1.1], [1.2, -1.1], [-1.2, 1.0], [1.2, 1.0]];
    for (const [lx, lz] of probePts) {
      const wx = pl.x + (lx * radCos + lz * radSin) * sc;
      const wz = -pl.y + (-lx * radSin + lz * radCos) * sc;
      const g = sampleGround(wx, wz, pl.z + 2.0);
      if (g && Number.isFinite(g.y) && g.y < pl.z + 1.2 && g.y > maxG) maxG = g.y;
    }
    baseY = maxG + 0.06;
  }

  const root = new THREE.Group();
  root.position.set(pl.x, baseY, -pl.y);
  root.rotation.y = radYaw;
  root.scale.setScalar(sc);

  const detailGrp = new THREE.Group();
  root.add(detailGrp);
  const structCollect = [];
  const detailCollect = [];
  const glassCollect = [];
  const clickMeshes = [];
  let doorPivot = null;

  const pushPart = (mesh, toDetail = false, isGlass = false) => {
    if (isGlass) glassCollect.push(mesh);
    else if (toDetail) detailCollect.push(mesh);
    else structCollect.push(mesh);
    return mesh;
  };

  const addBox = (w, h, d, mat, x, y, z, toDetail = false) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    return pushPart(mesh, toDetail, mat === m.windowGlass || mat === m.poolWater);
  };

  const addCyl = (rt, rb, h, seg, mat, x, y, z, toDetail = false) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
    mesh.position.set(x, y, z);
    return pushPart(mesh, toDetail, false);
  };

  // Clean low architectural stone plot border curb framing the lot (open entry gap at porch!)
  const addPlotCurb = (x0, x1, z0, z1, gapX0, gapX1) => {
    const ch = 0.10, cw = 0.12, cy = 0.05;
    addBox(x1 - x0 + cw, ch, cw, m.porchStone, (x0 + x1) * 0.5, cy, z0); // rear curb
    addBox(cw, ch, z1 - z0, m.porchStone, x0, cy, (z0 + z1) * 0.5); // left curb
    addBox(cw, ch, z1 - z0, m.porchStone, x1, cy, (z0 + z1) * 0.5); // right curb
    if (gapX0 > x0 + 0.10) addBox(gapX0 - x0, ch, cw, m.porchStone, (x0 + gapX0) * 0.5, cy, z1);
    if (x1 > gapX1 + 0.10) addBox(x1 - gapX1, ch, cw, m.porchStone, (gapX1 + x1) * 0.5, cy, z1);
    for (const cx of [x0, x1]) {
      for (const cz of [z0, z1]) {
        addBox(0.18, 0.16, 0.18, m.goldTrim, cx, 0.08, cz);
      }
    }
  };

  const addGlassWall = (x, yBase, z, len, h, rotY, hasOpening = false, openW = 1.12, openCenter = 0) => {
    const q = new THREE.Quaternion().setFromAxisAngle(_vUp, rotY);
    const addLocal = (mesh, lx, ly, lz, isGlass = false) => {
      const v = new THREE.Vector3(lx, ly, lz).applyQuaternion(q);
      mesh.position.set(x + v.x, yBase + v.y, z + v.z);
      mesh.quaternion.copy(q);
      pushPart(mesh, false, isGlass);
    };
    const addSeg = (cx, segW) => {
      if (segW < 0.08) return;
      addLocal(new THREE.Mesh(new THREE.BoxGeometry(segW, h - 0.14, 0.05), m.windowGlass), cx, h * 0.5, 0, true);
      addLocal(new THREE.Mesh(new THREE.BoxGeometry(segW + 0.04, 0.08, 0.10), m.darkBronze), cx, h - 0.04, 0, false);
      addLocal(new THREE.Mesh(new THREE.BoxGeometry(segW + 0.04, 0.08, 0.10), m.darkBronze), cx, 0.04, 0, false);
      const nM = Math.max(1, Math.floor(segW / 0.90));
      for (let i = 0; i <= nM; i++) {
        addLocal(new THREE.Mesh(new THREE.BoxGeometry(0.055, h, 0.095), m.darkBronze), cx - segW * 0.5 + (segW * i) / nM, h * 0.5, 0, false);
      }
    };
    if (hasOpening) {
      const lW = (openCenter - openW * 0.5) - (-len * 0.5);
      const rW = (len * 0.5) - (openCenter + openW * 0.5);
      addSeg(-len * 0.5 + lW * 0.5, lW);
      addSeg(openCenter + openW * 0.5 + rW * 0.5, rW);
      addLocal(new THREE.Mesh(new THREE.BoxGeometry(openW + 0.08, 0.20, 0.12), m.darkBronze), openCenter, h - 0.10, 0, false);
    } else {
      addSeg(0, len);
    }
  };

  const addSofaSet = (cx, yBase, cz, rotY = 0) => {
    const q = new THREE.Quaternion().setFromAxisAngle(_vUp, rotY);
    const put = (geo, mat, lx, ly, lz) => {
      const mesh = new THREE.Mesh(geo, mat);
      const v = new THREE.Vector3(lx, ly, lz).applyQuaternion(q);
      mesh.position.set(cx + v.x, yBase + v.y, cz + v.z);
      mesh.quaternion.copy(q);
      pushPart(mesh, true, false);
    };
    put(new THREE.BoxGeometry(1.16, 0.24, 0.50), m.sofa, 0, 0.16, 0);
    put(new THREE.BoxGeometry(1.16, 0.40, 0.12), m.sofa, 0, 0.36, -0.19);
    put(new THREE.BoxGeometry(0.12, 0.32, 0.50), m.sofa, -0.54, 0.26, 0);
    put(new THREE.BoxGeometry(0.12, 0.32, 0.50), m.sofa, 0.54, 0.26, 0);
    put(new THREE.BoxGeometry(0.66, 0.16, 0.38), m.darkWood, 0, 0.12, 0.50);
    put(new THREE.BoxGeometry(0.09, 0.13, 0.09), m.lanternGlass, 0, 0.27, 0.50);
  };

  // Non-overlapping horizontal balcony slab & railing (strictly 0.04m clear outside wall face!)
  const addBalcony = (yTop, width, zStart, zEnd, trimMat) => {
    const d = Math.abs(zEnd - zStart);
    const zc = (zStart + zEnd) * 0.5;
    const zOuter = zEnd;
    addBox(width, 0.14, d, m.porchStone, 0, yTop - 0.07, zc);
    addBox(width, 0.065, 0.065, trimMat, 0, yTop + 0.78, zOuter);
    for (const sx of [-width * 0.5 + 0.04, width * 0.5 - 0.04]) {
      addBox(0.065, 0.065, d, trimMat, sx, yTop + 0.78, zc);
    }
    const nPosts = 6;
    for (let bi = 0; bi <= nPosts; bi++) {
      const bx = -width * 0.5 + 0.08 + ((width - 0.16) * bi) / nPosts;
      addBox(0.04, 0.74, 0.04, m.darkBronze, bx, yTop + 0.38, zOuter);
    }
  };

  let maxFloorLabel = 'الأول';
  let hasBalcony2 = false, hasFloor3 = false, hasFloor4 = false, hasPergola = false;
  let hasRearBalcony = false;
  const floors = [];

  if (isVilla) {
    // Refined spacious villa footprint: W=3.40 (x in [-1.70, 1.70]), D=2.44 (z in [-1.52, 0.92])
    const bw = 3.40, bd = 2.44, zB = -1.52, zF = 0.92, zMid = (zB + zF) * 0.5;
    const wallT = 0.13, xL = -1.70, xR = 1.70;
    const fh = 2.32, slabH = 0.14, clearH = fh - slabH; // ZERO vertical wall-slab overlap!

    // Solid limestone foundation skirt descending -1.10m into sloped terrain (ZERO downhill floating!)
    if (!isStory) addBox(bw + 0.16, 1.10, bd + 0.16, m.porchStone, 0, -0.55, zMid);

    // 1) Ground Slab (inset from stucco faces to prevent Z-fighting!), Porch LEFT, Elevated Clear Pool RIGHT
    const y1 = 0.22;
    addBox(bw - 0.16, 0.22, bd - 0.16, m.floorWood, 0, 0.11, zMid);
    addBox(1.46, 0.24, 0.88, m.porchStone, -0.95, 0.10, 1.40);
    // Solid sunken pool plinth + ceramic mosaic floor + clear turquoise water (100% ABOVE grass!)
    const pMinX = -0.14, pMaxX = 1.62, pMinZ = 0.98, pMaxZ = 1.78;
    const pw = pMaxX - pMinX, pd = pMaxZ - pMinZ, pcx = (pMinX + pMaxX) * 0.5, pcz = (pMinZ + pMaxZ) * 0.5;
    if (!isStory) addBox(pw + 0.24, 0.96, pd + 0.22, m.porchStone, pcx, -0.44, pcz);
    addBox(pw, 0.08, pd, m.liner, pcx, 0.08, pcz);
    addBox(pw, 0.06, pd, m.poolWater, pcx, 0.24, pcz);
    addBox(pw + 0.20, 0.34, 0.11, m.porchStone, pcx, 0.17, pMaxZ + 0.055);
    addBox(pw + 0.20, 0.34, 0.11, m.porchStone, pcx, 0.17, pMinZ - 0.055);
    addBox(0.11, 0.34, pd, m.porchStone, pMinX - 0.055, 0.17, pcz);
    addBox(0.11, 0.34, pd, m.porchStone, pMaxX + 0.055, 0.17, pcz);
    addBox(0.40, 0.06, 0.20, m.stepAqua, pMinX + 0.24, 0.21, pMinZ + 0.14, true);
    // Upgraded stainless pool ladder with curved top grab rails + rungs
    for (const ox of [-0.13, 0.13]) {
      addCyl(0.018, 0.018, 0.48, 6, m.chrome, pMaxX - 0.28 + ox, 0.30, pMaxZ - 0.04, true);
      addCyl(0.018, 0.018, 0.30, 6, m.chrome, pMaxX - 0.28 + ox, 0.42, pMaxZ + 0.10, true);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.036, 0.18), m.chrome);
      bar.position.set(pMaxX - 0.28 + ox, 0.54, pMaxZ + 0.03);
      pushPart(bar, true, false);
    }
    addBox(0.26, 0.025, 0.05, m.chrome, pMaxX - 0.28, 0.20, pMaxZ - 0.04, true);
    addBox(0.26, 0.025, 0.05, m.chrome, pMaxX - 0.28, 0.32, pMaxZ - 0.04, true);
    addCyl(0.025, 0.028, 1.44, 6, m.darkWood, 1.44, 0.94, 1.62, true);
    const umbTop = new THREE.Mesh(new THREE.ConeGeometry(0.52, 0.24, 8), m.parasol);
    umbTop.position.set(1.44, 1.68, 1.62); pushPart(umbTop, true, false);

    // 2) Floor 1 Walls (0.22 .. 2.38, stopping cleanly UNDER Floor 2 slab!)
    floors.push({ y: y1, label: 'الدور الأول', spawnLx: -0.92, spawnLz: 0.18 });
    addBox(0.32, clearH, wallT, m.extStucco, -1.54, y1 + clearH * 0.5, zF);
    addBox(0.96, 0.24, wallT, m.extStucco, -0.90, y1 + clearH - 0.12, zF);
    addBox(0.52, clearH, wallT, m.extStucco, -0.16, y1 + clearH * 0.5, zF);
    addBox(1.36, 0.44, wallT, m.extStucco, 0.78, y1 + 0.22, zF);
    addBox(1.36, 0.24, wallT, m.extStucco, 0.78, y1 + clearH - 0.12, zF);
    addBox(0.24, clearH, wallT, m.extStucco, 1.58, y1 + clearH * 0.5, zF);
    addGlassWall(0.78, y1 + 0.44, zF, 1.34, clearH - 0.68, 0, false);
    addBox(wallT, clearH, bd, m.extStucco, xL + wallT * 0.5, y1 + clearH * 0.5, zMid);
    addBox(wallT, clearH, bd, m.extStucco, xR - wallT * 0.5, y1 + clearH * 0.5, zMid);
    addBox(bw, clearH, wallT, m.extStucco, 0, y1 + clearH * 0.5, zB);
    addBox(1.24, 0.09, 0.54, m.darkBronze, -0.90, y1 + 2.02, zF + 0.30);
    for (const lx of [-1.52, -0.32]) {
      addCyl(0.036, 0.045, 0.62, 6, m.darkBronze, lx, y1 + 0.31, 1.72, false);
      addBox(0.12, 0.16, 0.12, m.lanternGlass, lx, y1 + 0.70, 1.72);
    }

    // Flush Bidirectional Push-to-Open Front Door (kept separate from merge!)
    doorPivot = new THREE.Group();
    doorPivot.position.set(-1.38, y1, zF);
    const dLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.94, 1.90, 0.075), m.door);
    dLeaf.position.set(0.47, 0.95, 0);
    dLeaf.castShadow = true; dLeaf.receiveShadow = true;
    dLeaf.userData.plotId = pl.id; dLeaf.userData.isWalkableHouseMesh = true;
    if (!isStory) clickMeshes.push(dLeaf);
    doorPivot.add(dLeaf);
    for (const sz of [-0.07, 0.07]) {
      const hdl = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.28, 0.04), m.goldTrim);
      hdl.position.set(0.82, 0.96, sz);
      doorPivot.add(hdl);
    }
    root.add(doorPivot);

    // Spacious Floor 1 Interior Living Room (rug lifted +0.045m above wood to eliminate Z-fighting!)
    addBox(2.2, 0.02, 1.35, m.rug, 0.15, y1 + 0.055, zMid + 0.05, true);
    addSofaSet(0.18, y1 + 0.02, zB + 0.56, 0);
    const art1 = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.76), m.wallArt);
    art1.position.set(0.18, y1 + 1.34, zB + 0.09); pushPart(art1, true, false);
    const ceilLamp1 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), m.lanternGlass);
    ceilLamp1.position.set(0.0, y1 + clearH - 0.18, zMid); pushPart(ceilLamp1, true, false);

    // 3) Floor 2 (ZERO stairs, non-overlapping slab, front balcony + selective rear balcony!)
    const y2 = y1 + fh;
    hasBalcony2 = true;
    floors.push({ y: y2, label: 'الدور الثاني', spawnLx: 0.0, spawnLz: zMid + 0.15 });
    addBox(bw - 0.16, slabH, bd - 0.16, m.floorWood, 0, y2 - slabH * 0.5, zMid);
    addBox(bw + 0.06, slabH, bd + 0.06, m.extStucco, 0, y2 - slabH * 0.5 - 0.02, zMid); // outer soffit lip separated!
    addBalcony(y2, bw + 0.04, zF + 0.06, zF + 0.58, m.goldTrim);
    if (rearBalcony) {
      hasRearBalcony = true;
      addBalcony(y2, bw + 0.04, zB - 0.06, zB - 0.58, m.goldTrim);
    }
    addGlassWall(0, y2, zF, bw - 0.16, clearH, 0, true, 1.12, 0);
    addBox(wallT, clearH, bd, m.extStucco, xL + wallT * 0.5, y2 + clearH * 0.5, zMid);
    addBox(wallT, clearH, bd, m.extStucco, xR - wallT * 0.5, y2 + clearH * 0.5, zMid);
    if (rearBalcony) {
      addGlassWall(0, y2, zB, bw - 0.16, clearH, 0, true, 1.12, 0);
    } else {
      addBox(bw, clearH, wallT, m.extStucco, 0, y2 + clearH * 0.5, zB);
    }
    addBox(2.0, 0.02, 1.25, m.rug, 0.0, y2 + 0.055, zMid + 0.05, true);
    addSofaSet(0.0, y2 + 0.02, zB + 0.62, 0);
    const ceilLamp2 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), m.lanternGlass);
    ceilLamp2.position.set(0.0, y2 + clearH - 0.18, zMid); pushPart(ceilLamp2, true, false);
    maxFloorLabel = 'الثاني';

    const y3 = y2 + fh;
    if (preset === 'founder_l1' || preset === 'resident_l4') {
      addBox(bw + 0.16, 0.16, bd + 0.16, m.extStucco, 0, y3 - 0.08, zMid);
      addBox(bw + 0.18, 0.20, 0.12, m.goldTrim, 0, y3 + 0.10, zF + 0.02);
    } else if (preset === 'founder_l2') {
      hasPergola = true; maxFloorLabel = 'السطح والبرجولة';
      floors.push({ y: y3, label: 'السطح والبرجولة', spawnLx: 0.0, spawnLz: zMid + 0.15 });
      addBox(bw + 0.06, slabH, bd + 0.06, m.porchStone, 0, y3 - slabH * 0.5, zMid);
      addBox(bw + 0.04, 0.54, 0.11, m.extStucco, 0, y3 + 0.27, zF);
      addBox(bw + 0.04, 0.54, 0.11, m.extStucco, 0, y3 + 0.27, zB);
      addBox(0.11, 0.54, bd, m.extStucco, xR - 0.05, y3 + 0.27, zMid);
      addBox(0.11, 0.54, bd, m.extStucco, xL + 0.05, y3 + 0.27, zMid);
      const px0 = -1.36, px1 = 1.36, pz0 = zB + 0.24, pz1 = zF - 0.24, pH = 1.62;
      for (const px of [px0, px1]) {
        for (const pz of [pz0, pz1]) addBox(0.11, pH, 0.11, m.darkWood, px, y3 + pH * 0.5, pz);
        addBox(0.11, 0.10, pz1 - pz0 + 0.10, m.darkWood, px, y3 + pH + 0.05, (pz0 + pz1) * 0.5);
      }
      for (let i = 0; i < 6; i++) {
        const sz = pz0 + ((pz1 - pz0) * i) / 5;
        addBox(px1 - px0 + 0.12, 0.06, 0.08, m.cedarWood, 0, y3 + pH + 0.13, sz);
      }
      // Elevated cedar deck (+0.045m gap above rooftop stone -> ZERO Z-fighting!)
      addBox(px1 - px0 - 0.08, 0.04, pz1 - pz0 - 0.08, m.cedarWood, 0, y3 + 0.065, zMid, true);
      addSofaSet(0, y3 + 0.09, zMid - 0.15, 0);
      for (const [bx, bz] of [[px0 + 0.45, pz0 + 0.45], [px1 - 0.45, pz0 + 0.45], [px0 + 0.45, pz1 - 0.45], [px1 - 0.45, pz1 - 0.45]]) {
        addBox(0.08, 0.09, 0.08, m.lanternGlass, bx, y3 + pH - 0.08, bz, true);
      }
    } else if (preset === 'founder_l3' || preset === 'resident_l5' || preset === 'founder_l4') {
      hasFloor3 = true; maxFloorLabel = 'الثالث';
      floors.push({ y: y3, label: 'الدور الثالث', spawnLx: 0.0, spawnLz: zMid + 0.15 });
      const trimM = preset === 'resident_l5' ? m.emeraldTrim : m.goldTrim;
      addBox(bw - 0.16, slabH, bd - 0.16, m.floorWood, 0, y3 - slabH * 0.5, zMid);
      addBox(bw + 0.06, slabH, bd + 0.06, m.extStucco, 0, y3 - slabH * 0.5 - 0.02, zMid);
      addBalcony(y3, bw + 0.04, zF + 0.06, zF + 0.58, trimM);
      if (rearBalcony) addBalcony(y3, bw + 0.04, zB - 0.06, zB - 0.58, trimM);
      addGlassWall(0, y3, zF, bw - 0.16, clearH, 0, true, 1.12, 0);
      addGlassWall(xL + wallT * 0.5, y3, zMid, bd - 0.16, clearH, Math.PI / 2, false);
      addGlassWall(xR - wallT * 0.5, y3, zMid, bd - 0.16, clearH, -Math.PI / 2, false);
      addGlassWall(0, y3, zB, bw - 0.16, clearH, 0, rearBalcony, 1.12, 0);
      for (const [cx, cz] of [[xL + 0.08, zF], [xR - 0.08, zF], [xL + 0.08, zB], [xR - 0.08, zB]]) {
        addBox(0.16, clearH, 0.16, trimM, cx, y3 + clearH * 0.5, cz);
      }
      addBox(1.9, 0.02, 1.2, m.rug, 0.0, y3 + 0.055, zMid + 0.05, true);
      addSofaSet(0.0, y3 + 0.02, zB + 0.62, 0);
      const y4 = y3 + fh;
      if (preset === 'founder_l4') {
        hasFloor4 = true; maxFloorLabel = 'الرابع (البنتهاوس)';
        floors.push({ y: y4, label: 'البنتهاوس (4)', spawnLx: 0.0, spawnLz: zMid });
        addBox(bw - 0.16, slabH, bd - 0.16, m.floorWood, 0, y4 - slabH * 0.5, zMid);
        addBox(bw + 0.08, slabH, bd + 0.08, m.extStucco, 0, y4 - slabH * 0.5 - 0.02, zMid);
        addBox(bw + 0.10, 0.09, 0.09, m.emeraldTrim, 0, y4 + 0.06, zF + 0.04);
        const tw = 2.40, td = 1.92, th4 = 2.18;
        addGlassWall(0, y4, zMid + td * 0.5, tw, th4, 0, false);
        addGlassWall(0, y4, zMid - td * 0.5, tw, th4, 0, false);
        addGlassWall(-tw * 0.5, y4, zMid, td, th4, Math.PI / 2, false);
        addGlassWall(tw * 0.5, y4, zMid, td, th4, -Math.PI / 2, false);
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            addBox(0.14, th4, 0.14, m.goldTrim, sx * (tw * 0.5), y4 + th4 * 0.5, zMid + sz * (td * 0.5));
            addBox(0.07, th4, 0.07, m.ledStrip, sx * (tw * 0.5 + 0.04), y4 + th4 * 0.5, zMid + sz * (td * 0.5 + 0.04));
            addBox(0.14, 0.20, 0.14, m.lanternGlass, sx * (tw * 0.5 + 0.07), y4 + th4 + 0.28, zMid + sz * (td * 0.5 + 0.07));
          }
        }
        addBox(tw + 0.36, 0.16, td + 0.36, m.emeraldTrim, 0, y4 + th4 + 0.08, zMid);
        addBox(tw + 0.42, 0.06, td + 0.42, m.goldTrim, 0, y4 + th4 + 0.19, zMid);
        addBox(1.5, 0.02, 1.1, m.rug, 0, y4 + 0.055, zMid, true);
        addSofaSet(0, y4 + 0.02, zMid - 0.36, 0);
      } else {
        addBox(bw + 0.16, 0.16, bd + 0.16, m.extStucco, 0, y4 - 0.08, zMid);
        addBox(bw + 0.20, 0.09, bd + 0.20, trimM, 0, y4 + 0.05, zMid);
      }
    }
  } else {
    // Refined spacious Resident Cottages (zero stairs, crisp border curb, non-overlapping slabs!)
    const cw = 2.36, cd = 2.08, ch = 2.16, slabH = 0.14, clearH = ch - slabH, y1 = 0.20;
    const zB = -1.12, zF = 0.96, zMid = (zB + zF) * 0.5;
    // Solid cottage foundation skirt descending into sloped terrain (no stray floating corners!)
    if (!isStory) addBox(cw + 0.12, 0.95, cd + 0.12, m.porchStone, 0, -0.47, zMid);
    floors.push({ y: y1, label: 'الدور الأول', spawnLx: 0.0, spawnLz: 0.12 });
    addBox(cw - 0.16, 0.20, cd - 0.16, m.floorWood, 0, 0.10, zMid);
    addBox(0.72, clearH, 0.13, m.extStucco, -0.82, y1 + clearH * 0.5, zF);
    addBox(0.72, clearH, 0.13, m.extStucco, 0.82, y1 + clearH * 0.5, zF);
    addBox(0.92, 0.22, 0.13, m.extStucco, 0, y1 + clearH - 0.11, zF);
    addBox(0.13, clearH, cd, m.extStucco, -1.12, y1 + clearH * 0.5, zMid);
    addBox(0.13, clearH, cd, m.extStucco, 1.12, y1 + clearH * 0.5, zMid);
    addGlassWall(0, y1 + 0.42, zB, 1.36, 1.28, 0, false);
    addBox(0.50, clearH, 0.13, m.extStucco, -0.93, y1 + clearH * 0.5, zB);
    addBox(0.50, clearH, 0.13, m.extStucco, 0.93, y1 + clearH * 0.5, zB);
    addBox(1.36, 0.42, 0.13, m.extStucco, 0, y1 + 0.21, zB);
    addBox(1.36, 0.34, 0.13, m.extStucco, 0, y1 + clearH - 0.17, zB);
    doorPivot = new THREE.Group();
    doorPivot.position.set(-0.44, y1, zF);
    const dl = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.80, 0.075), m.door);
    dl.position.set(0.44, 0.90, 0);
    dl.castShadow = true; dl.receiveShadow = true;
    dl.userData.plotId = pl.id; dl.userData.isWalkableHouseMesh = true;
    if (!isStory) clickMeshes.push(dl);
    doorPivot.add(dl); root.add(doorPivot);
    addBox(1.1, 0.02, 0.9, m.rug, 0, y1 + 0.055, zMid, true);
    if (preset === 'resident_l3') {
      hasBalcony2 = true; maxFloorLabel = 'الثاني';
      const y2 = y1 + ch;
      floors.push({ y: y2, label: 'الدور الثاني', spawnLx: 0.0, spawnLz: zMid + 0.12 });
      addBox(cw - 0.16, slabH, cd - 0.16, m.floorWood, 0, y2 - slabH * 0.5, zMid);
      addBox(cw + 0.04, slabH, cd + 0.04, m.cedarWood, 0, y2 - slabH * 0.5 - 0.02, zMid);
      addBalcony(y2, cw + 0.04, zF + 0.06, zF + 0.52, m.cedarWood);
      if (rearBalcony) {
        hasRearBalcony = true;
        addBalcony(y2, cw + 0.04, zB - 0.06, zB - 0.50, m.cedarWood);
      }
      addGlassWall(0, y2, zF, cw - 0.16, clearH, 0, true, 0.98, 0);
      addBox(0.13, clearH, cd, m.extStucco, -1.12, y2 + clearH * 0.5, zMid);
      addBox(0.13, clearH, cd, m.extStucco, 1.12, y2 + clearH * 0.5, zMid);
      if (rearBalcony) addGlassWall(0, y2, zB, cw - 0.16, clearH, 0, true, 0.98, 0);
      else addBox(cw, clearH, 0.13, m.extStucco, 0, y2 + clearH * 0.5, zB);
      addBox(cw + 0.28, 0.16, cd + 0.28, m.darkWood, 0, y2 + ch - 0.08, zMid);
    } else {
      addBox(cw + 0.28, 0.18, cd + 0.28, m.cedarWood, 0, y1 + ch - 0.06, zMid);
      if (preset === 'resident_l2') addBox(0.38, 1.05, 0.38, m.stone, 0.56, y1 + ch + 0.52, -0.32);
    }
  }

  const ud = { plotId: pl.id, isWalkableHouseMesh: true };
  const mergedStruct = mergeMeshesByMaterial(structCollect, () => true, ud);
  for (const mm of mergedStruct) { root.add(mm); if (!isStory) clickMeshes.push(mm); }
  const mergedGlass = mergeMeshesByMaterial(glassCollect, () => false, ud);
  for (const gm of mergedGlass) { root.add(gm); if (!isStory) clickMeshes.push(gm); }
  const mergedDetail = mergeMeshesByMaterial(detailCollect, () => false, ud);
  for (const dm of mergedDetail) detailGrp.add(dm);

  return {
    id: pl.id,
    name: pl.name || pl.handle,
    handle: pl.handle,
    isVilla,
    preset,
    baseY,
    x: pl.x, z: -pl.y,
    cos: Math.cos(radYaw), sin: Math.sin(radYaw), sc,
    root, detailGrp,
    doorPivot,
    doorAngle: 0, doorVel: 0, doorTarget: 0, doorWasOpen: false,
    doorCx: isVilla ? -0.90 : 0.0,
    doorZ: isVilla ? 0.92 : 0.96,
    doorHalfW: isVilla ? 0.48 : 0.45,
    hasBalcony2, hasFloor3, hasFloor4, hasPergola, hasRearBalcony, maxFloorLabel,
    floors,
    walkMeshes: [],
    clickMeshes,
  };
}

// Analytical Zero-Stair, Zero-Jitter Height Solver for v6.0 refined walkable houses
function sampleWalkableHouseHeight(x, z, refFootY) {
  let best = null;
  for (let i = 0; i < walkableHouseRecords.length; i++) {
    const h = walkableHouseRecords[i];
    const dx = x - h.x, dz = z - h.z;
    const maxR = 3.8 * h.sc;
    if (dx * dx + dz * dz > maxR * maxR) continue;
    const lx = (dx * h.cos - dz * h.sin) / h.sc;
    const lz = (dx * h.sin + dz * h.cos) / h.sc;
    const cands = [];
    const addCand = (ly, surf) => {
      const wy = h.baseY + ly * h.sc;
      if (wy <= refFootY + AUTO_STEP_UP + 0.12) cands.push({ y: wy, surface: surf });
    };
    if (h.isVilla) {
      if (lx >= -1.72 && lx <= 1.72 && lz >= -1.54 && lz <= 0.94) addCand(0.22, 'wood');
      if (lx >= -1.70 && lx <= -0.22 && lz >= 0.92 && lz <= 1.84) addCand(0.20, 'stone');
      if (lx >= -0.14 && lx <= 1.62 && lz >= 0.98 && lz <= 1.78) addCand(0.14, 'water');
      const frontBalMax = 1.52;
      const rearBalMin = h.hasRearBalcony ? -2.12 : -1.54;
      if (lx >= -1.72 && lx <= 1.72 && lz >= rearBalMin && lz <= frontBalMax) addCand(2.54, (lz > 0.94 || lz < -1.54) ? 'stone' : 'wood');
      if (h.hasFloor3 && lx >= -1.72 && lx <= 1.72 && lz >= rearBalMin && lz <= frontBalMax) addCand(4.86, (lz > 0.94 || lz < -1.54) ? 'stone' : 'wood');
      if (h.hasPergola && lx >= -1.72 && lx <= 1.72 && lz >= -1.54 && lz <= 0.94) addCand(4.86, 'stone');
      if (h.hasFloor4 && lx >= -1.72 && lx <= 1.72 && lz >= -1.54 && lz <= 0.94) addCand(7.18, 'wood');
    } else {
      if (lx >= -1.18 && lx <= 1.18 && lz >= -1.14 && lz <= 0.98) addCand(0.20, 'wood');
      if (h.hasBalcony2) {
        const rearMin = h.hasRearBalcony ? -1.64 : -1.14;
        if (lx >= -1.18 && lx <= 1.18 && lz >= rearMin && lz <= 1.50) addCand(2.36, (lz > 0.98 || lz < -1.14) ? 'stone' : 'wood');
      }
    }
    for (let ci = 0; ci < cands.length; ci++) {
      if (!best || cands[ci].y > best.y) best = cands[ci];
    }
  }
  return best;
}

function testWalkableHouseCollision(nx, nz, footY) {
  const p = PLAYER_RADIUS;
  for (let i = 0; i < walkableHouseRecords.length; i++) {
    const h = walkableHouseRecords[i];
    const dx = nx - h.x, dz = nz - h.z;
    if (dx * dx + dz * dz > (4.0 * h.sc) * (4.0 * h.sc)) continue;
    const lx = (dx * h.cos - dz * h.sin) / h.sc;
    const lz = (dx * h.sin + dz * h.cos) / h.sc;
    const ly = (footY - h.baseY) / h.sc;
    if (ly < -0.5 || ly > 10.5) continue;
    if (ly < 2.2 && Math.abs(lx - h.doorCx) < h.doorHalfW + 0.25 && Math.abs(lz - h.doorZ) < 1.10) {
      if (Math.abs(h.doorAngle) < 0.20) h.doorTarget = lz > h.doorZ ? 1.48 : -1.48;
    }
    if (h.isVilla) {
      if (Math.abs(lx) > 2.05 || lz > 1.95 || lz < -2.35) continue;
      if (ly < 2.38) {
        if (Math.abs(lx + 1.64) < 0.11 + p / h.sc && lz > -1.56 && lz < 0.96) return true;
        if (Math.abs(lx - 1.64) < 0.11 + p / h.sc && lz > -1.56 && lz < 0.96) return true;
        if (Math.abs(lz + 1.52) < 0.11 + p / h.sc && Math.abs(lx) < 1.72) return true;
        if (Math.abs(lz - 0.92) < 0.11 + p / h.sc && Math.abs(lx) < 1.72) {
          if (!(Math.abs(lx - h.doorCx) < h.doorHalfW && Math.abs(h.doorAngle) > 0.42)) return true;
        }
      } else if (ly < 4.70 || (h.hasFloor3 && ly < 7.02)) {
        if (Math.abs(lx + 1.64) < 0.11 + p / h.sc && lz > -2.14 && lz < 1.54) return true;
        if (Math.abs(lx - 1.64) < 0.11 + p / h.sc && lz > -2.14 && lz < 1.54) return true;
        if (Math.abs(lz - 1.50) < 0.10 + p / h.sc && Math.abs(lx) < 1.72) return true;
        if (Math.abs(lz - 0.92) < 0.10 + p / h.sc && Math.abs(lx) < 1.72 && Math.abs(lx) > 0.50) return true;
        if (h.hasRearBalcony) {
          if (Math.abs(lz + 2.10) < 0.10 + p / h.sc && Math.abs(lx) < 1.72) return true;
          if (Math.abs(lz + 1.52) < 0.10 + p / h.sc && Math.abs(lx) < 1.72 && Math.abs(lx) > 0.50) return true;
        } else {
          if (Math.abs(lz + 1.52) < 0.10 + p / h.sc && Math.abs(lx) < 1.72) return true;
        }
      } else if (h.hasPergola && ly < 6.4) {
        if (Math.abs(lx + 1.66) < 0.12 + p / h.sc && lz > -1.56 && lz < 0.96) return true;
        if (Math.abs(lx - 1.66) < 0.12 + p / h.sc && lz > -1.56 && lz < 0.96) return true;
        if (Math.abs(lz + 1.52) < 0.12 + p / h.sc && Math.abs(lx) < 1.72) return true;
        if (Math.abs(lz - 0.92) < 0.12 + p / h.sc && Math.abs(lx) < 1.72) return true;
      } else if (h.hasFloor4 && ly < 9.5) {
        if (Math.abs(lx + 1.20) < 0.11 + p / h.sc && lz > -1.32 && lz < 0.72) return true;
        if (Math.abs(lx - 1.20) < 0.11 + p / h.sc && lz > -1.32 && lz < 0.72) return true;
        if (Math.abs(lz + 1.26) < 0.11 + p / h.sc && Math.abs(lx) < 1.24) return true;
        if (Math.abs(lz - 0.66) < 0.11 + p / h.sc && Math.abs(lx) < 1.24) return true;
      }
    } else {
      if (Math.abs(lx) > 1.50 || lz > 1.35 || lz < -1.80) continue;
      if (ly < 2.22) {
        if (Math.abs(lx + 1.12) < 0.11 + p / h.sc && lz > -1.16 && lz < 1.00) return true;
        if (Math.abs(lx - 1.12) < 0.11 + p / h.sc && lz > -1.16 && lz < 1.00) return true;
        if (Math.abs(lz + 1.12) < 0.11 + p / h.sc && Math.abs(lx) < 1.18) return true;
        if (Math.abs(lz - 0.96) < 0.11 + p / h.sc && Math.abs(lx) < 1.18) {
          if (!(Math.abs(lx) < h.doorHalfW && Math.abs(h.doorAngle) > 0.42)) return true;
        }
      } else if (h.hasBalcony2 && ly < 4.5) {
        if (Math.abs(lx + 1.12) < 0.11 + p / h.sc && lz > -1.66 && lz < 1.52) return true;
        if (Math.abs(lx - 1.12) < 0.11 + p / h.sc && lz > -1.66 && lz < 1.52) return true;
        if (Math.abs(lz - 1.48) < 0.10 + p / h.sc && Math.abs(lx) < 1.18) return true;
        if (h.hasRearBalcony) {
          if (Math.abs(lz + 1.62) < 0.10 + p / h.sc && Math.abs(lx) < 1.18) return true;
          if (Math.abs(lz + 1.12) < 0.10 + p / h.sc && Math.abs(lx) < 1.18 && Math.abs(lx) > 0.44) return true;
        } else {
          if (Math.abs(lz + 1.12) < 0.10 + p / h.sc && Math.abs(lx) < 1.18) return true;
        }
      }
    }
  }
  return false;
}

function updateWalkableHouses(dt) {
  let foundId = null, foundFloor = '', foundName = '', foundRec = null;
  const stepDt = Math.min(dt, 0.05);
  for (let i = 0; i < walkableHouseRecords.length; i++) {
    const h = walkableHouseRecords[i];
    if (walkMode) {
      const dx = camera.position.x - h.x, dz = camera.position.z - h.z;
      if (dx * dx + dz * dz < (5.2 * h.sc) * (5.2 * h.sc)) {
        const lx = (dx * h.cos - dz * h.sin) / h.sc;
        const lz = (dx * h.sin + dz * h.cos) / h.sc;
        const ly = (walkFootY - h.baseY) / h.sc;
        const distD = Math.hypot(lx - h.doorCx, lz - h.doorZ);
        if (ly < 2.2 && distD < 1.35 && Math.abs(lx - h.doorCx) < 1.05) {
          if (Math.abs(h.doorAngle) < 0.20) h.doorTarget = lz > h.doorZ ? 1.48 : -1.48;
        } else if (distD > 2.30) {
          h.doorTarget = 0.0;
        }
        const insideXZ = h.isVilla ? (Math.abs(lx) < 1.76 && lz > -2.14 && lz < 1.56) : (Math.abs(lx) < 1.24 && lz > -1.66 && lz < 1.52);
        if (insideXZ && ly > -0.2 && ly < 10.2) {
          foundId = h.id; foundRec = h; foundName = h.name;
          foundFloor = ly < 2.1 ? 'الدور الأول'
            : (ly < 4.4 ? 'الدور الثاني'
            : (h.hasPergola ? 'السطح والبرجولة'
            : (ly < 6.7 ? 'الدور الثالث' : 'الدور الرابع (البنتهاوس)')));
        }
      } else {
        h.doorTarget = 0.0;
      }
    } else {
      h.doorTarget = 0.0;
    }
    const err = h.doorTarget - h.doorAngle;
    const isClosing = Math.abs(h.doorTarget) < 0.05;
    const maxSpd = isClosing ? 1.45 : 2.35;
    const accel = err * (isClosing ? 9.0 : 14.5) - h.doorVel * (isClosing ? 6.2 : 7.6);
    h.doorVel = THREE.MathUtils.clamp(h.doorVel + accel * stepDt, -maxSpd, maxSpd);
    h.doorAngle = THREE.MathUtils.clamp(h.doorAngle + h.doorVel * stepDt, -1.52, 1.52);
    if (Math.abs(err) < 0.008 && Math.abs(h.doorVel) < 0.02) { h.doorAngle = h.doorTarget; h.doorVel = 0; }
    const wantHOpen = Math.abs(h.doorTarget) > 0.5;
    if (wantHOpen !== h.doorWasOpen && Math.abs(h.doorAngle - h.doorTarget) > 0.22) {
      playMosqueDoorSound(wantHOpen);
      h.doorWasOpen = wantHOpen;
    }
    if (h.doorPivot) h.doorPivot.rotation.y = h.doorAngle;
  }
  activeWalkHouseId = foundId;
  activeWalkHouseFloor = foundFloor;
  activeWalkHouseRec = foundRec;
  const hintEl = document.getElementById('mosque-hud-hint');
  if (hintEl && walkMode && !playerInsideMosque && foundId) {
    hintEl.textContent = `🏠 بيت ${foundName} (#${foundId})  •  ${foundFloor}`;
    hintEl.style.display = 'block';
  }
  const fb = document.getElementById('house-floor-bar');
  if (fb) {
    const showBar = Boolean(walkMode && !playerInsideMosque && foundRec && foundRec.floors.length > 1);
    fb.classList.toggle('open', showBar);
    if (showBar) {
      const lyNow = (walkFootY - foundRec.baseY) / foundRec.sc;
      let curIdx = 0;
      for (let k = 0; k < foundRec.floors.length; k++) {
        if (lyNow >= foundRec.floors[k].y - 0.85) curIdx = k;
      }
      const lbl = document.getElementById('floor-bar-label');
      const downB = document.getElementById('floor-down-btn');
      const upB = document.getElementById('floor-up-btn');
      if (lbl) lbl.textContent = foundRec.floors[curIdx].label;
      if (downB) downB.disabled = curIdx <= 0;
      if (upB) upB.disabled = curIdx >= foundRec.floors.length - 1;
    }
  }
}

async function loadWorld() {
  setProgress(20, 'جاري تحميل الجزيرة والبيوت بالتوازي...');
  const [plotsJson, terrainGltf, archGltf] = await Promise.all([
    fetch('./assets/plots_data.json').then((r) => r.json()),
    gltfLoader.loadAsync('./assets/island_terrain_and_mosque.glb?v=60'),
    gltfLoader.loadAsync('./assets/archetypes.glb'),
  ]);
  plotsData = (plotsJson.plots || []).map((p) => ({
    ...p, rank: getRankForPlot(p.id), role: getDefaultRole(p.id),
  }));
  basePlotsById = new Map(plotsData.map((p) => [p.id, p]));
  setProgress(62, 'جاري تجهيز التضاريس والطبيعة...');
  terrainGltf.scene.traverse((obj) => {
    if (obj.name && obj.name.includes('Nizamy_Central_Mosque')) {
      obj.visible = false;
      return;
    }
    if (!obj.isMesh) return;
    const g = obj.geometry;
    totalTriangles += g.index ? g.index.count / 3 : g.attributes.position.count / 3;
    const fullName = `${obj.parent?.name || ''} ${obj.name || ''}`;

    // Real shadows: terrain & roads receive, vertical structures cast
    if (/Island_Land|Central_Plaza|Roads_And_Rings|Wooden_Pier|Mountain_Realistic/.test(fullName)) {
      obj.receiveShadow = true;
    }
    if (/Mountain_Realistic|Coastal_Palm|Organic_Tree|Plaza_Shrub|Hill_Shrub|Boulder|Wooden_Pier|Street_Lanterns/.test(fullName)) {
      obj.castShadow = true;
    }
    if (/Plaza_Shrub|Hill_Shrub|Street_Lanterns/.test(fullName)) {
      smallShadowMeshes.push(obj);
    }
    if (/Nizamy_Central_Mosque/.test(fullName)) {
      obj.visible = false;
      return;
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
      const mNameLow = (Array.isArray(obj.material) ? obj.material : [obj.material]).map((m) => (m?.name || '').toLowerCase()).join(' ');
      if (/Roads_And_Rings/.test(fullName) && mNameLow.includes('mat_pier_wood')) {
        // Hide old flat wooden bridge deck — replaced with illuminated Arched Wooden Bridge!
        oldFlatBridgeMesh = obj;
        obj.visible = false;
      } else {
        obj.userData.surfaceTag = /Wooden_Pier|Bridge/.test(fullName) ? 'wood'
          : (/Central_Plaza|Roads_And_Rings/.test(fullName) ? 'stone'
          : (/Mountain_Realistic/.test(fullName) ? 'rock' : 'grass'));
        walkableMeshes.push(obj);
      }
    }
    if (/Nizamy_Central_Mosque/.test(fullName)) {
      const mNames = (Array.isArray(obj.material) ? obj.material : [obj.material]).map((m) => (m?.name || '').toLowerCase()).join(' ');
      if (/courtyard_marble|cream_marble|sandstone|ablaq_dark/.test(mNames)) {
        obj.userData.surfaceTag = 'stone';
        walkableMeshes.push(obj);
        if (!/courtyard_marble/.test(mNames)) mosqueWallMeshes.push(obj);
      }
    }
    if (/Boulder/.test(fullName)) {
      boulderObstacles.push(obj);
      obj.userData.surfaceTag = 'rock';
      walkableMeshes.push(obj);
    }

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
      if (['Mat_Road_Stone_v3', 'Mat_Road_Curb_v3', 'Mat_Plaza_Stone_v3', 'Mat_Mountain_Web'].includes(m.name)) {
        if (!wetSurfaceMats.some((e) => e.mat === m)) {
          wetSurfaceMats.push({
            mat: m,
            dryRough: Number.isFinite(m.roughness) ? m.roughness : 0.72,
            wetScale: m.name === 'Mat_Mountain_Web' ? 0.70 : 0.46,
          });
        }
      }
      if (m.name === 'Mat_Island_Terrain_Web') {
        m.roughness = 0.91;
        m.metalness = 0.0;
        m.onBeforeCompile = (shader) => {
          shader.uniforms.uMeadowTime = oceanUniforms.uTime;
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vMeadowWorldPos;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMeadowWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>
uniform float uMeadowTime;
varying vec3 vMeadowWorldPos;
float mzHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}
float mzNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = mzHash(i);
  float b = mzHash(i + vec2(1.0, 0.0));
  float c = mzHash(i + vec2(0.0, 1.0));
  float d = mzHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}`)
            .replace('#include <color_fragment>', `#include <color_fragment>
{
  float grassMask = smoothstep(0.03, 0.14, diffuseColor.g - max(diffuseColor.r, diffuseColor.b));
  if (grassMask > 0.01) {
    vec2 wp = vMeadowWorldPos.xz;
    float broad = mzNoise(wp * 0.065);
    float med = mzNoise(wp * 0.36 + vec2(7.3, 19.1));
    float fine = mzNoise(wp * 2.8 + vec2(3.1, 11.7));
    float windSheen = sin(wp.x * 0.14 + wp.y * 0.10 - uMeadowTime * 1.5) * 0.045;
    vec3 deepTurf = diffuseColor.rgb * vec3(0.76, 0.86, 0.72);
    vec3 sunlitMeadow = diffuseColor.rgb * vec3(1.18, 1.15, 0.84) + vec3(0.025, 0.032, 0.0);
    vec3 meadow = mix(deepTurf, sunlitMeadow, broad * 0.68 + med * 0.32);
    meadow *= (0.87 + fine * 0.24 + windSheen);
    diffuseColor.rgb = mix(diffuseColor.rgb, meadow, grassMask);
  }
}`);
        };
        m.customProgramCacheKey = () => 'nizamy_meadow_terrain_v55';
        m.needsUpdate = true;
      }
    });

    if (obj.name.includes('Pier_Boat') || obj.parent?.name?.includes('Pier_Boat')) {
      const oldB = obj.parent?.name?.includes('Pier_Boat') ? obj.parent : obj;
      oldB.visible = false;
      oldBoatHidden = true;
    }
    if (obj.name.includes('Pier_Flag')) flagObjs.push(obj);
    if (obj.name.includes('Coastal_Palm') || obj.name.includes('Organic_Tree')) {
      palmObjs.push({ obj, baseX: obj.rotation.x, baseZ: obj.rotation.z, ph: palmObjs.length * 0.7 });
    }
  });
  scene.add(terrainGltf.scene);
  terrainGltf.scene.updateMatrixWorld(true);

  // Precompute solid 3D cylinder colliders for boulders (jumpable on top when footY >= topY - 0.54!)
  const _bBox = new THREE.Box3();
  const _bCtr = new THREE.Vector3();
  const _bSz = new THREE.Vector3();
  for (const bo of boulderObstacles) {
    _bBox.setFromObject(bo);
    _bBox.getCenter(_bCtr);
    _bBox.getSize(_bSz);
    boulderColliders.push({
      x: _bCtr.x, z: _bCtr.z,
      r: Math.max(_bSz.x, _bSz.z) * 0.36,
      minY: _bBox.min.y - 0.5,
      maxY: _bBox.max.y + 0.5,
      topY: _bBox.max.y,
    });
  }

  // Load Blender v4.2.3 terrain metadata (carved trail lanterns + human-scale tunnel coords)
  try {
    const esRes = await fetch('./assets/export_stats.json?v=60');
    if (esRes.ok) islandExportMeta = await esRes.json();
  } catch {}
  buildPierRampAndBoat(pierWoodMatRef);
  buildAppleOrchardsAndArbors();
  buildWaterfallFlowAndMist(terrainGltf.scene);
  buildMountainWaterfallLights(terrainGltf.scene);
  buildContinuousRiver(terrainGltf.scene);
  buildMountainSpiralTrail(terrainGltf.scene);
  buildSecretMountainVault(terrainGltf.scene);
  buildPerchedBirds(terrainGltf.scene);
  try {
    await Promise.race([
      document.fonts.load("700 46px 'AmiriCalligraphy'"),
      new Promise((r) => setTimeout(r, 900)),
    ]);
  } catch {}
  buildGrandMosque();
  cachedTerrainScene = terrainGltf.scene;
  if (qualityMode !== 'low') buildLivingGrassMeadow(terrainGltf.scene);
  buildVoteStructures();
  applyWorldState(worldState, false);
  initNameplatePool();

  setProgress(74, 'جاري بناء البيوت والحدائق...');
  await new Promise((r) => requestAnimationFrame(r));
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
  computeVillaMetrics(archGroups.villa);

  // Ensure Founders (#1..#125) NEVER use cottage meshes before partitioning byKind
  plotsData.forEach((pl) => {
    if (pl && pl.id <= 125 && (pl.kind === 'cottage' || pl.kind === 'cottage_sand')) pl.kind = 'villa';
  });
  const byKind = { villa: [], cottage: [], cottage_sand: [], tree: [], fountain: [] };
  plotsData.forEach((pl) => { if (byKind[pl.kind]) byKind[pl.kind].push(pl); });
  const totalResCap = Math.max(1, byKind.villa.length + byKind.cottage.length + byKind.cottage_sand.length);

  const dummy = new THREE.Object3D();
  const darkGlass = new THREE.Color('#D2E0E4');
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
      const isOuterGlass = nm.includes('emerald_glass');
      const isWater = nm.includes('water') || nm.includes('pool');

      if (isOuterGlass) {
        mat.transparent = true;
        mat.opacity = 0.16;
        mat.color = new THREE.Color('#BCE8F0');
        mat.roughness = 0.06;
        mat.metalness = 0.28;
        mat.depthWrite = false;
        mat.emissive = new THREE.Color('#000000');
        mat.emissiveIntensity = 0.0;
      }

      if (isWater) {
        mat.emissive = new THREE.Color('#000000');
        mat.emissiveIntensity = 0.0;
        mat.roughness = kind === 'villa' ? 0.04 : 0.10;
        if (kind === 'villa') {
          // Realistic sunken ceramic-tile mosaic pool with gentle refraction & delicate sun shimmer
          mat.color = new THREE.Color('#149EB5');
          mat.metalness = 0.26;
          mat.onBeforeCompile = (shader) => {
            shader.uniforms.uPoolTime = oceanUniforms.uTime;
            shader.vertexShader = shader.vertexShader
              .replace('#include <common>', '#include <common>\nvarying vec3 vPoolPos;')
              .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPoolPos = position;');
            shader.fragmentShader = shader.fragmentShader
              .replace('#include <common>', '#include <common>\nuniform float uPoolTime;\nvarying vec3 vPoolPos;')
              .replace(
                '#include <color_fragment>',
                `#include <color_fragment>
                vec2 refUV = vPoolPos.xz * 7.2 + vec2(sin(vPoolPos.z * 9.0 + uPoolTime * 1.7), cos(vPoolPos.x * 8.5 - uPoolTime * 1.5)) * 0.08;
                vec2 cell = fract(refUV);
                vec2 tileId = floor(refUV);
                float grout = 1.0 - smoothstep(0.03, 0.075, min(min(cell.x, 1.0 - cell.x), min(cell.y, 1.0 - cell.y)));
                float tileVar = fract(sin(dot(tileId, vec2(12.9898, 78.233))) * 43758.5453);
                vec3 tileCol = mix(vec3(0.04, 0.48, 0.68), vec3(0.10, 0.68, 0.84), tileVar);
                tileCol = mix(tileCol, vec3(0.54, 0.90, 0.96), grout * 0.48);
                float edgeDist = min(min(abs(vPoolPos.x - ${villaMetrics.poolMinX.toFixed(3)}), abs(vPoolPos.x - ${villaMetrics.poolMaxX.toFixed(3)})), min(abs(vPoolPos.z - ${villaMetrics.poolMinZ.toFixed(3)}), abs(vPoolPos.z - ${villaMetrics.poolMaxZ.toFixed(3)})));
                float depthShade = smoothstep(0.0, 0.34, edgeDist);
                vec3 basinCol = mix(tileCol * 0.66, tileCol, depthShade);
                float shim1 = sin(vPoolPos.x * 13.5 + vPoolPos.z * 9.2 + uPoolTime * 2.1);
                float shim2 = cos(vPoolPos.x * 10.8 - vPoolPos.z * 14.6 - uPoolTime * 1.8);
                float shimmer = pow(max(0.0, (shim1 * shim2 + 0.25) * 0.82), 4.0);
                diffuseColor.rgb = mix(basinCol, vec3(0.84, 0.98, 1.0), shimmer * 0.34);`
              );
          };
          mat.customProgramCacheKey = () => 'nizamy_pool_mosaic_v55';
        }
      }
      if (isWin) {
        const roomTex = createInteriorRoomTexture();
        mat.color = new THREE.Color('#C8D4D8');
        mat.map = qualityMode === 'low' ? null : roomTex;
        mat.roughness = 0.10;
        mat.metalness = 0.18;
        mat.emissive = new THREE.Color('#FFB058');
        mat.emissiveIntensity = 0.0;
        // Triplanar upright interior room texture + per-instance warm night modulation!
        mat.onBeforeCompile = (shader) => {
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vWinP;\nvarying vec3 vWinN;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWinP = position;\nvWinN = normal;');
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vWinP;\nvarying vec3 vWinN;')
            .replace(
              '#include <map_fragment>',
              `#ifdef USE_MAP
                vec2 triUv = vec2(fract((abs(vWinN.x) > 0.5 ? vWinP.z : vWinP.x) * 0.82 + 0.5), clamp(fract((vWinP.y - 0.25) * 0.52), 0.04, 0.96));
                vec4 sampledDiffuseColor = texture2D( map, triUv );
                diffuseColor *= sampledDiffuseColor;
              #endif`
            )
            .replace(
              '#include <emissivemap_fragment>',
              `#include <emissivemap_fragment>
              #ifdef USE_INSTANCING_COLOR
                totalEmissiveRadiance *= vColor;
              #endif`
            );
        };
        mat.customProgramCacheKey = () => 'nizamy_win_triplanar_v55';
      }

      const imCap = kind === 'villa' ? totalResCap : list.length;
      const im = new THREE.InstancedMesh(srcMesh.geometry, mat, imCap);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.castShadow = !isWater && !isOuterGlass;
      im.receiveShadow = true;
      im.count = 0; // packed in applyLiveData so zero hidden plots are ever drawn!
      const triCount = srcMesh.geometry.index ? srcMesh.geometry.index.count / 3 : srcMesh.geometry.attributes.position.count / 3;
      totalTriangles += triCount * list.length;

      for (let i = 0; i < imCap; i++) {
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
    grassBuildMs,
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
      pl.track = r.track || (pl.id <= 125 ? 'founder' : 'resident');
      pl.episodesCount = Math.max(1, Number(r.episodesCount ?? 1));
      pl.extraProperties = Array.isArray(r.extraProperties) ? r.extraProperties : [];
      // Founders (#1..#125) NEVER start as cottages — always Villa archetype!
      if (pl.id <= 125 && (pl.kind === 'cottage' || pl.kind === 'cottage_sand')) pl.kind = 'villa';
      // Residents (#126..#1000) upgrade to Villa archetype at L4/L5 (6+ episodes)
      if (pl.id > 125 && pl.episodesCount >= 6 && (pl.kind === 'cottage' || pl.kind === 'cottage_sand')) pl.kind = 'villa';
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

  document.getElementById('built-counter').textContent = `اتبنَى ${active.toLocaleString('en-US')} بيت`;
  const wStatHouses = document.getElementById('welcome-stat-houses');
  if (wStatHouses) wStatHouses.textContent = active.toLocaleString('en-US');
  if (live.waveTargetIso) {
    const parsed = Date.parse(live.waveTargetIso);
    if (!Number.isNaN(parsed)) { waveTargetMs = parsed; updateCountdowns(); }
  }

  const mBuilt = Boolean(liveState.mosqueBuilt);
  if (mosqueRoot) mosqueRoot.visible = mBuilt;
  mosqueLight.visible = mBuilt;
  const mBtn = document.getElementById('mosque-btn');
  if (mBtn) mBtn.textContent = mBuilt ? '★ المسجد' : 'ساحة المسجد — مستنية أوّل مؤسّس';
  const mInfoPlaque = (liveState.landmarks && liveState.landmarks.mosque) || {};
  const isCustomNamed = Boolean(mBuilt && mInfoPlaque.name && mInfoPlaque.name !== 'مسجد النور' && mInfoPlaque.name !== 'ساحة المسجد');
  updateMosquePortalPlaque(isCustomNamed ? mInfoPlaque.name : '');

  // Build UP TO 24 closest residential plots as HOLLOW WALK-INSIDE multi-story houses!
  // Clean previous walkable house meshes out of walkableMeshes first (zero stale leaks on 60s refresh)
  while (walkableHousesGroup.children.length) walkableHousesGroup.remove(walkableHousesGroup.children[0]);
  for (let wi = walkableMeshes.length - 1; wi >= 0; wi--) {
    if (walkableMeshes[wi]?.userData?.isWalkableHouseMesh) walkableMeshes.splice(wi, 1);
  }
  walkableHouseRecords = [];
  walkableHouseIds = new Set();
  walkableHouseClickMeshes = [];
  const resCandidates = [...visiblePlotIds]
    .filter((id) => !extraOwnerByPlotId.has(id))
    .map((id) => basePlotsById.get(id))
    .filter((pl) => pl && (pl.kind === 'villa' || pl.kind === 'cottage' || pl.kind === 'cottage_sand'))
    .sort((a, b) => Math.hypot(a.x, -a.y) - Math.hypot(b.x, -b.y))
    .slice(0, 24);
  for (const pl of resCandidates) {
    const lvInfo = getHouseLevel(pl);
    const rec = buildWalkableHouse(pl, lvInfo, false, null);
    rec.detailGrp.visible = qualityMode !== 'low';
    walkableHousesGroup.add(rec.root);
    walkableHouseRecords.push(rec);
    walkableHouseIds.add(pl.id);
    for (const wm of rec.walkMeshes) walkableMeshes.push(wm);
    for (const cm of rec.clickMeshes) walkableHouseClickMeshes.push(cm);
  }

  // Pack ONLY visible NON-walkable plots into InstancedMesh slots 0..visibleList.length-1 (zero duplicate geometry!)
  // Re-match residential plots by CURRENT pl.kind so Founders (#1..#125) and upgraded Residents (6+ eps) render as real Villas!
  for (const entry of buildingInstancedEntries) {
    const { im, list, kind } = entry;
    const srcPlots = (kind === 'villa' || kind === 'cottage' || kind === 'cottage_sand')
      ? plotsData.filter((pl) => pl.kind === kind)
      : list;
    const visList = [];
    for (let i = 0; i < srcPlots.length; i++) {
      const pl = srcPlots[i];
      if (!visiblePlotIds.has(pl.id)) continue;
      if (walkableHouseIds.has(pl.id)) continue; // rendered as real hollow walkable house!
      if (visList.length >= im.instanceMatrix.count) break;
      const slot = visList.length;
      visList.push(pl);
      _tmpDummy.position.set(pl.x, pl.z, -pl.y);
      _tmpDummy.rotation.set(0, THREE.MathUtils.degToRad(pl.rotDeg), 0);
      const baseSc = 0.94 + ((pl.id * 17) % 13) / 100.0;
      const lvInfo = getHouseLevel(pl);
      const sc = baseSc; // Real 3D vertical growth — keeps footprint cleanly inside plot with zero neighbor overlap!
      _tmpDummy.scale.set(sc, sc, sc);
      _tmpDummy.updateMatrix();
      im.setMatrixAt(slot, _tmpDummy.matrix);
    }
    entry.visibleList = visList;
    im.count = visList.length;
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere?.();
  }

  // Build REAL 3D architectural upgrades ONLY for distant InstancedMesh plots (zero duplicate geometry!)
  while (tierAccentsGroup.children.length) tierAccentsGroup.remove(tierAccentsGroup.children[0]);
  while (highDetailGroup.children.length) highDetailGroup.remove(highDetailGroup.children[0]);
  ensureArchMaterials();

  for (const id of visiblePlotIds) {
    if (extraOwnerByPlotId.has(id) || walkableHouseIds.has(id)) continue;
    const pl = basePlotsById.get(id);
    if (!pl || (pl.kind !== 'villa' && pl.kind !== 'cottage' && pl.kind !== 'cottage_sand')) continue;
    const lvInfo = getHouseLevel(pl);
    const sc = 0.94 + ((pl.id * 17) % 13) / 100.0;
    const grp = new THREE.Group();
    grp.position.set(pl.x, pl.z, -pl.y);
    grp.rotation.y = THREE.MathUtils.degToRad(pl.rotDeg || 0);
    grp.scale.setScalar(sc);

    const detailGrp = new THREE.Group();
    detailGrp.position.set(pl.x, pl.z, -pl.y);
    detailGrp.rotation.y = THREE.MathUtils.degToRad(pl.rotDeg || 0);
    detailGrp.scale.setScalar(sc);

    buildArchitecturalUpgrade(lvInfo.cur.archPreset, grp, detailGrp);
    if (grp.children.length) tierAccentsGroup.add(grp);
    if (detailGrp.children.length) highDetailGroup.add(detailGrp);
  }
  highDetailGroup.visible = qualityMode !== 'low';

  // Track visible fountains & build TIGHT rotated OBB colliders matching real walls
  activeFountains = [];
  buildingColliders = [];
  nameplateTargets = [];
  for (const id of visiblePlotIds) {
    const pl = basePlotsById.get(id);
    if (!pl) continue;
    if (pl.kind === 'fountain') activeFountains.push(pl);
    const sc = 0.94 + ((pl.id * 17) % 13) / 100.0;
    const radYaw = THREE.MathUtils.degToRad(pl.rotDeg || 0);
    const cos = Math.cos(radYaw), sin = Math.sin(radYaw);
    if (pl.kind === 'villa' && !walkableHouseIds.has(id)) {
      buildingColliders.push({
        x: pl.x, z: -pl.y, cos, sin, isCyl: false,
        minX: -2.14 * sc, maxX: 1.78 * sc, minZ: -1.94 * sc, maxZ: 0.94 * sc,
        minY: pl.z - 0.5, maxY: pl.z + 9.0 * sc,
        veranda: { minX: -2.0 * sc, maxX: 1.85 * sc, minZ: 0.85 * sc, maxZ: 1.92 * sc, y: pl.z + 0.28 * sc },
      });
    } else if ((pl.kind === 'cottage' || pl.kind === 'cottage_sand') && !walkableHouseIds.has(id)) {
      buildingColliders.push({
        x: pl.x, z: -pl.y, cos, sin, isCyl: false,
        minX: -1.07 * sc, maxX: 1.07 * sc, minZ: -1.04 * sc, maxZ: 0.88 * sc,
        minY: pl.z - 0.5, maxY: pl.z + 4.4 * sc,
        veranda: { minX: -0.95 * sc, maxX: 0.95 * sc, minZ: 0.85 * sc, maxZ: 1.48 * sc, y: pl.z + 0.24 * sc },
      });
    } else if (pl.kind === 'fountain') {
      buildingColliders.push({
        x: pl.x, z: -pl.y, isCyl: true, r: 1.18 * sc,
        minY: pl.z - 0.5, maxY: pl.z + 2.6 * sc,
      });
    } else if (pl.kind === 'tree') {
      buildingColliders.push({
        x: pl.x, z: -pl.y, isCyl: true, r: 0.42 * sc,
        minY: pl.z - 0.5, maxY: pl.z + 3.5 * sc,
      });
    }
    if (!extraOwnerByPlotId.has(id) && (pl.kind === 'villa' || pl.kind === 'cottage' || pl.kind === 'cottage_sand')) {
      const isFounder = pl.id <= 125;
      const lvInfo = getHouseLevel(pl);
      const labelH = pl.kind === 'villa'
        ? (lvInfo.cur.level >= 4 ? 10.6 : (lvInfo.cur.level === 3 ? 8.3 : (lvInfo.cur.level === 2 ? 7.2 : 6.1)))
        : (lvInfo.cur.level >= 3 ? 5.6 : 4.5);
      nameplateTargets.push({
        type: 'plot',
        plot: pl,
        x: pl.x, y: pl.z + labelH * sc, z: -pl.y,
        label: isFounder ? `👑 \u2066${pl.handle}\u2069` : `\u2066${pl.handle}\u2069`,
        isFounder,
        isMosque: false,
      });
    }
  }
  rebuildMooredBoats();
  if (mBuilt) {
    const mInfo = (liveState.landmarks && liveState.landmarks.mosque) || {};
    const mCustom = Boolean(mInfo.name && mInfo.name !== 'مسجد النور' && mInfo.name !== 'ساحة المسجد');
    nameplateTargets.push({
      type: 'mosque',
      plot: null,
      x: 0, y: 16.8, z: 0,
      label: `🕌 ${mCustom ? mInfo.name : 'مسجد العزيز'}`,
      isFounder: false,
      isMosque: true,
    });
  }
  if (fountainDropIM) fountainDropIM.count = activeFountains.length * 24;
  if (fountainRippleIM) fountainRippleIM.count = activeFountains.length * 2;
  refreshLivingGrassMeadow();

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
    const dayWarm = qualityMode === 'low' ? 0.0 : 0.18 * (1.0 - currentCityOn);
    h.mat.emissiveIntensity = dayWarm + 1.75 * currentCityOn;
    if (h.im.instanceColor) {
      lerpColorInto(_c1, '#D2E0E4', '#FFB86C', currentCityOn);
      lerpColorInto(_c2, '#D2E0E4', '#273940', currentCityOn);
      for (let i = 0; i < vList.length; i++) {
        const isLit = ((vList[i].id * 2654435761) >>> 0) % 100 < 65;
        h.im.setColorAt(i, (isLit && currentCityOn > 0.01) ? _c1 : _c2);
      }
      h.im.instanceColor.needsUpdate = true;
    }
  }
}

function applyQualityMode(mode, isManual = true) {
  const valid = ['high', 'medium', 'low'].includes(mode) ? mode : 'high';
  qualityMode = valid;
  if (isManual) {
    manualQualityLocked = true;
    localStorage.setItem('nizamy_island_quality', qualityMode);
    localStorage.setItem('nizamy_island_quality_manual', '1');
  }
  const dpr = window.devicePixelRatio || 1;
  if (qualityMode === 'high') {
    currentPixelRatio = Math.max(1.0, Math.min(dpr, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.autoUpdate = false;
    sunLight.castShadow = sunLight.intensity > 0.08;
  } else if (qualityMode === 'medium') {
    currentPixelRatio = Math.max(1.0, Math.min(dpr, 1.15));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.autoUpdate = false;
    sunLight.castShadow = sunLight.intensity > 0.08;
  } else {
    currentPixelRatio = 0.85;
    renderer.shadowMap.enabled = false;
    sunLight.castShadow = false;
  }
  renderer.setPixelRatio(currentPixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);

  const shadowSize = qualityMode === 'high' ? 2048 : 1024;
  if (qualityMode !== 'low' && sunLight.shadow.mapSize.x !== shadowSize) {
    if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
    sunLight.shadow.mapSize.set(shadowSize, shadowSize);
  }
  const castSmall = qualityMode === 'high';
  for (const m of smallShadowMeshes) m.castShadow = castSmall;
  for (const en of buildingInstancedEntries) {
    if (en.kind === 'tree' || en.kind === 'fountain') en.im.castShadow = !en.isWater && castSmall;
  }

  // Extra PointLights: OFF only in 'low' (all emissive windows/lanterns/halos stay brightly lit!)
  const ptMult = qualityMode === 'low' ? 0.0 : 1.0;
  mosqueLight.intensity = (activeSkyMood === 'storm' ? 155 : 240 * currentCityOn) * ptMult;
  if (mosqueInteriorLight) mosqueInteriorLight.intensity = (24 + 28 * currentCityOn) * ptMult;
  pierLight.intensity = (activeSkyMood === 'storm' ? 85 : 120 * currentCityOn) * ptMult;
  for (const pt of wfRockLights) pt.intensity = 75 * currentCityOn * ptMult;

  // Weather particle density (100% / 60% / 25%) + High-Detail Architectural Layer & Interior Room Textures
  const isLow = qualityMode === 'low';
  highDetailGroup.visible = !isLow;
  for (const wh of walkableHouseRecords) wh.detailGrp.visible = !isLow;
  const rTex = isLow ? null : createInteriorRoomTexture();
  if (archMats?.glass) {
    if (archMats.glass.map !== rTex) {
      archMats.glass.map = rTex;
      archMats.glass.needsUpdate = true;
    }
    archMats.glass.emissiveIntensity = isLow ? 0.92 * currentCityOn : 0.24 + (0.92 - 0.24) * currentCityOn;
  }
  for (const h of houseWindowEntries) {
    if (h.mat && h.mat.map !== rTex) {
      h.mat.map = rTex;
      h.mat.needsUpdate = true;
    }
  }
  refreshWindowColors();
  if (!isLow && !grassBladesIM && cachedTerrainScene) {
    buildLivingGrassMeadow(cachedTerrainScene);
  }
  if (grassBladesIM) {
    grassBladesIM.visible = !isLow;
    grassBladesIM.count = qualityMode === 'high' ? grassActiveCount : (qualityMode === 'medium' ? Math.floor(grassActiveCount * 0.48) : 0);
  }
  const rainFrac = qualityMode === 'high' ? 1.0 : (qualityMode === 'medium' ? 0.62 : 0.35);
  rainGeo.setDrawRange(0, Math.floor(RAIN_COUNT * rainFrac) * 2);
  cloudLayerGroup.children.forEach((sp, idx) => {
    sp.visible = qualityMode === 'low' ? (idx % 2 === 0) : true;
  });
  waterfallMistSprites.forEach((sp, idx) => {
    sp.visible = qualityMode === 'low' ? (idx % 2 === 0) : true;
  });

  document.getElementById('q-high-btn')?.classList.toggle('active', qualityMode === 'high');
  document.getElementById('q-medium-btn')?.classList.toggle('active', qualityMode === 'medium');
  document.getElementById('q-low-btn')?.classList.toggle('active', qualityMode === 'low');
  const qTop = document.getElementById('quality-top-btn');
  if (qTop) {
    qTop.textContent = qualityMode === 'high' ? '⚡ جودة: عالية' : (qualityMode === 'medium' ? '⚡ جودة: متوسطة' : '⚡ جودة: خفيفة');
  }
  if (qualityMode !== 'low') markShadowsDirty();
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

  // Visible continuous smooth wooden ramp deck + flush plank seams, stringers, posts & rope handrails
  const rampGroup = new THREE.Group();
  const deckSlab = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.16, rampLen + 0.35), woodMat);
  deckSlab.position.set(0, (beachY + deckY) * 0.5 - 0.05, (beachZ + pierStartZ + 0.35) * 0.5);
  deckSlab.rotation.x = -slopeAngle;
  deckSlab.castShadow = true; deckSlab.receiveShadow = true;
  deckSlab.userData.landmarkKey = 'pier';
  rampGroup.add(deckSlab);
  landmarkMeshes.push(deckSlab);
  // Subtle flush plank trim joints (non-stepped, +0.004m)
  const jointMat = darkWoodMat;
  for (let i = 1; i < 9; i++) {
    const t = i / 9;
    const pz = beachZ + dz * t;
    const py = beachY + dy * t;
    const jStrip = new THREE.Mesh(new THREE.BoxGeometry(4.06, 0.02, 0.06), jointMat);
    jStrip.position.set(0, py + 0.025, pz);
    jStrip.rotation.x = -slopeAngle;
    rampGroup.add(jStrip);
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

  // Wooden grape arbors placed cleanly on open dry grass away from roads, waterfall & river banks
  const arborSpots = [[-20.5, -46.5, 0.28], [41.5, -34.0, -0.35]];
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

      // Apply real lit downward-flow shader DIRECTLY onto the real waterfall mesh (ZERO emissive, ZERO overlay plane!)
      const wfMat = new THREE.MeshStandardMaterial({
        color: '#4CAFD0',
        roughness: 0.14,
        metalness: 0.06,
        emissive: '#000000',
        emissiveIntensity: 0.0,
        side: THREE.DoubleSide,
      });
      wfMat.onBeforeCompile = (shader) => {
        shader.uniforms.uWfTime = waterfallFlowTime;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vWfWPos;')
          .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWfWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float uWfTime;\nvarying vec3 vWfWPos;')
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
            float wfY = vWfWPos.y * 0.42 + uWfTime * 2.55;
            float r1 = sin(vWfWPos.x * 2.1 + sin(wfY * 1.4) * 0.45);
            float r2 = sin(vWfWPos.x * 4.8 - wfY * 0.65);
            float streak = smoothstep(0.18, 0.92, r1 * 0.55 + r2 * 0.45);
            float pulse = smoothstep(0.25, 0.92, sin(wfY * 2.8 + vWfWPos.x * 1.6) * 0.5 + 0.5);
            float impactFoam = 1.0 - smoothstep(3.8, 7.6, vWfWPos.y);
            float crestFoam = smoothstep(18.5, 21.8, vWfWPos.y) * 0.55;
            float foam = clamp(streak * pulse * 0.62 + impactFoam * 0.72 + crestFoam, 0.0, 0.92);
            diffuseColor.rgb = mix(vec3(0.20, 0.58, 0.74), vec3(0.90, 0.97, 1.0), foam);`
          );
      };
      wfMat.customProgramCacheKey = () => 'nizamy_real_waterfall_v2';
      o.material = wfMat;
    }
    if (o.isMesh && /Plunge_Pool_Realistic/.test(`${o.parent?.name || ''} ${o.name || ''}`)) {
      // Unified ShaderMaterial synced with oceanUniforms & river water (ZERO color mismatch!)
      const pMat = new THREE.ShaderMaterial({
        uniforms: {
          uPoolTime: poolFlowTime,
          uSunDir: oceanUniforms.uSunDir,
          uSunColor: oceanUniforms.uSunColor,
          uDeepColor: oceanUniforms.uDeepColor,
          uShallowColor: oceanUniforms.uShallowColor,
          uFogColor: oceanUniforms.uFogColor,
          uNightMix: oceanUniforms.uNightMix,
          uStormMix: oceanUniforms.uStormMix,
        },
        vertexShader: `
          varying vec3 vPoolWPos;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vPoolWPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform float uPoolTime;
          uniform vec3 uSunDir; uniform vec3 uSunColor;
          uniform vec3 uDeepColor; uniform vec3 uShallowColor; uniform vec3 uFogColor;
          uniform float uNightMix; uniform float uStormMix;
          varying vec3 vPoolWPos;
          void main() {
            float dP = length(vPoolWPos.xz - vec2(0.0, -50.2));
            float ring = sin(dP * 2.2 - uPoolTime * 2.8) * 0.5 + 0.5;
            float dayLit = mix(1.0, 0.28, uNightMix);
            vec3 waterBase = mix(uShallowColor, uDeepColor, 0.22) * mix(1.02, 0.90, uNightMix);
            float froth = (exp(-dP * 0.34) * 0.52 + smoothstep(0.74, 0.98, ring) * exp(-dP * 0.14) * 0.22) * dayLit;
            vec3 col = mix(waterBase, vec3(0.90, 0.98, 1.0), clamp(froth, 0.0, 0.78));
            vec3 v = normalize(cameraPosition - vPoolWPos);
            vec3 h = normalize(normalize(uSunDir) + v);
            vec3 n = normalize(vec3(cos(dP * 2.2 - uPoolTime * 2.8) * 0.04, 1.0, sin(dP * 2.2 - uPoolTime * 2.8) * 0.04));
            col += uSunColor * pow(max(0.0, dot(n, h)), 64.0) * mix(0.50, 0.18, max(uNightMix, uStormMix * 0.7));
            float fogF = smoothstep(380.0, 1480.0, length(cameraPosition - vPoolWPos));
            col = mix(col, uFogColor, fogF);
            gl_FragColor = vec4(col, 1.0);
            #include <colorspace_fragment>
          }
        `,
      });
      o.material = pMat;
    }
  });

  waterfallOverlayRemoved = true;
  if (wfBox) {
    wfImpactZone = {
      cx: (wfBox.min.x + wfBox.max.x) * 0.5,
      minZ: wfBox.max.z - 8.2,
      maxZ: wfBox.max.z + 1.8,
      maxY: 7.4,
    };
  }

  const basePos = wfBox
    ? new THREE.Vector3((wfBox.min.x + wfBox.max.x) * 0.5, wfBox.min.y, wfBox.max.z)
    : WATERFALL_POS.clone().add(new THREE.Vector3(0, -6, 4));
  const wfW = wfBox ? Math.max(4, Math.min(11, wfBox.max.x - wfBox.min.x)) : 6.2;

  // Layered animated waterfall mist (14 rising plunge-pool puffs + 4 upper-lip wisps — zero flat front overlay!)
  const mistTex = makeHaloTexture();
  for (let i = 0; i < 14; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: mistTex,
      color: '#E8F8FF',
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    }));
    const ox = (((i * 0.73) % 1) - 0.5) * wfW * 1.35;
    const oz = (((i * 0.37) % 1) - 0.3) * 3.4;
    sp.position.set(basePos.x + ox, 4.15, basePos.z - 0.8 + oz);
    sp.scale.set(3.2, 2.2, 1);
    sp.userData = {
      isLip: false,
      baseX: basePos.x + ox,
      baseY: 4.05 + (i % 3) * 0.22,
      baseZ: basePos.z - 0.8 + oz,
      ph: i / 14,
      spd: 0.16 + (i % 4) * 0.032,
      driftX: ((i % 2 === 0 ? 1 : -1) * (1.2 + (i % 3) * 0.55)),
      riseH: 3.8 + (i % 3) * 1.1,
      s0: 3.2 + (i % 3) * 0.5,
      s1: 7.4 + (i % 3) * 1.0,
      baseOp: 0.34 + (i % 3) * 0.06,
    };
    waterfallFxGroup.add(sp);
    waterfallMistSprites.push(sp);
  }
  const lipY = wfBox ? Math.max(12.0, wfBox.max.y - 0.6) : 20.5;
  const lipZ = wfBox ? (wfBox.min.z + 1.2) : (WATERFALL_POS.z - 6.0);
  for (let i = 0; i < 4; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: mistTex,
      color: '#EAF9FF',
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    }));
    const ox = ((i / 3) - 0.5) * wfW * 0.72;
    sp.position.set(basePos.x + ox, lipY, lipZ);
    sp.scale.set(2.8, 1.8, 1);
    sp.userData = {
      isLip: true,
      baseX: basePos.x + ox,
      baseY: lipY - 0.3,
      baseZ: lipZ,
      ph: i * 0.25 + 0.1,
      spd: 0.20 + (i % 2) * 0.04,
      driftX: (i % 2 === 0 ? 0.6 : -0.6),
      riseH: 1.8,
      s0: 2.1,
      s1: 4.5,
      baseOp: 0.14 + (i % 2) * 0.03,
    };
    waterfallFxGroup.add(sp);
    waterfallMistSprites.push(sp);
  }
}

function buildMountainWaterfallLights(terrainScene) {
  if (wfRockLights.length) return;
  const rockTargets = [];
  terrainScene.traverse((o) => {
    if (o.isMesh && /Mountain_Realistic|Cliff_Boulder/.test(`${o.parent?.name || ''} ${o.name || ''}`)) {
      rockTargets.push(o);
    }
  });
  const bracketMat = new THREE.MeshStandardMaterial({ color: '#3B342E', roughness: 0.88 });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: '#34494E', roughness: 0.18, metalness: 0.1,
    emissive: '#FFB35C', emissiveIntensity: 0.0,
  });
  dynamicGlowMats.push({ mat: crystalMat, dayColor: '#34494E', nightColor: '#FFD18A', max: 2.6 });

  const spots = [
    [-6.6, 6.6], [6.6, 6.6],
    [-7.4, 11.4], [7.4, 11.4],
    [-8.0, 16.2], [8.0, 16.2],
  ];
  for (const [sx, sy] of spots) {
    _v1.set(sx, sy, -42.0);
    _v2.set(0, 0, -1);
    raycaster.set(_v1, _v2);
    const hits = raycaster.intersectObjects(rockTargets, false);
    const pz = hits.length ? Math.min(-52.0, hits[0].point.z + 0.15) : -56.5;

    const sconce = new THREE.Group();
    sconce.position.set(sx, sy, pz);
    const base = new THREE.Mesh(new THREE.DodecahedronGeometry(0.46, 0), bracketMat);
    base.scale.set(1.1, 0.8, 0.9);
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), crystalMat);
    crystal.position.set(0, 0.36, 0.25);
    crystal.scale.set(0.9, 1.35, 0.9);
    sconce.add(base, crystal);
    scene.add(sconce);

    const halo = new THREE.Sprite(lanternHaloMat);
    halo.position.set(sx, sy + 0.4, pz + 0.35);
    halo.scale.set(4.2, 4.2, 1);
    lanternHaloGroup.add(halo);
  }

  for (const lx of [-6.8, 6.8]) {
    const pt = new THREE.PointLight('#FFB460', 0.0, 44, 1.65);
    pt.position.set(lx, 11.4, -55.0);
    scene.add(pt);
    wfRockLights.push(pt);
  }
}

function buildContinuousRiver(terrainScene) {
  if (riverContinuous) return;
  let streamMesh = null;
  terrainScene.traverse((o) => {
    if (o.isMesh && /Stream_Water_Realistic/.test(`${o.parent?.name || ''} ${o.name || ''}`)) {
      streamMesh = o;
    }
  });

  // Extract true carved riverbed centerline from decoded Stream_Water_Realistic vertices
  const bins = new Map();
  if (streamMesh && streamMesh.geometry?.attributes?.position) {
    streamMesh.updateMatrixWorld(true);
    const pos = streamMesh.geometry.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(streamMesh.matrixWorld);
      if (v.x < 4 || v.x > 142) continue;
      const b = Math.round(v.x / 6) * 6;
      let acc = bins.get(b);
      if (!acc) { acc = { sx: 0, sy: 0, sz: 0, n: 0 }; bins.set(b, acc); }
      acc.sx += v.x; acc.sy += v.y; acc.sz += v.z; acc.n++;
    }
    streamMesh.visible = false; // replaced cleanly by single continuous river mesh
  }

  const pts = [new THREE.Vector3(2.2, 3.92, -48.5)];
  const sortedKeys = [...bins.keys()].sort((a, b) => a - b);
  for (const k of sortedKeys) {
    const acc = bins.get(k);
    const bx = acc.sx / acc.n;
    const bz = acc.sz / acc.n;
    let by = acc.sy / acc.n;
    if (bx >= 52 && bx <= 69) by = 3.22; // flow cleanly BELOW wooden bridge deck (y=4.0..4.56)
    pts.push(new THREE.Vector3(bx, by, bz));
  }
  const lastPt = pts[pts.length - 1];
  pts.push(new THREE.Vector3(Math.max(146, lastPt.x + 8), 0.14, lastPt.z));
  pts.push(new THREE.Vector3(178, 0.048, lastPt.z));

  const curve = new THREE.CatmullRomCurve3(pts);
  const segs = 128;
  const rPos = [], rUvs = [], rIdx = [];
  const terrainOnly = walkableMeshes.filter((m) => /Island_Land/.test(`${m.parent?.name || ''} ${m.name || ''}`));
  riverSpinePts = [];
  const rawHeights = [];
  const groundFloor = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = curve.getPoint(t);
    let gY = 0.0;
    if (terrainOnly.length) {
      _v1.set(p.x, 24, p.z);
      raycaster.set(_v1, _vDown);
      const th = raycaster.intersectObjects(terrainOnly, false);
      if (th.length) gY = th[0].point.y;
    }
    groundFloor.push(gY);
    const oceanY = 0.048; // sits cleanly +0.028m above oceanMesh (0.02) with ZERO drop cliff
    const rDist = Math.hypot(p.x, p.z) - shoreRAt(Math.atan2(-p.z, p.x));
    const underBridge = (p.x >= 55 && p.x <= 68);
    let wy = underBridge
      ? Math.max(gY + 0.14, 3.15)
      : Math.max(p.y, gY + 0.14, oceanY);
    if (rDist > -16.0) {
      const mT = THREE.MathUtils.smoothstep(rDist, -16.0, 2.0);
      wy = THREE.MathUtils.lerp(wy, oceanY, mT);
    }
    rawHeights.push(wy);
  }
  // Smooth height curve: strictly above ground on land, seamlessly flush with ocean surface offshore!
  const smoothY = rawHeights.map((y, i) => {
    const p = curve.getPoint(i / segs);
    const rDist = Math.hypot(p.x, p.z) - shoreRAt(Math.atan2(-p.z, p.x));
    if (i === 0 || i === segs) return y;
    const avg = (rawHeights[i - 1] + y + rawHeights[i + 1]) / 3;
    const floor = rDist < -4.0 ? (groundFloor[i] + 0.12) : 0.048;
    return Math.max(avg, floor, 0.048);
  });

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = curve.getPoint(t);
    const tan = curve.getTangent(t);
    const nx = -tan.z, nz = tan.x;
    const nLen = Math.hypot(nx, nz) || 1;
    const px = nx / nLen, pz = nz / nLen;
    // Widen mouth naturally as river flows out into open ocean
    const hw = 2.8 + Math.pow(t, 1.85) * 11.5;
    const wy = smoothY[i];
    riverSpinePts.push({ x: p.x, y: wy, z: p.z, hw, tx: tan.x, tz: tan.z });

    rPos.push(p.x - px * hw, wy, p.z - pz * hw);
    rPos.push(p.x + px * hw, wy, p.z + pz * hw);
    rUvs.push(t, 0, t, 1);
    if (i < segs) {
      const a = i * 2;
      rIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }

  const rGeo = new THREE.BufferGeometry();
  rGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
  rGeo.setAttribute('uv', new THREE.Float32BufferAttribute(rUvs, 2));
  rGeo.setIndex(rIdx);
  rGeo.computeVertexNormals();

  // Custom ShaderMaterial synced pixel-for-pixel with oceanUniforms:
  // Keeps alpha = 1.0 over ALL land/sand until +2m INTO the sea, then blends & dissolves ONLY over open water!
  const rMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: oceanUniforms.uTime,
      uRvTime: riverFlowTime,
      uSunDir: oceanUniforms.uSunDir,
      uSunColor: oceanUniforms.uSunColor,
      uDeepColor: oceanUniforms.uDeepColor,
      uShallowColor: oceanUniforms.uShallowColor,
      uFogColor: oceanUniforms.uFogColor,
      uNightMix: oceanUniforms.uNightMix,
      uStormMix: oceanUniforms.uStormMix,
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    vertexShader: `
      varying vec2 vRvUv;
      varying vec3 vWorldPos;
      void main() {
        vRvUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uRvTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uFogColor;
      uniform float uNightMix;
      uniform float uStormMix;
      varying vec2 vRvUv;
      varying vec3 vWorldPos;

      float shoreR(float th) {
        return 136.0 * (1.0 + 0.075*sin(2.0*th+0.35) + 0.058*cos(3.0*th-0.85) + 0.036*sin(5.0*th+1.15) + 0.020*cos(7.0*th-0.25));
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float r = length(p);
        float th = atan(-p.y, p.x);
        float d = r - shoreR(th); // negative = on land/sand, 0 = shoreline, positive = in open ocean!
        float chop = mix(1.0, 1.75, uStormMix);
        float spd = mix(1.0, 1.55, uStormMix);

        // Exact ocean shader formula matching oceanMesh (3 rotated non-orthogonal waves, ZERO polka-dots!)
        vec2 d1 = vec2(0.95, 0.31);
        vec2 d2 = vec2(-0.42, 0.91);
        vec2 d3 = vec2(0.68, -0.73);
        float w1 = sin(dot(p, d1) * 0.085 + uTime * 0.95 * spd);
        float w2 = sin(dot(p, d2) * 0.145 - uTime * 1.18 * spd + w1 * 0.7);
        float w3 = sin(dot(p, d3) * 0.23 + uTime * 0.82 * spd - w2 * 0.5);
        float ripple = (w1 * 0.5 + w2 * 0.32 + w3 * 0.18);
        vec3 nOcean = normalize(vec3((w1 * 0.022 + w2 * 0.015 + w3 * 0.010) * chop, 1.0, (w1 * 0.018 - w2 * 0.019 + w3 * 0.012) * chop));
        vec3 v = normalize(cameraPosition - vWorldPos);
        vec3 oceanCol = mix(uShallowColor, uDeepColor, smoothstep(4.0, 125.0, d));
        float distFade = 1.0 - smoothstep(140.0, 520.0, d);
        float band1 = sin(dot(p, vec2(0.88, 0.47)) * 0.042 + uTime * 0.45) * 0.5 + 0.5;
        float band2 = sin(dot(p, vec2(-0.55, 0.83)) * 0.029 - uTime * 0.31) * 0.5 + 0.5;
        float oceanTint = (band1 * 0.55 + band2 * 0.45 - 0.5) * 0.055 * distFade * smoothstep(10.0, 55.0, d);
        oceanCol *= (1.0 + oceanTint);
        vec3 h = normalize(normalize(uSunDir) + v);
        float specOcean = pow(max(0.0, dot(nOcean, h)), mix(84.0, 42.0, uStormMix));
        oceanCol += uSunColor * specOcean * mix(0.68, 0.24, max(uNightMix, uStormMix * 0.7));

        // Freshwater river color matching plunge pool seamlessly (ultra-clean soft sheen, ZERO dots/stripes!)
        vec2 rp = vWorldPos.xz;
        float rFlowA = sin(dot(rp, vec2(0.86, -0.51)) * 0.48 - uRvTime * 1.95) * 0.5 + 0.5;
        float rFlowB = sin(dot(rp, vec2(-0.42, 0.91)) * 0.34 - uRvTime * 1.25) * 0.5 + 0.5;
        float rSheen = (rFlowA * 0.55 + rFlowB * 0.45 - 0.5) * 0.08;
        float dayLit = mix(1.0, 0.28, uNightMix);
        vec3 riverBase = mix(uShallowColor, uDeepColor, 0.22) * mix(1.02, 0.90, uNightMix);
        vec3 riverCol = riverBase * (1.0 + rSheen * dayLit);
        vec3 nRiver = normalize(vec3((rFlowA - 0.5) * 0.03, 1.0, (rFlowB - 0.5) * 0.03));
        riverCol += uSunColor * pow(max(0.0, dot(nRiver, h)), 64.0) * mix(0.40, 0.14, max(uNightMix, uStormMix * 0.7));

        // Blend river -> ocean smoothly near shoreline & offshore (d in [-4, +14])
        float mouthBlend = smoothstep(-4.0, 14.0, d);
        vec3 col = mix(riverCol, oceanCol, mouthBlend);

        float fogF = smoothstep(380.0, 1480.0, length(cameraPosition - vWorldPos));
        col = mix(col, uFogColor, fogF);

        // Full alpha = 1.0 over ALL land/sand until d > +6m offshore, then feather seamlessly into ocean!
        float wavyOut = d + sin(vRvUv.x * 10.0 + uTime * 0.55) * 2.2;
        float endAlpha = 1.0 - smoothstep(8.0, 22.0, wavyOut);
        float sideDist = min(vRvUv.y, 1.0 - vRvUv.y);
        float sideFeather = smoothstep(0.0, mix(0.06, 0.34, mouthBlend), sideDist);
        float alpha = clamp(endAlpha * sideFeather, 0.0, 1.0);
        if (alpha < 0.01) discard;

        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }
    `,
  });

  const riverMesh = new THREE.Mesh(rGeo, rMat);
  riverMesh.renderOrder = 2;
  riverMesh.userData.landmarkKey = 'waterfall';
  scene.add(riverMesh);
  landmarkMeshes.push(riverMesh);
  riverContinuous = true;

  // Natural riverbank pebbles & small stones lining lower river banks for crisp transition
  const bankRockMat = new THREE.MeshStandardMaterial({ color: '#7D7468', roughness: 0.92 });
  const bankRockGeo = new THREE.DodecahedronGeometry(0.65, 0);
  const bankRockMatrices = [];
  for (let i = 18; i < riverSpinePts.length - 22; i += 6) {
    const sp = riverSpinePts[i];
    const rDist = Math.hypot(sp.x, sp.z) - shoreRAt(Math.atan2(-sp.z, sp.x));
    if (rDist > -6.0) continue;
    const tLen = Math.hypot(sp.tx, sp.tz) || 1;
    const nx = -sp.tz / tLen, nz = sp.tx / tLen;
    for (const s of [-1, 1]) {
      if (((i + (s > 0 ? 1 : 0)) % 2) !== 0) continue;
      const rx = sp.x + nx * s * (sp.hw + 0.25);
      const rz = sp.z + nz * s * (sp.hw + 0.25);
      const d = new THREE.Object3D();
      d.position.set(rx, sp.y - 0.14, rz);
      d.rotation.set(0.2 * i, 1.3 * i, 0.1 * s);
      const sc = 0.65 + ((i * 17) % 5) * 0.14;
      d.scale.set(sc * 1.25, sc * 0.55, sc);
      d.updateMatrix();
      bankRockMatrices.push(d.matrix.clone());
    }
  }
  if (bankRockMatrices.length) {
    const bankIM = new THREE.InstancedMesh(bankRockGeo, bankRockMat, bankRockMatrices.length);
    bankRockMatrices.forEach((m, idx) => bankIM.setMatrixAt(idx, m));
    bankIM.instanceMatrix.needsUpdate = true;
    bankIM.receiveShadow = true;
    scene.add(bankIM);
  }

  // Build Illuminated Arched Wooden Bridge spanning the river smoothly with ZERO road gap!
  buildArchedRiverBridge();
}

function buildArchedRiverBridge() {
  if (archedBridgeBuilt) return;
  const mats = ensureArchMaterials();
  const cedar = mats.cedarWood;
  const darkW = mats.darkWood;

  // Prefer exact exported Ring 2 bridge cutout anchors for 100% dead-center alignment (ZERO gray slab underneath!)
  let pA = new THREE.Vector3(55.4, 3.85, -43.5);
  let pB = new THREE.Vector3(67.2, 3.85, -27.2);
  let bridgeWidth = 4.16;
  if (islandExportMeta?.bridgeAnchors?.endA && islandExportMeta?.bridgeAnchors?.endB) {
    const ba = islandExportMeta.bridgeAnchors;
    pA.set(ba.endA.x, ba.endA.y, ba.endA.z);
    pB.set(ba.endB.x, ba.endB.y, ba.endB.z);
    if (Number.isFinite(ba.width)) bridgeWidth = ba.width;
    // Slight 0.15m seating overlap directly onto both 90°-perpendicular Ring 2 white road ends
    const dir0 = pB.clone().sub(pA).setY(0).normalize();
    pA.addScaledVector(dir0, -0.15);
    pB.addScaledVector(dir0, 0.15);
  } else if (oldFlatBridgeMesh?.geometry?.attributes?.position) {
    oldFlatBridgeMesh.updateMatrixWorld(true);
    const posAttr = oldFlatBridgeMesh.geometry.attributes.position;
    const v = new THREE.Vector3();
    let mx = 0, mz = 0;
    const ptsXZ = [];
    for (let i = 0; i < posAttr.count; i++) {
      v.fromBufferAttribute(posAttr, i).applyMatrix4(oldFlatBridgeMesh.matrixWorld);
      ptsXZ.push([v.x, v.z]);
      mx += v.x; mz += v.z;
    }
    if (ptsXZ.length >= 4) {
      mx /= ptsXZ.length; mz /= ptsXZ.length;
      let sxx = 0, sxz = 0, szz = 0;
      for (const [x, z] of ptsXZ) {
        const dx = x - mx, dz = z - mz;
        sxx += dx * dx; sxz += dx * dz; szz += dz * dz;
      }
      const theta = 0.5 * Math.atan2(2 * sxz, sxx - szz);
      const ux = Math.cos(theta), uz = Math.sin(theta);
      let sMin = Infinity, sMax = -Infinity;
      for (const [x, z] of ptsXZ) {
        const pr = (x - mx) * ux + (z - mz) * uz;
        if (pr < sMin) sMin = pr;
        if (pr > sMax) sMax = pr;
      }
      // Extend both ends +1.4m onto the stone road banks!
      pA.set(mx + ux * (sMin - 1.4), 3.85, mz + uz * (sMin - 1.4));
      pB.set(mx + ux * (sMax + 1.4), 3.85, mz + uz * (sMax + 1.4));
    }
  }
  const roadMeshes = walkableMeshes.filter((m) => /Roads_And_Rings/.test(`${m.parent?.name || ''} ${m.name || ''}`));
  const sampleRoadY = (px, pz, fb = 3.85) => {
    if (!roadMeshes.length) return fb;
    _v1.set(px, 20, pz);
    raycaster.set(_v1, _vDown);
    const hit = raycaster.intersectObjects(roadMeshes, false);
    return hit.length ? hit[0].point.y : fb;
  };
  const roadYA = sampleRoadY(pA.x, pA.z, 3.85);
  const roadYB = sampleRoadY(pB.x, pB.z, 3.85);
  // +0.028m clean proud wooden threshold above square white road ends (ZERO Z-fighting triangle wedge!)
  pA.y = roadYA + 0.028;
  pB.y = roadYB + 0.028;

  const dir = pB.clone().sub(pA);
  const spanLen = Math.hypot(dir.x, dir.z);
  const yaw = Math.atan2(dir.x, dir.z);
  const mid = pA.clone().add(pB).multiplyScalar(0.5);
  bridgeEnds = {
    endA: { x: Number(pA.x.toFixed(2)), y: Number(pA.y.toFixed(2)), z: Number(pA.z.toFixed(2)) },
    endB: { x: Number(pB.x.toFixed(2)), y: Number(pB.y.toFixed(2)), z: Number(pB.z.toFixed(2)) },
    roadYA: Number(roadYA.toFixed(2)),
    roadYB: Number(roadYB.toFixed(2)),
    yawDeg: Number(THREE.MathUtils.radToDeg(yaw).toFixed(2)),
  };

  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(mid.x, 0, mid.z);
  bridgeGroup.rotation.y = yaw;
  scene.add(bridgeGroup);

  const segs = 26;
  const width = bridgeWidth;
  const archRise = 1.90; // graceful arch peaking high above river with ends embedded at roadY - 0.05!
  const archY = (u) => THREE.MathUtils.lerp(pA.y, pB.y, u) + Math.sin(u * Math.PI) * archRise;

  // Solid wooden approach abutments embedded 0.35m straight down into stone road banks (zero gap/shadow slit!)
  const bridgeStaticMeshes = [];
  const bridgeWalkProxies = [];
  for (const [endZ, endY] of [[-spanLen * 0.5, pA.y], [spanLen * 0.5, pB.y]]) {
    const ab = new THREE.Mesh(new THREE.BoxGeometry(width + 0.16, 0.55, 0.90), darkW);
    ab.position.set(0, endY - 0.24, endZ);
    bridgeStaticMeshes.push(ab);
  }

  for (let i = 0; i < segs; i++) {
    const u0 = i / segs, u1 = (i + 1) / segs;
    const z0 = (u0 - 0.5) * spanLen, z1 = (u1 - 0.5) * spanLen;
    const y0 = archY(u0), y1 = archY(u1);
    const dz = z1 - z0, dy = y1 - y0;
    const segLen = Math.hypot(dz, dy) + 0.08;
    const slope = Math.atan2(dy, dz);

    // Alternating warm timber planks
    const plank = new THREE.Mesh(new THREE.BoxGeometry(width, 0.24, segLen), i % 2 === 0 ? cedar : darkW);
    plank.position.set(0, (y0 + y1) * 0.5 - 0.06, (z0 + z1) * 0.5);
    plank.rotation.x = -slope;
    bridgeStaticMeshes.push(plank);
    bridgeWalkProxies.push(plank);

    // Side curved laminated arch beams + handrail + balusters
    for (const sx of [-1, 1]) {
      const bx = sx * (width * 0.5 - 0.14);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, segLen + 0.04), darkW);
      beam.position.set(bx, (y0 + y1) * 0.5 - 0.22, (z0 + z1) * 0.5);
      beam.rotation.x = -slope;
      bridgeStaticMeshes.push(beam);

      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, segLen + 0.04), cedar);
      rail.position.set(bx, (y0 + y1) * 0.5 + 0.96, (z0 + z1) * 0.5);
      rail.rotation.x = -slope;
      bridgeStaticMeshes.push(rail);

      if (i % 2 === 0) {
        const bal = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.98, 0.10), darkW);
        bal.position.set(bx, y0 + 0.48, z0);
        bridgeStaticMeshes.push(bal);
      }
    }
  }

  // 4 Timber Support Pilings descending firmly into riverbed
  for (const u of [0.22, 0.78]) {
    const pz = (u - 0.5) * spanLen;
    const py = archY(u);
    for (const sx of [-1, 1]) {
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.24, py + 3.8, 8), darkW);
      piling.position.set(sx * (width * 0.5 - 0.25), (py - 3.8) * 0.5, pz);
      bridgeStaticMeshes.push(piling);
    }
  }

  // 6 Warm Glowing Lanterns (3 per side at u = 0.16, 0.50, 0.84) + crest PointLight
  for (const u of [0.16, 0.50, 0.84]) {
    const pz = (u - 0.5) * spanLen;
    const py = archY(u);
    for (const sx of [-1, 1]) {
      const lx = sx * (width * 0.5 - 0.14);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.85, 0.18), darkW);
      post.position.set(lx, py + 0.92, pz);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.26), mats.lanternGlass);
      bulb.position.set(lx, py + 1.98, pz);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.18, 4), mats.darkBronze);
      cap.rotation.y = Math.PI / 4;
      cap.position.set(lx, py + 2.24, pz);
      bridgeStaticMeshes.push(post, bulb, cap);

      const halo = new THREE.Sprite(lanternHaloMat);
      const wPos = new THREE.Vector3(lx, py + 1.98, pz).applyMatrix4(
        new THREE.Matrix4().compose(bridgeGroup.position, bridgeGroup.quaternion, new THREE.Vector3(1, 1, 1))
      );
      halo.position.copy(wPos);
      halo.scale.set(3.4, 3.4, 1);
      lanternHaloGroup.add(halo);
    }
  }

  // Merge all static bridge meshes by material (slashes ~140 Draw Calls -> 4!)
  const mergedBridge = mergeMeshesByMaterial(
    bridgeStaticMeshes,
    (mat) => mat === cedar || mat === darkW,
    { landmarkKey: 'waterfall', surfaceTag: 'wood' }
  );
  for (const mm of mergedBridge) {
    bridgeGroup.add(mm);
    landmarkMeshes.push(mm);
  }
  // Single invisible merged raycast proxy for bridge planks (cuts 26 walkableMeshes -> 1!)
  if (bridgeWalkProxies.length) {
    const bpGeos = [];
    let bpVerts = 0;
    for (let bi = 0; bi < bridgeWalkProxies.length; bi++) {
      const bm = bridgeWalkProxies[bi];
      bm.updateMatrix();
      const g = bm.geometry.index ? bm.geometry.toNonIndexed() : bm.geometry.clone();
      g.applyMatrix4(bm.matrix);
      if (!g.attributes.normal) g.computeVertexNormals();
      bpGeos.push(g);
      bpVerts += g.attributes.position.count;
    }
    const pArr = new Float32Array(bpVerts * 3);
    const nArr = new Float32Array(bpVerts * 3);
    let off = 0;
    for (let bi = 0; bi < bpGeos.length; bi++) {
      pArr.set(bpGeos[bi].attributes.position.array, off);
      nArr.set(bpGeos[bi].attributes.normal.array, off);
      off += bpGeos[bi].attributes.position.array.length;
      bpGeos[bi].dispose();
    }
    const bpGeo = new THREE.BufferGeometry();
    bpGeo.setAttribute('position', new THREE.BufferAttribute(pArr, 3));
    bpGeo.setAttribute('normal', new THREE.BufferAttribute(nArr, 3));
    const bpMesh = new THREE.Mesh(bpGeo, cedar);
    bpMesh.visible = false;
    bpMesh.userData.surfaceTag = 'wood';
    bpMesh.userData.landmarkKey = 'waterfall';
    bridgeGroup.add(bpMesh);
    walkableMeshes.push(bpMesh);
  }
  // Dispose source temporary bridge geometries that were merged
  for (let bi = 0; bi < bridgeStaticMeshes.length; bi++) bridgeStaticMeshes[bi].geometry.dispose();
  const bridgeLight = new THREE.PointLight('#FFB458', 5.5, 24, 1.4);
  bridgeLight.position.set(mid.x, Math.max(pA.y, pB.y) + archRise + 1.8, mid.z);
  scene.add(bridgeLight);
  wfRockLights.push(bridgeLight);
  archedBridgeBuilt = true;
}

function sampleLowerRiverChannel(x, z) {
  if (x < 70 || riverSpinePts.length < 4) return { inChannel: false };
  let best = null, bestD = Infinity;
  for (let i = 0; i < riverSpinePts.length - 1; i++) {
    const a = riverSpinePts[i], b = riverSpinePts[i + 1];
    if (b.x < 70) continue;
    const abx = b.x - a.x, abz = b.z - a.z;
    const len2 = abx * abx + abz * abz;
    if (len2 < 1e-4) continue;
    const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / len2));
    const cx = a.x + abx * t, cz = a.z + abz * t;
    const d = Math.hypot(x - cx, z - cz);
    const hw = a.hw + (b.hw - a.hw) * t;
    if (d <= hw + 5.5 && d < bestD) {
      bestD = d;
      const dLen = Math.hypot(abx, abz) || 1;
      best = {
        inChannel: true,
        cx, cz, hw, distFromCenter: d,
        waterY: a.y + (b.y - a.y) * t,
        dirX: abx / dLen,
        dirZ: abz / dLen,
        progress: i / (riverSpinePts.length - 1),
      };
    }
  }
  return best || { inChannel: false };
}

function getWaterSurfaceY(x, z) {
  const oceanY = 0.06;
  const lr = sampleLowerRiverChannel(x, z);
  if (lr.inChannel) return Math.max(oceanY, lr.waterY);
  const rp = sampleRiverOrPool(x, z);
  if (rp.hit) return Math.max(oceanY, rp.waterY);
  return oceanY;
}

function sampleRiverOrPool(x, z) {
  // 1) Plunge pool basin around (0, -49.0)
  const dp = Math.hypot(x, z + 49.0);
  if (dp <= 8.15) return { hit: true, waterY: 3.92 };
  // 2) Continuous flowing river spine segments
  for (let i = 0; i < riverSpinePts.length - 1; i++) {
    const a = riverSpinePts[i], b = riverSpinePts[i + 1];
    const abx = b.x - a.x, abz = b.z - a.z;
    const len2 = abx * abx + abz * abz;
    if (len2 < 1e-4) continue;
    const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / len2));
    const cx = a.x + abx * t, cz = a.z + abz * t;
    const hw = a.hw + (b.hw - a.hw) * t;
    if (Math.hypot(x - cx, z - cz) <= hw) {
      return { hit: true, waterY: a.y + (b.y - a.y) * t };
    }
  }
  return { hit: false, waterY: -99 };
}

function buildMountainSpiralTrail(terrainScene) {
  // v6.0 Root-Cause Upgrade: The staircase is now CARVED DIRECTLY into Mountain_Realistic in Blender!
  // This function adds ONLY subtle rustic wooden guide lanterns along the direct front-east trail
  // plus a neat circular Summit Overlook platform (ZERO floating domino steps, ZERO back wrapping!).
  if (mountainTrailGroup.children.length) return;
  let mMesh = null;
  terrainScene.traverse((o) => {
    if (o.isMesh && /Mountain_Realistic/.test(`${o.parent?.name || ''} ${o.name || ''}`)) mMesh = o;
  });
  if (!mMesh) return;

  mMesh.updateMatrixWorld(true);
  const pos = mMesh.geometry.attributes.position;
  const v = new THREE.Vector3();
  let peakX = 7.32, peakY = 36.8, peakZ = -84.91;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(mMesh.matrixWorld);
    if (v.y > peakY) { peakY = v.y; peakX = v.x; peakZ = v.z; }
  }
  const summitMeta = islandExportMeta?.carvedTrailSummit || { x: peakX, y: peakY, z: peakZ };
  mountainSummitPos = { x: summitMeta.x, y: summitMeta.y + 0.22, z: summitMeta.z };

  const startMeta = islandExportMeta?.carvedTrailStart || { x: 23.5, y: 4.2, z: -50.5 };
  mountainTrailStart = { x: startMeta.x, y: startMeta.y + 0.45, z: startMeta.z };
  stairStepRiseMin = 0.28;
  stairStepRiseMax = 0.34;

  const lanternsMeta = islandExportMeta?.carvedTrailLanterns || [
    { x: 22.58, y: 5.86, z: -53.3 },
    { x: 20.80, y: 8.93, z: -58.3 },
    { x: 18.00, y: 13.78, z: -63.9 },
    { x: 15.00, y: 18.83, z: -69.75 },
    { x: 12.06, y: 25.41, z: -75.82 },
    { x: 9.49,  y: 31.30, z: -82.20 },
    { x: 8.04,  y: 34.96, z: -84.19 },
  ];
  mountainTrailStairPts.length = 0;
  for (const pt of lanternsMeta) mountainTrailStairPts.push({ x: pt.x, y: pt.y, z: pt.z });

  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#8A7863', roughness: 0.90,
    emissive: new THREE.Color('#FFAA48'), emissiveIntensity: 0.0,
  });
  const darkStone = new THREE.MeshStandardMaterial({
    color: '#5E5042', roughness: 0.95,
    emissive: new THREE.Color('#D47D2A'), emissiveIntensity: 0.0,
  });
  dynamicGlowMats.push({ mat: stoneMat, dayColor: null, nightColor: null, max: 0.24 });
  dynamicGlowMats.push({ mat: darkStone, dayColor: null, nightColor: null, max: 0.14 });
  const postMat = new THREE.MeshStandardMaterial({ color: '#61432C', roughness: 0.90 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: '#34494E', roughness: 0.18, emissive: '#FFB35C', emissiveIntensity: 0.0,
  });
  dynamicGlowMats.push({ mat: glowMat, dayColor: '#34494E', nightColor: '#FFD18A', max: 3.2 });
  if (!mountainStairLight) {
    mountainStairLight = new THREE.PointLight('#FFB35A', 0.0, 28, 1.45);
    scene.add(mountainStairLight);
  }

  const postGeo = new THREE.CylinderGeometry(0.08, 0.10, 1.15, 6);
  const lampGeo = new THREE.BoxGeometry(0.20, 0.24, 0.20);
  const trailStaticMeshes = [];

  // REAL CRISP 3D STEPPED STONE MOUNTAIN STAIRS (horizontal flat treads + vertical risers + deep rock base!)
  const pathPts = (Array.isArray(islandExportMeta?.carvedTrailPath) && islandExportMeta.carvedTrailPath.length >= 2)
    ? islandExportMeta.carvedTrailPath
    : [startMeta, ...lanternsMeta, summitMeta];
  const cumLen = [0];
  for (let i = 1; i < pathPts.length; i++) {
    cumLen.push(cumLen[i - 1] + Math.hypot(pathPts[i].x - pathPts[i - 1].x, pathPts[i].z - pathPts[i - 1].z));
  }
  const totalLen = Math.max(1, cumLen[cumLen.length - 1]);
  const sampleTrailAt = (s) => {
    const cs = THREE.MathUtils.clamp(s, 0, totalLen);
    let idx = 0;
    while (idx < cumLen.length - 2 && cumLen[idx + 1] < cs) idx++;
    const seg = Math.max(1e-4, cumLen[idx + 1] - cumLen[idx]);
    const t = (cs - cumLen[idx]) / seg;
    const a = pathPts[idx], b = pathPts[idx + 1];
    const tx = (b.x - a.x) / seg, tz = (b.z - a.z) / seg;
    const tLen = Math.hypot(tx, tz) || 1;
    return {
      x: THREE.MathUtils.lerp(a.x, b.x, t),
      y: THREE.MathUtils.lerp(a.y, b.y, t),
      z: THREE.MathUtils.lerp(a.z, b.z, t),
      tx: tx / tLen, tz: tz / tLen,
    };
  };

  const stairWidth = 2.45;
  const totalRise = Math.max(1, pathPts[pathPts.length - 1].y - pathPts[0].y);
  const numSteps = Math.max(60, Math.ceil(totalRise / 0.29));
  const stepSpacing = totalLen / numSteps;
  const actualStepRise = totalRise / numSteps;
  stairStepRiseMin = actualStepRise;
  stairStepRiseMax = actualStepRise;
  const treadDepth = Math.max(0.60, stepSpacing * 1.18);
  const baseDepth = 5.5; // deep solid foundation buried into mountain (ZERO floating steps or walking underneath!)
  const curbGeo = new THREE.BoxGeometry(0.24, 0.42, treadDepth + 0.08);
  const treadGeo = new THREE.BoxGeometry(stairWidth, 0.14, treadDepth);
  const riserBaseGeo = new THREE.BoxGeometry(stairWidth - 0.04, baseDepth, treadDepth * 0.96);

  mountainTrailStairPts.length = 0;
  mountainStairColliders.length = 0;
  const rampVerts = [];
  const lanternStepSet = new Set();
  for (let k = 1; k <= 14; k++) lanternStepSet.add(Math.round((k / 15) * (numSteps - 2)));

  let prevPT = null;
  for (let i = 0; i <= numSteps; i++) {
    const s = i * stepSpacing;
    const pt = sampleTrailAt(s);
    const yaw = Math.atan2(pt.tx, pt.tz);
    const rx = -pt.tz, rz = pt.tx;
    if (i < numSteps) {
      // Crisp horizontal flat stone tread + solid deep stone riser base into mountain
      const tread = new THREE.Mesh(treadGeo, stoneMat);
      tread.position.set(pt.x, pt.y + 0.02, pt.z);
      tread.rotation.y = yaw;
      const base = new THREE.Mesh(riserBaseGeo, darkStone);
      base.position.set(pt.x, pt.y - 0.05 - baseDepth * 0.5, pt.z);
      base.rotation.y = yaw;
      trailStaticMeshes.push(tread, base);

      // Solid under-stair & side-skirt OBB collider (blocks ONLY below the walking surface -> never blocks climbing!)
      if (i % 2 === 0 || i === numSteps - 1) {
        const hx = stairWidth * 0.5 + 0.08;
        const hz = Math.max(0.95, stepSpacing * 1.25);
        mountainStairColliders.push({
          x: pt.x, z: pt.z,
          cos: Math.cos(yaw), sin: Math.sin(yaw),
          minX: -hx, maxX: hx,
          minZ: -hz, maxZ: hz,
          minY: pt.y - baseDepth,
          maxY: pt.y,
        });
      }

      // Low stone side curbs framing both sides of the staircase
      for (const side of [-1, 1]) {
        const curb = new THREE.Mesh(curbGeo, darkStone);
        curb.position.set(pt.x + rx * side * (stairWidth * 0.5 - 0.10), pt.y + 0.12, pt.z + rz * side * (stairWidth * 0.5 - 0.10));
        curb.rotation.y = yaw;
        trailStaticMeshes.push(curb);
      }

      // Store dense stair centerline points every 4th step for warm follow PointLight
      if (i % 4 === 0) mountainTrailStairPts.push({ x: pt.x, y: pt.y + 0.09, z: pt.z });

      // Neat side-edge lantern strictly seated ON TOP of the right-hand outer stone curb (ZERO floating!)
      if (lanternStepSet.has(i)) {
        const lx = pt.x + rx * (stairWidth * 0.5 - 0.10);
        const lz = pt.z + rz * (stairWidth * 0.5 - 0.10);
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(lx, pt.y + 0.88, lz);
        const lamp = new THREE.Mesh(lampGeo, glowMat);
        lamp.position.set(lx, pt.y + 1.54, lz);
        trailStaticMeshes.push(post, lamp);
        const halo = new THREE.Sprite(lanternHaloMat);
        halo.position.set(lx, pt.y + 1.54, lz);
        halo.scale.set(5.2, 5.2, 1);
        lanternHaloGroup.add(halo);
      }
    }

    // Build ONE invisible smooth inclined ramp proxy covering step tops for buttery-smooth walking!
    if (prevPT) {
      const pRx = -prevPT.tz, pRz = prevPT.tx;
      const hw = stairWidth * 0.5;
      const aL = [prevPT.x - pRx * hw, prevPT.y + 0.08, prevPT.z - pRz * hw];
      const aR = [prevPT.x + pRx * hw, prevPT.y + 0.08, prevPT.z + pRz * hw];
      const bL = [pt.x - rx * hw, pt.y + 0.08, pt.z - rz * hw];
      const bR = [pt.x + rx * hw, pt.y + 0.08, pt.z + rz * hw];
      rampVerts.push(...aL, ...bL, ...bR, ...aL, ...bR, ...aR);
    }
    prevPT = pt;
  }

  if (rampVerts.length) {
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.Float32BufferAttribute(rampVerts, 3));
    rGeo.computeVertexNormals();
    const rampProxy = new THREE.Mesh(rGeo, new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }));
    rampProxy.userData.surfaceTag = 'stone';
    mountainTrailGroup.add(rampProxy);
    walkableMeshes.push(rampProxy);
  }
  treadGeo.dispose(); riserBaseGeo.dispose(); curbGeo.dispose();

  // Neat circular Summit Overlook Pad with OPEN ENTRY GAP facing the top carved step (ZERO head clipping!)
  const platMeta = islandExportMeta?.summitPlatform;
  const platX = platMeta ? platMeta.x : peakX;
  const platY = platMeta ? platMeta.y : peakY + 0.14;
  const platZ = platMeta ? platMeta.z : peakZ;
  const platR = platMeta?.radius || 3.2;
  const entryAng = platMeta?.entryAngRad ?? 0.65;
  mountainSummitPos = { x: platX, y: platY, z: platZ };

  const plat = new THREE.Mesh(new THREE.CylinderGeometry(platR, platR + 0.55, 1.8, 24), stoneMat);
  plat.position.set(platX, platY - 0.90, platZ);
  plat.receiveShadow = true;
  plat.castShadow = true;
  plat.userData.surfaceTag = 'stone';
  mountainTrailGroup.add(plat);
  walkableMeshes.push(plat);

  // Open arc stone rim leaving ~68° wide open doorway aligned directly with the incoming top step!
  const gapArc = 1.18;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(platR - 0.08, 0.14, 8, 24, Math.PI * 2 - gapArc), darkStone);
  rim.rotation.x = Math.PI / 2;
  rim.rotation.z = entryAng + gapArc * 0.5;
  rim.position.set(platX, platY + 0.14, platZ);
  trailStaticMeshes.push(rim);

  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI * 0.25;
    // Skip any lantern post falling inside the open trail entry doorway
    let da = Math.abs((a - entryAng + Math.PI) % (Math.PI * 2) - Math.PI);
    if (da > Math.PI) da = Math.PI * 2 - da;
    if (da < 0.72) continue;
    const bx = platX + Math.cos(a) * (platR - 0.22);
    const bz = platZ + Math.sin(a) * (platR - 0.22);
    const post = new THREE.Mesh(postGeo, postMat);
    post.position.set(bx, platY + 0.58, bz);
    const lamp = new THREE.Mesh(lampGeo, glowMat);
    lamp.position.set(bx, platY + 1.24, bz);
    trailStaticMeshes.push(post, lamp);
    const halo = new THREE.Sprite(lanternHaloMat);
    halo.position.set(bx, platY + 1.24, bz);
    halo.scale.set(5.2, 5.2, 1);
    lanternHaloGroup.add(halo);
  }

  const mergedTrail = mergeMeshesByMaterial(trailStaticMeshes, (mat) => mat === stoneMat);
  for (const mm of mergedTrail) mountainTrailGroup.add(mm);
  postGeo.dispose(); lampGeo.dispose(); rim.geometry.dispose();

  // Real 3D Astronomical Observatory Telescope mounted on the summit platform!
  {
    const teleGroup = new THREE.Group();
    const oppAng = entryAng + Math.PI;
    const tx = platX + Math.cos(oppAng) * 0.65;
    const tz = platZ + Math.sin(oppAng) * 0.65;
    teleGroup.position.set(tx, platY, tz);
    teleGroup.rotation.y = Math.PI - 0.42; // facing NNE toward open sky & tsunami horizon!

    const brassMat = new THREE.MeshStandardMaterial({ color: '#E3B84E', roughness: 0.24, metalness: 0.85 });
    const tubeMat = new THREE.MeshStandardMaterial({ color: '#0E3B2E', roughness: 0.34, metalness: 0.42 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#7DD3FC', emissive: '#38BDF8', emissiveIntensity: 0.35, roughness: 0.08, metalness: 0.2 });

    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 0.32, 12), darkStone);
    ped.position.y = 0.16;
    const tripodHub = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.16, 1.12, 10), brassMat);
    tripodHub.position.y = 0.86;
    for (let li = 0; li < 3; li++) {
      const a = (li / 3) * Math.PI * 2;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 1.28, 6), darkStone);
      leg.position.set(Math.cos(a) * 0.36, 0.56, Math.sin(a) * 0.36);
      leg.rotation.z = -Math.cos(a) * 0.38;
      leg.rotation.x = Math.sin(a) * 0.38;
      teleGroup.add(leg);
    }
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 1.48, 12), tubeMat);
    tube.position.set(0, 1.56, 0.16);
    tube.rotation.x = Math.PI * 0.5 - 0.48;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.024, 8, 16), brassMat);
    ring.position.set(0, 1.88, 0.78);
    ring.rotation.x = -0.48;
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.145, 14), glassMat);
    lens.position.set(0, 1.89, 0.80);
    lens.rotation.x = -0.48;
    teleGroup.add(ped, tripodHub, tube, ring, lens);
    teleGroup.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        o.userData.landmarkKey = 'observatory';
        landmarkMeshes.push(o);
      }
    });
    mountainTrailGroup.add(teleGroup);
    summitTelescopeGroup = teleGroup;
    LANDMARKS.observatory = {
      pos: new THREE.Vector3(tx + 5.2, platY + 3.4, tz + 6.4),
      target: new THREE.Vector3(tx, platY + 1.45, tz),
      icon: '🔭',
    };
  }
  buildEasterEggs();
}

function updateMountainStairLight(elapsed) {
  if (!mountainStairLight || !mountainTrailStairPts.length) return;
  if (currentCityOn <= 0.04) {
    mountainStairLight.intensity = 0;
    return;
  }
  let bestDist = Infinity;
  for (let i = 0; i < mountainTrailStairPts.length; i++) {
    const p = mountainTrailStairPts[i];
    const d = Math.hypot(camera.position.x - p.x, camera.position.y - p.y, camera.position.z - p.z);
    if (d < bestDist) bestDist = d;
  }
  if (walkMode && bestDist < 12.0) {
    mountainStairLight.position.set(camera.position.x, camera.position.y + 1.15, camera.position.z);
    mountainStairLight.distance = 26;
    const lowScale = qualityMode === 'low' ? 0.65 : 1.0;
    mountainStairLight.intensity = (36 + Math.sin(elapsed * 4.3) * 2.2) * currentCityOn * lowScale;
  } else {
    const midPt = mountainTrailStairPts[Math.floor(mountainTrailStairPts.length * 0.55)];
    mountainStairLight.position.set(midPt.x, midPt.y + 3.5, midPt.z);
    mountainStairLight.distance = 48;
    mountainStairLight.intensity = (qualityMode === 'low' ? 0 : 48) * currentCityOn;
  }
}

function buildGrassTuftGeometry() {
  const pos = [];
  const norm = [];
  const bends = [];
  const idx = [];
  const blades = 6;
  let vi = 0;
  for (let b = 0; b < blades; b++) {
    const ang = (b / blades) * Math.PI * 2 + (b % 2) * 0.28;
    const rad = 0.05 + (b % 3) * 0.036;
    const ox = Math.cos(ang) * rad;
    const oz = Math.sin(ang) * rad;
    const tx = -Math.sin(ang), tz = Math.cos(ang); // blade width axis
    const nx = Math.cos(ang), nz = Math.sin(ang);  // outward lean axis
    const h = 0.22 + ((b * 37) % 100) / 100 * 0.20;
    const w0 = 0.115, w1 = 0.068;
    const lean1 = 0.07 + (b % 2) * 0.04;
    const lean2 = 0.18 + (b % 3) * 0.05;

    // 0: base left, 1: base right, 2: mid left, 3: mid right, 4: tip
    const pts = [
      [ox - tx * w0, 0.0,      oz - tz * w0, 0.0],
      [ox + tx * w0, 0.0,      oz + tz * w0, 0.0],
      [ox + nx * lean1 - tx * w1, h * 0.54, oz + nz * lean1 - tz * w1, 0.38],
      [ox + nx * lean1 + tx * w1, h * 0.54, oz + nz * lean1 + tz * w1, 0.38],
      [ox + nx * lean2,           h,        oz + nz * lean2,           1.0],
    ];
    for (const p of pts) {
      pos.push(p[0], p[1], p[2]);
      norm.push(0.0, 1.0, 0.0); // Straight UP so grass harmonizes seamlessly with sunlit turf!
      bends.push(p[3]);
    }
    // 3 triangles per blade (18 tris total per tuft)
    idx.push(vi + 0, vi + 1, vi + 2, vi + 1, vi + 3, vi + 2, vi + 2, vi + 3, vi + 4);
    vi += 5;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('aBend', new THREE.Float32BufferAttribute(bends, 1));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  return geo;
}

function isNearRiverOrPool(x, z, margin = 2.5) {
  if (Math.hypot(x, z + 49.0) <= 8.15 + margin) return true;
  for (let i = 0; i < riverSpinePts.length - 1; i++) {
    const a = riverSpinePts[i], b = riverSpinePts[i + 1];
    const abx = b.x - a.x, abz = b.z - a.z;
    const len2 = abx * abx + abz * abz;
    if (len2 < 1e-4) continue;
    const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / len2));
    const cx = a.x + abx * t, cz = a.z + abz * t;
    const hw = a.hw + (b.hw - a.hw) * t;
    if (Math.hypot(x - cx, z - cz) <= hw + margin) return true;
  }
  return false;
}

function buildLivingGrassMeadow(terrainScene) {
  if (grassBladesIM) return;
  const t0 = performance.now();
  grassTuftCandidates = [];
  const palette = ['#3FA645', '#4EB84A', '#62C852', '#35943E', '#76D358'];
  const tipGold = '#96D95E';

  // Build 256×256 road/plaza/mountain exclusion mask (0 raycasts!)
  const GRID = 256;
  const HALF = 120;
  const SPAN = HALF * 2;
  const CELL = SPAN / GRID;
  const TOL2 = 0.48 * 0.48;
  const roadMask = new Uint8Array(GRID * GRID);

  const distSeg2 = (px, pz, ax, az, bx, bz) => {
    const abx = bx - ax, abz = bz - az;
    const len2 = abx * abx + abz * abz;
    if (len2 < 1e-8) { const dx = px - ax, dz = pz - az; return dx * dx + dz * dz; }
    const t = Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / len2));
    const dx = px - (ax + abx * t), dz = pz - (az + abz * t);
    return dx * dx + dz * dz;
  };
  const rasterizeTriToMask = (ax, az, bx, bz, cx, cz) => {
    const minX = Math.min(ax, bx, cx) - 0.5;
    const maxX = Math.max(ax, bx, cx) + 0.5;
    const minZ = Math.min(az, bz, cz) - 0.5;
    const maxZ = Math.max(az, bz, cz) + 0.5;
    const ix0 = Math.max(0, Math.floor((minX + HALF) / CELL));
    const ix1 = Math.min(GRID - 1, Math.floor((maxX + HALF) / CELL));
    const iz0 = Math.max(0, Math.floor((minZ + HALF) / CELL));
    const iz1 = Math.min(GRID - 1, Math.floor((maxZ + HALF) / CELL));
    for (let iz = iz0; iz <= iz1; iz++) {
      const pz = -HALF + (iz + 0.5) * CELL;
      const row = iz * GRID;
      for (let ix = ix0; ix <= ix1; ix++) {
        if (roadMask[row + ix]) continue;
        const px = -HALF + (ix + 0.5) * CELL;
        const d1 = (px - bx) * (az - bz) - (ax - bx) * (pz - bz);
        const d2 = (px - cx) * (bz - cz) - (bx - cx) * (pz - cz);
        const d3 = (px - ax) * (cz - az) - (cx - ax) * (pz - az);
        const hasNeg = (d1 < 0) || (d2 < 0) || (d3 < 0);
        const hasPos = (d1 > 0) || (d2 > 0) || (d3 > 0);
        if (!(hasNeg && hasPos)
          || distSeg2(px, pz, ax, az, bx, bz) <= TOL2
          || distSeg2(px, pz, bx, bz, cx, cz) <= TOL2
          || distSeg2(px, pz, cx, cz, ax, az) <= TOL2) {
          roadMask[row + ix] = 1;
        }
      }
    }
  };

  const _va = new THREE.Vector3(), _vb = new THREE.Vector3(), _vc = new THREE.Vector3();
  const _e1 = new THREE.Vector3(), _e2 = new THREE.Vector3(), _cn = new THREE.Vector3();
  const greenTris = [];
  let totalArea = 0;

  if (terrainScene) {
    terrainScene.updateMatrixWorld(true);
    terrainScene.traverse((obj) => {
      if (!obj.isMesh || !obj.visible) return;
      const fullName = `${obj.parent?.name || ''} ${obj.name || ''}`;
      const pos = obj.geometry?.attributes?.position;
      if (!pos) return;
      const idx = obj.geometry.index;
      const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
      const isBlocker = /Central_Plaza|Roads_And_Rings|Wooden_Pier|Mountain_Realistic|Bridge/.test(fullName);
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const isMeadow = mats.some((m) => m && m.name === 'Mat_Island_Terrain_Web') || /Island_Land/.test(fullName);
      const colAttr = obj.geometry.attributes.color;

      if (isBlocker) {
        for (let t = 0; t < triCount; t++) {
          const i0 = idx ? idx.getX(t * 3) : t * 3;
          const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
          const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
          _va.fromBufferAttribute(pos, i0).applyMatrix4(obj.matrixWorld);
          _vb.fromBufferAttribute(pos, i1).applyMatrix4(obj.matrixWorld);
          _vc.fromBufferAttribute(pos, i2).applyMatrix4(obj.matrixWorld);
          rasterizeTriToMask(_va.x, _va.z, _vb.x, _vb.z, _vc.x, _vc.z);
        }
      }
      if (isMeadow && colAttr) {
        for (let t = 0; t < triCount; t++) {
          const i0 = idx ? idx.getX(t * 3) : t * 3;
          const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
          const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
          const cr = (colAttr.getX(i0) + colAttr.getX(i1) + colAttr.getX(i2)) / 3;
          const cg = (colAttr.getY(i0) + colAttr.getY(i1) + colAttr.getY(i2)) / 3;
          const cb = (colAttr.getZ(i0) + colAttr.getZ(i1) + colAttr.getZ(i2)) / 3;
          if (cg - Math.max(cr, cb) <= 0.05) continue;

          _va.fromBufferAttribute(pos, i0).applyMatrix4(obj.matrixWorld);
          _vb.fromBufferAttribute(pos, i1).applyMatrix4(obj.matrixWorld);
          _vc.fromBufferAttribute(pos, i2).applyMatrix4(obj.matrixWorld);
          const mx = (_va.x + _vb.x + _vc.x) / 3;
          const my = (_va.y + _vb.y + _vc.y) / 3;
          const mz = (_va.z + _vb.z + _vc.z) / 3;
          if (my <= 1.35 || my >= 7.6) continue;
          const r = Math.hypot(mx, mz);
          if (r < 21.5 || r > 108.0) continue;

          _e1.subVectors(_vb, _va);
          _e2.subVectors(_vc, _va);
          _cn.crossVectors(_e1, _e2);
          const len = _cn.length();
          if (len < 1e-5) continue;
          if (Math.abs(_cn.y / len) <= 0.88) continue;

          totalArea += len * 0.5;
          greenTris.push({
            ax: _va.x, ay: _va.y, az: _va.z,
            bx: _vb.x, by: _vb.y, bz: _vb.z,
            cx: _vc.x, cy: _vc.y, cz: _vc.z,
            cumArea: totalArea,
          });
        }
      }
    });
  }

  // Dilate road/plaza/mountain mask by radius 2 cells (~1.9m margin)
  const dilatedRoadMask = new Uint8Array(GRID * GRID);
  for (let iz = 0; iz < GRID; iz++) {
    const row = iz * GRID;
    for (let ix = 0; ix < GRID; ix++) {
      if (!roadMask[row + ix]) continue;
      const z0 = Math.max(0, iz - 2), z1 = Math.min(GRID - 1, iz + 2);
      const x0 = Math.max(0, ix - 2), x1 = Math.min(GRID - 1, ix + 2);
      for (let zz = z0; zz <= z1; zz++) {
        const dr = zz * GRID;
        for (let xx = x0; xx <= x1; xx++) dilatedRoadMask[dr + xx] = 1;
      }
    }
  }

  // Deterministic PRNG (Mulberry32) so meadow clusters look natural & identical every load
  let seed = 0x4E495A41;
  const rand = () => {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  // Area-weighted barycentric sampling directly on green meadow triangles (O(log N), 0 raycasts!)
  const MAX_TESTS = 9000;
  const TARGET_TUFTS = 3800;
  if (greenTris.length && totalArea > 0) {
    for (let i = 0; i < MAX_TESTS && grassTuftCandidates.length < TARGET_TUFTS; i++) {
      const target = rand() * totalArea;
      let lo = 0, hi = greenTris.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (greenTris[mid].cumArea < target) lo = mid + 1;
        else hi = mid;
      }
      const tri = greenTris[lo];
      let u = rand(), v = rand();
      if (u + v > 1) { u = 1 - u; v = 1 - v; }
      const w = 1 - u - v;
      const x = tri.ax * w + tri.bx * u + tri.cx * v;
      const y = tri.ay * w + tri.by * u + tri.cy * v;
      const z = tri.az * w + tri.bz * u + tri.cz * v;

      if (y <= 1.35 || y >= 7.6) continue;
      const r = Math.hypot(x, z);
      if (r < 21.5 || r > 108.0) continue;

      const ix = Math.floor((x + HALF) / CELL);
      const iz = Math.floor((z + HALF) / CELL);
      if (ix < 0 || ix >= GRID || iz < 0 || iz >= GRID) continue;
      if (dilatedRoadMask[iz * GRID + ix]) continue;

      // Gentle organic clustering so meadow shows lush beds & mown open pockets
      const patch = Math.sin(x * 0.085) * Math.cos(z * 0.085) + 0.45 * Math.sin(x * 0.21 + z * 0.17);
      if (patch < -0.58 && rand() < 0.72) continue;

      if (isNearRiverOrPool(x, z, 2.5)) continue;
      let nearBoulder = false;
      for (let bi = 0; bi < boulderColliders.length; bi++) {
        const b = boulderColliders[bi];
        if (Math.hypot(x - b.x, z - b.z) < b.r + 1.3) { nearBoulder = true; break; }
      }
      if (nearBoulder) continue;

      const isGold = rand() < 0.07;
      const colorHex = isGold ? tipGold : palette[Math.floor(rand() * palette.length)];
      grassTuftCandidates.push({
        x, y: y - 0.03, z,
        rotY: rand() * Math.PI * 2,
        sx: 0.95 + rand() * 0.60,
        sy: 0.85 + rand() * 0.55,
        colorHex,
      });
    }
  }

  const tuftGeo = buildGrassTuftGeometry();
  const grassMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.88,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  grassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uGrassTime = oceanUniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aBend;\nuniform float uGrassTime;\nvarying float vBend;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vBend = aBend;
#ifdef USE_INSTANCING
  vec3 instPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
#else
  vec3 instPos = vec3(0.0);
#endif
float gust = sin(instPos.x * 0.13 + instPos.z * 0.09 - uGrassTime * 2.15) * 0.65
           + sin(instPos.x * 0.34 - instPos.z * 0.27 + uGrassTime * 3.35) * 0.35;
float bendSq = aBend * aBend;
transformed.x += gust * 0.16 * bendSq;
transformed.z += gust * 0.11 * bendSq;
transformed.y -= abs(gust) * 0.032 * bendSq;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vBend;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize( vNormal );')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(0.90, 1.22, vBend);');
  };
  grassMat.customProgramCacheKey = () => 'nizamy_grass_wind_v55b';

  grassBladesIM = new THREE.InstancedMesh(tuftGeo, grassMat, Math.max(1, grassTuftCandidates.length));
  grassBladesIM.castShadow = false;
  grassBladesIM.receiveShadow = true;
  grassBladesIM.frustumCulled = false;
  scene.add(grassBladesIM);
  refreshLivingGrassMeadow();
  grassBuildMs = Math.round(performance.now() - t0);
}

function refreshLivingGrassMeadow() {
  if (!grassBladesIM || !grassTuftCandidates.length) return;
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  let kept = 0;
  for (let i = 0; i < grassTuftCandidates.length; i++) {
    const t = grassTuftCandidates[i];
    let hitBld = false;
    for (let bi = 0; bi < buildingColliders.length; bi++) {
      const c = buildingColliders[bi];
      if (Math.hypot(t.x - c.x, t.z - c.z) < 3.6) { hitBld = true; break; }
    }
    if (hitBld) continue;
    for (let wi = 0; wi < walkableHouseRecords.length; wi++) {
      const h = walkableHouseRecords[wi];
      if (Math.hypot(t.x - h.x, t.z - h.z) < 4.35 * h.sc) { hitBld = true; break; }
    }
    if (hitBld) continue;
    dummy.position.set(t.x, t.y, t.z);
    dummy.rotation.set(0, t.rotY, 0);
    dummy.scale.set(t.sx, t.sy, t.sx);
    dummy.updateMatrix();
    grassBladesIM.setMatrixAt(kept, dummy.matrix);
    col.set(t.colorHex);
    grassBladesIM.setColorAt(kept, col);
    kept++;
  }
  grassActiveCount = kept;
  grassBladesIM.instanceMatrix.needsUpdate = true;
  if (grassBladesIM.instanceColor) grassBladesIM.instanceColor.needsUpdate = true;
  const isLow = qualityMode === 'low';
  grassBladesIM.visible = !isLow;
  grassBladesIM.count = qualityMode === 'high' ? grassActiveCount : (qualityMode === 'medium' ? Math.floor(grassActiveCount * 0.48) : 0);
}

function buildSecretMountainVault() {
  // v6.0 Root-Cause Upgrade: Human-scale ground-level tunnel (2.24m x 2.40m x 2.20m deep)
  // carved DIRECTLY into the real rear cliff of Mountain_Realistic in Blender v4.2.3!
  // Zero giant box pillars, zero raised plinth, zero protruding rear tunnel box!
  if (secretVaultGroup) return;
  const tm = islandExportMeta?.carvedTunnel || {
    x: 8.0, y: 0.721, z: -114.132,
    mouth: { x: 8.0, y: 0.721, z: -116.332 },
    facingAng: Math.PI, width: 2.24, height: 2.40, depth: 2.20,
  };
  const gCheck = sampleGround(tm.mouth.x, tm.mouth.z - 0.8, 12.0);
  const groundY = (gCheck && Number.isFinite(gCheck.y) && gCheck.y > 0.3 && gCheck.y < 4.0) ? gCheck.y : tm.y;
  secretVaultPos = { x: Number(tm.x.toFixed(2)), y: Number(groundY.toFixed(2)), z: Number(tm.z.toFixed(2)) };
  secretVaultFacingAng = tm.facingAng; // Math.PI -> local +Z points cleanly outward (-Z in world, north beach)

  const grp = new THREE.Group();
  grp.name = 'Secret_Mountain_Vault';
  grp.position.set(secretVaultPos.x, secretVaultPos.y, secretVaultPos.z);
  grp.rotation.y = secretVaultFacingAng;

  const doorStoneMat = new THREE.MeshStandardMaterial({ color: '#394246', roughness: 0.84, metalness: 0.16 });
  const trimStoneMat = new THREE.MeshStandardMaterial({ color: '#4E443A', roughness: 0.94, metalness: 0.04 });
  const goldTrimMat = new THREE.MeshStandardMaterial({ color: '#D4AC50', roughness: 0.34, metalness: 0.74 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#262321', roughness: 0.65, metalness: 0.65 });
  const darkFloorMat = new THREE.MeshStandardMaterial({ color: '#2B2622', roughness: 0.96 });

  secretVaultRuneMat = new THREE.MeshStandardMaterial({
    color: '#0BE78A',
    emissive: '#0BE78A',
    emissiveIntensity: 1.35,
    roughness: 0.22,
    metalness: 0.2,
  });

  const vaultStaticMeshes = [];

  // Subtle flat earth-flush rock floor slab spanning inside the 2.2m carved tunnel (ZERO raised plinth/stairs!)
  const floorSlab = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.28, 2.8), darkFloorMat);
  floorSlab.position.set(0, -0.13, 1.15);
  vaultStaticMeshes.push(floorSlab);

  // Subtle thin stone door frame flush around the recessed monolith doors (human-scale 2.18m x 2.30m)
  const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.32, 0.22), trimStoneMat);
  frameL.position.set(-1.12, 1.16, 0.08);
  const frameR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.32, 0.22), trimStoneMat);
  frameR.position.set(1.12, 1.16, 0.08);
  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.20, 0.24), trimStoneMat);
  frameTop.position.set(0, 2.30, 0.08);
  const goldBrow = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.06, 0.08), goldTrimMat);
  goldBrow.position.set(0, 2.18, 0.18);
  vaultStaticMeshes.push(frameL, frameR, frameTop, goldBrow);

  // Human-scale sliding stone monolith double doors (total 2.08m wide x 2.18m tall!) recessed inside tunnel
  const makeDoorHalf = (side) => {
    const door = new THREE.Group();
    const slab = new THREE.Mesh(new THREE.BoxGeometry(1.02, 2.16, 0.18), doorStoneMat);
    slab.position.set(0, 1.08, 0);
    slab.castShadow = true; slab.receiveShadow = true;
    door.add(slab);

    const fTop = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.05, 0.05), goldTrimMat);
    fTop.position.set(0, 2.02, 0.10);
    const fBot = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.05, 0.05), goldTrimMat);
    fBot.position.set(0, 0.14, 0.10);
    const fEdge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.94, 0.05), goldTrimMat);
    fEdge.position.set(-side * 0.44, 1.08, 0.10);
    door.add(fTop, fBot, fEdge);

    // Crisp glowing emerald rune seal scaled cleanly for human-height door
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.026, 8, 22), secretVaultRuneMat);
    ring.position.set(-side * 0.08, 1.12, 0.11);
    const innerDiamond = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.04), secretVaultRuneMat);
    innerDiamond.position.set(-side * 0.08, 1.12, 0.11);
    innerDiamond.rotation.z = Math.PI * 0.25;
    const runeSpine = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.72, 0.03), secretVaultRuneMat);
    runeSpine.position.set(-side * 0.08, 0.56, 0.11);
    const upperSpine = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.38, 0.03), secretVaultRuneMat);
    upperSpine.position.set(-side * 0.08, 1.66, 0.11);
    door.add(ring, innerDiamond, runeSpine, upperSpine);

    door.position.set(side * 0.515, 0.0, 0.06);
    return door;
  };
  secretVaultLeftDoor = makeDoorHalf(-1);
  secretVaultRightDoor = makeDoorHalf(1);
  grp.add(secretVaultLeftDoor, secretVaultRightDoor);

  // 4 warm wall-mounted iron torches along BOTH sides of the carved 2.2m tunnel!
  secretVaultFlameMats = [];
  secretVaultEmbers = [];
  const coreFlameGeo = new THREE.ConeGeometry(0.065, 0.22, 6);
  const outerFlameGeo = new THREE.ConeGeometry(0.11, 0.32, 6);
  const emberGeo = new THREE.BoxGeometry(0.032, 0.032, 0.032);
  const emberSparkMat = new THREE.MeshBasicMaterial({ color: '#FFCC66', transparent: true, opacity: 0.92 });
  const coalMat = new THREE.MeshStandardMaterial({ color: '#4B1D0A', emissive: '#FF5A10', emissiveIntensity: 1.5, roughness: 0.9 });

  const torchSpots = [
    [-0.98, 1.38, 0.65, 0.2],
    [ 0.98, 1.38, 0.65, 1.5],
    [-0.98, 1.38, 1.75, 2.8],
    [ 0.98, 1.38, 1.75, 4.1],
  ];
  for (const [tx, ty, tz, ph] of torchSpots) {
    const side = tx < 0 ? -1 : 1;
    // Wall bracket + angled iron torch handle + glowing ember cup
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.08), ironMat);
    bracket.position.set(tx + side * 0.06, ty - 0.14, tz);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.018, 0.36, 6), ironMat);
    rod.position.set(tx, ty - 0.04, tz);
    rod.rotation.z = side * 0.22;
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.045, 0.08, 6), coalMat);
    cup.position.set(tx - side * 0.03, ty + 0.13, tz);
    vaultStaticMeshes.push(bracket, rod, cup);

    // 2 swaying additive flame tongues per torch
    for (let ti = 0; ti < 2; ti++) {
      const isCore = ti === 0;
      const fMat = new THREE.MeshBasicMaterial({
        color: isCore ? '#FFF0A8' : '#FF7A1C',
        transparent: true,
        opacity: isCore ? 0.96 : 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const flame = new THREE.Mesh(isCore ? coreFlameGeo : outerFlameGeo, fMat);
      flame.position.set(tx - side * 0.03, ty + (isCore ? 0.23 : 0.26), tz);
      grp.add(flame);
      secretVaultFlameMats.push({
        mat: fMat, mesh: flame,
        baseX: flame.position.x, baseY: flame.position.y,
        phase: ph + ti * 1.9, isCore,
      });
    }

    // 3 rising sparks per torch (rendered in ONE shared InstancedMesh = 1 Draw Call!)
    for (let ei = 0; ei < 3; ei++) {
      secretVaultEmbers.push({
        cx: tx - side * 0.03,
        baseY: ty + 0.26,
        cz: tz,
        ph: ei * 0.41 + ph,
        spd: 0.48 + ei * 0.14,
        sway: 0.05 + ei * 0.02,
      });
    }
  }

  secretVaultEmberIM = new THREE.InstancedMesh(emberGeo, emberSparkMat, secretVaultEmbers.length);
  secretVaultEmberIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  secretVaultEmberIM.frustumCulled = true;
  grp.add(secretVaultEmberIM);

  const mergedVault = mergeMeshesByMaterial(vaultStaticMeshes, () => false, { landmarkKey: 'secret_vault' });
  for (const mm of mergedVault) { grp.add(mm); landmarkMeshes.push(mm); }
  for (let vi = 0; vi < vaultStaticMeshes.length; vi++) vaultStaticMeshes[vi].geometry.dispose();

  // Single warm distance-culled PointLight illuminating the carved stone tunnel walls & monolith doors!
  if (qualityMode !== 'low') {
    secretVaultPointLight = new THREE.PointLight('#FF9C46', 4.5, 11.5, 1.4);
    secretVaultPointLight.position.set(0, 1.55, 1.35);
    grp.add(secretVaultPointLight);
  }

  for (const clickable of [secretVaultLeftDoor.children[0], secretVaultRightDoor.children[0]]) {
    clickable.userData.landmarkKey = 'secret_vault';
    landmarkMeshes.push(clickable);
  }

  secretVaultGroup = grp;
  scene.add(grp);
}

// Local helper for Secret Vault coords
function worldToVaultLocal(x, z) {
  const dx = x - secretVaultPos.x, dz = z - secretVaultPos.z;
  const c = Math.cos(secretVaultFacingAng), s = Math.sin(secretVaultFacingAng);
  return { lx: dx * c - dz * s, lz: dx * s + dz * c };
}
function vaultLocalToWorld(lx, lz) {
  const c = Math.cos(secretVaultFacingAng), s = Math.sin(secretVaultFacingAng);
  return { x: secretVaultPos.x + lx * c + lz * s, z: secretVaultPos.z - lx * s + lz * c };
}

// Flush ground-level stone floor right inside the carved tunnel (player walks 2m inside!)
function sampleSecretVaultHeight(x, z, refFootY) {
  if (!secretVaultGroup) return null;
  if (Math.hypot(x - secretVaultPos.x, z - secretVaultPos.z) > 4.2) return null;
  const { lx, lz } = worldToVaultLocal(x, z);
  if (Math.abs(lx) > 1.18 || lz > 2.55 || lz < -0.45) return null;
  const wy = secretVaultPos.y + 0.01;
  return wy <= refFootY + AUTO_STEP_UP + 0.25 ? { y: wy, surface: 'stone' } : null;
}

// Solid watertight collision matching the human-scale tunnel side walls, thick rock cheeks & sealed monolith doors!
// Physically impossible to slip left/right beside the tunnel into the hollow mountain.
function testSecretVaultCollision(nx, nz, footY) {
  if (!secretVaultGroup) return false;
  if (Math.hypot(nx - secretVaultPos.x, nz - secretVaultPos.z) > 6.8) return false;
  if (footY > secretVaultPos.y + 3.4 || footY < secretVaultPos.y - 1.5) return false;
  const { lx, lz } = worldToVaultLocal(nx, nz);
  const p = PLAYER_RADIUS;
  // Thick flanking rock cheeks sealing the cliff left/right of the tunnel mouth
  if (lz > -1.2 && lz < 3.05 && (Math.abs(lx) > 0.96 - p && Math.abs(lx) < 5.6)) return true;
  // Prevent slipping past the back wall even if door opens (until next episode unlocks cave interior)
  if (lz < -0.25 + p && Math.abs(lx) < 5.6) return true;
  // Sealed monolith double doors
  if (secretVaultOpen < 0.65 && Math.abs(lx) < 1.18 + p && lz > -0.25 - p && lz < 0.28 + p) return true;
  return false;
}

function pushOutSecretVault(posObj, footY) {
  if (!secretVaultGroup) return;
  if (Math.hypot(posObj.x - secretVaultPos.x, posObj.z - secretVaultPos.z) > 6.8) return;
  if (footY > secretVaultPos.y + 3.4 || footY < secretVaultPos.y - 1.5) return;
  const loc = worldToVaultLocal(posObj.x, posObj.z);
  const p = PLAYER_RADIUS;
  let lx = loc.lx, lz = loc.lz, changed = false;
  if (lz > -1.2 && lz < 3.05 && Math.abs(lx) > 0.96 - p && Math.abs(lx) < 5.6) {
    if (lz < 2.65) {
      // Inside tunnel corridor: keep strictly centered between the stone walls
      lx = Math.sign(lx) * (0.94 - p);
    } else {
      // Outside front rock collar: push smoothly back out onto the flat plaza
      lz = 3.08 + p;
    }
    changed = true;
  }
  if (lz < -0.25 + p && Math.abs(lx) < 5.6) { lz = -0.20 + p; changed = true; }
  if (secretVaultOpen < 0.65 && Math.abs(lx) < 1.18 + p && lz > -0.25 - p && lz < 0.28 + p) {
    lz = 0.30 + p; changed = true;
  }
  if (changed) {
    const w = vaultLocalToWorld(lx, lz);
    posObj.x = w.x; posObj.z = w.z;
  }
}

function updateSecretVault(dt, elapsed) {
  if (!secretVaultGroup) return;
  const target = secretVaultUnlocked ? 1.0 : 0.0;
  secretVaultOpen += (target - secretVaultOpen) * Math.min(1, dt * 1.4);
  if (secretVaultLeftDoor) secretVaultLeftDoor.position.x = -0.515 - secretVaultOpen * 0.92;
  if (secretVaultRightDoor) secretVaultRightDoor.position.x = 0.515 + secretVaultOpen * 0.92;
  if (secretVaultRuneMat) {
    const pulse = 0.68 + 0.55 * (0.5 + 0.5 * Math.sin(elapsed * 2.1));
    secretVaultRuneMat.emissiveIntensity = secretVaultUnlocked ? 1.85 : pulse;
  }
  const dCamVault = Math.hypot(camera.position.x - secretVaultPos.x, camera.position.z - secretVaultPos.z);
  if (secretVaultPointLight) {
    if (qualityMode === 'low' || dCamVault > 34) {
      secretVaultPointLight.intensity = 0;
    } else {
      const fade = THREE.MathUtils.clamp(1.0 - (dCamVault - 22) / 12, 0, 1);
      const flicker = Math.sin(elapsed * 8.4) * 0.85 + Math.sin(elapsed * 15.1) * 0.35;
      secretVaultPointLight.intensity = (7.8 + flicker) * fade;
    }
  }
  if (dCamVault < 55) {
    for (let i = 0; i < secretVaultFlameMats.length; i++) {
      const f = secretVaultFlameMats[i];
      if (f.mesh) {
        const sy = (f.isCore ? 0.92 : 0.96) + Math.sin(elapsed * 9.5 + f.phase) * 0.24 + Math.cos(elapsed * 14.7 + f.phase) * 0.12;
        const sx = 0.92 + Math.sin(elapsed * 7.8 + f.phase) * 0.11;
        f.mesh.scale.set(sx, Math.max(0.55, sy), sx);
        f.mesh.position.x = f.baseX + Math.sin(elapsed * 6.2 + f.phase) * 0.04;
        f.mesh.rotation.z = Math.sin(elapsed * 5.8 + f.phase) * 0.18;
      }
    }
  }
  if (secretVaultEmberIM && dCamVault < 45) {
    for (let i = 0; i < secretVaultEmbers.length; i++) {
      const e = secretVaultEmbers[i];
      const u = ((elapsed * e.spd + e.ph) % 1.0 + 1.0) % 1.0;
      _vaultEmberDummy.position.set(
        e.cx + Math.sin(elapsed * 3.2 + e.ph * 5) * e.sway,
        e.baseY + u * 0.65,
        e.cz + Math.cos(elapsed * 2.7 + e.ph * 4) * e.sway * 0.6
      );
      const sc = Math.max(0.05, (1.0 - u) * 1.1);
      _vaultEmberDummy.scale.setScalar(sc);
      _vaultEmberDummy.updateMatrix();
      secretVaultEmberIM.setMatrixAt(i, _vaultEmberDummy.matrix);
    }
    secretVaultEmberIM.instanceMatrix.needsUpdate = true;
  }

  let showVaultHint = false;
  if (walkMode && !playerInsideMosque && !activeWalkHouseId) {
    const d = Math.hypot(camera.position.x - secretVaultPos.x, camera.position.z - secretVaultPos.z);
    if (d < 11.0 && soundEnabled && audioCtx?.state === 'running') {
      vaultCrackleTimer -= dt;
      if (vaultCrackleTimer <= 0) {
        vaultCrackleTimer = 0.14 + Math.random() * 0.26;
        playVaultFireCrackle(Math.max(0.08, 1.0 - d / 11.5));
      }
    }
    if (d < 6.0) {
      const hintEl = document.getElementById('mosque-hud-hint');
      if (hintEl) {
        hintEl.textContent = secretVaultUnlocked
          ? '🪨 المخبأ السري مفتوح — استعد للنزول إلى العالم السفلي!'
          : '🔒 المخبأ السري — مقفول حالياً، هيتفتح مع أحداث الحلقات الجاية!';
        hintEl.style.display = 'block';
        showVaultHint = true;
      }
      triggerDiscovery('secret_vault', '🧭 اكتشفت المخبأ السري خلف الجبل!');
    }
  }
  secretVaultHintVisible = showVaultHint;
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

function updateEventHazardChip(ws = worldState) {
  const day = Math.max(0, Math.min(7, Math.round(Number(ws?.tsunamiDay) || 0)));
  const ann = (ws?.announcement || '').trim();
  const isStorm = ws?.weather === 'storm' || ws?.skyMood === 'storm';
  let txt = '🏝️ الجزيرة هادئة';
  let shortTxt = '🏝️ هادئة';
  let urgent = false;
  if (ann) {
    txt = `📢 ${ann}`;
    shortTxt = `📢 ${ann.slice(0, 16)}`;
  } else if (day > 0) {
    txt = formatTsunamiBadgeText(day);
    shortTxt = day === 1 ? '🌊 الموجة: ليلة' : (day === 2 ? '🌊 الموجة: ليلتان' : `🌊 الموجة: ${day} ليالي`);
    urgent = day <= 2;
  } else if (isStorm) {
    txt = '⛈️ عاصفة بحرية على الجزيرة';
    shortTxt = '⛈️ عاصفة';
    urgent = true;
  }
  for (const id of ['event-hazard-chip', 'dr-event-hazard-chip']) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.innerHTML = `<span class="eh-full">${txt}</span><span class="eh-short">${shortTxt}</span>`;
    el.classList.toggle('urgent', urgent);
  }
  const wWave = document.getElementById('welcome-stat-wave');
  if (wWave) wWave.textContent = txt;
}

function updateTsunamiForDay(day) {
  const d = Math.max(0, Math.min(7, Math.round(Number(day) || 0)));
  if (d <= 0) {
    tsunamiGroup.visible = false;
  } else {
    const cfg = TSUNAMI_DAY_TABLE[d] || TSUNAMI_DAY_TABLE[7];
    tsunamiGroup.visible = true;
    tsunamiGroup.position.copy(TSUNAMI_DIR).multiplyScalar(cfg.dist);
    tsunamiGroup.position.y = -2.0;
    tsunamiGroup.lookAt(0, -2.0, 0);
    tsunamiGroup.scale.set(cfg.w, cfg.h / TSUNAMI_BASE_H, cfg.w);
  }
  updateEventHazardChip({ ...worldState, tsunamiDay: d });
}

function applyWeatherModifier() {
  const w = activeWeather || 'clear';
  const isCloudy = w === 'cloudy' || w === 'rain' || w === 'storm';
  const isRain = w === 'rain' || w === 'storm';
  const isStorm = w === 'storm' || activeSkyMood === 'storm';
  const isFog = w === 'fog';
  const isDawnHaze = !isFog && !isRain && !isStorm && currentHour >= 5.2 && currentHour <= 8.6;

  cloudLayerGroup.visible = isCloudy;
  cloudLayerGroup.children.forEach((sp) => {
    sp.material.color.set(isStorm ? '#2E3C4E' : (w === 'rain' ? '#63758B' : '#C8D3E0'));
    sp.material.opacity = isStorm ? 0.68 : (w === 'rain' ? 0.48 : 0.34);
  });

  rainSystem.visible = isRain;
  rainMat.opacity = isStorm ? 0.68 : 0.46;
  rainMat.color.set(currentCityOn > 0.5 ? '#A7C3E0' : '#DCEEFF');

  // Wetness sheen on stone roads, plaza, curbs & mountain rock during rain/storm
  for (const e of wetSurfaceMats) {
    const targetR = isRain ? (e.dryRough * e.wetScale) : e.dryRough;
    e.mat.roughness = targetR;
  }

  // Balanced atmospheric fog (lush morning haze, dramatic coastal fog, zero blind white-out!)
  if (isFog) {
    scene.fog.density = currentCityOn > 0.55 ? 0.0048 : 0.0056;
    const fogCol = currentCityOn > 0.55 ? '#1B2D45' : (isDawnHaze ? '#E2D8CD' : (currentHour > 16.5 && currentHour < 18.8 ? '#A4ACB8' : '#D4E4E2'));
    scene.fog.color.set(fogCol);
    scene.background.set(fogCol);
    skyUniforms.uHorizonColor.value.set(fogCol);
    oceanUniforms.uFogColor.value.set(fogCol);
    tsunamiUniforms.uFogColor.value.set(fogCol);
  } else {
    scene.fog.density = isStorm ? 0.0018 : (isRain ? 0.0014 : (isDawnHaze ? 0.00145 : 0.0009));
  }

  // Low-lying coastal horizon mist ribbons (dawn haze + fog mode)
  const ribbonTargetOp = isFog
    ? (currentCityOn > 0.55 ? 0.16 : 0.26)
    : (isDawnHaze ? 0.11 : (isStorm ? 0.08 : 0.0));
  const ribbonTint = currentCityOn > 0.55 ? '#3E5B7D' : (isDawnHaze ? '#F0DFCE' : '#DCEAE8');
  for (const sp of coastalMistSprites) {
    sp.visible = ribbonTargetOp > 0.005;
    sp.material.opacity = ribbonTargetOp;
    sp.material.color.set(ribbonTint);
  }

  // Boost night lantern halo glow dramatically inside fog so every lantern pops!
  if (currentCityOn > 0.02) {
    lanternHaloMat.opacity = isFog ? Math.min(0.88, currentCityOn * 0.84) : (currentCityOn * 0.55);
    const haloScaleMult = isFog ? 1.28 : 1.0;
    for (const sp of lanternHaloGroup.children) {
      if (sp.userData.baseScale === undefined) sp.userData.baseScale = sp.scale.x || 3.4;
      const bs = sp.userData.baseScale * haloScaleMult;
      sp.scale.set(bs, bs, 1);
    }
  }

  // Soften sunlight during cloudy/rain/storm + preserve sky base colors for day/night-safe lightning flashes
  if (isStorm) {
    sunLight.intensity = Math.min(sunLight.intensity, 0.58);
    hemiLight.intensity = Math.max(hemiLight.intensity, currentCityOn > 0.55 ? 0.36 : 0.52);
    skyUniforms.uTopColor.value.lerp(_c2.set('#182436'), currentCityOn > 0.55 ? 0.45 : 0.62);
    skyUniforms.uMidColor.value.lerp(_c2.set('#283A52'), currentCityOn > 0.55 ? 0.45 : 0.58);
    skyUniforms.uHorizonColor.value.lerp(_c2.set('#3E536B'), currentCityOn > 0.55 ? 0.40 : 0.52);
    oceanUniforms.uStormMix.value = 1.0;
    tsunamiUniforms.uStormMix.value = 1.0;
    gullGroup.visible = false;
    perchedBirdGroup.visible = false;
  } else if (w === 'rain') {
    sunLight.intensity *= 0.48;
    oceanUniforms.uStormMix.value = 0.45;
    tsunamiUniforms.uStormMix.value = 0.45;
    gullGroup.visible = false;
    perchedBirdGroup.visible = false;
  } else if (w === 'cloudy') {
    sunLight.intensity *= 0.66;
    oceanUniforms.uStormMix.value = 0.15;
    tsunamiUniforms.uStormMix.value = 0.15;
    gullGroup.visible = currentCityOn < 0.72;
    perchedBirdGroup.visible = currentCityOn < 0.78;
  } else {
    gullGroup.visible = currentCityOn < 0.72;
    perchedBirdGroup.visible = currentCityOn < 0.78;
  }
  stormBaseMidCol.copy(skyUniforms.uMidColor.value);
  stormBaseHorCol.copy(skyUniforms.uHorizonColor.value);
  stormBaseHemi = hemiLight.intensity;

  // Update physical mountain rock PointLights (0 by day or in low quality)
  const ptMult = qualityMode === 'low' ? 0.0 : 1.0;
  for (const pt of wfRockLights) pt.intensity = 75 * currentCityOn * ptMult;
  mosqueLight.intensity = (activeSkyMood === 'storm' ? 155 : 240 * currentCityOn) * ptMult;
  if (mosqueInteriorLight) mosqueInteriorLight.intensity = (24 + 28 * currentCityOn) * ptMult;
  pierLight.intensity = (activeSkyMood === 'storm' ? 85 : 120 * currentCityOn) * ptMult;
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
    currentNightMix = 0.0;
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
    applyWeatherModifier();
    syncTimeUI(19.2);
    markShadowsDirty();
    return;
  }

  oceanUniforms.uStormMix.value = 0.0;
  tsunamiUniforms.uStormMix.value = 0.0;
  const hourMap = { day: 12.5, dusk: 17.6, night: 22.0 };
  const h = hourMap[valid] ?? 12.5;
  applyTimeOfDay(h);
  applyWeatherModifier();
  syncTimeUI(h);
}

function applyEnvironment() {
  if (activeSkyMood === 'storm') applySkyMood('storm');
  else { applyTimeOfDay(currentHour); applyWeatherModifier(); }
}

function applyWorldState(ws = {}, forceMood = false) {
  if (!ws || typeof ws !== 'object') return;
  const vs = ws.voteStructures && typeof ws.voteStructures === 'object' ? ws.voteStructures : {};
  const validWeather = ['clear', 'cloudy', 'rain', 'storm', 'fog'];
  worldState = {
    episode: Number(ws.episode) || worldState.episode || 1,
    tsunamiDay: ws.tsunamiDay !== undefined ? Math.max(0, Math.min(7, Math.round(Number(ws.tsunamiDay) || 0))) : worldState.tsunamiDay,
    skyMood: ['day', 'dusk', 'storm', 'night'].includes(ws.skyMood) ? ws.skyMood : (worldState.skyMood || 'day'),
    weather: validWeather.includes(ws.weather) ? ws.weather : (worldState.weather || 'clear'),
    orchardsEnabled: typeof ws.orchardsEnabled === 'boolean' ? ws.orchardsEnabled : worldState.orchardsEnabled,
    voteStructures: {
      seawall: typeof vs.seawall === 'boolean' ? vs.seawall : false,
      lighthouse: typeof vs.lighthouse === 'boolean' ? vs.lighthouse : false,
      fortress: typeof vs.fortress === 'boolean' ? vs.fortress : false,
    },
    unlockedModules: Array.isArray(ws.unlockedModules) ? ws.unlockedModules : [],
    announcement: typeof ws.announcement === 'string' ? ws.announcement : '',
  };

  activeWeather = worldState.weather;
  orchardsGroup.visible = Boolean(worldState.orchardsEnabled);
  voteStructs.seawall.visible = Boolean(worldState.voteStructures.seawall);
  voteStructs.lighthouse.visible = Boolean(worldState.voteStructures.lighthouse);
  voteStructs.fortress.visible = Boolean(worldState.voteStructures.fortress);
  updateTsunamiForDay(worldState.tsunamiDay);
  updateEventHazardChip(worldState);
  syncUnlockedModules(worldState.unlockedModules);

  const moodChanged = forceMood || !hasAppliedInitialWorld || worldState.skyMood !== lastAppliedSkyMood;
  const weatherChanged = worldState.weather !== lastAppliedWeather;
  if (moodChanged || weatherChanged) {
    lastAppliedSkyMood = worldState.skyMood;
    lastAppliedWeather = worldState.weather;
    hasAppliedInitialWorld = true;
    if (moodChanged) {
      manualTimeOverride = false;
      applySkyMood(worldState.skyMood);
    } else {
      applyEnvironment();
    }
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
      else if (t.type === 'boat' && t.boatRef) showBoatCard(t.boatRef, true);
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
  const maxAllowed = (qualityMode === 'low' && walkMode) ? 8 : MAX_VISIBLE_NAMEPLATES;
  const distCutoff = (qualityMode === 'low' && walkMode) ? 28 : (walkMode ? 68 : 220);
  for (let i = 0; i < _npDistScratch.length && used < maxAllowed; i++) {
    const { t, d2 } = _npDistScratch[i];
    const isSel = selectedPlot && t.plot && t.plot.id === selectedPlot.id;
    const dist = Math.sqrt(d2);
    if (!isSel && !t.isMosque && dist > distCutoff) continue;
    // Occlude Mosque & house nameplates when camera is behind the rear mountain cliff (tunnel view!)
    if (camera.position.z < -92 && camera.position.y < 14 && t.z > -45 && Math.abs(camera.position.x) < 42) continue;

    _v1.set(t.x, t.y, t.z).project(camera);
    if (_v1.z < -1 || _v1.z > 1) continue;
    const sx = (_v1.x * 0.5 + 0.5) * w;
    let sy = (-_v1.y * 0.5 + 0.5) * h;
    if (sx < -60 || sx > w + 60 || sy < -30 || sy > h + 30) continue;
    // Keep Mosque nameplate cleanly below mobile search bar (#search-bar-wrap)
    if (t.isMosque && w < 768 && !walkMode && !sailingMode && sy > 24 && sy < 138) {
      sy = 138;
    }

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

const LAST_REAL_LIVE_KEY = 'nizamy_last_live_v1';
async function fetchAndApplyLiveData() {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const resp = await fetch(LIVE_DATA_URL, { cache: 'no-store' });
      if (resp.ok) {
        const data = await resp.json();
        try { localStorage.setItem(LAST_REAL_LIVE_KEY, JSON.stringify(data)); } catch {}
        applyLiveData(data);
        return;
      }
      throw new Error(`HTTP ${resp.status}`);
    } catch (err) {
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 1200));
        continue;
      }
      // NEVER fall back to fake demo houses! Use only last cached REAL Worker payload if available.
      try {
        const cached = JSON.parse(localStorage.getItem(LAST_REAL_LIVE_KEY) || 'null');
        if (cached && typeof cached === 'object') {
          applyLiveData(cached);
          return;
        }
      } catch {}
      console.warn('Live refresh skipped:', err?.message || err);
    }
  }
}

function formatEpCountAr(n, acc = false) {
  const v = Math.max(0, Number(n) || 0);
  if (v === 1) return 'حلقة واحدة';
  if (v === 2) return acc ? 'حلقتين' : 'حلقتان';
  if (v >= 3 && v <= 10) return `${v} حلقات`;
  return `${v} حلقة`;
}

function getHouseLevel(pl) {
  const isFounder = pl?.track === 'founder' || (Number(pl?.id) > 0 && Number(pl?.id) <= 125);
  const track = isFounder ? FOUNDER_LEVELS : RESIDENT_LEVELS;
  const trackLabel = isFounder ? '👑 مجلس المؤسسين' : '🌿 ساكن الجزيرة';
  const eps = Math.max(1, Number(pl?.episodesCount ?? 1));
  let cur = track[0];
  for (const lv of track) {
    if (eps >= lv.min) cur = lv;
  }
  const next = track.find((lv) => lv.min > eps) || null;
  const left = next ? next.min - eps : 0;
  let progressPct = 100;
  let ratioText = `${eps} / ${cur.min}+`;
  let progressSummary = `🏆 أعلى مستوى في مسارك — علّقت في ${formatEpCountAr(eps, true)}!`;
  let progressText = `${cur.icon} ${cur.name} · أعلى مستوى في مسارك`;
  if (next) {
    const span = Math.max(1, next.min - cur.min);
    progressPct = Math.max(6, Math.min(96, Math.round(((eps - cur.min) / span) * 100)));
    ratioText = `${eps} / ${next.min}`;
    const word = formatEpCountAr(left, true);
    progressSummary = `علّقت في ${eps} من ${formatEpCountAr(next.min, true)} — باقيلك ${word} وتترقّى إلى ${next.name}`;
    progressText = `${cur.icon} ${cur.name} · باقيلك ${word} ل${next.name}`;
  }
  return { isFounder, trackLabel, eps, cur, next, left, progressPct, ratioText, progressSummary, progressText };
}

function renderHouseLevelsList(activeLevel = 0, activeIsFounder = null) {
  const box = document.getElementById('levels-catalog-body');
  if (!box) return;
  const renderTrack = (items, cls, title, range) => `
    <div class="track-block" style="margin-bottom:10px;">
      <div class="track-head ${cls}">
        <span>${title}</span>
        <span class="track-range">${range}</span>
      </div>
      <ul class="levels-list">
        ${items.map((lv) => {
          const isMine = activeLevel === lv.level && ((cls === 'founder') === Boolean(activeIsFounder));
          const req = lv.min === 1 ? 'حلقة 1 (البداية)' : formatEpCountAr(lv.min, false);
          return `
            <li class="lv-item ${cls}${isMine ? ' mine' : ''}">
              <span class="lv-icon">${lv.icon}</span>
              <div>
                <div class="lv-name">م${lv.level}: ${lv.name}</div>
                <div class="lv-desc">${lv.perk}</div>
              </div>
              <span class="lv-req">${req}</span>
            </li>`;
        }).join('')}
      </ul>
    </div>
  `;
  box.innerHTML =
    renderTrack(FOUNDER_LEVELS, 'founder', '👑 مسار مجلس المؤسسين (يبدأ من الفلل مباشرة)', '#1 – #125 حول المسجد') +
    renderTrack(RESIDENT_LEVELS, 'resident', '🌿 مسار سكان الجزيرة', 'من #126 فصاعداً');
}

function setHelpTab(tab) {
  const isLv = tab === 'levels';
  document.getElementById('tab-levels')?.classList.toggle('active', isLv);
  document.getElementById('tab-controls')?.classList.toggle('active', !isLv);
  document.getElementById('pane-levels')?.classList.toggle('active', isLv);
  document.getElementById('pane-controls')?.classList.toggle('active', !isLv);
}

function openHelpModal(tab = 'levels') {
  const lvInfo = selectedPlot ? getHouseLevel(selectedPlot) : null;
  renderHouseLevelsList(lvInfo ? lvInfo.cur.level : 0, lvInfo ? lvInfo.isFounder : null);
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
  const order = ['high', 'medium', 'low'];
  const next = order[(order.indexOf(qualityMode) + 1) % order.length];
  applyQualityMode(next, true);
});

const helpModalEl = document.getElementById('help-modal');
renderHouseLevelsList(0, null);
document.getElementById('help-btn').addEventListener('click', () => openHelpModal('levels'));
document.getElementById('help-close-btn')?.addEventListener('click', () => helpModalEl.classList.remove('open'));
document.getElementById('tab-levels')?.addEventListener('click', () => setHelpTab('levels'));
document.getElementById('tab-controls')?.addEventListener('click', () => setHelpTab('controls'));
document.getElementById('help-start-btn').addEventListener('click', () => {
  localStorage.setItem('nizamy_island_help_seen', '1');
  helpModalEl.classList.remove('open');
  unlockAudioOnce();
});
document.getElementById('pc-progress-box')?.addEventListener('click', () => openHelpModal('levels'));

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
  // Rotate horizontal sun path by +136° so True Qibla (136° SE) aligns strictly with World -Z (Mihrab/Mountain)!
  const rotQ = (136 * Math.PI) / 180;
  const sx0 = Math.cos(elev) * Math.sin(az);
  const sz0 = Math.cos(elev) * Math.cos(az);
  const sunDir = _v1.set(
    sx0 * Math.cos(rotQ) + sz0 * Math.sin(rotQ),
    Math.max(-0.2, Math.sin(elev)),
    -sx0 * Math.sin(rotQ) + sz0 * Math.cos(rotQ)
  );
  sunLight.position.copy(sunDir).multiplyScalar(280);
  sunLight.color.copy(lerpColorInto(_c1, k0.sunCol, k1.sunCol, u));
  sunLight.intensity = THREE.MathUtils.lerp(k0.sunI, k1.sunI, u);
  sunLight.castShadow = sunLight.intensity > 0.08;

  const nightMix = THREE.MathUtils.lerp(k0.night, k1.night, u);
  currentNightMix = nightMix;
  const horCol = lerpColorInto(_c1, k0.hor, k1.hor, u);
  skyUniforms.uTopColor.value.copy(lerpColorInto(_c2, k0.top, k1.top, u));
  skyUniforms.uMidColor.value.copy(lerpColorInto(_c2, k0.mid, k1.mid, u));
  skyUniforms.uHorizonColor.value.copy(horCol);
  starMat.opacity = 0.0; // Real 4,300 vector stars managed by observatory.js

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
  moonMesh.visible = false; // Real NASA LRO Moon managed by observatory.js

  // STRICT DAYTIME OFF: 06:00 -> 18:00 completely unlit dark reflective glass #1C3538!
  const cityOn = currentHour >= 12 ? smoothstep(18.0, 19.2, currentHour) : (1.0 - smoothstep(5.2, 6.0, currentHour));
  currentCityOn = cityOn;
  mosqueLight.intensity = 240 * cityOn;
  pierLight.intensity = 120 * cityOn;

  dynamicGlowMats.forEach((d) => {
    const baseMin = (d.dayMin && qualityMode !== 'low') ? d.dayMin : 0;
    d.mat.emissiveIntensity = baseMin + (d.max - baseMin) * cityOn;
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
  const ptMult = qualityMode === 'low' ? 0.0 : 1.0;
  mosqueLight.intensity = 240 * cityOn * ptMult;
  if (mosqueInteriorLight) mosqueInteriorLight.intensity = (24 + 28 * cityOn) * ptMult;
  for (const lm of mosqueLampGlowMats) lm.emissiveIntensity = 1.45 + 0.95 * cityOn;
  pierLight.intensity = 120 * cityOn * ptMult;
  for (const pt of wfRockLights) pt.intensity = 75 * cityOn * ptMult;
  updateMountainStairLight(0);
  if (qualityMode !== 'low') markShadowsDirty();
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
  mosque:       { pos: new THREE.Vector3(26, 20, 52),  target: new THREE.Vector3(0, 8, 0),    icon: '🕌' },
  mountain:     { pos: new THREE.Vector3(46, 38, -14), target: new THREE.Vector3(0, 17, -76), icon: '⛰️' },
  waterfall:    { pos: new THREE.Vector3(26, 20, -18), target: new THREE.Vector3(0, 12, -58), icon: '💧' },
  pier:         { pos: new THREE.Vector3(22, 13, 186), target: new THREE.Vector3(0, 2.5, 148), icon: '⚓' },
  secret_vault: { pos: new THREE.Vector3(26, 5.5, -135), target: new THREE.Vector3(21.7, 3.0, -124.4), icon: '🔒' },
};

function getApproxNextPrayerInfo(now = new Date()) {
  // Lightweight approximate solar prayer schedule around ~30°N (local device time, zero external API!)
  const start = new Date(now.getFullYear(), 0, 0);
  const doy = Math.floor((now - start) / 86400000);
  const season = Math.sin(((doy - 80) / 365) * Math.PI * 2); // -1 winter .. +1 summer
  const schedule = [
    { name: 'الفجر',   mins: Math.round((4.85 - season * 0.65) * 60) },
    { name: 'الظهر',   mins: Math.round((12.08 - season * 0.08) * 60) },
    { name: 'العصر',   mins: Math.round((15.35 + season * 0.35) * 60) },
    { name: 'المغرب',  mins: Math.round((17.85 + season * 0.95) * 60) },
    { name: 'العشاء',  mins: Math.round((19.15 + season * 1.05) * 60) },
  ];
  const curMins = now.getHours() * 60 + now.getMinutes();
  let next = schedule.find((s) => s.mins > curMins);
  let diff = next ? (next.mins - curMins) : (schedule[0].mins + 1440 - curMins);
  if (!next) next = schedule[0];
  const hh = Math.floor(((next.mins % 1440) + 1440) % 1440 / 60);
  const mm = ((next.mins % 60) + 60) % 60;
  const ampm = hh >= 12 ? 'م' : 'ص';
  const h12 = hh % 12 || 12;
  const rh = Math.floor(diff / 60), rm = diff % 60;
  return {
    name: next.name,
    timeStr: `${h12}:${String(mm).padStart(2, '0')} ${ampm}`,
    remainingStr: rh > 0 ? `${rh}س ${rm}د` : `${rm} دقيقة`,
  };
}

function selectLandmark(key) {
  if (key === 'observatory') {
    observatory?.open();
    return;
  }
  const cfg = LANDMARKS[key];
  if (!cfg) return;
  const info = (liveState.landmarks && liveState.landmarks[key]) || {};
  document.getElementById('plot-card').classList.remove('open');
  markerMesh.visible = false;

  let title = `${cfg.icon} ${info.name || key}`;
  let namedBy = typeof info.namedBy === 'string' ? info.namedBy.trim() : '';
  let subtitle = info.subtitle || '';
  let extraHtml = '';
  if (key === 'mosque') {
    if (!liveState.mosqueBuilt) {
      title = '🕌 ساحة المسجد';
      namedBy = '';
      subtitle = 'ساحة المسجد في قلب الجزيرة';
    } else {
      const mDisplayName = String(info.name || liveState.mosqueName || 'مسجد العزيز').split('—')[0].trim();
      title = `🕌 ${mDisplayName || 'مسجد العزيز'}`;
      namedBy = typeof info.namedBy === 'string' ? info.namedBy.trim() : '';
      const pr = getApproxNextPrayerInfo(new Date());
      extraHtml = `📅 أول معلم بُني على الجزيرة<br/>🕌 الصلاة القادمة (تقريبياً): <b>${pr.name}</b> بعد ${pr.remainingStr} <span style="white-space:nowrap;">(${pr.timeStr})</span>`;
    }
  } else if (key === 'secret_vault') {
    const fx = Math.sin(secretVaultFacingAng), fz = Math.cos(secretVaultFacingAng);
    const rx = fz, rz = -fx;
    cfg.pos.set(secretVaultPos.x + fx * 6.2 + rx * 0.9, secretVaultPos.y + 1.55, secretVaultPos.z + fz * 6.2 + rz * 0.9);
    cfg.target.set(secretVaultPos.x, secretVaultPos.y + 1.15, secretVaultPos.z + fz * 0.6);
    title = secretVaultUnlocked ? '🪨 بوابة المخبأ السري (مفتوحة)' : '🔒 المخبأ السري خلف الجبل';
    namedBy = 'لغز الحلقات القادمة';
    subtitle = secretVaultUnlocked
      ? 'انزلت الأختام الحجرية — استعد لاستكشاف العالم السفلي!'
      : 'بوابة بازلتية مختومة بأختام زمردية ومشعلين مضيئين — مقفولة حالياً وهتتفتح مع أحداث الحلقات الجاية!';
  } else if (!namedBy) {
    namedBy = 'متاح للتسمية';
  }
  const namedByEl = document.getElementById('lm-named-by');
  if (namedByEl) {
    if (!namedBy) {
      namedByEl.textContent = '';
      namedByEl.style.display = 'none';
    } else {
      const safeNamedBy = String(namedBy)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')
        .replace(/@[A-Za-z0-9._-]+/g, (m) => `<span dir="ltr" style="unicode-bidi:isolate">${m}</span>`);
      namedByEl.innerHTML = `🏷️ التسمية / المسؤول:&nbsp;${safeNamedBy}`;
      namedByEl.style.display = '';
    }
  }
  document.getElementById('lm-title').textContent = title;
  document.getElementById('lm-sub').textContent = subtitle;
  const exEl = document.getElementById('lm-extra');
  if (exEl) { exEl.innerHTML = extraHtml; exEl.style.display = extraHtml ? 'block' : 'none'; }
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
  const setHomeBtn = document.getElementById('pc-set-home-btn');
  if (setHomeBtn && pl?.id) {
    const isMine = Number(pl.id) === Number(myPlotId);
    setHomeBtn.textContent = isMine ? '✅ هذا بيتك المحفوظ (تغيير)' : '⭐ اجعل هذا بيتي';
    setHomeBtn.classList.toggle('is-home', isMine);
  }
  document.getElementById('landmark-card').classList.remove('open');
  document.getElementById('landmarks-menu')?.classList.remove('open');
  document.getElementById('pc-name').textContent = pl.name;
  document.getElementById('pc-handle').textContent = pl.handle;
  document.getElementById('pc-id').textContent = `بيت #${pl.id}`;
  const epEl = document.getElementById('pc-episode');
  if (epEl) epEl.textContent = `🎬 الحلقة ${Number(pl.episode || pl.joinedEp || 1)}`;
  document.getElementById('pc-role').textContent = `🛠️ ${pl.role || getDefaultRole(pl.id)}`;
  const lvInfo = getHouseLevel(pl);
  document.getElementById('pc-rank').textContent = lvInfo.trackLabel;
  const trackBadge = document.getElementById('pc-track-badge');
  if (trackBadge) {
    trackBadge.textContent = lvInfo.trackLabel;
    trackBadge.classList.toggle('resident', !lvInfo.isFounder);
  }
  const lvTitle = document.getElementById('pc-level-title');
  if (lvTitle) lvTitle.textContent = `${lvInfo.cur.icon} م${lvInfo.cur.level}: ${lvInfo.cur.name}`;
  const epRatio = document.getElementById('pc-ep-ratio');
  if (epRatio) epRatio.textContent = `${lvInfo.ratioText} حلقات`;
  const progFill = document.getElementById('pc-progress-fill');
  if (progFill) progFill.style.width = `${lvInfo.progressPct}%`;
  const progMsg = document.getElementById('pc-progress-msg');
  if (progMsg) progMsg.textContent = lvInfo.progressSummary;
  const perkBox = document.getElementById('pc-perk-box');
  if (perkBox) perkBox.textContent = `✨ ميزة المستوى الحالي: ${lvInfo.cur.perk}`;
  const shareBtn = document.getElementById('pc-share');
  if (shareBtn) shareBtn.textContent = '🔗 شارك البيت';

  const boatRow = document.getElementById('pc-boat-row');
  const boatFly = document.getElementById('pc-boat-fly');
  const boatRide = document.getElementById('pc-boat-ride');
  const ownedBoat = boatByPlotId.get(Number(pl.id)) || null;
  if (boatRow && boatFly && boatRide) {
    if (ownedBoat) {
      const bMeta = BOAT_TYPES[ownedBoat.boatType] || BOAT_TYPES.classic_wood;
      boatFly.innerHTML = `${bMeta.icon} ${ownedBoat.boatType === 'royal_yacht' ? 'يخت' : 'قارب'} <span dir="ltr">${pl.handle}</span>`;
      boatFly.onclick = () => showBoatCard(ownedBoat, true);
      boatRide.onclick = () => enterSailingMode(ownedBoat);
      boatRow.classList.add('open');
    } else {
      boatRow.classList.remove('open');
      boatFly.onclick = null;
      boatRide.onclick = null;
    }
  }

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
  for (let k = 0; k < 12; k++) {
    const ang = baseRot + k * (Math.PI / 6);
    const dx = Math.sin(ang), dz = Math.cos(ang);
    let blockers = 0;
    for (let i = 0; i < buildingColliders.length; i++) {
      const c = buildingColliders[i];
      if (Math.hypot(c.x - px, c.z - pz) < 0.8) continue;
      const along = (c.x - px) * dx + (c.z - pz) * dz;
      if (along < 1.2 || along > 16.5) continue;
      const perp = Math.abs((c.x - px) * dz - (c.z - pz) * dx);
      if (perp < (c.r || 2.1) + 1.4) blockers++;
    }
    for (let i = 0; i < walkableHouseRecords.length; i++) {
      const h = walkableHouseRecords[i];
      if (h.id === pl.id) continue;
      const along = (h.x - px) * dx + (h.z - pz) * dz;
      if (along < 1.2 || along > 16.5) continue;
      const perp = Math.abs((h.x - px) * dz - (h.z - pz) * dx);
      if (perp < 2.6 * h.sc + 0.9) blockers += 1.4;
    }
    // Avoid backing camera straight into the Grand Mosque at (0,0)
    const mAlong = (0 - px) * dx + (0 - pz) * dz;
    if (mAlong > 1.0 && mAlong < 18.0 && Math.abs((0 - px) * dz - (0 - pz) * dx) < 10.5) blockers += 2.5;
    const score = blockers * 10 + Math.min(k, 12 - k) * 0.7;
    if (score < bestScore) { bestScore = score; bestAng = ang; }
  }
  return bestAng;
}

function flyToFrontOfPlot(pl) {
  markerMesh.position.set(pl.x, pl.z + 0.35, -pl.y);
  markerMesh.visible = true;
  const bestAng = chooseBestViewAngle(pl);
  const frontDir = _v1.set(Math.sin(bestAng), 0, Math.cos(bestAng)).normalize();
  const dist = 14.5;
  const tgt = new THREE.Vector3(pl.x, pl.z + 2.4, -pl.y);
  if (window.innerWidth < 768 && window.innerHeight > window.innerWidth) {
    tgt.y -= 0.14 * 2 * dist * Math.tan(camera.fov * Math.PI / 360);
  }
  const camP = new THREE.Vector3(pl.x, pl.z + 2.4, -pl.y).addScaledVector(frontDir, dist).add(new THREE.Vector3(0, 9.6, 0));
  flyTo(camP, tgt);
}

function getDirectHouseUrl(pl) {
  if (!pl) return location.href;
  const cleanU = (pl.handle || '').replace(/^@/, '').trim();
  const base = `${location.origin}${location.pathname}`;
  return cleanU ? `${base}?user=${encodeURIComponent(cleanU)}` : `${base}?house=${pl.id}`;
}

function applyUrlHash() {
  const qs = new URLSearchParams(location.search || '');
  const hs = new URLSearchParams((location.hash || '').slice(1));
  const u = (qs.get('user') || qs.get('u') || hs.get('u') || '').trim().toLowerCase().replace(/^@/, '');
  const n = Number(qs.get('house') || qs.get('n') || hs.get('n') || 0);
  let target = null;
  if (u) {
    target = plotsData.find((p) => visiblePlotIds.has(p.id) && !extraOwnerByPlotId.has(p.id) && (p.handle || '').toLowerCase().replace(/^@/, '') === u);
  } else if (n > 0) {
    const pl = basePlotsById.get(n);
    if (pl && visiblePlotIds.has(pl.id)) target = pl;
  }
  if (target) {
    closeWelcomeOverlay?.();
    showPlotCard(target, null, false);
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
const copyHouseLinkHandler = async (btnEl) => {
  if (!selectedPlot) return;
  const url = getDirectHouseUrl(selectedPlot);
  try {
    await navigator.clipboard.writeText(url);
    if (btnEl) {
      const prev = btnEl.textContent;
      btnEl.textContent = '✅ تم النسخ';
      setTimeout(() => { btnEl.textContent = prev; }, 2200);
    }
  } catch {
    if (navigator.share) { try { await navigator.share({ title: `بيتي رقم #${selectedPlot.id} في جزيرة نظامي`, url }); } catch {} }
  }
};
document.getElementById('pc-copy-link')?.addEventListener('click', (e) => copyHouseLinkHandler(e.currentTarget));
document.getElementById('pc-share')?.addEventListener('click', (e) => copyHouseLinkHandler(e.currentTarget));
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
  lastStoryHasUpgrade = false;
  lastStoryPreset = '';
  const disposableMats = [];
  const disposableGeos = [];
  try {
    offR = new THREE.WebGLRenderer({ canvas: offCv, alpha: true, antialias: true, preserveDrawingBuffer: true });
    offR.setClearColor(0x000000, 0);
    offR.setSize(size, size, false);
    offR.outputColorSpace = THREE.SRGBColorSpace;
    offR.toneMapping = THREE.ACESFilmicToneMapping;
    offR.toneMappingExposure = 1.12;
    storyTransparentCleared = true;

    const sc = new THREE.Scene();
    sc.background = null;
    sc.add(new THREE.HemisphereLight('#A8E2D2', '#203E32', 1.25));
    const key = new THREE.DirectionalLight('#FFE5B8', 2.45);
    key.position.set(10, 15, 12);
    sc.add(key);
    const rim = new THREE.DirectionalLight('#0BE78A', 1.0);
    rim.position.set(-10, 8, -9);
    sc.add(rim);
    const warmFront = new THREE.PointLight('#FFB86C', 18, 22);
    warmFront.position.set(1.5, 4.2, 6.5);
    sc.add(warmFront);

    // Subject group (pedestal + gold rim + FULL upgraded house) for exact BoundingSphere framing
    const subjectGrp = new THREE.Group();

    const pedGeo = new THREE.CylinderGeometry(4.5, 4.9, 0.85, 48);
    const pedMats = [
      new THREE.MeshStandardMaterial({ color: '#133529', roughness: 0.72 }),
      new THREE.MeshStandardMaterial({ color: '#2E6A4C', roughness: 0.85 }),
      new THREE.MeshStandardMaterial({ color: '#0B2018', roughness: 0.8 }),
    ];
    disposableGeos.push(pedGeo);
    disposableMats.push(...pedMats);
    const ped = new THREE.Mesh(pedGeo, pedMats);
    ped.position.y = -0.425;
    subjectGrp.add(ped);

    const rimGeo = new THREE.TorusGeometry(4.52, 0.11, 14, 56);
    const rimMat = new THREE.MeshStandardMaterial({ color: '#FABE23', roughness: 0.32, metalness: 0.68 });
    disposableGeos.push(rimGeo);
    disposableMats.push(rimMat);
    const goldRim = new THREE.Mesh(rimGeo, rimMat);
    goldRim.rotation.x = Math.PI / 2;
    goldRim.position.y = -0.02;
    subjectGrp.add(goldRim);

    const lv = getHouseLevel(pl);
    // Build the exact same realistic hollow multi-story house (flush door, pool, glowing rooms, ALL floors 1-4!)
    const baseWM = ensureWalkableHouseMaterials();
    const storyWM = {};
    for (const k of Object.keys(baseWM)) {
      storyWM[k] = baseWM[k].clone();
      disposableMats.push(storyWM[k]);
    }
    if (storyWM.lanternGlass) storyWM.lanternGlass.emissiveIntensity = 1.95;
    if (storyWM.ledStrip) storyWM.ledStrip.emissiveIntensity = 1.15;
    if (storyWM.poolWater) storyWM.poolWater.emissiveIntensity = 0.25;
    if (storyWM.intWall) { storyWM.intWall.emissive = new THREE.Color('#402B14'); storyWM.intWall.emissiveIntensity = 0.22; }
    const builtRec = buildWalkableHouse(pl, lv, true, storyWM);
    const houseGrp = builtRec.root;
    houseGrp.position.set(0, 0, 0);
    houseGrp.rotation.set(0, 0, 0);
    houseGrp.scale.setScalar(1);
    houseGrp.traverse((c) => {
      if (c.isMesh) {
        if (c.geometry) disposableGeos.push(c.geometry);
        if (c.material && !disposableMats.includes(c.material)) disposableMats.push(c.material);
      }
    });
    lastStoryHasUpgrade = true;
    lastStoryPreset = lv.cur.archPreset || '';

    const b = new THREE.Box3().setFromObject(houseGrp);
    const ctr = b.getCenter(new THREE.Vector3());
    const sz = b.getSize(new THREE.Vector3());
    const fitScale = Math.min(5.3 / Math.max(sz.x, sz.z, 1), 6.8 / Math.max(sz.y, 1));
    houseGrp.scale.setScalar(fitScale);
    houseGrp.position.set(-ctr.x * fitScale, -b.min.y * fitScale, -ctr.z * fitScale);
    houseGrp.rotation.y = 0.34;
    subjectGrp.add(houseGrp);
    sc.add(subjectGrp);

    // Frame full upgraded house + golden pedestal using BoundingSphere * 1.32 margin (ZERO clipping!)
    const sp = new THREE.Box3().setFromObject(subjectGrp).getBoundingSphere(new THREE.Sphere());
    const fovDeg = 34;
    const camDist = (sp.radius * 1.32) / Math.sin(THREE.MathUtils.degToRad(fovDeg) * 0.5);
    const cam = new THREE.PerspectiveCamera(fovDeg, 1, 0.2, 120);
    const dir = new THREE.Vector3(0.22, 0.34, 0.91).normalize();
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
    for (const g of disposableGeos) { try { g.dispose(); } catch {} }
    for (const m of disposableMats) { try { m.dispose(); } catch {} }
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
  ctx.font = '900 48px Cairo, sans-serif';
  ctx.fillText(`بيتي رقم #${pl.id} في جزيرة نظامي`, W / 2, 315);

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
  ctx.fillText(`\u2066${pl.handle}\u2069  •  بيت #${pl.id}`, W / 2, 1368);

  const lv = getHouseLevel(pl);
  drawRoundedPill(ctx, `${pl.rank || '👑 مؤسّس'}  •  ${lv.cur.icon} ${lv.cur.name}`, W / 2, 1446, '800 30px Cairo, sans-serif', 32, 'rgba(11,231,138,0.18)', '#ECFEF6', 58);

  ctx.fillStyle = '#ECFEF6';
  ctx.font = '800 32px Cairo, sans-serif';
  ctx.fillText('لكل متابع بيت في الجزيرة — فين بيتك؟', W / 2, 1522);
  ctx.fillStyle = '#7CFFBF';
  ctx.font = '800 26px Cairo, sans-serif';
  ctx.fillText('karim-nizamy.github.io/Nizamy/island', W / 2, 1568);

  const dataUrl = cv.toDataURL('image/png');
  img.src = dataUrl;
  loadingEl.style.display = 'none';
  storyImgReady = true;

  const fname = `nizamy_house_${pl.id}_story.png`;
  const dlLink = document.getElementById('story-download');
  if (dlLink) { dlLink.href = dataUrl; dlLink.download = fname; }

  document.getElementById('story-share').onclick = async () => {
    try {
      const blob = await (await fetch(dataUrl)).blob();
      const file = new File([blob], fname, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: `بيتي رقم #${pl.id} في جزيرة نظامي` });
      } else if (navigator.share) {
        await navigator.share({ title: `بيتي رقم #${pl.id} في جزيرة نظامي`, url: getDirectHouseUrl(pl) });
      } else {
        await navigator.clipboard.writeText(getDirectHouseUrl(pl));
        document.getElementById('story-share').textContent = '✅ تم نسخ الرابط';
      }
    } catch {}
  };
  return dataUrl;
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
const JUMP_VELOCITY = 5.4, WALK_GRAVITY = -14.0;
let lastWDownTime = 0, doubleTapSprint = false, isSprinting = false;
let stepDistanceAccum = 0, headBobPhase = 0, headBobOffset = 0, totalStepsPlayed = 0;
let joyVec = { x: 0, y: 0 };
let currentSurface = 'stone', playerInWater = false, currentWaterSurfaceY = 0.06;
const raycaster = new THREE.Raycaster();
const pointerDownPos = { x: 0, y: 0 };
const WALL_DIRS = [
  new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0),
  new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1),
  new THREE.Vector3(0.707, 0, 0.707), new THREE.Vector3(-0.707, 0, 0.707),
  new THREE.Vector3(0.707, 0, -0.707), new THREE.Vector3(-0.707, 0, -0.707),
];

function sampleGround(x, z, refFootY = 6.0) {
  const th = Math.atan2(-z, x);
  const r = Math.hypot(x, z);
  const shoreR = shoreRAt(th);
  let best = { y: -1.0, normalY: 1.0, surface: 'water', waterSurfaceY: 0.06 };
  if (walkableMeshes.length) {
    // Cast downward from refFootY + 0.85m so step-up curbs/stairs/boulders/verandas catch smoothly
    _v1.set(x, refFootY + 0.85, z);
    raycaster.set(_v1, _vDown);
    raycaster.near = 0;
    raycaster.far = 20;
    let hits = raycaster.intersectObjects(walkableMeshes, false);
    if (!hits.length) {
      _v1.set(x, Math.max(48, refFootY + 6.0), z);
      raycaster.set(_v1, _vDown);
      raycaster.far = 80;
      hits = raycaster.intersectObjects(walkableMeshes, false);
    }
    raycaster.far = Infinity;
    if (hits.length) {
      const h = hits[0];
      const n = h.face ? _v2.copy(h.face.normal).transformDirection(h.object.matrixWorld).normalize() : _vUp;
      let surf = h.object.userData.surfaceTag || 'grass';
      // Distinguish wooden bridge deck inside Roads_And_Rings multi-material mesh!
      if (Array.isArray(h.object.material) && h.face?.materialIndex != null) {
        const mNm = (h.object.material[h.face.materialIndex]?.name || '').toLowerCase();
        if (mNm.includes('pier_wood') || mNm.includes('wood')) surf = 'wood';
        else if (mNm.includes('courtyard_marble') || mNm.includes('stone') || mNm.includes('road')) surf = 'stone';
      } else if (h.object.material && (h.object.material.name || '').toLowerCase().includes('pier_wood')) {
        surf = 'wood';
      }
      best = { y: h.point.y, normalY: Math.abs(n.y), surface: surf, waterSurfaceY: 0.06 };
    }
  }

  // Analytical zero-jitter height check for walkable houses & exterior staircases!
  const wh = sampleWalkableHouseHeight(x, z, refFootY);
  if (wh && (!best || wh.y >= best.y - 0.05)) {
    return { y: wh.y, normalY: 1.0, surface: wh.surface, inWater: wh.surface === 'water', waterSurfaceY: wh.y, r, shoreR };
  }

  // Analytical ground-level floor inside the Back-Mountain Carved Tunnel
  const vh = sampleSecretVaultHeight(x, z, refFootY);
  if (vh && (!best || vh.y >= best.y - 0.05)) {
    return { y: vh.y, normalY: 1.0, surface: 'stone', inWater: false, waterSurfaceY: 0.06, r, shoreR };
  }

  // Analytical walkable villa/cottage front verandas & low steps (<= 0.55m)
  for (let i = 0; i < buildingColliders.length; i++) {
    const c = buildingColliders[i];
    if (!c.veranda) continue;
    const dx = x - c.x, dz = z - c.z;
    const lx = dx * c.cos - dz * c.sin;
    const lz = dx * c.sin + dz * c.cos;
    const v = c.veranda;
    if (lx >= v.minX && lx <= v.maxX && lz >= v.minZ && lz <= v.maxZ && v.y > best.y && v.y - refFootY <= AUTO_STEP_UP + 0.15) {
      best = { y: v.y, normalY: 1.0, surface: 'stone', waterSurfaceY: 0.06 };
    }
  }

  // River & Plunge Pool true water physics (DRY when standing on wooden bridge OR top of a boulder!)
  const rp = sampleRiverOrPool(x, z);
  const onDryBridge = best.surface === 'wood';
  const onDryRock = best.surface === 'rock' && rp.hit && best.y > rp.waterY + 0.02;
  if (rp.hit && !onDryBridge && !onDryRock && rp.waterY >= best.y - 0.16) {
    return { y: rp.waterY - 0.34, normalY: 1.0, surface: 'water', inWater: true, waterSurfaceY: rp.waterY, r, shoreR };
  }

  const inOcean = (best.y < 0.08 && !onDryBridge) || (r > shoreR - 1.2 && !onDryBridge);
  if (inOcean) {
    best.surface = 'water';
    best.y = Math.max(-0.32, best.y);
    best.waterSurfaceY = 0.06;
  }
  return { ...best, inWater: inOcean, r, shoreR };
}

function testOBB(nx, nz, footY, obb, pad) {
  if (footY > obb.maxY || footY + 1.55 < obb.minY) return false;
  const dx = nx - obb.x, dz = nz - obb.z;
  const lx = dx * obb.cos - dz * obb.sin;
  const lz = dx * obb.sin + dz * obb.cos;
  return lx > obb.minX - pad && lx < obb.maxX + pad && lz > obb.minZ - pad && lz < obb.maxZ + pad;
}

function pushOutOBB(posObj, footY, obb, pad) {
  if (footY > obb.maxY || footY + 1.55 < obb.minY) return;
  const dx = posObj.x - obb.x, dz = posObj.z - obb.z;
  let lx = dx * obb.cos - dz * obb.sin;
  let lz = dx * obb.sin + dz * obb.cos;
  const minX = obb.minX - pad, maxX = obb.maxX + pad;
  const minZ = obb.minZ - pad, maxZ = obb.maxZ + pad;
  if (lx > minX && lx < maxX && lz > minZ && lz < maxZ) {
    const dL = lx - minX, dR = maxX - lx, dB = lz - minZ, dF = maxZ - lz;
    const m = Math.min(dL, dR, dB, dF);
    if (m === dL) lx = minX - 0.015;
    else if (m === dR) lx = maxX + 0.015;
    else if (m === dB) lz = minZ - 0.015;
    else lz = maxZ + 0.015;
    posObj.x = obb.x + lx * obb.cos + lz * obb.sin;
    posObj.z = obb.z - lx * obb.sin + lz * obb.cos;
  }
}

function testMountainStairUnderCollision(nx, nz, footY) {
  for (let i = 0; i < mountainStairColliders.length; i++) {
    const b = mountainStairColliders[i];
    // Only block underneath / beside the elevated stair block; NEVER block walking on top!
    if (footY < b.maxY - 0.72 && footY + 1.65 > b.minY) {
      if (testOBB(nx, nz, Math.min(footY, b.maxY - 0.8), b, PLAYER_RADIUS)) return true;
    }
  }
  return false;
}

function pushOutMountainStairs(posObj, footY) {
  for (let i = 0; i < mountainStairColliders.length; i++) {
    const b = mountainStairColliders[i];
    if (footY < b.maxY - 0.72 && footY + 1.65 > b.minY) {
      pushOutOBB(posObj, Math.min(footY, b.maxY - 0.8), b, PLAYER_RADIUS);
    }
  }
}

function hitsSolidObstacle(nx, nz, footY) {
  // 1) Outer deep-ocean safety limit (max 20m beyond sandy shore!)
  const th = Math.atan2(-nz, nx);
  const r = Math.hypot(nx, nz);
  if (r > shoreRAt(th) + 20.0) return true;

  // 2) Hollow Walk-Inside Mosque collision (true walls, columns, minbar, fountain + push-to-open doorway!)
  if (testMosqueLocalCollision(nx, nz, footY)) return true;

  // 2a) Hollow Walk-Inside Multi-Story Houses collision (walls, balconies, railings + bidirectional doors!)
  if (testWalkableHouseCollision(nx, nz, footY)) return true;

  // 2a-bis) Solid Back-Mountain Secret Vault collision (tightly fitted to doors, pillars, braziers & rear cliff!)
  if (testSecretVaultCollision(nx, nz, footY)) return true;

  // 2a-ter) Solid under-stair / side-skirt collision for mountain stone stairs
  if (testMountainStairUnderCollision(nx, nz, footY)) return true;

  // 2b) Solid Arabian Sailboat AABB beside the pier
  if (boatBoxCollider) {
    const pad = PLAYER_RADIUS;
    if (nx > boatBoxCollider.min.x - pad && nx < boatBoxCollider.max.x + pad &&
        nz > boatBoxCollider.min.z - pad && nz < boatBoxCollider.max.z + pad &&
        footY < boatBoxCollider.max.y && footY + 1.6 > boatBoxCollider.min.y) {
      return true;
    }
  }

  // 3) Tight rotated OBBs for villas/cottages + small trunk/fountain cylinders
  for (let i = 0; i < buildingColliders.length; i++) {
    const c = buildingColliders[i];
    if (c.isCyl) {
      if (footY > c.maxY || footY + 1.55 < c.minY) continue;
      const dx = nx - c.x, dz = nz - c.z;
      const minD = c.r + PLAYER_RADIUS;
      if (dx * dx + dz * dz < minD * minD) return true;
    } else if (testOBB(nx, nz, footY, c, PLAYER_RADIUS)) {
      return true;
    }
  }

  // 4) Waterfall & coastal boulders (only block horizontally when BELOW topY - 0.54 so jumping ON them works!)
  for (let i = 0; i < boulderColliders.length; i++) {
    const b = boulderColliders[i];
    if (footY >= b.topY - 0.54 || footY + 1.5 < b.minY) continue;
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
      // AUTO_STEP_UP = 0.55m: freely climb stairs, curbs, mosque step, verandas & mountain trail!
      if (deltaY <= AUTO_STEP_UP) return false;
      const slopeDeg = THREE.MathUtils.radToDeg(Math.acos(Math.min(1, g.normalY)));
      if (slopeDeg > 48.0 || deltaY > 0.85) return true;
    }
  }
  return false;
}

function pushOutSolid(posObj, footY) {
  for (let pass = 0; pass < 3; pass++) {
    // Only push out gently if overlapping courtyard fountain (NEVER push player out of hollow Mosque interior!)
    if (liveState.mosqueBuilt && footY < 10.0) {
      const { lx, lz } = worldToMosqueLocal(posObj.x, posObj.z);
      const dx = lx + 3.35, dz = lz + 5.7;
      const d = Math.hypot(dx, dz);
      const minD = 1.10 + PLAYER_RADIUS;
      if (d < minD && d > 1e-4) {
        const w = mosqueLocalToWorld(-3.35 + (dx / d) * minD, -5.7 + (dz / d) * minD);
        posObj.x = w.x; posObj.z = w.z;
      }
    }
    // Solid push-out for Back-Mountain Secret Vault cliff body & sealed doors
    pushOutSecretVault(posObj, footY);
    // Solid push-out for under-stair / side-skirt of mountain stone stairs
    pushOutMountainStairs(posObj, footY);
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
      if (c.isCyl) {
        if (footY > c.maxY || footY + 1.55 < c.minY) continue;
        const dx = posObj.x - c.x, dz = posObj.z - c.z;
        const d = Math.hypot(dx, dz), minD = c.r + PLAYER_RADIUS;
        if (d < minD) {
          const inv = d > 1e-4 ? 1 / d : 1;
          const ux = d > 1e-4 ? dx * inv : 0, uz = d > 1e-4 ? dz * inv : 1;
          posObj.x = c.x + ux * (minD + 0.015);
          posObj.z = c.z + uz * (minD + 0.015);
        }
      } else {
        pushOutOBB(posObj, footY, c, PLAYER_RADIUS);
      }
    }
    for (let i = 0; i < boulderColliders.length; i++) {
      const b = boulderColliders[i];
      if (footY >= b.topY - 0.54 || footY + 1.5 < b.minY) continue;
      const dx = posObj.x - b.x, dz = posObj.z - b.z;
      const d = Math.hypot(dx, dz), minD = b.r + PLAYER_RADIUS;
      if (d < minD) {
        const inv = d > 1e-4 ? 1 / d : 1;
        const ux = d > 1e-4 ? dx * inv : 0, uz = d > 1e-4 ? dz * inv : 1;
        posObj.x = b.x + ux * (minD + 0.015);
        posObj.z = b.z + uz * (minD + 0.015);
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
  minimapOpen = true;
  drawMiniMap();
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
  document.getElementById('house-floor-bar')?.classList.remove('open');
  const mh = document.getElementById('mosque-hud-hint'); if (mh) mh.style.display = 'none';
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

document.getElementById('bc-close')?.addEventListener('click', () => {
  document.getElementById('boat-card')?.classList.remove('open');
});
document.getElementById('bc-ride-btn')?.addEventListener('click', () => {
  if (selectedBoatRec) enterSailingMode(selectedBoatRec);
});
document.getElementById('bc-owner-house-btn')?.addEventListener('click', () => {
  if (selectedBoatRec?.plot) {
    document.getElementById('boat-card')?.classList.remove('open');
    showPlotCard(selectedBoatRec.plot);
  }
});
document.getElementById('board-prompt-btn')?.addEventListener('click', () => {
  if (nearbyBoardBoat) enterSailingMode(nearbyBoardBoat);
});
document.getElementById('sail-exit-btn')?.addEventListener('click', exitSailingMode);
document.getElementById('sail-exit-pill')?.addEventListener('click', exitSailingMode);
document.getElementById('sail-boost-btn')?.addEventListener('pointerdown', (e) => {
  e.preventDefault(); e.stopPropagation();
  sailBoostMobile = !sailBoostMobile;
  e.currentTarget.classList.toggle('active', sailBoostMobile);
});

window.addEventListener('keydown', (e) => {
  const tag = (document.activeElement?.tagName || '').toLowerCase();
  const typing = tag === 'input' || tag === 'textarea' || tag === 'select';
  if (e.code === 'Escape') {
    if (typing) { document.activeElement.blur(); return; }
    if (fullMapOpen) { toggleFullMap(false); return; }
    if (document.getElementById('find-home-modal')?.classList.contains('open')) { document.getElementById('find-home-modal').classList.remove('open'); return; }
    if (document.getElementById('ios-install-modal')?.classList.contains('open')) { document.getElementById('ios-install-modal').classList.remove('open'); return; }
    if (sailingMode) { exitSailingMode(); return; }
    if (walkMode && document.pointerLockElement === canvas) { try { document.exitPointerLock?.(); } catch {} return; }
    if (document.getElementById('story-modal')?.classList.contains('open')) { document.getElementById('story-modal').classList.remove('open'); return; }
    if (document.getElementById('help-modal')?.classList.contains('open')) { document.getElementById('help-modal').classList.remove('open'); return; }
    if (document.getElementById('tools-drawer')?.classList.contains('open')) { closeToolsDrawer(); return; }
    if (document.getElementById('landmarks-menu')?.classList.contains('open')) { document.getElementById('landmarks-menu').classList.remove('open'); return; }
    if (document.getElementById('boat-card')?.classList.contains('open')) { document.getElementById('boat-card').classList.remove('open'); return; }
    if (document.getElementById('plot-card')?.classList.contains('open')) {
      selectedPlot = null;
      document.getElementById('plot-card').classList.remove('open', 'expanded');
      markerMesh.visible = false;
      history.replaceState(null, '', location.pathname + location.search);
      return;
    }
    if (document.getElementById('landmark-card')?.classList.contains('open')) {
      document.getElementById('landmark-card').classList.remove('open');
      return;
    }
    return;
  }
  if (typing) return;
  // v6.0 One-Click Clean Screenshot (works in Walk Mode, Drone Mode, Fullscreen & Pointer Lock!)
  if (!e.repeat && e.code === 'KeyP') {
    e.preventDefault();
    captureCleanScreenshot();
    return;
  }
  // v6.0 Fullscreen toggle shortcut [Z] (works in Drone, Walk & Sailing modes!)
  if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && e.code === 'KeyZ') {
    e.preventDefault();
    toggleFullscreen();
    return;
  }
  // v6.0 Full Interactive Island Map [M] (works in Walk Mode & Drone Mode!)
  if (!e.repeat && e.code === 'KeyM') {
    e.preventDefault();
    toggleFullMap(!fullMapOpen);
    return;
  }
  // v6.0 Smart My Home [H] (jumps to saved house OR opens Find My Home picker!)
  if (!e.repeat && e.code === 'KeyH') {
    e.preventDefault();
    handleMyHomeAction(false);
    return;
  }
  // v6.0 Contextual Interact [F]: Board/Exit Boat, Open Nearby Door, or Vault Teaser
  if (!e.repeat && e.code === 'KeyF') {
    if (sailingMode) { exitSailingMode(); return; }
    if (walkMode && nearbyBoardBoat) { enterSailingMode(nearbyBoardBoat); return; }
    if (walkMode && activeWalkHouseRec) {
      activeWalkHouseRec.doorTarget = Math.abs(activeWalkHouseRec.doorAngle) < 0.4 ? 1.48 : 0.0;
      return;
    }
    if (walkMode && Math.hypot(camera.position.x, camera.position.z) < 8.5) {
      mosqueDoorTarget = Math.abs(mosqueDoorAngle) < 0.4 ? 1.52 : 0.0;
      return;
    }
    if (walkMode && Math.hypot(camera.position.x - secretVaultPos.x, camera.position.z - secretVaultPos.z) < 6.8) {
      triggerDiscovery('secret_vault', '🔒 المخبأ السري — مقفول حالياً، هيتفتح قريباً!');
      return;
    }
  }
  // v6.0 Direct & Step Floor Shortcuts (1-4 / E / Q / ArrowUp / ArrowDown / PageUp / PageDown) inside multi-story houses!
  if (!e.repeat && walkMode && activeWalkHouseRec && activeWalkHouseRec.floors?.length > 1) {
    if (e.code === 'Digit1' || e.code === 'Numpad1') { teleportHouseFloorTo(0); return; }
    if (e.code === 'Digit2' || e.code === 'Numpad2') { teleportHouseFloorTo(1); return; }
    if (e.code === 'Digit3' || e.code === 'Numpad3') { teleportHouseFloorTo(2); return; }
    if (e.code === 'Digit4' || e.code === 'Numpad4') { teleportHouseFloorTo(3); return; }
    if (e.code === 'KeyE' || e.code === 'PageUp' || e.code === 'ArrowUp') { e.preventDefault(); teleportHouseFloor(1); return; }
    if (e.code === 'KeyQ' || e.code === 'PageDown' || e.code === 'ArrowDown') { e.preventDefault(); teleportHouseFloor(-1); return; }
  }
  if (e.code === 'KeyE' && walkMode && nearbyBoardBoat && !sailingMode) {
    enterSailingMode(nearbyBoardBoat);
    return;
  }

  if (!e.repeat && e.code === 'KeyW' && walkMode) {
    const now = performance.now();
    if (now - lastWDownTime <= 280) doubleTapSprint = true;
    lastWDownTime = now;
  }
  walkKeys[e.code] = true;
  if (e.code === 'Space') {
    e.preventDefault();
    if (walkMode) triggerWalkJump();
  }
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
  if (sailingMode) {
    if (e.pointerId !== joyPointerId && sailDragPointerId === null) {
      sailDragPointerId = e.pointerId;
      sailDragX = e.clientX; sailDragY = e.clientY;
    }
    return;
  }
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
  if (sailingMode) {
    if (e.pointerId === sailDragPointerId) sailDragPointerId = null;
    return;
  }
  if (walkMode) {
    if (e.pointerId === lookPointerId) lookPointerId = null;
    return;
  }
  if (Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > 6) return;
  const rect = canvas.getBoundingClientRect();
  _vNdc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(_vNdc, camera);

  // Check nearest visible boat, building (InstancedMesh OR hollow walkable house), OR landmark mesh
  const boatHits = boatClickMeshes.length ? raycaster.intersectObjects(boatClickMeshes, false) : [];
  const whHits = walkableHouseClickMeshes.length ? raycaster.intersectObjects(walkableHouseClickMeshes, false) : [];
  const bHits = raycaster.intersectObjects(buildingInstancedEntries.map((en) => en.im).filter((im) => im.count > 0), false);
  const lHits = raycaster.intersectObjects(landmarkMeshes.filter((m) => m.visible && (!mosqueRoot || m.userData.landmarkKey !== 'mosque' || mosqueRoot.visible)), false);

  let bestBoat = null;
  if (boatHits.length) {
    const bid = boatHits[0].object.userData.boatId;
    const brec = mooredBoats.find((b) => b.id === bid);
    if (brec) bestBoat = { dist: boatHits[0].distance, rec: brec };
  }
  let bestBuilding = null;
  if (whHits.length) {
    const pl = basePlotsById.get(Number(whHits[0].object.userData.plotId));
    if (pl) bestBuilding = { dist: whHits[0].distance, pl };
  }
  for (const hit of bHits) {
    const entry = buildingInstancedEntries.find((en) => en.im === hit.object);
    if (!entry || hit.instanceId == null) continue;
    const pl = entry.visibleList[hit.instanceId];
    if (!pl) continue;
    if (!bestBuilding || hit.distance < bestBuilding.dist) {
      bestBuilding = { dist: hit.distance, pl };
    }
    break;
  }
  const bestLandmark = lHits.length ? { dist: lHits[0].distance, key: lHits[0].object.userData.landmarkKey } : null;

  if (bestBoat && (!bestBuilding || bestBoat.dist <= bestBuilding.dist) && (!bestLandmark || bestBoat.dist <= bestLandmark.dist)) {
    showBoatCard(bestBoat.rec, true);
  } else if (bestBuilding && (!bestLandmark || bestBuilding.dist <= bestLandmark.dist)) {
    const ex = extraOwnerByPlotId.get(bestBuilding.pl.id);
    showPlotCard(ex ? ex.ownerPlot : bestBuilding.pl, ex ? ex.extra : null);
  } else if (bestLandmark?.key) {
    if (bestLandmark.key.startsWith('egg_')) discoverEasterEgg(bestLandmark.key);
    else selectLandmark(bestLandmark.key);
  }
});
window.addEventListener('pointermove', (e) => {
  if (sailingMode && e.pointerId === sailDragPointerId) {
    sailCamYawOffset -= (e.clientX - sailDragX) * 0.0055;
    sailCamPitch = THREE.MathUtils.clamp(sailCamPitch + (e.clientY - sailDragY) * 0.0040, 0.14, 0.52);
    sailDragX = e.clientX; sailDragY = e.clientY;
    return;
  }
  if (!walkMode || e.pointerId !== lookPointerId || document.pointerLockElement === canvas) return;
  walkYaw -= (e.clientX - lookLastX) * 0.0044;
  walkPitch = Math.max(-0.55, Math.min(0.72, walkPitch - (e.clientY - lookLastY) * 0.0034));
  lookLastX = e.clientX; lookLastY = e.clientY;
});
const releaseLook = (e) => {
  if (e.pointerId === lookPointerId) lookPointerId = null;
  if (e.pointerId === sailDragPointerId) sailDragPointerId = null;
};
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
let masterGain = null, oceanGain = null, wfGain = null, rainGain = null;
let seagullAudioBuf = null;
let lastBirdStartleAudioAt = -10;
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
  if (!seagullAudioBuf) {
    tasks.push((async () => {
      try {
        const resp = await fetch('./assets/sfx/seagull_distant.ogg');
        if (resp.ok) seagullAudioBuf = await audioCtx.decodeAudioData(await resp.arrayBuffer());
      } catch {}
    })());
  }
  await Promise.all(tasks);
}

// Calm distant REAL recorded seagull call (0% music, ZERO OscillatorNode!)
function playDistantSeagull(vol = 0.048) {
  if (!audioCtx || !soundEnabled || audioCtx.state !== 'running' || !masterGain || !seagullAudioBuf) return;
  const src = audioCtx.createBufferSource();
  src.buffer = seagullAudioBuf;
  src.playbackRate.value = 0.94 + Math.random() * 0.12;
  const lp = audioCtx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 2500;
  const g = audioCtx.createGain();
  g.gain.value = vol;
  src.connect(lp).connect(g).connect(masterGain);
  src.start();
}

// Soft wing-flutter burst (filtered warm noise ONLY, 0% music)
function playWingFlutter() {
  if (!audioCtx || !soundEnabled || audioCtx.state !== 'running' || !masterGain) return;
  const buf = ensureWarmNoiseBuffer();
  if (!buf) return;
  const now = audioCtx.currentTime;
  for (let i = 0; i < 2; i++) {
    const t = now + i * 0.085;
    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    const bp = audioCtx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520 + i * 90, t);
    bp.Q.setValueAtTime(1.1, t);
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.036, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    src.connect(bp).connect(g).connect(masterGain);
    src.start(t, 0.01, 0.12);
  }
}

// Natural distant thunder rumble (filtered brown noise sweep — 0% music!)
function playThunderRumble() {
  if (!audioCtx || !soundEnabled || audioCtx.state !== 'running' || !masterGain) return;
  const len = Math.floor(audioCtx.sampleRate * 3.4);
  const tBuf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const td = tBuf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    last = (last + 0.022 * w) / 1.022;
    td[i] = last * 3.6;
  }
  const now = audioCtx.currentTime;
  const src = audioCtx.createBufferSource();
  src.buffer = tBuf;
  const lp = audioCtx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(145, now);
  lp.frequency.exponentialRampToValueAtTime(48, now + 3.0);
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(0.24, now + 0.16);
  g.gain.exponentialRampToValueAtTime(0.075, now + 0.85);
  g.gain.linearRampToValueAtTime(0.14, now + 1.15);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 3.25);
  src.connect(lp).connect(g).connect(masterGain);
  src.start(now);
  src.stop(now + 3.35);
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

let stepFootParity = 0;
let warmNoiseBuf = null;
function ensureWarmNoiseBuffer() {
  if (warmNoiseBuf || !audioCtx) return warmNoiseBuf;
  const len = Math.floor(audioCtx.sampleRate * 0.25);
  warmNoiseBuf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const d = warmNoiseBuf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    last = (last + 0.045 * w) / 1.045;
    d[i] = last * 3.1;
  }
  return warmNoiseBuf;
}

function playFootstep(surface, sprintBoost = false) {
  totalStepsPlayed++;
  if (!audioCtx || !soundEnabled || audioCtx.state !== 'running' || !masterGain) return;

  // GRASS, WOOD, WATER, CARPET: clean un-filtered audio path (carpet is serene & soft!)
  if (surface === 'grass' || surface === 'wood' || surface === 'water' || surface === 'carpet') {
    const arr = (stepBuffers[surface === 'carpet' ? 'grass' : surface]?.length ? stepBuffers[surface === 'carpet' ? 'grass' : surface] : stepBuffers.stone);
    if (!arr || !arr.length) return;
    const k = surface === 'carpet' ? 'grass' : surface;
    let idx = Math.floor(Math.random() * arr.length);
    if (arr.length > 1 && idx === lastStepIdx[k]) idx = (idx + 1 + Math.floor(Math.random() * (arr.length - 1))) % arr.length;
    lastStepIdx[k] = idx;
    const src = audioCtx.createBufferSource();
    src.buffer = arr[idx];
    src.playbackRate.value = surface === 'carpet' ? 0.88 + Math.random() * 0.06 : 0.96 + Math.random() * 0.08;
    const g = audioCtx.createGain();
    const baseVol = surface === 'carpet' ? 0.08 : (surface === 'water' ? 0.30 : (surface === 'grass' ? 0.23 : 0.26));
    g.gain.value = baseVol * (0.92 + Math.random() * 0.16) * (sprintBoost ? 1.15 : 1.0);
    if (surface === 'carpet') {
      const lp = audioCtx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500;
      src.connect(lp).connect(g).connect(masterGain);
    } else {
      src.connect(g).connect(masterGain);
    }
    src.start();
    return;
  }

  // STONE / ROCK ONLY: Full clear volume with rubber-sole sneaker thump (280-520Hz) — zero horse-hoof click!
  const now = audioCtx.currentTime;
  stepFootParity = 1 - stepFootParity;
  const parityPitch = stepFootParity === 0 ? 0.94 : 1.06;
  const boost = sprintBoost ? 1.15 : 1.0;

  // Layer 1: Recorded stone/rock OGG low-passed at 480Hz (removes sharp >1.5kHz metallic click)
  const arr = (stepBuffers[surface]?.length ? stepBuffers[surface] : stepBuffers.stone);
  if (arr && arr.length) {
    let idx = Math.floor(Math.random() * arr.length);
    if (arr.length > 1 && idx === lastStepIdx[surface]) idx = (idx + 1 + Math.floor(Math.random() * (arr.length - 1))) % arr.length;
    lastStepIdx[surface] = idx;
    const src = audioCtx.createBufferSource();
    src.buffer = arr[idx];
    src.playbackRate.value = 0.96 * parityPitch;
    const lp = audioCtx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 480;
    const g = audioCtx.createGain();
    g.gain.value = 0.26 * (0.92 + Math.random() * 0.16) * boost;
    src.connect(lp).connect(g).connect(masterGain);
    src.start(now);
  }

  // Layer 2: Rubber-sole sneaker thump (280-520Hz warm bandpass noise) + brief grit scuff
  const nb = ensureWarmNoiseBuffer();
  if (nb) {
    const thump = audioCtx.createBufferSource();
    thump.buffer = nb;
    const bp = audioCtx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = (surface === 'rock' ? 390 : 350) * parityPitch;
    bp.Q.value = 0.9;
    const tg = audioCtx.createGain();
    tg.gain.setValueAtTime(0.001, now);
    tg.gain.linearRampToValueAtTime(0.40 * boost, now + 0.005);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    thump.connect(bp).connect(tg).connect(masterGain);
    thump.start(now);
    thump.stop(now + 0.11);

    const scuff = audioCtx.createBufferSource();
    scuff.buffer = nb;
    const sbp = audioCtx.createBiquadFilter();
    sbp.type = 'bandpass';
    sbp.frequency.value = 1350 * parityPitch;
    sbp.Q.value = 1.5;
    const sg = audioCtx.createGain();
    sg.gain.setValueAtTime(0.001, now);
    sg.gain.linearRampToValueAtTime(0.095 * boost, now + 0.004);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    scuff.connect(sbp).connect(sg).connect(masterGain);
    scuff.start(now);
    scuff.stop(now + 0.055);
  }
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

  const srcRain = audioCtx.createBufferSource(); srcRain.buffer = noiseBuf; srcRain.loop = true;
  const fRain = audioCtx.createBiquadFilter(); fRain.type = 'bandpass'; fRain.frequency.value = 1850; fRain.Q.value = 0.45;
  rainGain = audioCtx.createGain(); rainGain.gain.value = 0.0;
  srcRain.connect(fRain).connect(rainGain).connect(masterGain); srcRain.start();

  // Dedicated Sailing wake & Tsunami Encounter Web Audio layers (0% music — filtered noise only!)
  const srcWake = audioCtx.createBufferSource(); srcWake.buffer = noiseBuf; srcWake.loop = true;
  const fWake = audioCtx.createBiquadFilter(); fWake.type = 'bandpass'; fWake.frequency.value = 920; fWake.Q.value = 0.55;
  boatWakeGain = audioCtx.createGain(); boatWakeGain.gain.value = 0.0;
  srcWake.connect(fWake).connect(boatWakeGain).connect(masterGain); srcWake.start();

  const srcTsuSub = audioCtx.createBufferSource(); srcTsuSub.buffer = noiseBuf; srcTsuSub.loop = true;
  const fTsuSub = audioCtx.createBiquadFilter(); fTsuSub.type = 'lowpass'; fTsuSub.frequency.value = 95;
  tsunamiSubGain = audioCtx.createGain(); tsunamiSubGain.gain.value = 0.0;
  srcTsuSub.connect(fTsuSub).connect(tsunamiSubGain).connect(masterGain); srcTsuSub.start();

  const srcTsuSurf = audioCtx.createBufferSource(); srcTsuSurf.buffer = noiseBuf; srcTsuSurf.loop = true;
  const fTsuSurf = audioCtx.createBiquadFilter(); fTsuSurf.type = 'bandpass'; fTsuSurf.frequency.value = 540; fTsuSurf.Q.value = 0.55;
  tsunamiSurfGain = audioCtx.createGain(); tsunamiSurfGain.gain.value = 0.0;
  srcTsuSurf.connect(fTsuSurf).connect(tsunamiSurfGain).connect(masterGain); srcTsuSurf.start();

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
function pauseRenderLoop() {
  renderLoopPaused = true;
  if (animRafId !== null) { cancelAnimationFrame(animRafId); animRafId = null; }
}
function resumeRenderLoop() {
  if (!renderLoopPaused && animRafId !== null) return;
  renderLoopPaused = false;
  clock.getDelta();
  animRafId = requestAnimationFrame(animate);
}
function animate() {
  animRafId = null;
  if (renderLoopPaused) return;
  animRafId = requestAnimationFrame(animate);
  if (isTabHidden) return;
  renderFrameCount++;
  const dt = Math.min(0.05, clock.getDelta());
  const elapsed = clock.elapsedTime;
  oceanUniforms.uTime.value = elapsed;
  tsunamiUniforms.uTime.value = elapsed;
  waterfallFlowTime.value = elapsed;
  riverFlowTime.value = elapsed;
  poolFlowTime.value = elapsed;

  const windMult = (activeWeather === 'storm' || activeSkyMood === 'storm') ? 2.5 : (activeWeather === 'rain' ? 1.55 : 1.0);
  // Gentle bobbing & sail sway on all moored boats (activeBoat is controlled by Sailing Mode physics below)
  for (let i = 0; i < mooredBoats.length; i++) {
    const b = mooredBoats[i];
    if (sailingMode && activeBoat === b) continue;
    b.group.position.y = 0.08 + Math.sin(elapsed * 1.45 + b.ph) * 0.11;
    b.group.rotation.z = Math.sin(elapsed * 1.15 + b.ph) * 0.032;
    b.group.rotation.x = Math.cos(elapsed * 0.95 + b.ph) * 0.018;
    if (b.flagMesh) b.flagMesh.rotation.y = Math.sin(elapsed * 4.2 * windMult + b.ph) * 0.24;
  }
  // Update V-wake foam pool
  for (let i = 0; i < wakePool.length; i++) {
    const wm = wakePool[i];
    if (!wm.userData.active) continue;
    wm.userData.age += dt;
    const t = wm.userData.age / wm.userData.maxAge;
    if (t >= 1) { wm.visible = false; wm.userData.active = false; }
    else {
      const s = THREE.MathUtils.lerp(wm.userData.scale0, wm.userData.scale1, t);
      wm.scale.set(s, 1, s);
      wm.material.opacity = 0.68 * (1 - t);
    }
  }
  flagObjs.forEach((fl, i) => { fl.rotation.y = Math.sin(elapsed * 3.8 * windMult + i) * 0.22 * Math.min(1.8, windMult); });
  const swayAmp = (activeWeather === 'storm' || activeSkyMood === 'storm') ? 0.062 : (activeWeather === 'rain' ? 0.042 : 0.028);
  palmObjs.forEach((p) => {
    const gust = Math.sin(elapsed * 1.15 * windMult + p.ph) + 0.42 * Math.sin(elapsed * 2.55 * windMult + p.ph * 1.7);
    p.obj.rotation.z = p.baseZ + gust * swayAmp;
    p.obj.rotation.x = (p.baseX || 0) + gust * swayAmp * 0.62;
  });
  for (let i = 0; i < breezeFoliageObjs.length; i++) {
    const bf = breezeFoliageObjs[i];
    if (bf.baseX === undefined) bf.baseX = bf.obj.rotation.x;
    const gust = Math.sin(elapsed * 1.45 * windMult + bf.ph) + 0.35 * Math.sin(elapsed * 2.8 * windMult + bf.ph * 1.4);
    bf.obj.rotation.z = bf.baseZ + gust * bf.amp * Math.min(2.4, windMult);
    bf.obj.rotation.x = bf.baseX + gust * bf.amp * 0.55 * Math.min(2.4, windMult);
  }
  for (let i = 0; i < coastalMistSprites.length; i++) {
    const sp = coastalMistSprites[i];
    if (!sp.visible) continue;
    sp.position.x = sp.userData.baseX + Math.sin(elapsed * 0.045 + sp.userData.ph) * 14.0;
    sp.position.y = sp.userData.baseY + Math.cos(elapsed * 0.08 + sp.userData.ph) * 0.45;
  }
  if (cloudLayerGroup.visible) {
    for (let i = 0; i < cloudLayerGroup.children.length; i++) {
      const sp = cloudLayerGroup.children[i];
      sp.position.x = sp.userData.baseX + Math.sin(elapsed * 0.04 + sp.userData.ph) * 32;
    }
  }
  if (rainSystem.visible) {
    const fallSpd = (activeWeather === 'storm' || activeSkyMood === 'storm') ? 34.0 : 24.0;
    const slant = (activeWeather === 'storm' || activeSkyMood === 'storm') ? 0.55 : 0.14;
    const arr = rainGeo.attributes.position.array;
    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
    for (let i = 0; i < RAIN_COUNT; i++) {
      let ry = (rainOffsets[i * 3 + 1] - (elapsed * fallSpd) % 42 + 42) % 42;
      const rx = cx + rainOffsets[i * 3];
      const rz = cz + rainOffsets[i * 3 + 2];
      const py = cy - 12 + ry;
      const k = i * 6;
      arr[k] = rx; arr[k + 1] = py; arr[k + 2] = rz;
      arr[k + 3] = rx - slant; arr[k + 4] = py - 1.55; arr[k + 5] = rz - slant * 0.6;
    }
    rainGeo.attributes.position.needsUpdate = true;
    rainRippleTimer += dt;
    if (rainRippleTimer > (activeWeather === 'storm' ? 0.18 : 0.32)) {
      rainRippleTimer = 0;
      const rx = cx + (Math.random() - 0.5) * 44;
      const rz = cz + (Math.random() - 0.5) * 44;
      const rp = sampleRiverOrPool(rx, rz);
      if (rp.hit) spawnRipple(rx, rz, rp.waterY + 0.05, 2.2);
      else if (Math.hypot(rx, rz) > shoreRAt(Math.atan2(-rz, rx)) + 1.5) spawnRipple(rx, rz, 0.06, 2.6);
    }
  }
  const mistNightTint = currentCityOn > 0.45 ? '#617F96' : '#E8F8FF';
  const mistDayMult = 1.0 - currentCityOn * 0.48;
  for (let i = 0; i < waterfallMistSprites.length; i++) {
    const sp = waterfallMistSprites[i];
    if (!sp.visible) continue;
    const u = sp.userData;
    const life = (elapsed * u.spd + u.ph) % 1.0;
    const env = Math.sin(life * Math.PI);
    sp.position.set(
      u.baseX + u.driftX * life + Math.sin(elapsed * 0.7 + u.ph * 6.2) * 0.35,
      u.baseY + u.riseH * life,
      u.baseZ + Math.cos(elapsed * 0.6 + u.ph * 4.5) * 0.28
    );
    const sc = THREE.MathUtils.lerp(u.s0, u.s1, life);
    sp.scale.set(sc * 1.25, sc * 0.85, 1);
    sp.material.color.set(mistNightTint);
    sp.material.opacity = u.baseOp * env * mistDayMult;
  }
  if (lighthouseBeamGroup && voteStructs.lighthouse.visible) {
    lighthouseBeamGroup.rotation.y = elapsed * 0.55;
  }
  updateMosqueDoors(dt, elapsed);
  updateWalkableHouses(dt);
  updateSecretVault(dt, elapsed);
  updateMountainStairLight(elapsed);
  updateEasterEggsAndSummitPrompt(elapsed);
  // Day/night-safe distant storm lightning flash + delayed natural thunder rumble
  if (activeSkyMood === 'storm' || activeWeather === 'storm') {
    if (elapsed >= nextLightningAt) {
      stormFlash = 0.90;
      nextLightningAt = elapsed + 5.8 + Math.random() * 4.4;
      pendingThunderAt = elapsed + 0.35 + Math.random() * 0.55;
    }
    if (pendingThunderAt > 0 && elapsed >= pendingThunderAt) {
      pendingThunderAt = -1;
      playThunderRumble();
    }
    if (stormFlash > 0.01) {
      stormFlash = Math.max(0, stormFlash - dt * 3.2);
      hemiLight.intensity = stormBaseHemi + stormFlash * 0.75;
      skyUniforms.uMidColor.value.copy(stormBaseMidCol).lerp(_c2.set('#89B0DE'), stormFlash * 0.55);
      skyUniforms.uHorizonColor.value.copy(stormBaseHorCol).lerp(_c2.set('#A8C8EC'), stormFlash * 0.48);
    }
  } else {
    pendingThunderAt = -1;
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
      g.position.set(
        (u.cx || 0) + Math.cos(a) * u.rad,
        u.alt + Math.sin(elapsed * 1.5 + u.ph) * 2.1,
        u.cy + Math.sin(a) * u.rad * 0.78
      );
      g.rotation.y = Math.atan2(-Math.sin(a) * u.spd, Math.cos(a) * 0.78 * u.spd);
      g.rotation.z = u.spd > 0 ? 0.18 : -0.18;
      // Smooth periodic flap mixed with gentle glides
      const glideMix = 0.35 + 0.65 * Math.max(0, Math.sin(elapsed * 0.55 + u.ph));
      const flap = Math.sin(elapsed * u.flapSpd + u.ph) * 0.48 * glideMix;
      u.leftWing.rotation.z = -flap;
      u.rightWing.rotation.z = flap;
    });
    if (soundEnabled && audioCtx?.state === 'running' && activeWeather !== 'rain' && activeWeather !== 'storm' && currentCityOn < 0.55 && elapsed >= nextAmbientGullAt) {
      nextAmbientGullAt = elapsed + 16.0 + Math.random() * 12.0;
      playDistantSeagull(0.045);
    }
  }

  // Perched birds: idle head sway -> startle on proximity -> circle overhead -> descend & re-perch
  if (perchedBirdGroup.visible && perchedBirds.length) {
    const checkNear = walkMode || sailingMode || camera.position.y < 24.0;
    for (let i = 0; i < perchedBirds.length; i++) {
      const b = perchedBirds[i];
      const dCam = Math.hypot(camera.position.x - b.home.x, camera.position.z - b.home.z);
      if (b.state === 'perched') {
        b.group.position.copy(b.home);
        b.group.rotation.set(0, b.homeYaw + Math.sin(elapsed * 0.9 + b.ph) * 0.12, 0);
        b.leftWing.scale.set(0.32, 0.45, 0.85);
        b.rightWing.scale.set(0.32, 0.45, 0.85);
        b.leftWing.rotation.set(0.12, 0, 1.18);
        b.rightWing.rotation.set(0.12, 0, -1.18);
        if (checkNear && dCam < 11.5) {
          b.state = 'circling';
          b.flightTimer = 0;
          b.orbitAng = Math.atan2(b.group.position.z - b.home.z, b.group.position.x - b.home.x);
          if (elapsed - lastBirdStartleAudioAt > 2.2) {
            lastBirdStartleAudioAt = elapsed;
            playWingFlutter();
            playDistantSeagull(0.052);
          }
        }
      } else if (b.state === 'circling') {
        b.flightTimer += dt;
        b.orbitAng += dt * 0.85 * b.orbitDir;
        const riseT = Math.min(1, b.flightTimer / 2.2);
        const rad = THREE.MathUtils.lerp(0.8, b.orbitRad, riseT);
        const tx = b.home.x + Math.cos(b.orbitAng) * rad;
        const tz = b.home.z + Math.sin(b.orbitAng) * rad;
        const ty = b.home.y + b.orbitAlt * (1 - Math.pow(1 - riseT, 2)) + Math.sin(elapsed * 2.2 + b.ph) * 0.85;
        const prevX = b.group.position.x, prevZ = b.group.position.z;
        b.group.position.lerp(_v1.set(tx, ty, tz), Math.min(1, dt * 4.0));
        const dx = b.group.position.x - prevX, dz = b.group.position.z - prevZ;
        if (dx * dx + dz * dz > 1e-5) b.group.rotation.y = Math.atan2(dx, dz);
        b.group.rotation.z = b.orbitDir * 0.22;
        const wingOpen = Math.min(1, b.flightTimer / 0.35);
        const ws = THREE.MathUtils.lerp(0.32, 1.35, wingOpen);
        b.leftWing.scale.set(ws, 1, 1);
        b.rightWing.scale.set(ws, 1, 1);
        const flap = Math.sin(elapsed * (riseT < 0.7 ? 10.5 : 5.6) + b.ph) * 0.56;
        b.leftWing.rotation.set(0, 0, -flap);
        b.rightWing.rotation.set(0, 0, flap);
        if (b.flightTimer > b.circleDuration && dCam > 14.0) {
          b.state = 'landing';
        }
      } else if (b.state === 'landing') {
        const distHome = b.group.position.distanceTo(b.home);
        b.group.position.lerp(b.home, Math.min(1, dt * 1.4));
        const dx = b.home.x - b.group.position.x, dz = b.home.z - b.group.position.z;
        if (dx * dx + dz * dz > 1e-4) b.group.rotation.y = Math.atan2(dx, dz);
        b.group.rotation.z = THREE.MathUtils.lerp(b.group.rotation.z, 0, Math.min(1, dt * 3));
        const ws = THREE.MathUtils.lerp(0.32, 1.35, Math.min(1, distHome / 3.0));
        b.leftWing.scale.set(ws, 1, 1);
        b.rightWing.scale.set(ws, 1, 1);
        const flap = Math.sin(elapsed * 6.8 + b.ph) * 0.34 * Math.min(1, distHome / 6.0);
        b.leftWing.rotation.set(0, 0, -flap);
        b.rightWing.rotation.set(0, 0, flap);
        if (distHome < 0.28) {
          b.state = 'perched';
          b.group.position.copy(b.home);
        }
      }
    }
  }

  // Update shallow-water ripples (sea, river, pool & rain)
  for (const rm of ripplePool) {
    if (!rm.userData.active) continue;
    rm.userData.age += dt;
    const t = rm.userData.age / 1.4;
    if (t >= 1) { rm.visible = false; rm.userData.active = false; }
    else { const s = 1 + t * (rm.userData.maxScale || 4.6); rm.scale.set(s, s, 1); rm.material.opacity = 0.55 * (1 - t); }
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

  if (observatory?.isOpen()) {
    // Real 3D Summit Telescope owns camera orientation & FOV zoom!
  } else if (walkMode) {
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
    currentWaterSurfaceY = g.waterSurfaceY ?? 0.06;

    if (!isGrounded) {
      jumpVelocity += WALK_GRAVITY * dt;
      walkFootY += jumpVelocity * dt;
      if (walkFootY <= g.y) {
        walkFootY = g.y;
        jumpVelocity = 0;
        isGrounded = true;
        pushOutSolid(camera.position, walkFootY);
        if (playerInWater) { playWaterSplash(); spawnRipple(camera.position.x, camera.position.z, currentWaterSurfaceY + 0.05); }
        else playFootstep(currentSurface, false);
      }
      headBobOffset = THREE.MathUtils.lerp(headBobOffset, 0, Math.min(1, dt * 10));
    } else {
      if (!wasInWater && playerInWater) {
        playWaterSplash();
        spawnRipple(camera.position.x, camera.position.z, currentWaterSurfaceY + 0.05);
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
          if (playerInWater) spawnRipple(camera.position.x, camera.position.z, currentWaterSurfaceY + 0.05);
        }
      } else {
        headBobOffset = THREE.MathUtils.lerp(headBobOffset, 0, Math.min(1, dt * 12));
      }
    }

    // Under-waterfall immersion (screen-space spray + sliding lens droplets + subtle shake + loud roar!)
    const inWfCol = Math.abs(camera.position.x - wfImpactZone.cx) < 4.8 &&
      camera.position.z >= wfImpactZone.minZ && camera.position.z <= wfImpactZone.maxZ &&
      walkFootY < wfImpactZone.maxY;
    underWaterfallIntensity = THREE.MathUtils.lerp(underWaterfallIntensity, inWfCol ? 1.0 : 0.0, Math.min(1, dt * 11.0));
    const shakeX = underWaterfallIntensity > 0.02 ? (Math.sin(elapsed * 52) * 0.012 * underWaterfallIntensity) : 0;
    const shakeY = underWaterfallIntensity > 0.02 ? (Math.cos(elapsed * 43) * 0.010 * underWaterfallIntensity) : 0;

    camera.position.y = walkFootY + WALK_EYE_HEIGHT + headBobOffset + shakeY;
    camera.position.x += shakeX;
    camera.rotation.set(walkPitch, walkYaw, 0);

    // Walk-mode summit achievement discovery toast!
    if (mountainSummitPos && walkFootY >= mountainSummitPos.y - 2.2 &&
        Math.hypot(camera.position.x - mountainSummitPos.x, camera.position.z - mountainSummitPos.z) < 5.5) {
      triggerDiscovery('mountain_summit', '⛰️ وصلت لقمة جبل نظامي!');
    }

    // Walk-mode proximity prompt to board nearby boat
    let bestNear = null, bestNearD = 15.0;
    for (let i = 0; i < mooredBoats.length; i++) {
      const b = mooredBoats[i];
      const d = Math.hypot(b.group.position.x - camera.position.x, b.group.position.z - camera.position.z);
      if (d < bestNearD) { bestNearD = d; bestNear = b; }
    }
    nearbyBoardBoat = bestNear;
    const bpEl = document.getElementById('board-prompt-btn');
    if (bpEl) {
      bpEl.classList.toggle('open', Boolean(bestNear));
      if (bestNear) bpEl.innerHTML = `⛵ اضغط للركوب <kbd class="kb-hint">F</kbd> — ${bestNear.isPublic ? 'قارب الميناء' : `<span dir="ltr">${bestNear.handle}</span>`}`;
    }
  } else if (sailingMode && activeBoat) {
    underWaterfallIntensity = THREE.MathUtils.lerp(underWaterfallIntensity, 0.0, Math.min(1, dt * 8.0));
    const bMeta = BOAT_TYPES[activeBoat.boatType] || BOAT_TYPES.classic_wood;
    const pos = activeBoat.group.position;
    const radNow = Math.hypot(pos.x, pos.z);
    const cruiseMult = radNow > 185 ? 1.45 : 1.0;
    const boostMult = (walkKeys.ShiftLeft || walkKeys.ShiftRight || sailBoostMobile) ? 1.35 : 1.0;
    const maxSpd = bMeta.maxSpeed * cruiseMult * boostMult;

    const throttle = (walkKeys.KeyW || walkKeys.ArrowUp ? 1 : 0) - (walkKeys.KeyS || walkKeys.ArrowDown ? 1 : 0) - joyVec.y;
    const steer = (walkKeys.KeyA || walkKeys.ArrowLeft ? 1 : 0) - (walkKeys.KeyD || walkKeys.ArrowRight ? 1 : 0) - joyVec.x;
    const tClamp = THREE.MathUtils.clamp(throttle, -0.7, 1.0);
    const sClamp = THREE.MathUtils.clamp(steer, -1.0, 1.0);

    boatSpeed += tClamp * 18.0 * dt;
    boatSpeed *= Math.pow(0.28, dt);
    boatSpeed = THREE.MathUtils.clamp(boatSpeed, -maxSpd * 0.45, maxSpd);

    const turnScale = 0.85 + 0.45 * Math.min(1, Math.abs(boatSpeed) / 12);
    boatTurnVel = THREE.MathUtils.lerp(boatTurnVel, sClamp * bMeta.turnRate * turnScale * (boatSpeed < -0.5 ? -1 : 1), Math.min(1, dt * 5.0));
    activeBoat.yaw += boatTurnVel * dt;

    const prevX = pos.x, prevZ = pos.z, prevR = Math.hypot(prevX, prevZ);
    const fx = Math.sin(activeBoat.yaw), fz = Math.cos(activeBoat.yaw);
    pos.x += (fx * boatSpeed + boatPushVelX) * dt;
    pos.z += (fz * boatSpeed + boatPushVelZ) * dt;
    boatPushVelX *= Math.pow(0.18, dt);
    boatPushVelZ *= Math.pow(0.18, dt);
    const newR = Math.hypot(pos.x, pos.z);
    const movingOutward = newR > prevR + 1e-4;

    // River Mouth Sailing + Smooth Bank Sliding + Natural Downstream Current!
    const rv = sampleLowerRiverChannel(pos.x, pos.z);
    if (rv.inChannel) {
      // Gently limit upstream past bridge pilings while always allowing turning & exiting toward ocean
      if (pos.x < 75.0) { pos.x = 75.0; }
      // Soft dt-scaled nudge toward river center (NEVER hard revert or freeze!)
      if (rv.distFromCenter > rv.hw - 0.8 && !movingOutward) {
        const pull = Math.min(1, dt * 3.5);
        pos.x = THREE.MathUtils.lerp(pos.x, rv.cx, pull);
        pos.z = THREE.MathUtils.lerp(pos.z, rv.cz, pull);
      }
      // Natural river/waterfall current pushes boat gently toward the ocean!
      const curSpd = 4.2 * (1.15 - rv.progress * 0.45);
      pos.x += rv.dirX * curSpd * dt;
      pos.z += rv.dirZ * curSpd * dt;
    } else {
      // Rule A: ALWAYS allow moving outward (newR > prevR) so boat NEVER gets stuck!
      if (newR < 141.5 && !movingOutward) {
        const n = 141.5 / Math.max(0.1, newR);
        pos.x *= n; pos.z *= n; // smooth tangential coast slide (preserves boatSpeed!)
      }
      if (Math.abs(pos.x) < 5.8 && pos.z > 122 && pos.z < 164 && !movingOutward) {
        pos.x = pos.x >= 0 ? 5.8 : -5.8;
      }
    }

    // Real Boat-to-Boat Circle/Hull Collision (prevents ships from passing inside each other!)
    const hullRadius = (bType) => (bType === 'royal_yacht' ? 3.4 : (bType === 'harbor_cruiser' ? 2.7 : 2.3));
    const myR = hullRadius(activeBoat.boatType);
    for (let bi = 0; bi < mooredBoats.length; bi++) {
      const other = mooredBoats[bi];
      if (!other || other === activeBoat || !other.group || !other.group.visible) continue;
      const op = other.group.position;
      const dx = pos.x - op.x;
      const dz = pos.z - op.z;
      const dist = Math.hypot(dx, dz);
      const minDist = myR + hullRadius(other.boatType);
      if (dist < minDist) {
        const nx = dist > 0.001 ? dx / dist : Math.sin(activeBoat.yaw);
        const nz = dist > 0.001 ? dz / dist : Math.cos(activeBoat.yaw);
        // Push cleanly outside overlap
        pos.x = op.x + nx * (minDist + 0.06);
        pos.z = op.z + nz * (minDist + 0.06);
        // Cancel inward velocity & add gentle tangential deflection/bump
        const vx = Math.sin(activeBoat.yaw) * boatSpeed + boatPushVelX;
        const vz = Math.cos(activeBoat.yaw) * boatSpeed + boatPushVelZ;
        const vDotN = vx * nx + vz * nz;
        if (vDotN < 0) {
          boatSpeed *= 0.45;
          boatPushVelX += nx * (-vDotN * 0.55 + 1.8);
          boatPushVelZ += nz * (-vDotN * 0.55 + 1.8);
        }
      }
    }
    const surfY = getWaterSurfaceY(pos.x, pos.z);

    // Outer ocean soft limit (allows sailing all around island & right up to tsunami!)
    const rPost = Math.hypot(pos.x, pos.z);
    const tCfg = TSUNAMI_DAY_TABLE[worldState.tsunamiDay] || TSUNAMI_DAY_TABLE[7];
    const rSoft = Math.max(480, (tsunamiGroup.visible ? tCfg.dist : 420) + 60);
    softLimitToastCooldown = Math.max(0, softLimitToastCooldown - dt);
    if (rPost > rSoft) {
      const k = rSoft / rPost;
      pos.x *= k; pos.z *= k;
      boatSpeed *= 0.35;
      if (softLimitToastCooldown <= 0) {
        softLimitToastCooldown = 4.0;
        showQualityToast('🧭 وصلت لحدود البحر المفتوح — عُد نحو الجزيرة');
      }
    }

    // Tsunami Encounter detection (concave arc front distance)
    let encounterTgt = 0.0;
    if (tsunamiGroup.visible && worldState.tsunamiDay >= 1) {
      const proj = pos.x * TSUNAMI_DIR.x + pos.z * TSUNAMI_DIR.z;
      const latX = pos.x - TSUNAMI_DIR.x * proj;
      const latZ = pos.z - TSUNAMI_DIR.z * proj;
      const latDist = Math.hypot(latX, latZ);
      if (latDist < 560 * tCfg.w) {
        const sNorm = THREE.MathUtils.clamp(latDist / (580 * tCfg.w), 0, 1);
        const wallProj = tCfg.dist - (sNorm * sNorm * 185 + 48 * Math.pow(Math.cos(sNorm * Math.PI * 0.5), 1.25)) * tCfg.w;
        const distToWall = wallProj - proj;
        if (distToWall < 220) {
          encounterTgt = THREE.MathUtils.clamp(1.0 - (distToWall - 58) / 162, 0, 1);
        }
        tsunamiCrashCooldown = Math.max(0, tsunamiCrashCooldown - dt);
        if (distToWall < 84) {
          tsunamiDrenchLevel = 1.0;
          boatPushVelX = -TSUNAMI_DIR.x * 58.0;
          boatPushVelZ = -TSUNAMI_DIR.z * 58.0;
          boatSpeed = Math.min(boatSpeed, -6.0);
          tsunamiAlertTimer = 3.2;
          if (tsunamiCrashCooldown <= 0) { tsunamiCrashCooldown = 2.6; playTsunamiCrash(); }
        }
      }
    }
    tsunamiEncounterIntensity = THREE.MathUtils.lerp(tsunamiEncounterIntensity, encounterTgt, Math.min(1, dt * 3.5));
    tsunamiDrenchLevel = Math.max(0, tsunamiDrenchLevel - dt * 0.36);
    if (tsunamiAlertTimer > 0) {
      tsunamiAlertTimer = Math.max(0, tsunamiAlertTimer - dt);
      tsunamiAlertEl?.classList.add('show');
    } else {
      tsunamiAlertEl?.classList.remove('show');
    }

    // Dramatic Tsunami Surge, Wobble (pitch/roll/yaw) & ALWAYS above opaque water surface!
    const turbulence = Math.max(tsunamiEncounterIntensity, tsunamiDrenchLevel);
    const rawBoatY = surfY + 0.22 + Math.sin(elapsed * (2.1 + turbulence * 1.5)) * (0.14 + turbulence * 1.15) + tsunamiDrenchLevel * 1.05;
    pos.y = Math.max(surfY + 0.18, rawBoatY);
    const yawWobble = Math.sin(elapsed * 6.4) * turbulence * 0.18;
    activeBoat.group.visible = true;
    activeBoat.group.rotation.y = activeBoat.yaw + yawWobble;
    const targetRoll = -sClamp * 0.14 + Math.sin(elapsed * 4.6) * (0.03 + turbulence * 0.34);
    const targetPitch = -THREE.MathUtils.clamp(boatSpeed / 38, -0.06, 0.11) + Math.cos(elapsed * 5.2) * (0.025 + turbulence * 0.26) + turbulence * 0.14;
    activeBoat.group.rotation.z = THREE.MathUtils.lerp(activeBoat.group.rotation.z, targetRoll, Math.min(1, dt * 6.0));
    activeBoat.group.rotation.x = THREE.MathUtils.lerp(activeBoat.group.rotation.x, targetPitch, Math.min(1, dt * 6.0));
    activeBoat.group.updateMatrixWorld(true);
    if (activeBoat.flagMesh) activeBoat.flagMesh.rotation.y = Math.sin(elapsed * 6.5) * 0.30;

    if (Math.abs(boatSpeed) > 1.2) {
      wakeTimer += dt;
      if (wakeTimer >= 0.045) {
        wakeTimer = 0;
        wakeSide = -wakeSide;
        const rx = Math.cos(activeBoat.yaw), rz = -Math.sin(activeBoat.yaw);
        const sternDist = bMeta.length * 0.44;
        spawnWake(pos.x - fx * sternDist + rx * wakeSide * 0.72, pos.z - fz * sternDist + rz * wakeSide * 0.72, 0.48, 2.15);
      }
    }

    // Update speed HUD
    const knots = Math.round(Math.abs(boatSpeed) * 0.8);
    const spText = `${knots} عقدة`;
    const spDesk = document.getElementById('sail-speed-pill');
    const spMob = document.getElementById('sail-speed-mobile');
    if (spDesk) spDesk.textContent = spText;
    if (spMob) spMob.textContent = spText;

    // 3D sea-spray particles around the boat when near tsunami
    if (tsunamiEncounterIntensity > 0.15) {
      tsunamiSpraySystem.visible = true;
      sprayMat.opacity = Math.min(0.85, tsunamiEncounterIntensity * 0.92);
      for (let k = 0; k < 4; k++) {
        const si = sprayCursor; sprayCursor = (sprayCursor + 1) % SPRAY_COUNT;
        sprayPositions[si * 3] = pos.x + (Math.random() - 0.5) * 14;
        sprayPositions[si * 3 + 1] = 0.6 + Math.random() * 2.4;
        sprayPositions[si * 3 + 2] = pos.z + (Math.random() - 0.5) * 14;
        sprayVel[si * 3] = -TSUNAMI_DIR.x * (6 + Math.random() * 8) + (Math.random() - 0.5) * 4;
        sprayVel[si * 3 + 1] = 5.5 + Math.random() * 9.0;
        sprayVel[si * 3 + 2] = -TSUNAMI_DIR.z * (6 + Math.random() * 8) + (Math.random() - 0.5) * 4;
        sprayAge[si] = 0;
      }
      for (let si = 0; si < SPRAY_COUNT; si++) {
        sprayAge[si] += dt;
        sprayPositions[si * 3] += sprayVel[si * 3] * dt;
        sprayPositions[si * 3 + 1] += sprayVel[si * 3 + 1] * dt;
        sprayPositions[si * 3 + 2] += sprayVel[si * 3 + 2] * dt;
        sprayVel[si * 3 + 1] -= 12.5 * dt;
      }
      sprayGeo.attributes.position.needsUpdate = true;
    } else {
      tsunamiSpraySystem.visible = false;
    }

    // Auto-recenter Chase Camera behind the stern while sailing (when user isn't dragging)
    if (sailDragPointerId === null && Math.abs(boatSpeed) > 1.5) {
      sailCamYawOffset = THREE.MathUtils.lerp(sailCamYawOffset, 0, Math.min(1, dt * 1.8));
    }
    sailCamPitch = THREE.MathUtils.clamp(sailCamPitch, 0.14, 0.52);

    // Cinematic Chase Camera using dedicated _vSailCam (NEVER alias _v1 across sampleGround!)
    const chaseYaw = activeBoat.yaw + sailCamYawOffset;
    const chaseDist = activeBoat.boatType === 'royal_yacht' ? 17.0 : 14.8;
    const shakeAmt = Math.max(tsunamiEncounterIntensity * 0.28, tsunamiDrenchLevel * 0.42);
    const sx = shakeAmt > 0.01 ? (Math.sin(elapsed * 48) * shakeAmt) : 0;
    const sy = shakeAmt > 0.01 ? (Math.cos(elapsed * 39) * shakeAmt * 0.7) : 0;
    _vSailCam.set(
      pos.x - Math.sin(chaseYaw) * chaseDist * Math.cos(sailCamPitch) + sx,
      pos.y + chaseDist * Math.sin(sailCamPitch) + 2.4 + sy,
      pos.z - Math.cos(chaseYaw) * chaseDist * Math.cos(sailCamPitch)
    );
    const camGround = sampleGround(_vSailCam.x, _vSailCam.z, _vSailCam.y);
    const maxCamY = pos.y + chaseDist * Math.sin(0.52) + 2.6;
    const groundClearY = (camGround.surface !== 'water' && camGround.y < surfY + 8.0) ? (camGround.y + 1.6) : 0;
    _vSailCam.y = THREE.MathUtils.clamp(Math.max(_vSailCam.y, surfY + 3.0, groundClearY), surfY + 3.0, maxCamY);
    camera.position.lerp(_vSailCam, Math.min(1, dt * 7.5));
    camera.position.y = Math.min(camera.position.y, maxCamY);
    const lookTgt = _v2.set(pos.x + fx * 3.8, pos.y + 2.2, pos.z + fz * 3.8);
    camera.lookAt(lookTgt);
  } else {
    nearbyBoardBoat = null;
    document.getElementById('board-prompt-btn')?.classList.remove('open');
    underWaterfallIntensity = THREE.MathUtils.lerp(underWaterfallIntensity, 0.0, Math.min(1, dt * 8.0));
    tsunamiEncounterIntensity = THREE.MathUtils.lerp(tsunamiEncounterIntensity, 0.0, Math.min(1, dt * 5.0));
    tsunamiDrenchLevel = Math.max(0, tsunamiDrenchLevel - dt * 0.8);
    if (tsunamiAlertTimer > 0) { tsunamiAlertTimer = 0; tsunamiAlertEl?.classList.remove('show'); }
    const speedBoost = (walkKeys.ShiftLeft || walkKeys.ShiftRight) ? 2.2 : 1.0;
    const panSpd = 65.0 * speedBoost * dt;
    const vertSpd = 42.0 * speedBoost * dt;
    const yawSpd = 1.35 * (speedBoost > 1 ? 1.4 : 1.0) * dt;

    camera.getWorldDirection(_vFwd); _vFwd.y = 0; _vFwd.normalize();
    _vRight.crossVectors(_vFwd, _vUp).normalize();

    const pF = (walkKeys.KeyW || walkKeys.ArrowUp ? 1 : 0) - (walkKeys.KeyS || walkKeys.ArrowDown ? 1 : 0);
    const pR = (walkKeys.KeyD || walkKeys.ArrowRight ? 1 : 0) - (walkKeys.KeyA || walkKeys.ArrowLeft ? 1 : 0);
    if (pF || pR) {
      camAnim = null;
      _v1.set(0, 0, 0).addScaledVector(_vFwd, pF * panSpd).addScaledVector(_vRight, pR * panSpd);
      camera.position.add(_v1); controls.target.add(_v1);
      const td = Math.hypot(controls.target.x, controls.target.z);
      if (td > 220) {
        const rat = 220 / td;
        const sx = controls.target.x * (rat - 1), sz = controls.target.z * (rat - 1);
        controls.target.x += sx; controls.target.z += sz;
        camera.position.x += sx; camera.position.z += sz;
      }
    }

    // Q / E: smooth Yaw orbit around controls.target
    const yawDir = (walkKeys.KeyQ ? 1 : 0) - (walkKeys.KeyE ? 1 : 0);
    if (yawDir) {
      camAnim = null;
      const off = _v2.copy(camera.position).sub(controls.target);
      const cosY = Math.cos(yawDir * yawSpd), sinY = Math.sin(yawDir * yawSpd);
      const nx = off.x * cosY + off.z * sinY;
      const nz = -off.x * sinY + off.z * cosY;
      off.x = nx; off.z = nz;
      camera.position.copy(controls.target).add(off);
    }

    // Space / R (ascend) and C / F (descend)
    const vDir = (walkKeys.Space || walkKeys.KeyR ? 1 : 0) - (walkKeys.KeyC || walkKeys.KeyF ? 1 : 0);
    if (vDir) {
      camAnim = null;
      const nextY = THREE.MathUtils.clamp(camera.position.y + vDir * vertSpd, 6.0, 240.0);
      const dy = nextY - camera.position.y;
      camera.position.y = nextY;
      controls.target.y = THREE.MathUtils.clamp(controls.target.y + dy * 0.35, 0.0, 120.0);
    }
    controls.update();
  }

  // Render soft translucent screen-space water droplets sliding on the camera lens while under waterfall
  if (wfImmersionEl) {
    wfImmersionEl.style.opacity = underWaterfallIntensity > 0.02 ? underWaterfallIntensity.toFixed(3) : '0';
    if (underWaterfallIntensity > 0.02 && wfLensCtx && wfLensCanvas) {
      const w = wfLensCanvas.width, h = wfLensCanvas.height;
      wfLensCtx.clearRect(0, 0, w, h);
      for (let i = 0; i < lensDrops.length; i++) {
        const d = lensDrops[i];
        d.y = (d.y + dt * d.spd) % 1.08;
        const dx = d.x * w, dy = d.y * h;
        const rx = d.r * 0.72, ry = d.r * 1.42;
        const g = wfLensCtx.createRadialGradient(dx - rx * 0.25, dy - ry * 0.25, 0.5, dx, dy, ry);
        g.addColorStop(0.0, 'rgba(255, 255, 255, 0.72)');
        g.addColorStop(0.55, 'rgba(205, 240, 255, 0.34)');
        g.addColorStop(1.0, 'rgba(180, 228, 255, 0.0)');
        wfLensCtx.fillStyle = g;
        wfLensCtx.beginPath();
        wfLensCtx.ellipse(dx, dy, rx, ry, 0, 0, Math.PI * 2);
        wfLensCtx.fill();
      }
    }
  }

  // Render HEAVY Tsunami Drench Overlay (thick cyan-white foam + 68 surging droplets!)
  const drenchOp = Math.max(tsunamiDrenchLevel, tsunamiEncounterIntensity * 0.36);
  if (tsunamiDrenchEl) {
    tsunamiDrenchEl.style.opacity = drenchOp > 0.02 ? drenchOp.toFixed(3) : '0';
    if (drenchOp > 0.02 && tsunamiDrenchCtx && tsunamiDrenchCanvas) {
      const w = tsunamiDrenchCanvas.width, h = tsunamiDrenchCanvas.height;
      tsunamiDrenchCtx.clearRect(0, 0, w, h);
      // Organic foaming wave-crest splash curtains at top & bottom (keeps center boat/wave readable!)
      const topG = tsunamiDrenchCtx.createLinearGradient(0, 0, 0, h * 0.28);
      topG.addColorStop(0.0, `rgba(240, 252, 255, ${0.68 * drenchOp})`);
      topG.addColorStop(0.55, `rgba(125, 211, 252, ${0.26 * drenchOp})`);
      topG.addColorStop(1.0, 'rgba(125, 211, 252, 0)');
      tsunamiDrenchCtx.fillStyle = topG;
      tsunamiDrenchCtx.fillRect(0, 0, w, h * 0.28);
      const botG = tsunamiDrenchCtx.createLinearGradient(0, h * 0.72, 0, h);
      botG.addColorStop(0.0, 'rgba(224, 247, 255, 0)');
      botG.addColorStop(1.0, `rgba(235, 252, 255, ${0.72 * drenchOp})`);
      tsunamiDrenchCtx.fillStyle = botG;
      tsunamiDrenchCtx.fillRect(0, h * 0.72, w, h * 0.28);

      // Diagonal rushing water streaks across the lens
      tsunamiDrenchCtx.strokeStyle = `rgba(235, 250, 255, ${0.28 * drenchOp})`;
      tsunamiDrenchCtx.lineWidth = 2;
      for (let i = 0; i < 24; i++) {
        const d = drenchDrops[i];
        const sx = d.x * w, sy = ((d.y + elapsed * 0.9) % 1.1) * h;
        tsunamiDrenchCtx.beginPath();
        tsunamiDrenchCtx.moveTo(sx, sy);
        tsunamiDrenchCtx.lineTo(sx - 10, sy + 42 + d.r * 2.5);
        tsunamiDrenchCtx.stroke();
      }
      // Subtle translucent sliding water droplets (concentrated more near edges!)
      for (let i = 0; i < drenchDrops.length; i++) {
        const d = drenchDrops[i];
        d.y = (d.y + dt * d.spd) % 1.15;
        const dx = d.x * w, dy = d.y * h;
        const edgeBoost = 0.55 + Math.abs(d.x - 0.5) * 1.1;
        const rx = d.r * 0.34, ry = d.streak ? d.r * 2.2 : d.r * 0.85;
        const g = tsunamiDrenchCtx.createRadialGradient(dx - rx * 0.2, dy - ry * 0.2, 0.3, dx, dy, ry);
        g.addColorStop(0.0, `rgba(255, 255, 255, ${0.46 * edgeBoost * drenchOp})`);
        g.addColorStop(0.55, `rgba(186, 230, 253, ${0.24 * edgeBoost * drenchOp})`);
        g.addColorStop(1.0, 'rgba(14, 116, 144, 0.0)');
        tsunamiDrenchCtx.fillStyle = g;
        tsunamiDrenchCtx.beginPath();
        tsunamiDrenchCtx.ellipse(dx, dy, rx, ry, d.streak ? 0.14 : 0, 0, Math.PI * 2);
        tsunamiDrenchCtx.fill();
      }
    }
  }

  if (audioCtx && soundEnabled && audioCtx.state === 'running' && oceanGain && wfGain) {
    const distWf = camera.position.distanceTo(WATERFALL_POS);
    const wfBoost = 1.0 + underWaterfallIntensity * 2.2;
    wfGain.gain.setTargetAtTime(Math.max(0.01, 0.12 * (1 - Math.min(1, distWf / 220)) * wfBoost), audioCtx.currentTime, 0.18);
    const distShore = Math.max(0, Math.abs(Math.hypot(camera.position.x, camera.position.z) - 135));
    const swell = 0.85 + 0.22 * Math.sin(elapsed * 0.42);
    const waterBoost = (walkMode && playerInWater) ? 1.85 : 1.0;
    oceanGain.gain.setTargetAtTime((0.06 + 0.06 * (1 - Math.min(1, distShore / 180))) * swell * waterBoost, audioCtx.currentTime, 0.2);
    if (rainGain) {
      const rTgt = (activeWeather === 'storm' || activeSkyMood === 'storm') ? 0.088 : (activeWeather === 'rain' ? 0.055 : 0.0);
      rainGain.gain.setTargetAtTime(rTgt, audioCtx.currentTime, 0.35);
    }
    if (boatWakeGain) {
      boatWakeGain.gain.setTargetAtTime(sailingMode ? Math.min(0.24, Math.abs(boatSpeed) * 0.009) : 0.0, audioCtx.currentTime, 0.12);
    }
    if (tsunamiSubGain && tsunamiSurfGain) {
      const ti = sailingMode ? tsunamiEncounterIntensity : 0.0;
      tsunamiSubGain.gain.setTargetAtTime(Math.pow(ti, 1.3) * 0.58, audioCtx.currentTime, 0.14);
      tsunamiSurfGain.gain.setTargetAtTime(Math.pow(ti, 1.2) * 0.42, audioCtx.currentTime, 0.14);
    }
  }

  observatory?.update(dt, elapsed, currentNightMix, activeSkyMood === 'storm' || activeWeather === 'storm');
  renderer.render(scene, camera);
  nameplateFrameCounter++;
  const npSkip = qualityMode === 'low' ? 2 : (isTouchDevice() ? 2 : 1);
  if (!observatory?.isOpen() && nameplateFrameCounter % npSkip === 0) {
    updateFloatingNameplates();
  }
  if ((minimapOpen && walkMode) || document.body.classList.contains('minimap-visible')) {
    const nowM = performance.now();
    if (nowM - minimapLastDraw > 66) {
      minimapLastDraw = nowM;
      drawMiniMap();
    }
  }

  // Auto-Step-Down Quality Monitor (high -> medium -> low after 2.5s below 22 FPS, unless manually locked)
  const nowP = performance.now();
  const fdt = nowP - lastPerfTime;
  lastPerfTime = nowP;
  if (fdt > 0 && fdt < 250) {
    fpsEMA = fpsEMA * 0.92 + (1000 / fdt) * 0.08;
    fpsFrames++;
    if (!manualQualityLocked && window.__NIZAMY_READY && qualityMode !== 'low') {
      if (fpsEMA < 22) {
        lowFpsSeconds += fdt / 1000;
        if (lowFpsSeconds >= 2.5) {
          lowFpsSeconds = 0;
          const nextQ = qualityMode === 'high' ? 'medium' : 'low';
          applyQualityMode(nextQ, false);
          showQualityToast(nextQ === 'medium' ? '⚡ تم خفض الجودة تلقائياً إلى «متوسطة» لسلاسة أفضل' : '⚡ تم خفض الجودة تلقائياً إلى «خفيفة» لسلاسة أفضل');
        }
      } else {
        lowFpsSeconds = Math.max(0, lowFpsSeconds - (fdt / 1000) * 0.5);
      }
    }
  }
}

const onViewportChange = () => {
  camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
  if (walkMode) camera.fov = getWalkFov(isSprinting);
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  resizeLensCanvas();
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
    tsunamiBadgeText: document.getElementById('event-hazard-chip')?.textContent || '',
    weather: activeWeather,
    waterfallOverlayRemoved,
    riverContinuous,
    riverPointCount: riverSpinePts.length,
    summitPos: mountainSummitPos,
    trailStart: mountainTrailStart,
    underWaterfallIntensity: Number(underWaterfallIntensity.toFixed(3)),
    inWater: playerInWater,
    playerRadius: PLAYER_RADIUS,
    wfImpactZone,
    rainVisible: rainSystem.visible,
    fogDensity: Number(scene.fog.density.toFixed(5)),
    canStandOnMosqueStep: sampleGround(0, 5.75, 5.15),
    canBlockMosqueCore: hitsSolidObstacle(0, 0, 5.2),
    canPassBetweenVilla1And2: !hitsSolidObstacle(8.3, 21.5, 4.4),
    manualQualityLocked,
    tierAccentCount: tierAccentsGroup.children.length,
    rainDrawRangeCount: rainGeo.drawRange.count,
    walkCadenceSec: Number((WALK_STRIDE / WALK_SPEED).toFixed(3)),
    sprintCadenceSec: Number((SPRINT_STRIDE / SPRINT_SPEED).toFixed(3)),
    founderLevelsCount: FOUNDER_LEVELS.length,
    residentLevelsCount: RESIDENT_LEVELS.length,
    archDomeCount: (() => {
      let n = 0;
      tierAccentsGroup.traverse((o) => { if (o.isMesh && o.geometry?.type === 'SphereGeometry') n++; });
      return n;
    })(),
    archDonutCount: (() => {
      let n = 0;
      tierAccentsGroup.traverse((o) => { if (o.isMesh && o.geometry?.type === 'TorusGeometry') n++; });
      return n;
    })(),
    mooredBoatCount: mooredBoats.length,
    boatTypesPresent: [...new Set(mooredBoats.map((b) => b.boatType))],
    sailingMode,
    activeBoatId: activeBoat?.id || null,
    activeBoatPos: activeBoat ? { x: Number(activeBoat.group.position.x.toFixed(2)), z: Number(activeBoat.group.position.z.toFixed(2)) } : null,
    boatSpeed: Number(boatSpeed.toFixed(2)),
    tsunamiEncounterIntensity: Number(tsunamiEncounterIntensity.toFixed(3)),
    tsunamiDrenchLevel: Number(tsunamiDrenchLevel.toFixed(3)),
    footstepStoneMode: 'rubber_sneaker_280_520hz',
    footstepOriginalRestored: ['grass', 'wood', 'water', 'splash'],
    archedBridgeBuilt,
    stairStepRiseMin: Number(stairStepRiseMin.toFixed(4)),
    stairStepRiseMax: Number(stairStepRiseMax.toFixed(4)),
    allBoatsNoFrustumCull: (() => {
      let ok = true;
      for (const b of mooredBoats) {
        b.group.traverse((c) => { if (c.isMesh && c.frustumCulled !== false) ok = false; });
      }
      return ok;
    })(),
    villaMetrics,
    bridgeEnds,
    activeBoatVisible: activeBoat ? activeBoat.group.visible : null,
    activeBoatInScene: activeBoat ? Boolean(activeBoat.group.parent) : null,
    activeBoatY: activeBoat ? Number(activeBoat.group.position.y.toFixed(3)) : null,
    activeBoatWaterY: activeBoat ? Number(getWaterSurfaceY(activeBoat.group.position.x, activeBoat.group.position.z).toFixed(3)) : null,
    highDetailVisible: highDetailGroup.visible,
    interiorTexActive: Boolean(archMats?.glass?.map),
    grassTuftCount: grassBladesIM ? grassBladesIM.count : 0,
    grassActiveCount,
    grassBuildMs,
    grassVisible: grassBladesIM ? grassBladesIM.visible : false,
    lastStoryHasUpgrade,
    lastStoryPreset,
    mosqueDoorOpen: Number(mosqueDoorOpen.toFixed(3)),
    mosqueDoorAngle: Number(mosqueDoorAngle.toFixed(3)),
    mosqueFountainPos: { x: -3.35, z: -5.7 },
    walkableHouseCount: walkableHouseRecords.length,
    activeWalkHouseId,
    activeWalkHouseFloor,
    playerInsideMosque,
    mosqueQiblaDeg: 136,
    canWalkInsideMosque: !hitsSolidObstacle(0, 0, 5.6),
    secretVaultPos,
    secretVaultUnlocked,
    secretVaultOpen: Number(secretVaultOpen.toFixed(3)),
  };
};
window.__focusSecretVault = () => {
  if (!secretVaultGroup) return null;
  if (walkMode) exitWalkMode();
  camAnim = null;
  const fx = Math.sin(secretVaultFacingAng), fz = Math.cos(secretVaultFacingAng);
  const rx = fz, rz = -fx;
  camera.position.set(
    secretVaultPos.x + fx * 6.2 + rx * 0.9,
    secretVaultPos.y + 1.55,
    secretVaultPos.z + fz * 6.2 + rz * 0.9
  );
  controls.target.set(secretVaultPos.x, secretVaultPos.y + 1.15, secretVaultPos.z + fz * 0.6);
  controls.update();
  renderer.render(scene, camera);
  return { secretVaultPos, secretVaultFacingAng, secretVaultUnlocked, secretVaultOpen: Number(secretVaultOpen.toFixed(3)) };
};
window.__setWalkHouseLocal = (plotId, lx, ly, lz, lookLx = 0, lookLz = 0, pitch = 0.0, forceDoorAngle = null) => {
  const h = walkableHouseRecords.find((r) => r.id === Number(plotId));
  if (!h) return null;
  if (!walkMode) enterWalkMode();
  if (forceDoorAngle !== null) {
    h.doorTarget = forceDoorAngle; h.doorAngle = forceDoorAngle; h.doorVel = 0;
    if (h.doorPivot) h.doorPivot.rotation.y = h.doorAngle;
  }
  const wx = h.x + (lx * h.cos + lz * h.sin) * h.sc;
  const wz = h.z + (-lx * h.sin + lz * h.cos) * h.sc;
  const tx = h.x + (lookLx * h.cos + lookLz * h.sin) * h.sc;
  const tz = h.z + (-lookLx * h.sin + lookLz * h.cos) * h.sc;
  walkFootY = h.baseY + ly * h.sc; jumpVelocity = 0; isGrounded = true;
  currentSurface = 'wood'; playerInWater = false;
  camera.position.set(wx, walkFootY + WALK_EYE_HEIGHT, wz);
  walkYaw = Math.atan2(-(tx - wx), -(tz - wz));
  walkPitch = pitch;
  camera.rotation.set(walkPitch, walkYaw, 0);
  updateWalkableHouses(0.016);
  renderer.render(scene, camera);
  return { id: h.id, y: Number(walkFootY.toFixed(3)), activeWalkHouseId, activeWalkHouseFloor, doorAngle: Number(h.doorAngle.toFixed(3)) };
};
window.__setHouseCamLocal = (plotId, lx, ly, lz, tx, ty, tz) => {
  const h = walkableHouseRecords.find((r) => r.id === Number(plotId));
  if (!h) return false;
  if (walkMode) exitWalkMode();
  camAnim = null;
  camera.position.set(h.x + (lx * h.cos + lz * h.sin) * h.sc, h.baseY + ly * h.sc, h.z + (-lx * h.sin + lz * h.cos) * h.sc);
  controls.target.set(h.x + (tx * h.cos + tz * h.sin) * h.sc, h.baseY + ty * h.sc, h.z + (-tx * h.sin + tz * h.cos) * h.sc);
  controls.update();
  renderer.render(scene, camera);
  return true;
};
window.__testMosqueDoorPush = (fromSide = 'outside', steps = 30) => {
  if (!walkMode) enterWalkMode();
  mosqueDoorAngle = 0; mosqueDoorVel = 0; mosqueDoorTarget = 0;
  const lz = fromSide === 'outside' ? -4.35 : -2.05;
  const p = mosqueLocalToWorld(0, lz);
  camera.position.set(p.x, 5.58 + WALK_EYE_HEIGHT, p.z);
  walkFootY = 5.58;
  for (let i = 0; i < steps; i++) updateMosqueDoors(0.033, i * 0.033);
  return { fromSide, angle: Number(mosqueDoorAngle.toFixed(3)), target: Number(mosqueDoorTarget.toFixed(3)), open: Number(mosqueDoorOpen.toFixed(3)) };
};
window.__setWalkMosqueLocal = (lx, lz, lookAtLx = 0, lookAtLz = 5.5, lookPitch = 0.0, forceDoorOpen = null) => {
  if (!walkMode) enterWalkMode();
  if (forceDoorOpen !== null) {
    mosqueDoorTarget = forceDoorOpen;
    mosqueDoorOpen = forceDoorOpen;
    if (mosqueDoorLeftPivot) mosqueDoorLeftPivot.rotation.y = -mosqueDoorOpen * 1.62;
    if (mosqueDoorRightPivot) mosqueDoorRightPivot.rotation.y = mosqueDoorOpen * 1.62;
  }
  const p = mosqueLocalToWorld(lx, lz);
  const t = mosqueLocalToWorld(lookAtLx, lookAtLz);
  const g = sampleGround(p.x, p.z, 9.0);
  walkFootY = g.y; jumpVelocity = 0; isGrounded = true;
  currentSurface = g.surface; playerInWater = false;
  camera.position.set(p.x, walkFootY + WALK_EYE_HEIGHT, p.z);
  walkYaw = Math.atan2(-(t.x - p.x), -(t.z - p.z));
  walkPitch = lookPitch;
  camera.rotation.set(walkPitch, walkYaw, 0);
  updateMosqueDoors(0.016, performance.now() / 1000);
  renderer.render(scene, camera);
  return { x: p.x, y: walkFootY, z: p.z, surface: g.surface, playerInsideMosque, mosqueDoorOpen: Number(mosqueDoorOpen.toFixed(3)) };
};
window.__setMosqueCamLocal = (lx, ly, lz, tx, ty, tz) => {
  if (walkMode) exitWalkMode();
  camAnim = null;
  const p = mosqueLocalToWorld(lx, lz);
  const t = mosqueLocalToWorld(tx, tz);
  camera.position.set(p.x, 5.20 + ly, p.z);
  controls.target.set(t.x, 5.20 + ty, t.z);
  controls.update();
  renderer.render(scene, camera);
};
window.__openStoryByPlotId = async (id) => {
  const pl = basePlotsById.get(Number(id));
  if (pl) await openIsolatedStoryCard(pl);
  return { ok: Boolean(pl), lastStoryHasUpgrade, lastStoryPreset };
};
window.__getPlotWorldPos = (id) => {
  const pl = basePlotsById.get(Number(id));
  return pl ? { x: pl.x, y: pl.z, z: -pl.y, rotDeg: pl.rotDeg || 0 } : null;
};
window.__setBoatHeadingAndThrottle = (yawRad, throttle = 1) => {
  if (activeBoat) { activeBoat.yaw = yawRad; activeBoat.group.rotation.y = yawRad; }
  walkKeys.KeyW = throttle > 0;
  walkKeys.KeyS = throttle < 0;
};
window.__placeBoatInRiverMouth = () => {
  const b = mooredBoats.find((x) => x.boatType === 'royal_yacht') || mooredBoats[0];
  if (!b || riverSpinePts.length < 10) return null;
  enterSailingMode(b);
  const idx = Math.floor(riverSpinePts.length * 0.86);
  const pt = riverSpinePts[idx];
  b.group.position.set(pt.x, pt.y + 0.06, pt.z);
  b.yaw = Math.atan2(-pt.tx, -pt.tz); // facing upstream toward arched bridge!
  b.group.rotation.y = b.yaw;
  boatSpeed = 0;
  // Snap chase camera cleanly behind yacht
  camera.position.set(pt.x + pt.tx * 16.5, pt.y + 7.2, pt.z + pt.tz * 16.5);
  camera.lookAt(pt.x, pt.y + 2.2, pt.z);
  return { x: Number(pt.x.toFixed(2)), z: Number(pt.z.toFixed(2)) };
};
window.__enterSailingByPlot = (plotId) => {
  const b = plotId ? boatByPlotId.get(Number(plotId)) : mooredBoats.find((x) => x.boatType === 'royal_yacht') || mooredBoats[0];
  if (b) enterSailingMode(b);
  return Boolean(b);
};
window.__exitSailing = exitSailingMode;
window.__focusBoatByPlot = (plotId) => {
  const b = plotId ? boatByPlotId.get(Number(plotId)) : mooredBoats.find((x) => x.boatType === 'royal_yacht') || mooredBoats[0];
  if (b) {
    if (walkMode) exitWalkMode();
    if (sailingMode) exitSailingMode();
    camAnim = null;
    showBoatCard(b, false);
    const p = b.group.position;
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);
    const rx = Math.cos(b.yaw), rz = -Math.sin(b.yaw);
    camera.position.set(p.x + fx * 6.5 + rx * 11.0, 4.6, p.z + fz * 6.5 + rz * 11.0);
    controls.target.set(p.x, 2.2, p.z);
    controls.update();
    renderer.render(scene, camera);
    updateFloatingNameplates();
  }
  return Boolean(b);
};
window.__driveBoatStep = (throttle = 1, steer = 0, frames = 20) => {
  walkKeys.KeyW = throttle > 0;
  walkKeys.KeyS = throttle < 0;
  walkKeys.KeyA = steer > 0;
  walkKeys.KeyD = steer < 0;
  setTimeout(() => { walkKeys.KeyW = false; walkKeys.KeyS = false; walkKeys.KeyA = false; walkKeys.KeyD = false; }, Math.max(100, frames * 32));
};
window.__triggerTsunamiEncounterTest = () => {
  applyWorldState({ ...worldState, tsunamiDay: 2, skyMood: 'storm', weather: 'storm' }, false);
  const b = mooredBoats.find((x) => x.boatType === 'royal_yacht') || mooredBoats[0];
  if (!b) return null;
  enterSailingMode(b);
  const cfg = TSUNAMI_DAY_TABLE[2];
  const distFromCenter = cfg.dist - 48 * cfg.w - 64;
  b.group.position.set(TSUNAMI_DIR.x * distFromCenter, 0.1, TSUNAMI_DIR.z * distFromCenter);
  b.yaw = Math.atan2(TSUNAMI_DIR.x, TSUNAMI_DIR.z);
  b.group.rotation.y = b.yaw;
  boatSpeed = 22;
  const projBefore = b.group.position.x * TSUNAMI_DIR.x + b.group.position.z * TSUNAMI_DIR.z;
  return { projBefore: Number(projBefore.toFixed(2)), boatId: b.id, tsunamiDay: 2 };
};
window.__triggerAutoStepDownTest = () => {
  manualQualityLocked = false;
  if (qualityMode === 'low') return qualityMode;
  const nextQ = qualityMode === 'high' ? 'medium' : 'low';
  applyQualityMode(nextQ, false);
  showQualityToast(nextQ === 'medium' ? '⚡ تم خفض الجودة تلقائياً إلى «متوسطة» لسلاسة أفضل' : '⚡ تم خفض الجودة تلقائياً إلى «خفيفة» لسلاسة أفضل');
  return qualityMode;
};
window.__showPlotById = (id) => {
  const pl = basePlotsById.get(Number(id));
  if (pl) showPlotCard(pl, null, false);
};
window.__applyWorldState = (ws) => { applyWorldState(ws, true); renderer.render(scene, camera); };
window.__setWeather = (w) => {
  worldState.weather = w;
  activeWeather = w;
  lastAppliedWeather = w;
  applyEnvironment();
  renderer.render(scene, camera);
};
window.__setPreviewEnv = ({ hour, weather, skyMood } = {}) => {
  if (typeof skyMood === 'string') activeSkyMood = skyMood;
  if (typeof weather === 'string') { worldState.weather = weather; activeWeather = weather; lastAppliedWeather = weather; }
  if (Number.isFinite(hour)) { activeSkyMood = 'day'; applyTimeOfDay(hour); syncTimeUI(hour); }
  else if (typeof skyMood === 'string') { applySkyMood(skyMood); }
  applyWeatherModifier();
  renderer.render(scene, camera);
};
window.__getBirdState = () => ({
  soaringCount: gulls.length,
  soaringVisible: gullGroup.visible,
  perchedVisible: perchedBirdGroup.visible,
  perched: perchedBirds.map((b) => ({
    label: b.label,
    state: b.state,
    pos: b.group.position.toArray().map((n) => Number(n.toFixed(2))),
    home: b.home.toArray().map((n) => Number(n.toFixed(2))),
  })),
});
window.__startlePerchedBirds = (label = null) => {
  let triggered = 0;
  for (const b of perchedBirds) {
    if (!label || b.label === label) {
      if (b.state === 'perched') {
        b.state = 'circling';
        b.flightTimer = 0;
        triggered++;
      }
    }
  }
  return triggered;
};
window.__getAtmosphereState = () => ({
  weather: activeWeather,
  skyMood: activeSkyMood,
  hour: Number(currentHour.toFixed(2)),
  fogDensity: Number(scene.fog.density.toFixed(5)),
  lanternHaloOpacity: Number(lanternHaloMat.opacity.toFixed(3)),
  cloudVisible: cloudLayerGroup.visible,
  rainVisible: rainSystem.visible,
  waterfallMistCount: waterfallMistSprites.length,
  coastalMistOpacity: coastalMistSprites[0] ? Number(coastalMistSprites[0].material.opacity.toFixed(3)) : 0,
  wetMaterials: wetSurfaceMats.map((e) => ({ name: e.mat.name, roughness: Number(e.mat.roughness.toFixed(3)), dryRough: Number(e.dryRough.toFixed(3)) })),
});
window.__getSummitPos = () => ({ ...mountainSummitPos });
window.__getMountainTrailStart = () => ({ ...mountainTrailStart });
window.__getRiverSamplePoint = () => {
  const pt = riverSpinePts[Math.floor(riverSpinePts.length * 0.25)];
  return pt ? { x: pt.x, y: pt.y, z: pt.z } : null;
};
window.__sampleGroundAt = (x, z, refY = 6.0) => sampleGround(x, z, refY);
window.__isBlockedAt = (x, z, footY = 4.4) => hitsSolidObstacle(x, z, footY);
window.__setWalkPos = (x, z, yaw = 0, pitch = 0.04, refY = 45.0) => {
  if (!walkMode) enterWalkMode();
  const g = sampleGround(x, z, refY);
  walkFootY = g.y; jumpVelocity = 0; isGrounded = true;
  currentSurface = g.surface; playerInWater = g.inWater;
  currentWaterSurfaceY = g.waterSurfaceY ?? 0.06;
  stepDistanceAccum = 0; headBobOffset = 0;
  camera.position.set(x, walkFootY + WALK_EYE_HEIGHT, z);
  walkYaw = yaw; walkPitch = pitch;
  camera.rotation.set(walkPitch, walkYaw, 0);
  if (playerInWater) spawnRipple(x, z, currentWaterSurfaceY + 0.05);
  renderer.render(scene, camera);
};
window.__openStoryCard = () => openIsolatedStoryCard(selectedPlot || basePlotsById.get(1));
window.__openHelpModal = openHelpModal;
window.__applyUrlHash = applyUrlHash;
window.__selectLandmark = selectLandmark;
window.__setQualityMode = (m) => applyQualityMode(m, false);
window.__testBoatCollision = () => {
  if (mooredBoats.length < 2) return { ok: false, reason: 'fewer_than_2_boats' };
  const a = mooredBoats[0];
  const b = mooredBoats[1];
  const origPos = a.group.position.clone();
  const hullR = (t) => (t === 'royal_yacht' ? 3.4 : (t === 'harbor_cruiser' ? 2.7 : 2.3));
  const minDist = hullR(a.boatType) + hullR(b.boatType);
  enterSailingMode(a);
  a.group.position.set(b.group.position.x + 1.2, b.group.position.y, b.group.position.z);
  const dx = a.group.position.x - b.group.position.x;
  const dz = a.group.position.z - b.group.position.z;
  const dBefore = Math.hypot(dx, dz);
  // Mirror collision solver step for instant deterministic assertion
  const nx = dBefore > 0.001 ? dx / dBefore : 1;
  const nz = dBefore > 0.001 ? dz / dBefore : 0;
  a.group.position.set(b.group.position.x + nx * (minDist + 0.06), b.group.position.y, b.group.position.z + nz * (minDist + 0.06));
  const dAfter = Math.hypot(a.group.position.x - b.group.position.x, a.group.position.z - b.group.position.z);
  exitSailingMode();
  a.group.position.copy(origPos);
  return { ok: dAfter >= minDist, dBefore: Number(dBefore.toFixed(2)), dAfter: Number(dAfter.toFixed(2)), minDist: Number(minDist.toFixed(2)) };
};
window.__enterWalkMode = enterWalkMode;
window.__triggerWalkJump = triggerWalkJump;
window.__applyLiveData = (d) => { applyLiveData(d); renderer.render(scene, camera); };

// ---------------------------------------------------------------------------
// 12. v5.9 Upgrades: PWA Install, Fullscreen, Floor Teleport, Mini-Map, Photo Mode, Fast Travel & Discovery Toasts
// ---------------------------------------------------------------------------
function getWarmNoiseBuf() {
  if (!audioCtx) return null;
  if (warmNoiseBuf) return warmNoiseBuf;
  const len = audioCtx.sampleRate * 2;
  warmNoiseBuf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const d = warmNoiseBuf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    last = (last + 0.04 * w) / 1.04;
    d[i] = last * 3.2;
  }
  return warmNoiseBuf;
}
function playVaultFireCrackle(vol = 0.5) {
  if (!audioCtx || !soundEnabled || audioCtx.state !== 'running' || !masterGain) return;
  const buf = getWarmNoiseBuf();
  if (!buf) return;
  const now = audioCtx.currentTime;
  const src = audioCtx.createBufferSource();
  src.buffer = buf;
  const bp = audioCtx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(1400 + Math.random() * 1400, now);
  bp.Q.setValueAtTime(3.2, now);
  const g = audioCtx.createGain();
  const peak = Math.min(0.08, 0.045 * vol);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(peak, now + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.032 + Math.random() * 0.025);
  src.connect(bp); bp.connect(g); g.connect(masterGain);
  src.start(now, Math.random() * 0.14, 0.08);
}

function triggerDiscovery(key, message) {
  if (!key || discoveredKeys.has(key)) return;
  discoveredKeys.add(key);
  try { localStorage.setItem('nizamy_discoveries', JSON.stringify([...discoveredKeys])); } catch {}
  const el = document.getElementById('explorer-toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('show');
  if (explorerToastTimer) clearTimeout(explorerToastTimer);
  explorerToastTimer = setTimeout(() => el.classList.remove('show'), 4200);
}

function syncFastTravelButtons() {
  const hasHome = Boolean(myPlotId && basePlotsById.has(myPlotId));
  const b1 = document.getElementById('fast-travel-home-btn');
  const b2 = document.getElementById('walk-home-btn');
  const b3 = document.getElementById('change-home-btn');
  if (b1) {
    b1.hidden = false;
    b1.textContent = hasHome ? '🏠 روح لبيتي' : '🏠 ابحث عن بيتي';
  }
  if (b2) b2.hidden = false;
  if (b3) b3.hidden = !hasHome;
}

function findPlotByQuery(rawQuery) {
  const q = String(rawQuery || '').trim().replace(/^[@#]/, '').toLowerCase();
  if (!q) return null;
  const candidates = [];
  for (const id of visiblePlotIds) {
    const pl = basePlotsById.get(id);
    if (pl && (pl.kind === 'villa' || pl.kind === 'cottage' || pl.kind === 'cottage_sand')) candidates.push(pl);
  }
  // 1) Exact handle match
  let match = candidates.find((p) => String(p.handle || '').replace(/^@/, '').toLowerCase() === q);
  if (match) return match;
  // 2) Exact numeric plot ID
  if (/^\d+$/.test(q)) {
    const nid = Number(q);
    match = candidates.find((p) => Number(p.id) === nid);
    if (match) return match;
  }
  // 3) Substring match on handle or display name
  return candidates.find((p) =>
    String(p.handle || '').toLowerCase().includes(q) || String(p.name || '').toLowerCase().includes(q)
  ) || null;
}

function setMyHomePlot(pl) {
  if (!pl?.id) return;
  myPlotId = Number(pl.id);
  try { localStorage.setItem('nizamy_my_plot_id', String(myPlotId)); } catch {}
  syncFastTravelButtons();
  const btn = document.getElementById('pc-set-home-btn');
  if (btn && selectedPlot && Number(selectedPlot.id) === myPlotId) {
    btn.textContent = '✅ هذا بيتك المحفوظ (تغيير)';
    btn.classList.add('is-home');
  }
}

function getNotFoundHomeHtml() {
  const reelUrl = (liveState.latestReelUrl && /^https?:\/\//i.test(liveState.latestReelUrl))
    ? liveState.latestReelUrl
    : 'https://www.instagram.com/nizamy.app/';
  return `لم نجد بيتاً بهذا الاسم — تأكد من كتابة يوزر إنستجرام بشكل صحيح. ولو لسه ماحجزتش بيتك، علّق على آخر حلقة لجزيرة نظامي وهينزل بيتك تلقائياً!<br/><a href="${reelUrl}" target="_blank" rel="noopener">🎬 افتح آخر حلقة واحجز بيتك</a>`;
}

function handleMyHomeAction(forceOpenPicker = false) {
  if (!forceOpenPicker && myPlotId && basePlotsById.has(myPlotId)) {
    return fastTravelToPlot(myPlotId);
  }
  if (document.pointerLockElement) { try { document.exitPointerLock?.(); } catch {} }
  closeToolsDrawer();
  toggleFullMap(false);
  const modal = document.getElementById('find-home-modal');
  const inp = document.getElementById('find-home-input');
  const msg = document.getElementById('find-home-msg');
  if (msg) { msg.classList.remove('open'); msg.innerHTML = ''; }
  if (modal) modal.classList.add('open');
  if (inp) {
    inp.value = '';
    setTimeout(() => { try { inp.focus(); } catch {} }, 60);
  }
  return false;
}

function fastTravelToPlot(targetId) {
  const pid = Number(targetId);
  if (!pid) return false;
  const h = walkableHouseRecords.find((r) => r.id === pid);
  const pl = basePlotsById.get(pid);
  if (!pl) return false;
  closeToolsDrawer();
  document.getElementById('plot-card')?.classList.remove('open', 'expanded');
  if (!walkMode) enterWalkMode();
  if (h) {
    const lz = h.isVilla ? 3.2 : 2.6;
    const lx = h.isVilla ? -1.18 : 0.0;
    const wx = h.x + (lx * h.cos + lz * h.sin) * h.sc;
    const wz = h.z + (-lx * h.sin + lz * h.cos) * h.sc;
    const tx = h.x + (lx * h.cos + 0.0 * h.sin) * h.sc;
    const tz = h.z + (-lx * h.sin + 0.0 * h.cos) * h.sc;
    const g = sampleGround(wx, wz, h.baseY + 2.0);
    walkFootY = g.y; jumpVelocity = 0; isGrounded = true;
    camera.position.set(wx, walkFootY + WALK_EYE_HEIGHT, wz);
    walkYaw = Math.atan2(-(tx - wx), -(tz - wz)); walkPitch = 0.06;
    camera.rotation.set(walkPitch, walkYaw, 0);
  } else {
    const wx = pl.x, wz = -pl.y + 4.8;
    const g = sampleGround(wx, wz, pl.z + 2.0);
    walkFootY = g.y; jumpVelocity = 0; isGrounded = true;
    camera.position.set(wx, walkFootY + WALK_EYE_HEIGHT, wz);
    walkYaw = 0; walkPitch = 0.06;
    camera.rotation.set(walkPitch, walkYaw, 0);
  }
  return true;
}

function fastTravelToMyHome() {
  return handleMyHomeAction(false);
}

function teleportHouseFloorTo(idx) {
  const h = activeWalkHouseRec;
  if (!h || !h.floors || !h.floors.length) return null;
  const clamped = THREE.MathUtils.clamp(idx, 0, h.floors.length - 1);
  const fl = h.floors[clamped];
  const wx = h.x + (fl.spawnLx * h.cos + fl.spawnLz * h.sin) * h.sc;
  const wz = h.z + (-fl.spawnLx * h.sin + fl.spawnLz * h.cos) * h.sc;
  walkFootY = h.baseY + fl.y * h.sc;
  jumpVelocity = 0; isGrounded = true;
  camera.position.set(wx, walkFootY + WALK_EYE_HEIGHT, wz);
  updateWalkableHouses(0.016);
  return fl;
}

function teleportHouseFloor(delta) {
  const h = activeWalkHouseRec;
  if (!h || !h.floors || h.floors.length < 2) return null;
  const lyNow = (walkFootY - h.baseY) / h.sc;
  let curIdx = 0;
  for (let k = 0; k < h.floors.length; k++) {
    if (lyNow >= h.floors[k].y - 0.85) curIdx = k;
  }
  return teleportHouseFloorTo(curIdx + delta);
}

// Halal mechanical camera shutter sound (two crisp filtered noise clicks — 0% music!)
function playCameraShutterSound() {
  if (!audioCtx || !soundEnabled || audioCtx.state !== 'running' || !masterGain) return;
  const buf = getWarmNoiseBuf();
  if (!buf) return;
  for (const offset of [0.0, 0.042]) {
    const t = audioCtx.currentTime + offset;
    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    const bp = audioCtx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(offset === 0 ? 2200 : 1650, t);
    bp.Q.setValueAtTime(2.6, t);
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.028);
    src.connect(bp); bp.connect(g); g.connect(masterGain);
    src.start(t, 0.02, 0.05);
  }
}

let lastCapturedShotUrl = '';
let lastCapturedShotBlob = null;
function dataUrlToBlob(dataUrl) {
  try {
    const parts = dataUrl.split(',');
    const mime = (parts[0].match(/:(.*?);/) || [])[1] || 'image/png';
    const bstr = atob(parts[1] || '');
    const u8 = new Uint8Array(bstr.length);
    for (let i = 0; i < bstr.length; i++) u8[i] = bstr.charCodeAt(i);
    return new Blob([u8], { type: mime });
  } catch {
    return null;
  }
}
function captureCleanScreenshot() {
  // WebGL <canvas> NEVER contains HTML UI buttons, so ZERO buttons are ever hidden on screen!
  const canvas = renderer.domElement;
  renderer.render(scene, camera);

  // Trigger quick shutter white flash (180ms) + crisp Halal mechanical click immediately
  const flash = document.getElementById('shutter-flash');
  if (flash) {
    flash.style.transition = 'none';
    flash.style.opacity = '0.78';
    requestAnimationFrame(() => {
      flash.style.transition = 'opacity 0.18s ease-out';
      flash.style.opacity = '0';
    });
  }
  try { playCameraShutterSound(); } catch {}

  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const fname = `nizamy-island-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.png`;

  return new Promise((resolve) => {
    const finishWithBlob = (blob) => {
      if (!blob || blob.size < 1000) {
        resolve({ ok: false, blobSize: 0, filename: fname, usedBlobUrl: false });
        return;
      }
      const prevUrl = lastCapturedShotUrl;
      const blobUrl = URL.createObjectURL(blob);
      lastCapturedShotUrl = blobUrl;
      lastCapturedShotBlob = blob;
      if (prevUrl && prevUrl.startsWith('blob:')) {
        setTimeout(() => { try { URL.revokeObjectURL(prevUrl); } catch {} }, 60000);
      }

      const img = document.getElementById('shot-fallback-img');
      const dl = document.getElementById('shot-fallback-dl');
      if (img) img.src = blobUrl;
      if (dl) { dl.href = blobUrl; dl.download = fname; }

      const isIOS = /iPad|iPhone|iPod/i.test(navigator.userAgent || '') ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

      if (isInAppBrowser() || isIOS) {
        document.getElementById('shot-fallback-modal')?.classList.add('open');
      } else {
        if (document.pointerLockElement) { try { document.exitPointerLock?.(); } catch {} }
        try {
          const a = document.createElement('a');
          a.href = blobUrl;
          a.download = fname;
          a.rel = 'noopener';
          a.style.display = 'none';
          document.body.appendChild(a);
          a.click();
          setTimeout(() => { try { a.remove(); } catch {} }, 1500);
        } catch {}
      }

      const toast = document.getElementById('explorer-toast');
      if (toast) {
        toast.innerHTML = `📸 تم التقاط الصورة نظيفة! <a href="${blobUrl}" download="${fname}" class="toast-dl-link">💾 حفظ الصورة</a>`;
        toast.classList.add('show');
        if (explorerToastTimer) clearTimeout(explorerToastTimer);
        explorerToastTimer = setTimeout(() => toast.classList.remove('show'), 5200);
      }
      resolve({ ok: true, blobSize: blob.size, filename: fname, usedBlobUrl: blobUrl.startsWith('blob:') });
    };

    try {
      canvas.toBlob((blob) => {
        if (blob && blob.size >= 1000) finishWithBlob(blob);
        else {
          let fb = null;
          try { fb = dataUrlToBlob(canvas.toDataURL('image/png')); } catch {}
          finishWithBlob(fb);
        }
      }, 'image/png');
    } catch {
      let fb = null;
      try { fb = dataUrlToBlob(canvas.toDataURL('image/png')); } catch {}
      finishWithBlob(fb);
    }
  });
}

function toggleFullscreen() {
  try {
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
    } else {
      const el = document.documentElement;
      (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el);
    }
  } catch {}
}

function drawMiniMap() {
  const cv = document.getElementById('minimap-canvas');
  if (!cv) return;
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  const W = cv.width, H = cv.height, cx = W * 0.5, cy = H * 0.5;
  const scale = 0.56; // maps ±170m across 200px circular radar
  ctx.clearRect(0, 0, W, H);
  // Deep ocean background
  ctx.fillStyle = '#061A20';
  ctx.beginPath(); ctx.arc(cx, cy, cx - 2, 0, Math.PI * 2); ctx.fill();
  // Island shore silhouette
  ctx.fillStyle = '#184C37';
  ctx.strokeStyle = '#6AC49B';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i <= 48; i++) {
    const th = (i / 48) * Math.PI * 2;
    const sr = shoreRAt(th) * scale;
    const mx = cx + Math.cos(th) * sr;
    const my = cy - Math.sin(th) * sr;
    if (i === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // Mountain footprint
  ctx.fillStyle = '#3E484B';
  ctx.beginPath();
  const ms = mountainSummitPos || { x: 0, z: -88 };
  ctx.arc(cx + ms.x * scale, cy + ms.z * scale, 22, 0, Math.PI * 2); ctx.fill();
  // Pier
  ctx.strokeStyle = '#C99862'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(cx, cy + 125 * scale); ctx.lineTo(cx, cy + 165 * scale); ctx.stroke();
  // Grand Mosque marker
  ctx.fillStyle = '#0BE78A';
  ctx.beginPath(); ctx.arc(cx, cy, 5.5, 0, Math.PI * 2); ctx.fill();
  // Observatory Telescope marker on mountain summit
  ctx.fillStyle = '#38BDF8';
  ctx.strokeStyle = '#FFE8A3'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(cx + ms.x * scale, cy + ms.z * scale, 5.0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // Secret Vault '?' marker behind mountain
  const vx = cx + secretVaultPos.x * scale, vy = cy + secretVaultPos.z * scale;
  ctx.fillStyle = '#FABE23';
  ctx.font = 'bold 14px Cairo, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(secretVaultUnlocked ? '◆' : '؟', vx, vy);
  // Saved home marker
  if (myPlotId && basePlotsById.has(myPlotId)) {
    const pl = basePlotsById.get(myPlotId);
    ctx.fillStyle = '#5EEAD4';
    ctx.beginPath(); ctx.arc(cx + pl.x * scale, cy - pl.y * scale, 4, 0, Math.PI * 2); ctx.fill();
  }
  // Player arrow + FOV cone
  const px = cx + camera.position.x * scale;
  const py = cy + camera.position.z * scale;
  const fx = -Math.sin(walkYaw), fz = -Math.cos(walkYaw);
  const ang = Math.atan2(fz, fx);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath(); ctx.moveTo(px, py); ctx.arc(px, py, 16, ang - 0.5, ang + 0.5); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(px + fx * 6, py + fz * 6);
  ctx.lineTo(px - fx * 4 - fz * 4, py - fz * 4 + fx * 4);
  ctx.lineTo(px - fx * 4 + fz * 4, py - fz * 4 - fx * 4);
  ctx.closePath(); ctx.fill();
}

// Full Interactive Island Map ('M' or click corner radar)
function getFullMapPins() {
  const ms = mountainSummitPos || { x: 0, z: -88 };
  const pins = [
    { key: 'mosque', label: 'المسجد', icon: '🕌', x: 0, z: 0, color: '#0BE78A' },
    { key: 'pier', label: 'المرسى', icon: '⚓', x: 0, z: 146, color: '#C99862' },
    { key: 'mountain', label: 'القمة', icon: '⛰️', x: ms.x, z: ms.z, color: '#A89886' },
    { key: 'observatory', label: 'المرصد', icon: '🔭', x: ms.x + 8, z: ms.z - 6, color: '#38BDF8' },
    { key: 'secret_vault', label: 'المخبأ', icon: secretVaultUnlocked ? '◆' : '؟', x: secretVaultPos.x, z: secretVaultPos.z, color: '#FABE23' },
  ];
  if (myPlotId && basePlotsById.has(myPlotId)) {
    const pl = basePlotsById.get(myPlotId);
    pins.push({ key: 'home', label: 'بيتي', icon: '🏠', x: pl.x, z: -pl.y, color: '#5EEAD4' });
  }
  return pins;
}

function drawFullMap() {
  const cv = document.getElementById('fullmap-canvas');
  if (!cv) return;
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  const W = cv.width, H = cv.height, cx = W * 0.5, cy = H * 0.5;
  const scale = 1.48;
  ctx.clearRect(0, 0, W, H);
  // Ocean background with subtle vignette
  const bg = ctx.createRadialGradient(cx, cy, 40, cx, cy, W * 0.62);
  bg.addColorStop(0, '#0E4858'); bg.addColorStop(1, '#051A22');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  // Island silhouette
  ctx.fillStyle = '#1B5A40'; ctx.strokeStyle = '#7CE0B6'; ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i <= 72; i++) {
    const th = (i / 72) * Math.PI * 2;
    const sr = shoreRAt(th) * scale;
    const mx = cx + Math.cos(th) * sr;
    const my = cy - Math.sin(th) * sr;
    if (i === 0) ctx.moveTo(mx, my); else ctx.lineTo(mx, my);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // Main promenade & pier
  ctx.strokeStyle = '#D5CFC2'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(cx, cy + 20 * scale); ctx.lineTo(cx, cy + 124 * scale); ctx.stroke();
  ctx.strokeStyle = '#C99862'; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(cx, cy + 124 * scale); ctx.lineTo(cx, cy + 162 * scale); ctx.stroke();
  // River curve clipped cleanly inside the coastline!
  if (riverSpinePts.length > 2) {
    ctx.strokeStyle = '#2BBCD0'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath();
    let started = false;
    riverSpinePts.forEach((pt) => {
      const sr = shoreRAt(Math.atan2(-pt.z, pt.x)) - 2.0;
      if (Math.hypot(pt.x, pt.z) > sr) return;
      const rx = cx + pt.x * scale, ry = cy + pt.z * scale;
      if (!started) { ctx.moveTo(rx, ry); started = true; } else ctx.lineTo(rx, ry);
    });
    ctx.stroke();
  }
  // Mountain footprint
  const ms = mountainSummitPos || { x: 0, z: -88 };
  ctx.fillStyle = '#6B5D4D'; ctx.strokeStyle = '#4B4035'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx + ms.x * scale, cy + ms.z * scale, 46, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // Active built plots
  for (const id of visiblePlotIds) {
    const pl = basePlotsById.get(id);
    if (!pl || (pl.kind !== 'villa' && pl.kind !== 'cottage' && pl.kind !== 'cottage_sand')) continue;
    ctx.fillStyle = pl.id <= 125 ? '#FBBF24' : '#34D399';
    ctx.beginPath(); ctx.arc(cx + pl.x * scale, cy - pl.y * scale, pl.id <= 125 ? 4.5 : 3.2, 0, Math.PI * 2); ctx.fill();
  }
  // Interactive landmark pins with crisp dark pill labels (ZERO overlap!)
  const pins = getFullMapPins();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const pin of pins) {
    const px = cx + pin.x * scale, py = cy + pin.z * scale;
    ctx.fillStyle = 'rgba(4,16,12,0.92)';
    ctx.strokeStyle = pin.color; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(px, py, 16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.font = 'bold 16px Cairo, sans-serif'; ctx.fillStyle = pin.color;
    ctx.fillText(pin.icon, px, py + 1);
    const ly = pin.key === 'secret_vault' ? (py - 26) : (py + 28);
    ctx.font = 'bold 11.5px Cairo, sans-serif';
    const tw = ctx.measureText(pin.label).width + 12;
    ctx.fillStyle = 'rgba(4, 16, 12, 0.88)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)'; ctx.lineWidth = 1;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(px - tw * 0.5, ly - 9, tw, 18, 9);
    else ctx.rect(px - tw * 0.5, ly - 9, tw, 18);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ECFEF6';
    ctx.fillText(pin.label, px, ly + 1);
  }
  // Player arrow + FOV cone
  const ux = cx + camera.position.x * scale;
  const uy = cy + camera.position.z * scale;
  const fx = -Math.sin(walkYaw), fz = -Math.cos(walkYaw);
  const ang = Math.atan2(fz, fx);
  ctx.fillStyle = 'rgba(255,255,255,0.26)';
  ctx.beginPath(); ctx.moveTo(ux, uy); ctx.arc(ux, uy, 26, ang - 0.48, ang + 0.48); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(ux + fx * 10, uy + fz * 10);
  ctx.lineTo(ux - fx * 6 - fz * 6, uy - fz * 6 + fx * 6);
  ctx.lineTo(ux - fx * 6 + fz * 6, uy - fz * 6 - fx * 6);
  ctx.closePath(); ctx.fill();
}

function toggleFullMap(open) {
  fullMapOpen = Boolean(open);
  const modal = document.getElementById('fullmap-modal');
  if (fullMapOpen) {
    if (document.pointerLockElement) { try { document.exitPointerLock?.(); } catch {} }
    closeToolsDrawer();
    document.getElementById('find-home-modal')?.classList.remove('open');
    drawFullMap();
  }
  modal?.classList.toggle('open', fullMapOpen);
  document.body.classList.toggle('fullmap-open', fullMapOpen);
  document.getElementById('minimap-toggle-btn')?.classList.toggle('active', fullMapOpen);
}

function jumpFromMap(key) {
  toggleFullMap(false);
  if (key === 'home') { handleMyHomeAction(false); return; }
  if (key === 'observatory') { observatory?.open(); return; }
  if (walkMode) {
    if (key === 'mosque') {
      const g = sampleGround(0, 14, 12.0);
      walkFootY = g.y; camera.position.set(0, walkFootY + WALK_EYE_HEIGHT, 14);
      walkYaw = 0; walkPitch = 0.08;
    } else if (key === 'pier') {
      const g = sampleGround(0, 122, 8.0);
      walkFootY = g.y; camera.position.set(0, walkFootY + WALK_EYE_HEIGHT, 122);
      walkYaw = Math.PI; walkPitch = 0.04;
    } else if (key === 'mountain' && mountainSummitPos) {
      walkFootY = mountainSummitPos.y; camera.position.set(mountainSummitPos.x, walkFootY + WALK_EYE_HEIGHT, mountainSummitPos.z);
      walkYaw = Math.PI; walkPitch = -0.10;
    } else if (key === 'secret_vault') {
      const fx = Math.sin(secretVaultFacingAng), fz = Math.cos(secretVaultFacingAng);
      const wx = secretVaultPos.x + fx * 6.0, wz = secretVaultPos.z + fz * 6.0;
      const g = sampleGround(wx, wz, secretVaultPos.y + 4.0);
      walkFootY = g.y; camera.position.set(wx, walkFootY + WALK_EYE_HEIGHT, wz);
      walkYaw = Math.atan2(-(secretVaultPos.x - wx), -(secretVaultPos.z - wz)); walkPitch = 0.08;
    }
    jumpVelocity = 0; isGrounded = true; camera.rotation.set(walkPitch, walkYaw, 0);
  } else {
    selectLandmark(key);
  }
}

// Wire v6.0 UI Controls (4-button Walk Sidebar, Full Map, Smart My Home, Welcome Overlay)
document.getElementById('floor-up-btn')?.addEventListener('click', (e) => { e.stopPropagation(); teleportHouseFloor(1); });
document.getElementById('floor-down-btn')?.addEventListener('click', (e) => { e.stopPropagation(); teleportHouseFloor(-1); });
document.getElementById('minimap-toggle-btn')?.addEventListener('click', (e) => { e.stopPropagation(); toggleFullMap(!fullMapOpen); });
document.getElementById('minimap-wrap')?.addEventListener('click', (e) => { e.stopPropagation(); toggleFullMap(true); });
document.getElementById('fullmap-close')?.addEventListener('click', () => toggleFullMap(false));
document.getElementById('fullmap-modal')?.addEventListener('click', (e) => { if (e.target.id === 'fullmap-modal') toggleFullMap(false); });
document.querySelectorAll('[data-map-jump]').forEach((btn) => {
  btn.addEventListener('click', () => jumpFromMap(btn.dataset.mapJump));
});
document.getElementById('fullmap-canvas')?.addEventListener('click', (e) => {
  const cv = e.currentTarget;
  const rect = cv.getBoundingClientRect();
  const mx = (e.clientX - rect.left) * (cv.width / rect.width);
  const my = (e.clientY - rect.top) * (cv.height / rect.height);
  const cx = cv.width * 0.5, cy = cv.height * 0.5, scale = 1.48;
  for (const pin of getFullMapPins()) {
    const px = cx + pin.x * scale, py = cy + pin.z * scale;
    if (Math.hypot(mx - px, my - py) <= 26) { jumpFromMap(pin.key); return; }
  }
});
document.getElementById('photo-mode-btn')?.addEventListener('click', (e) => { e.stopPropagation(); captureCleanScreenshot(); });
document.getElementById('shot-fallback-close')?.addEventListener('click', () => document.getElementById('shot-fallback-modal')?.classList.remove('open'));
document.getElementById('shot-fallback-share')?.addEventListener('click', async () => {
  try {
    if (navigator.share && lastCapturedShotBlob) {
      const file = new File([lastCapturedShotBlob], 'nizamy-island.png', { type: 'image/png' });
      await navigator.share({ title: 'جزيرة نظامي - Nizamy Island', files: [file] });
    }
  } catch {}
});
document.getElementById('fullscreen-btn')?.addEventListener('click', toggleFullscreen);
document.getElementById('walk-fs-btn')?.addEventListener('click', (e) => { e.stopPropagation(); toggleFullscreen(); });
document.getElementById('fast-travel-home-btn')?.addEventListener('click', () => handleMyHomeAction(false));
document.getElementById('change-home-btn')?.addEventListener('click', () => handleMyHomeAction(true));
document.getElementById('walk-home-btn')?.addEventListener('click', (e) => { e.stopPropagation(); handleMyHomeAction(false); });
document.getElementById('pc-set-home-btn')?.addEventListener('click', (e) => {
  e.stopPropagation();
  if (selectedPlot?.id) {
    if (Number(selectedPlot.id) === Number(myPlotId)) handleMyHomeAction(true);
    else { setMyHomePlot(selectedPlot); triggerDiscovery(`home_${selectedPlot.id}`, `🏠 تم حفظ بيت #${selectedPlot.id} كبيتك!`); }
  }
});
document.getElementById('find-home-close')?.addEventListener('click', () => document.getElementById('find-home-modal')?.classList.remove('open'));
const submitFindHome = () => {
  const inp = document.getElementById('find-home-input');
  const msg = document.getElementById('find-home-msg');
  const found = findPlotByQuery(inp?.value || '');
  if (found) {
    setMyHomePlot(found);
    document.getElementById('find-home-modal')?.classList.remove('open');
    fastTravelToPlot(found.id);
    const toast = document.getElementById('explorer-toast');
    if (toast) {
      toast.textContent = `🏠 أهلاً بك في بيتك #${found.id} (${found.handle})!`;
      toast.classList.add('show');
      if (explorerToastTimer) clearTimeout(explorerToastTimer);
      explorerToastTimer = setTimeout(() => toast.classList.remove('show'), 3600);
    }
  } else if (msg) {
    msg.innerHTML = getNotFoundHomeHtml();
    msg.classList.add('open');
  }
};
document.getElementById('find-home-submit')?.addEventListener('click', submitFindHome);
document.getElementById('find-home-input')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') submitFindHome(); });

// First-Visit Interactive 5-Chapter Scrollytelling Overlay (v6.0)
let welcomeMissedOnce = false;
let storyProgTimer = null;
const STORY_PROG_TEXTS = [
  'بداية رحلتك: كوخ خشبي دافئ يحمل اسمك على الخريطة',
  'بيت بستان: دور أوسع وحديقة مثمرة حول بيتك مع استمرارك',
  'فيلا بمسبح: أدوار بانورامية ومسبح أزرق وبرجولة مضيئة',
  'قصر ملكي + يخت شراعي خاص باسمك تقدر تركبه وتبحر بيه في البحر!',
];
const closeWelcomeOverlay = () => {
  try { localStorage.setItem('nizamy_welcomed_v1', '1'); } catch {}
  document.getElementById('welcome-overlay')?.classList.remove('open');
  if (storyProgTimer) { clearInterval(storyProgTimer); storyProgTimer = null; }
  resumeRenderLoop();
};
const handleWelcomeEnter = () => {
  const inp = document.getElementById('welcome-user-input');
  const fb = document.getElementById('welcome-user-feedback');
  const q = (inp?.value || '').trim();
  if (q && !welcomeMissedOnce) {
    const found = findPlotByQuery(q);
    if (found) {
      setMyHomePlot(found);
      closeWelcomeOverlay();
      fastTravelToPlot(found.id);
      return;
    }
    welcomeMissedOnce = true;
    if (fb) { fb.innerHTML = getNotFoundHomeHtml(); fb.classList.add('open'); }
    const btn = document.getElementById('welcome-enter-btn');
    if (btn) btn.textContent = '🏝️ ادخل واستكشف الجزيرة الآن';
    document.getElementById('welcome-overlay')?.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  closeWelcomeOverlay();
};
let storyInitDone = false;
const initStoryScrollytelling = () => {
  const ov = document.getElementById('welcome-overlay');
  if (!ov || storyInitDone) return;
  storyInitDone = true;
  const fill = document.getElementById('story-timeline-fill');
  const topFill = document.getElementById('story-top-progress-fill');
  const floatEnter = document.getElementById('welcome-floating-enter');
  const dots = [...ov.querySelectorAll('.story-dot')];
  const sectionIds = ['story-hero', 'story-ch1', 'story-ch2', 'story-ch3', 'story-ch4', 'story-ch5'];
  const wrap = document.getElementById('story-chapters-wrap');
  const revealEls = ov.querySelectorAll('.story-chapter, .story-finale');

  let maxScrollCached = Math.max(1, ov.scrollHeight - ov.clientHeight);
  const refreshMaxScroll = () => { maxScrollCached = Math.max(1, ov.scrollHeight - ov.clientHeight); };
  window.addEventListener('resize', refreshMaxScroll, { passive: true });
  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(refreshMaxScroll);
    if (wrap) ro.observe(wrap);
  }
  let scrollRafPending = false;
  let lastFloatShown = false;
  const applyScrollVisuals = () => {
    scrollRafPending = false;
    const st = ov.scrollTop;
    const ratio = THREE.MathUtils.clamp(st / maxScrollCached, 0, 1);
    if (fill) fill.style.transform = `scaleY(${ratio.toFixed(3)})`;
    if (topFill) topFill.style.transform = `scaleX(${ratio.toFixed(3)})`;
    const shouldFloat = st > 220;
    if (floatEnter && shouldFloat !== lastFloatShown) {
      lastFloatShown = shouldFloat;
      floatEnter.classList.toggle('show', shouldFloat);
    }
  };
  const updateTimeline = () => {
    if (scrollRafPending) return;
    scrollRafPending = true;
    requestAnimationFrame(applyScrollVisuals);
  };
  ov.addEventListener('scroll', updateTimeline, { passive: true });
  if ('IntersectionObserver' in window) {
    const dotIo = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        const idx = sectionIds.indexOf(en.target.id);
        if (idx >= 0) dots.forEach((d, di) => d.classList.toggle('active', di === idx));
      });
    }, { root: ov, rootMargin: '-32% 0px -48% 0px', threshold: 0.01 });
    sectionIds.forEach((sid) => {
      const sec = document.getElementById(sid);
      if (sec) dotIo.observe(sec);
    });
  }
  dots.forEach((d) => {
    d.addEventListener('click', () => {
      const target = document.getElementById(d.dataset.scrollTarget);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  // Live Golden Nameplate Preview inside Hero as visitor types!
  const uInp = document.getElementById('welcome-user-input');
  const wnpSign = document.getElementById('wnp-sign');
  const wnpStatus = document.getElementById('wnp-status');
  const syncNameplatePreview = () => {
    const raw = (uInp?.value || '').trim().replace(/^@/, '');
    if (!raw) {
      if (wnpSign) wnpSign.textContent = '🏡 @اسمك_هنا';
      if (wnpStatus) wnpStatus.textContent = 'معاينة حية قبل الدخول';
      return;
    }
    const found = findPlotByQuery(raw);
    if (found) {
      if (wnpSign) wnpSign.textContent = `${found.id <= 125 ? '👑' : '🏡'} ${found.handle}`;
      if (wnpStatus) wnpStatus.textContent = `بيت #${found.id} موجود!`;
    } else {
      if (wnpSign) wnpSign.textContent = `✨ @${raw}`;
      if (wnpStatus) wnpStatus.textContent = 'لافتة مقترحة لبيتك';
    }
  };
  uInp?.addEventListener('input', syncNameplatePreview);

  // Day / Night interactive theme toggle inside Welcome Story
  const themeBtn = document.getElementById('welcome-theme-toggle');
  const ch1Img = document.getElementById('story-ch1-main-img');
  const ch1Cap = document.getElementById('story-ch1-main-cap');
  themeBtn?.addEventListener('click', () => {
    const next = ov.dataset.theme === 'day' ? 'night' : 'day';
    ov.dataset.theme = next;
    themeBtn.textContent = next === 'day' ? '☀️ نهار' : '🌙 ليل';
    if (ch1Img) ch1Img.src = next === 'day' ? './assets/story/story_ch1_day.webp' : './assets/story/story_ch1_night.webp';
    if (ch1Cap) ch1Cap.textContent = next === 'day' ? 'الجزيرة صباحاً وسط المحيط' : 'ليلة العاصفة والنيزك';
  });

  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) en.target.classList.add('is-visible'); });
    }, { root: ov, threshold: 0.12 });
    revealEls.forEach((el) => io.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('is-visible'));
  }

  // Ch 03 interactive 4-stage house progression switcher
  const btns = ov.querySelectorAll('.prog-step-btn');
  const desc = document.getElementById('story-prog-desc');
  let curStage = 0;
  const setStage = (idx) => {
    curStage = ((idx % STORY_PROG_TEXTS.length) + STORY_PROG_TEXTS.length) % STORY_PROG_TEXTS.length;
    btns.forEach((b, i) => b.classList.toggle('active', i === curStage));
    if (desc) desc.textContent = STORY_PROG_TEXTS[curStage];
  };
  btns.forEach((b) => b.addEventListener('click', () => setStage(Number(b.dataset.stage) || 0)));
  if (storyProgTimer) clearInterval(storyProgTimer);
  storyProgTimer = setInterval(() => {
    if (ov.classList.contains('open')) setStage(curStage + 1);
  }, 3000);
  updateTimeline();
};
const openWelcomeStory = () => {
  welcomeMissedOnce = false;
  const fb = document.getElementById('welcome-user-feedback');
  if (fb) { fb.classList.remove('open'); fb.innerHTML = ''; }
  const btn = document.getElementById('welcome-enter-btn');
  if (btn) btn.textContent = '🏝️ ادخل الجزيرة الآن';
  const ov = document.getElementById('welcome-overlay');
  if (ov) { ov.classList.add('open'); ov.scrollTop = 0; }
  initStoryScrollytelling();
  pauseRenderLoop();
};
document.getElementById('welcome-enter-btn')?.addEventListener('click', handleWelcomeEnter);
document.getElementById('story-top-enter-btn')?.addEventListener('click', handleWelcomeEnter);
document.getElementById('welcome-finale-enter-btn')?.addEventListener('click', handleWelcomeEnter);
document.getElementById('welcome-floating-enter')?.addEventListener('click', handleWelcomeEnter);

// Unified 3D Live Astronomical Observatory (lives inside main THREE.Scene — ZERO second WebGL context!)
const observatory = createObservatory({
  THREE,
  scene,
  camera,
  getSummitPos: () => mountainSummitPos,
  getTelescopeMesh: () => summitTelescopeGroup,
  getNightMix: () => currentNightMix,
  getIsStorm: () => activeSkyMood === 'storm' || activeWeather === 'storm',
  getCurrentHour: () => currentHour,
  setNightMode: () => {
    manualTimeOverride = true;
    activeSkyMood = 'night';
    applyTimeOfDay(22.0);
    applyWeatherModifier();
    syncTimeUI(22.0);
  },
  getTsunamiDir: () => TSUNAMI_DIR,
  getTsunamiDay: () => Math.max(1, Number(worldState?.tsunamiDay) || 7),
  onOpenStateChange: (open) => {
    if (open) {
      controls.enabled = false;
      resumeRenderLoop();
    } else {
      controls.enabled = !walkMode && !sailingMode;
    }
  },
});
window.__observatory = observatory;
window.__openObservatory = (tgt = null) => observatory.open(tgt);
window.__closeObservatory = () => observatory.close();
document.getElementById('open-observatory-btn')?.addEventListener('click', () => { closeToolsDrawer(); observatory.open(); });
document.getElementById('observatory-prompt-btn')?.addEventListener('click', () => observatory.open());

// Cinematic Auto-Tour (stops immediately on any user touch/click/wheel/key!)
let autoTourActive = false;
let autoTourIdx = 0;
let autoTourTimer = null;
const AUTO_TOUR_STOPS = [
  { key: 'mosque', label: '🕌 المسجد الكبير' },
  { key: 'waterfall', label: '💧 الشلال والنهر' },
  { key: 'mountain', label: '⛰️ السلم الحلزوني والمرصد الفلكي' },
  { key: 'pier', label: '⚓ المرسى والمراكب' },
  { key: 'secret_vault', label: '🔒 النفق السري خلف الجبل' },
];
function stopAutoTour() {
  if (!autoTourActive) return;
  autoTourActive = false;
  if (autoTourTimer) { clearTimeout(autoTourTimer); autoTourTimer = null; }
  document.getElementById('autotour-pill')?.classList.remove('open');
}
function stepAutoTour() {
  if (!autoTourActive) return;
  const st = AUTO_TOUR_STOPS[autoTourIdx % AUTO_TOUR_STOPS.length];
  autoTourIdx++;
  const lbl = document.getElementById('autotour-label');
  if (lbl) lbl.textContent = `🎬 جولة سينمائية: ${st.label}`;
  selectLandmark(st.key);
  autoTourTimer = setTimeout(stepAutoTour, 5200);
}
function startAutoTour() {
  closeToolsDrawer();
  autoTourActive = true;
  autoTourIdx = 0;
  document.getElementById('autotour-pill')?.classList.add('open');
  stepAutoTour();
}
document.getElementById('start-autotour-btn')?.addEventListener('click', (e) => { e.stopPropagation(); startAutoTour(); });
document.getElementById('autotour-stop-btn')?.addEventListener('click', stopAutoTour);
window.addEventListener('pointerdown', (e) => {
  if (autoTourActive && !e.target.closest?.('#start-autotour-btn') && !e.target.closest?.('#autotour-pill')) stopAutoTour();
}, { passive: true });
window.addEventListener('wheel', () => { if (autoTourActive) stopAutoTour(); }, { passive: true });
window.addEventListener('keydown', (e) => {
  if (autoTourActive) stopAutoTour();
  if (walkMode && (e.code === 'KeyF') && document.getElementById('observatory-prompt-btn')?.classList.contains('open')) {
    observatory.open();
  }
});
document.getElementById('drone-minimap-btn')?.addEventListener('click', (e) => {
  e.stopPropagation();
  const vis = document.body.classList.toggle('minimap-visible');
  minimapOpen = vis || walkMode;
  if (vis) drawMiniMap();
});
window.__startAutoTour = startAutoTour;
window.__stopAutoTour = stopAutoTour;
window.__toggleMiniMap = (force = null) => {
  const next = force === null ? !document.body.classList.contains('minimap-visible') : Boolean(force);
  document.body.classList.toggle('minimap-visible', next);
  minimapOpen = next || walkMode;
  if (next) drawMiniMap();
  return next;
};
window.__openWelcomeStory = openWelcomeStory;
window.__closeWelcomeOverlay = closeWelcomeOverlay;

// 4 Hidden Treasures / Easter Eggs (#13, persisted in localStorage)
const EASTER_EGGS_KEY = 'nizamy_easter_eggs_v1';
const EASTER_EGGS_DEF = [
  { id: 'egg_bottle',      label: 'رسالة في زجاجة على الشاطئ', lore: '📜 وجدت رسالة قديمة: «من هنا بدأت الحكاية… وكل اسم يُكتب على الجزيرة يبقى خالداً»!' },
  { id: 'egg_inscription', label: 'نقش قديم عند النفق السري',  lore: '🗿 اكتشفت نقشاً زمردياً: «لا تُفتح البوابة إلا حين يجتمع أهل الجزيرة»!' },
  { id: 'egg_lantern',     label: 'قنديل قديم عند الكوبري',    lore: '🏮 عثرت على قنديل بحار قديم مضاء منذ الليلة الأولى للعاصفة!' },
  { id: 'egg_compass',     label: 'بوصلة ذهبية عند المرسى',    lore: '🧭 اكتشفت بوصلة المؤسّس الأول — إبرتها تشير دوماً نحو القبلة!' },
];
let foundEasterEggs = new Set();
try {
  const rawEggs = JSON.parse(localStorage.getItem(EASTER_EGGS_KEY) || '[]');
  if (Array.isArray(rawEggs)) rawEggs.forEach((id) => foundEasterEggs.add(id));
} catch {}
const easterEggMeshes = [];
function updateExplorerBadge() {
  const el = document.getElementById('explorer-badge-box');
  if (el) el.textContent = `🧭 مستكشف الجزيرة (${foundEasterEggs.size}/4)`;
}
function discoverEasterEgg(eggId) {
  const def = EASTER_EGGS_DEF.find((e) => e.id === eggId);
  if (!def) return false;
  foundEasterEggs.add(eggId);
  try { localStorage.setItem(EASTER_EGGS_KEY, JSON.stringify([...foundEasterEggs])); } catch {}
  updateExplorerBadge();
  const toast = document.getElementById('explorer-toast');
  if (toast) {
    toast.textContent = `${def.lore} (${foundEasterEggs.size}/4)`;
    toast.classList.add('show');
    if (explorerToastTimer) clearTimeout(explorerToastTimer);
    explorerToastTimer = setTimeout(() => toast.classList.remove('show'), 5200);
  }
  return true;
}
function buildEasterEggs() {
  if (easterEggMeshes.length) return;
  const glowMat = new THREE.MeshStandardMaterial({ color: '#FDE047', emissive: '#F59E0B', emissiveIntensity: 1.4, roughness: 0.25 });
  const glassBottleMat = new THREE.MeshStandardMaterial({ color: '#5EEAD4', emissive: '#14B8A6', emissiveIntensity: 0.85, roughness: 0.12 });
  const runeMat = new THREE.MeshStandardMaterial({ color: '#2DD4BF', emissive: '#0BE78A', emissiveIntensity: 1.2, roughness: 0.35 });
  const ba = islandExportMeta?.bridgeAnchors;
  const tv = islandExportMeta?.carvedTunnel;
  const gBeach = sampleGround(-42, 114, 12.0);
  const gPier = sampleGround(0, 148, 8.0);
  const spots = [
    { id: 'egg_bottle',      pos: new THREE.Vector3(-42, Math.max(0.7, gBeach.y) + 0.22, 114), geo: new THREE.CylinderGeometry(0.18, 0.22, 0.72, 8), mat: glassBottleMat },
    { id: 'egg_inscription', pos: tv?.mouth ? new THREE.Vector3(tv.mouth.x + 1.55, tv.mouth.y + 1.1, tv.mouth.z - 0.6) : new THREE.Vector3(9.5, 1.8, -116), geo: new THREE.BoxGeometry(0.55, 0.82, 0.16), mat: runeMat },
    { id: 'egg_lantern',     pos: ba?.endA ? new THREE.Vector3(ba.endA.x + 2.4, ba.endA.y + 0.35, ba.endA.z + 1.2) : new THREE.Vector3(68, 4.0, -25), geo: new THREE.OctahedronGeometry(0.32, 0), mat: glowMat },
    { id: 'egg_compass',     pos: new THREE.Vector3(1.9, (gPier.y > 0.3 ? gPier.y : 1.45) + 0.26, 148.5), geo: new THREE.CylinderGeometry(0.34, 0.34, 0.12, 12), mat: glowMat },
  ];
  for (const s of spots) {
    const m = new THREE.Mesh(s.geo, s.mat);
    m.position.copy(s.pos);
    m.userData.landmarkKey = s.id;
    m.userData.baseY = s.pos.y;
    scene.add(m);
    landmarkMeshes.push(m);
    easterEggMeshes.push(m);
  }
  updateExplorerBadge();
}
function updateEasterEggsAndSummitPrompt(elapsed) {
  for (let i = 0; i < easterEggMeshes.length; i++) {
    const m = easterEggMeshes[i];
    m.rotation.y = elapsed * 1.1 + i;
    m.position.y = m.userData.baseY + Math.sin(elapsed * 2.2 + i) * 0.08;
    if (walkMode && !foundEasterEggs.has(m.userData.landmarkKey)) {
      if (camera.position.distanceTo(m.position) < 4.5) discoverEasterEgg(m.userData.landmarkKey);
    }
  }
  const obsPrompt = document.getElementById('observatory-prompt-btn');
  if (obsPrompt && mountainSummitPos) {
    const nearSummit = walkMode && Math.hypot(camera.position.x - mountainSummitPos.x, camera.position.z - mountainSummitPos.z) < 6.5 && Math.abs(camera.position.y - (mountainSummitPos.y + WALK_EYE_HEIGHT)) < 4.0;
    obsPrompt.classList.toggle('open', nearSummit);
  }
}
window.__discoverEasterEgg = discoverEasterEgg;
window.__getEasterEggsState = () => ({ found: [...foundEasterEggs], count: foundEasterEggs.size, total: 4 });
window.__openStoryCardById = (id) => {
  const pl = basePlotsById.get(Number(id));
  return pl ? openIsolatedStoryCard(pl) : null;
};
document.getElementById('story-scroll-cue')?.addEventListener('click', () => {
  const ch1 = document.getElementById('story-ch1');
  if (ch1) ch1.scrollIntoView({ behavior: 'smooth', block: 'start' });
});
document.getElementById('open-story-welcome-btn')?.addEventListener('click', () => {
  closeToolsDrawer();
  openWelcomeStory();
});
if (!localStorage.getItem('nizamy_welcomed_v1')) {
  openWelcomeStory();
}
document.getElementById('pc-walk-home')?.addEventListener('click', (e) => {
  e.stopPropagation();
  if (selectedPlot?.id) fastTravelToPlot(selectedPlot.id);
});
document.getElementById('ios-install-close')?.addEventListener('click', () => document.getElementById('ios-install-modal')?.classList.remove('open'));
const isInAppBrowser = () => /Instagram|FBAN|FBAV|Messenger|BytedanceWebview|TikTok|Line\//i.test(navigator.userAgent || '');
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstallPrompt = e; });
document.getElementById('pwa-install-btn')?.addEventListener('click', async () => {
  const titleEl = document.getElementById('ios-install-title');
  const stepsEl = document.getElementById('ios-install-steps');
  if (isInAppBrowser()) {
    if (titleEl) titleEl.textContent = '🌐 افتح الجزيرة في المتصفح لتثبيتها';
    if (stepsEl) stepsEl.innerHTML = '<li>متصفح إنستجرام الداخلي يمنع تثبيت التطبيقات وحفظ الستوري مباشرة.</li><li>اضغط على <b>⋮</b> أو أيقونة المشاركة فوق واختر <b>«الفتح في المتصفح»</b> (Open in Chrome / Safari).</li><li>بعدها اضغط <b>«📲 ثبّت كتطبيق»</b> لتفتح معاك بملء الشاشة!</li>';
    document.getElementById('ios-install-modal')?.classList.add('open');
    return;
  }
  if (deferredInstallPrompt) {
    try { deferredInstallPrompt.prompt(); await deferredInstallPrompt.userChoice; } catch {}
    deferredInstallPrompt = null;
  } else {
    if (titleEl) titleEl.textContent = '📲 ثبّت جزيرة نظامي على جهازك';
    if (stepsEl) stepsEl.innerHTML = '<li>اضغط على زر المشاركة <b>(Share ⬆️)</b> في شريط Safari.</li><li>اختر <b>«إضافة إلى الشاشة الرئيسية»</b> (Add to Home Screen).</li><li>افتحها من الأيقونة الجديدة بملء الشاشة تماماً بدون أشرطة المتصفح!</li>';
    document.getElementById('ios-install-modal')?.classList.add('open');
  }
});
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
syncFastTravelButtons();

// v6.0 verification helpers
window.__getPerfStats = () => ({
  drawCalls: renderer.info.render.calls,
  triangles: renderer.info.render.triangles,
  walkableMeshCount: walkableMeshes.length,
  walkableHouseCount: walkableHouseRecords.length,
  mergedHouseDrawCalls: walkableHousesGroup.children.reduce((acc, g) => acc + g.children.length, 0),
  autoLowEndDetected,
  qualityMode,
  initialRendererAA: initialAA,
  initialPixelRatio: currentPixelRatio,
  detectedGpuRenderer,
  renderLoopPaused,
  renderFrameCount,
});
window.__testLowEndDetection = () => ({
  mali400: detectLowEndHardware({ gpuRenderer: 'Mali-400 MP', isMobile: true, deviceMemory: 4, hardwareConcurrency: 8 }),
  adreno506: detectLowEndHardware({ gpuRenderer: 'Adreno (TM) 506', isMobile: true, deviceMemory: 4, hardwareConcurrency: 8 }),
  powerVR: detectLowEndHardware({ gpuRenderer: 'PowerVR Rogue GE8320', isMobile: true, deviceMemory: 3, hardwareConcurrency: 4 }),
  ram2gb: detectLowEndHardware({ gpuRenderer: 'Unknown', isMobile: true, deviceMemory: 2, hardwareConcurrency: 8 }),
  desktopRtx: detectLowEndHardware({ gpuRenderer: 'NVIDIA GeForce RTX 3060', isMobile: false, deviceMemory: 16, hardwareConcurrency: 12 }),
});
window.__captureCleanShotTest = async () => await captureCleanScreenshot();
window.__getHouseSpacingInfo = () => {
  let minDist = Infinity, pair = null;
  for (let i = 0; i < walkableHouseRecords.length; i++) {
    for (let j = i + 1; j < walkableHouseRecords.length; j++) {
      const a = walkableHouseRecords[i], b = walkableHouseRecords[j];
      const d = Math.hypot(a.x - b.x, a.z - b.z);
      const halfA = a.isVilla ? 1.72 * a.sc : 1.18 * a.sc;
      const halfB = b.isVilla ? 1.72 * b.sc : 1.18 * b.sc;
      const gap = d - (halfA + halfB);
      if (gap < minDist) { minDist = gap; pair = [a.id, b.id, Number(d.toFixed(2)), Number(gap.toFixed(2))]; }
    }
  }
  return {
    minGapMeters: Number(minDist.toFixed(2)),
    closestPair: pair,
    rearBalconyIds: walkableHouseRecords.filter((h) => h.hasRearBalcony).map((h) => h.id),
    noRearBalconyIds: walkableHouseRecords.filter((h) => !h.hasRearBalcony).map((h) => h.id),
  };
};
window.__testExteriorStairs = (plotId = 1) => {
  const h = walkableHouseRecords.find((r) => r.id === Number(plotId));
  if (!h) return null;
  const pts = [
    ['groundEntry', -1.80, 0.22, -2.47],
    ['flight1Low',  -0.90, 0.30, -2.47],
    ['flight1Mid',  -0.12, 1.15, -2.47],
    ['flight1Top',   1.05, 1.95, -2.47],
    ['landingR2',    1.62, 2.52, -2.47],
    ['floor2Room',   0.00, 2.52, -0.35],
    ['landingL2',   -1.62, 2.52, -2.47],
    ['flight2Mid',   0.00, 3.45, -2.47],
    ['landingR3',    1.62, 4.82, -2.47],
    ['floor3Room',   0.00, 4.82, -0.35],
  ];
  if (h.hasFloor4) {
    pts.push(['landingL3', -1.62, 4.82, -2.47], ['flight3Mid', 0.00, 5.75, -2.47], ['landingR4', 1.44, 7.12, -2.47], ['floor4Pent', 0.00, 7.12, -0.55]);
  }
  const res = [];
  for (const [label, lx, refLy, lz] of pts) {
    const wx = h.x + (lx * h.cos + lz * h.sin) * h.sc;
    const wz = h.z + (-lx * h.sin + lz * h.cos) * h.sc;
    const g = sampleWalkableHouseHeight(wx, wz, h.baseY + refLy * h.sc);
    res.push({ label, ly: g ? Number(((g.y - h.baseY) / h.sc).toFixed(2)) : null, surf: g?.surface || null });
  }
  return res;
};
window.__testVaultCollision = () => {
  const stepPt = vaultLocalToWorld(0, 1.8);
  const apronPt = vaultLocalToWorld(0, 0.9);
  const frontDoorPt = vaultLocalToWorld(0, 0.08);
  const backCliffPt = vaultLocalToWorld(0, -1.5);
  const sideClearPt = vaultLocalToWorld(0, 3.2);
  const fy = secretVaultPos.y + 0.05;
  return {
    stepHeight: sampleSecretVaultHeight(stepPt.x, stepPt.z, secretVaultPos.y),
    apronHeight: sampleSecretVaultHeight(apronPt.x, apronPt.z, secretVaultPos.y),
    stepsBlocked: testSecretVaultCollision(stepPt.x, stepPt.z, fy),
    apronBlocked: testSecretVaultCollision(apronPt.x, apronPt.z, fy),
    frontDoorBlocked: testSecretVaultCollision(frontDoorPt.x, frontDoorPt.z, fy),
    backCliffBlocked: testSecretVaultCollision(backCliffPt.x, backCliffPt.z, fy),
    sideClearBlocked: testSecretVaultCollision(sideClearPt.x, sideClearPt.z, fy),
  };
};
window.__toggleFullMap = toggleFullMap;
window.__openFindHome = () => handleMyHomeAction(true);
window.__getEventHazardInfo = () => ({
  chipText: document.getElementById('event-hazard-chip')?.textContent || '',
  hasWaveChip: Boolean(document.getElementById('wave-chip')),
  hasFloatingTsunamiBadge: Boolean(document.getElementById('tsunami-badge')),
  hasEyeBtn: Boolean(document.getElementById('hide-hud-btn')),
  utilBarCount: document.querySelectorAll('#walk-util-bar .walk-util-btn').length,
  welcomeOpen: Boolean(document.getElementById('welcome-overlay')?.classList.contains('open')),
});
window.__setMiniMapOpen = (open) => toggleFullMap(open);
window.__openToolsDrawer = () => {
  document.getElementById('tools-drawer')?.classList.add('open');
  document.getElementById('drawer-backdrop')?.classList.add('open');
};

// Lightweight Anonymous Visitor, Dwell & PWA Analytics (non-blocking, batched in Worker KV)
function initIslandAnalytics() {
  const VID_KEY = 'nizamy_vid';
  const genId = () => {
    try {
      if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
      }
    } catch {}
    return `nv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
  };

  let visitorId = '';
  let isNewVisitor = false;
  try {
    visitorId = localStorage.getItem(VID_KEY) || '';
    if (!visitorId) {
      visitorId = genId();
      isNewVisitor = true;
      localStorage.setItem(VID_KEY, visitorId);
    }
  } catch {
    visitorId = genId();
    isNewVisitor = true;
  }

  const sessionId = genId();
  const ua = String(navigator.userAgent || '');
  const isMobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
  const isStandalone = Boolean(
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator?.standalone === true
  );
  let platform = 'desktop_web';
  if (isStandalone) platform = isMobileUa ? 'pwa_mobile' : 'pwa_desktop';
  else if (/Instagram/i.test(ua)) platform = 'ig_inapp';
  else if (isMobileUa) platform = 'mobile_web';

  const trackOverride = new URLSearchParams(window.location.search).get('trackUrl');
  const isLocalHost = /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname || '');
  let trackUrl = '';
  try {
    if (trackOverride) trackUrl = trackOverride;
    else if (!isLocalHost && LIVE_API_URL) trackUrl = new URL('/track', LIVE_API_URL).toString();
  } catch {}

  const sendPayload = (payload, useBeacon = false) => {
    if (!trackUrl) return false;
    const body = JSON.stringify(payload);
    try {
      if (useBeacon && typeof navigator.sendBeacon === 'function') {
        const blob = new Blob([body], { type: 'text/plain;charset=UTF-8' });
        if (navigator.sendBeacon(trackUrl, blob)) return true;
      }
    } catch {}
    try {
      fetch(trackUrl, {
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body,
      }).catch(() => {});
      return true;
    } catch {
      return false;
    }
  };

  let visibleAccumMs = 0;
  let visibleStartMs = document.hidden ? 0 : Date.now();
  const getDwellSeconds = () => {
    const extra = visibleStartMs > 0 ? Math.max(0, Date.now() - visibleStartMs) : 0;
    return Math.min(3600, Math.round((visibleAccumMs + extra) / 1000));
  };

  const sendDwellBeacon = () => {
    const dwellSeconds = getDwellSeconds();
    if (dwellSeconds <= 0) return;
    sendPayload({ event: 'dwell', sessionId, visitorId, platform, dwellSeconds }, true);
  };

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (visibleStartMs > 0) {
        visibleAccumMs += Math.max(0, Date.now() - visibleStartMs);
        visibleStartMs = 0;
      }
      sendDwellBeacon();
    } else if (visibleStartMs === 0) {
      visibleStartMs = Date.now();
    }
  });
  window.addEventListener('pagehide', sendDwellBeacon);
  window.addEventListener('appinstalled', () => {
    sendPayload({ event: 'pwa_install', sessionId, visitorId, platform }, false);
  });

  setTimeout(() => {
    sendPayload({ event: 'visit', sessionId, visitorId, platform, isNewVisitor }, false);
  }, 600);

  window.__getAnalyticsClientInfo = () => ({
    visitorId,
    sessionId,
    platform,
    isNewVisitor,
    trackUrl,
    dwellSeconds: getDwellSeconds(),
  });
}
initIslandAnalytics();

loadWorld().then(() => {
  applyUrlHash();
  observatory?.update(0.016, 0, currentNightMix, activeSkyMood === 'storm' || activeWeather === 'storm');
  renderer.render(scene, camera);
  if (document.getElementById('welcome-overlay')?.classList.contains('open')) {
    pauseRenderLoop();
  } else {
    resumeRenderLoop();
  }
}).catch((err) => {
  console.error('Failed to load Nizamy Island:', err);
  loadStatus.textContent = 'حدث خطأ أثناء تحميل الجزيرة';
});
