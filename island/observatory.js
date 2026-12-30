// Nizamy Island Unified 3D Astronomical Observatory (v6.0, ?v=60)
// ZERO secondary WebGL contexts! Lives directly inside the main THREE.Scene & PerspectiveCamera.
// - 4,300 real vector stars (mag <= 6.0, Yale/Hipparcos) with true B-V colors & optical zoom reveal
// - 4096x2048 starless Milky Way diffuse dome (lazy-loaded on night/open, auto-dims on zoom)
// - Spherical horizon-locked Northern Aurora shader (az -52..+52°, alt 3..32°, 4-edge smoothstep)
// - All 7 planets + Moon (LRO phase terminator) + all 12 Messier DSOs (lazy-loaded 512x512 NASA/Hubble/Cassini/Voyager WebPs)
// - Real 3D summit telescope camera (FOV zoom 58° -> 4.8°, 1x..12x) + transparent 2D constellation guide overlay

const OBS_LAT = 30.05; // Matches island True Qibla (136° SE)
const OBS_LON = 31.23;
const OBS_ELEV = 42.0;

const SKY_ASSET_URLS = {
  milkyway: './assets/sky/milkyway_starless_4k.webp?v=60',
  moon:     './assets/sky/moon.webp?v=60',
  saturn:   './assets/sky/saturn.webp?v=60',
  jupiter:  './assets/sky/jupiter.webp?v=60',
  mars:     './assets/sky/mars.webp?v=60',
  venus:    './assets/sky/venus.webp?v=60',
  mercury:  './assets/sky/mercury.webp?v=60',
  uranus:   './assets/sky/uranus.webp?v=60',
  neptune:  './assets/sky/neptune.webp?v=60',
  m1:       './assets/sky/m1.webp?v=60',
  m8:       './assets/sky/m8.webp?v=60',
  m11:      './assets/sky/m11.webp?v=60',
  m13:      './assets/sky/m13.webp?v=60',
  m22:      './assets/sky/m22.webp?v=60',
  m31:      './assets/sky/m31.webp?v=60',
  m33:      './assets/sky/m33.webp?v=60',
  m42:      './assets/sky/m42.webp?v=60',
  m44:      './assets/sky/m44.webp?v=60',
  m45:      './assets/sky/m45.webp?v=60',
  m51:      './assets/sky/m51.webp?v=60',
  m57:      './assets/sky/m57.webp?v=60',
  aurora:   './assets/sky/aurora.webp?v=60',
};

const PLANETS = [
  { key: 'Mercury', photo: 'mercury', ar: 'عطارد', en: 'Mercury', type: 'كوكب صخري', dist: '~90–210 مليون كم', size: 22, tip: 'أقرب الكواكب للشمس؛ يظهر خافتاً ومنخفضاً قرب الأفق بعد الغروب أو قبل الشروق مباشرة.' },
  { key: 'Venus',   photo: 'venus',   ar: 'الزهرة', en: 'Venus',   type: 'كوكب صخري', dist: '~42–260 مليون كم', size: 28, tip: 'ألمع جرم في السماء بعد القمر؛ يُلقّب بنجمة الصباح أو المساء.' },
  { key: 'Mars',    photo: 'mars',    ar: 'المريخ', en: 'Mars',    type: 'كوكب صخري', dist: '~78–380 مليون كم', size: 26, tip: '«الكوكب الأحمر»؛ كوكب صخري بتربة غنية بأكسيد الحديد، يسهل تمييزه عن النجوم بلونه الدافئ وثبات ضوئه.' },
  { key: 'Jupiter', photo: 'jupiter', ar: 'المشتري', en: 'Jupiter', type: 'عملاق غازي', dist: '~630–920 مليون كم', size: 42, tip: 'أكبر كواكب المجموعة الشمسية؛ قرّب العدسة لرؤية أحزمته السحابية وأقماره الأربعة الكبرى (آيو، أوروبا، غانيميد، كاليستو).' },
  { key: 'Saturn',  photo: 'saturn',  ar: 'زحل',    en: 'Saturn',  type: 'عملاق غازي', dist: '~1.2–1.6 مليار كم', size: 62, aspect: 512 / 320, tip: 'جوهرة المجموعة الشمسية بحلقاته الجليدية الذهبية المائلة؛ قرّب العدسة للاستمتاع بتفاصيل حلقاته بوضوح.' },
  { key: 'Uranus',  photo: 'uranus',  ar: 'أورانوس', en: 'Uranus',  type: 'عملاق جليدي', dist: '~2.6–3.1 مليار كم', size: 24, tip: 'عملاق جليدي بلون أزرق سماوي هادئ؛ يتميّز بدورانه المائل على جانبه مقارنة ببقية الكواكب.' },
  { key: 'Neptune', photo: 'neptune', ar: 'نبتون',  en: 'Neptune', type: 'عملاق جليدي', dist: '~4.3–4.7 مليار كم', size: 24, tip: 'أبعد الكواكب الرئيسية عن الشمس؛ عالم جليدي أزرق عميق تهب فيه أسرع الرياح في المجموعة الشمسية.' },
];

const DSO_SCALES = {
  M31: { w: 132, h: 88 },
  M45: { w: 78, h: 78 },
  M42: { w: 62, h: 62 },
  M8:  { w: 54, h: 54 },
  M44: { w: 52, h: 52 },
  M51: { w: 48, h: 48 },
  M33: { w: 56, h: 56 },
  M1:  { w: 42, h: 42 },
  M11: { w: 42, h: 42 },
  M13: { w: 44, h: 44 },
  M22: { w: 44, h: 44 },
  M57: { w: 38, h: 38 },
};

function bvToRgb(bv) {
  if (bv < -0.15) return [0.72, 0.84, 1.00];
  if (bv < 0.15)  return [0.87, 0.93, 1.00];
  if (bv < 0.45)  return [1.00, 1.00, 1.00];
  if (bv < 0.78)  return [1.00, 0.94, 0.80];
  if (bv < 1.25)  return [1.00, 0.81, 0.56];
  return [1.00, 0.62, 0.42];
}

function wrapAz(az) {
  return ((az % 360) + 360) % 360;
}

function angleDiffDeg(a, b) {
  const d = ((a - b + 540) % 360) - 180;
  return d < -180 ? d + 360 : d;
}

function angularSepDeg(az1, alt1, az2, alt2) {
  const z1 = (az1 * Math.PI) / 180, a1 = (alt1 * Math.PI) / 180;
  const z2 = (az2 * Math.PI) / 180, a2 = (alt2 * Math.PI) / 180;
  const dot = Math.sin(a1) * Math.sin(a2) + Math.cos(a1) * Math.cos(a2) * Math.cos(z1 - z2);
  return (Math.acos(Math.max(-1, Math.min(1, dot))) * 180) / Math.PI;
}

function formatArabicDateTime(dt) {
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      year: 'numeric', month: 'short', day: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: true,
    }).format(dt);
  } catch {
    return dt.toLocaleString();
  }
}

function formatShortArabicDate(dt) {
  try {
    return new Intl.DateTimeFormat('ar-EG', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true }).format(dt);
  } catch {
    return dt.toLocaleString();
  }
}

function eqToVec(raDeg, decDeg, r, out) {
  const ra = (raDeg * Math.PI) / 180;
  const dec = (decDeg * Math.PI) / 180;
  const cd = Math.cos(dec);
  out.set(cd * Math.cos(ra) * r, cd * Math.sin(ra) * r, Math.sin(dec) * r);
  return out;
}

// Island compass convention: North (az=0°) = -Z, East (az=90°) = +X, South = +Z, West = -X, Up = +Y
function azAltToWorldDir(azDeg, altDeg, out) {
  const az = (azDeg * Math.PI) / 180;
  const alt = (altDeg * Math.PI) / 180;
  const ca = Math.cos(alt);
  out.set(ca * Math.sin(az), Math.sin(alt), -ca * Math.cos(az));
  return out;
}

function worldDirToAzAlt(dx, dy, dz) {
  const alt = (Math.asin(Math.max(-1, Math.min(1, dy))) * 180) / Math.PI;
  const az = wrapAz((Math.atan2(dx, -dz) * 180) / Math.PI);
  return { az, alt };
}

function strokeAndFillText(ctx, text, x, y, fillStyle, strokeStyle = 'rgba(2, 8, 16, 0.88)', lineWidth = 3.0) {
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = strokeStyle;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fillStyle;
  ctx.fillText(text, x, y);
}

// Exact right-handed orthonormal Equatorial -> World Matrix4 (det = +1)
function fillEqToWorldMatrix(lstRad, latRad, mat) {
  const cL = Math.cos(lstRad), sL = Math.sin(lstRad);
  const cP = Math.cos(latRad), sP = Math.sin(latRad);
  // Row 0 (East  +X): (-sL,      cL,       0)
  // Row 1 (Up    +Y): ( cP * cL, cP * sL,  sP)
  // Row 2 (-North +Z): ( sP * cL, sP * sL, -cP)
  mat.set(
    -sL,      cL,       0,   0,
    cP * cL,  cP * sL,  sP,  0,
    sP * cL,  sP * sL, -cP,  0,
    0,        0,        0,   1
  );
  return mat;
}

export function createObservatory({
  THREE,
  scene,
  camera,
  getSummitPos = () => ({ x: 0, y: 36.8, z: -88 }),
  getTelescopeMesh = () => null,
  getNightMix = () => 0,
  getIsStorm = () => false,
  getCurrentHour = () => 12.5,
  setNightMode = () => {},
  getTsunamiDir = () => ({ x: 0.45, y: 0, z: -0.893 }),
  getTsunamiDay = () => 7,
  onOpenStateChange = () => {},
} = {}) {
  const LAT_RAD = (OBS_LAT * Math.PI) / 180;
  const _vTmp = new THREE.Vector3();
  const _vTmp2 = new THREE.Vector3();
  const _vWorld = new THREE.Vector3();
  const _vProj = new THREE.Vector3();
  const _eqMat = new THREE.Matrix4();
  const _camUp = new THREE.Vector3(0, 1, 0);

  // Lazy-loading state (ZERO assets/sky/ downloads until night OR telescope open!)
  let catalogRequested = false;
  let catalogLoading = false;
  let catalog = null;
  let assetsRequested = false;
  let loadedTexCount = 0;
  const texLoader = new THREE.TextureLoader();
  const textures = {};

  // 3D Celestial Objects inside main THREE.Scene
  const celestialRig = new THREE.Group();
  celestialRig.matrixAutoUpdate = false;
  celestialRig.frustumCulled = false;
  scene.add(celestialRig);

  const worldHorizonGroup = new THREE.Group();
  worldHorizonGroup.frustumCulled = false;
  scene.add(worldHorizonGroup);

  // 1) 4096x2048 Starless Milky Way Diffuse Dome (equatorial frame inside celestialRig)
  const mwUniforms = {
    uMap: { value: null },
    uHasMap: { value: 0.0 },
    uVis: { value: 0.0 },
    uZoomFade: { value: 1.0 },
  };
  const milkyWayMesh = new THREE.Mesh(
    new THREE.SphereGeometry(2320, 64, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      uniforms: mwUniforms,
      vertexShader: `
        varying vec3 vEqDir;
        varying vec3 vWorldDir;
        void main() {
          vEqDir = normalize(position);
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(wp.xyz - cameraPosition);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform float uHasMap;
        uniform float uVis;
        uniform float uZoomFade;
        varying vec3 vEqDir;
        varying vec3 vWorldDir;
        const float PI = 3.14159265359;
        const float TWO_PI = 6.28318530718;
        void main() {
          if (uHasMap < 0.5 || uVis <= 0.002) discard;
          float hor = smoothstep(-0.02, 0.09, vWorldDir.y);
          if (hor <= 0.001) discard;
          float ra = mod(atan(vEqDir.y, vEqDir.x) + TWO_PI, TWO_PI);
          float dec = asin(clamp(vEqDir.z, -1.0, 1.0));
          // Verified NASA SVS #4851 UV convention (A_center_left, flipY = false)
          float u = fract(0.5 - ra / TWO_PI);
          float v = clamp((PI * 0.5 - dec) / PI, 0.002, 0.998);
          vec3 col = texture2D(uMap, vec2(u, v)).rgb;
          // Velvety dark-sky balance + rich Milky Way contrast + automatic optical zoom dimming
          col = pow(max(col, vec3(0.0)), vec3(0.80)) * 1.48;
          float alpha = uVis * hor * uZoomFade * 0.96;
          gl_FragColor = vec4(col * alpha, alpha);
        }
      `,
    })
  );
  milkyWayMesh.renderOrder = -95;
  milkyWayMesh.frustumCulled = false;
  celestialRig.add(milkyWayMesh);

  // 2) Vector Real Star Field (THREE.Points, ~4,300 real stars mag <= 6.0 from sky_catalog.json)
  const starUniforms = {
    uVis: { value: 0.0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    uZoom: { value: 1.0 },
    uTime: { value: 0.0 },
  };
  let realStarPoints = null;

  function buildRealStarPoints(starsArr) {
    if (realStarPoints || !starsArr?.length) return;
    const n = starsArr.length;
    const pos = new Float32Array(n * 3);
    const cols = new Float32Array(n * 3);
    const mags = new Float32Array(n);
    const phases = new Float32Array(n);
    const tmp = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const s = starsArr[i];
      eqToVec(s[0], s[1], 2260, tmp);
      pos[i * 3] = tmp.x; pos[i * 3 + 1] = tmp.y; pos[i * 3 + 2] = tmp.z;
      const rgb = bvToRgb(s[3]);
      cols[i * 3] = rgb[0]; cols[i * 3 + 1] = rgb[1]; cols[i * 3 + 2] = rgb[2];
      mags[i] = s[2];
      phases[i] = (i * 1.6180339) % (Math.PI * 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(cols, 3));
    geo.setAttribute('aMag', new THREE.BufferAttribute(mags, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      uniforms: starUniforms,
      vertexShader: `
        attribute vec3 aColor;
        attribute float aMag;
        attribute float aPhase;
        uniform float uPixelRatio;
        uniform float uZoom;
        uniform float uTime;
        uniform float uVis;
        varying vec3 vCol;
        varying float vAlpha;
        varying float vBright;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vec3 wDir = normalize(wp.xyz - cameraPosition);
          float hor = smoothstep(-0.015, 0.045, wDir.y);
          // Telescope aperture reveal: faint mag 4.5..6.0 stars emerge cleanly as zoom rises
          float magLim = mix(4.95, 6.25, smoothstep(1.0, 6.0, uZoom));
          float magFade = 1.0 - smoothstep(magLim - 1.15, magLim + 0.35, aMag);
          float tw = 0.88 + 0.12 * sin(uTime * 2.1 + aPhase);
          float bright = clamp((3.2 - aMag) * 0.22 + 0.32, 0.18, 1.35);
          vCol = aColor;
          vBright = step(aMag, 1.15) * clamp(1.3 - aMag * 0.65, 0.0, 1.0);
          vAlpha = uVis * hor * magFade * tw * clamp(0.58 + (5.4 - aMag) * 0.17, 0.24, 1.0);
          float sz = clamp((6.0 - aMag) * 1.28 + vBright * 5.8, 1.6, 17.5) * uPixelRatio * pow(uZoom, 0.10);
          gl_PointSize = sz * step(0.005, vAlpha);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        varying vec3 vCol;
        varying float vAlpha;
        varying float vBright;
        void main() {
          if (vAlpha <= 0.005) discard;
          vec2 p = gl_PointCoord - 0.5;
          float d = length(p);
          if (d > 0.5) discard;
          float core = exp(-d * d * (vBright > 0.1 ? 34.0 : 22.0));
          float halo = exp(-d * d * 7.5) * 0.42;
          // Delicate optical 4-point diffraction spikes ONLY on brightest stars (mag <= 1.15)
          float sp = (exp(-abs(p.x) * 32.0) * exp(-abs(p.y) * 5.5) + exp(-abs(p.y) * 32.0) * exp(-abs(p.x) * 5.5)) * 0.42 * vBright;
          float intensity = core * 1.18 + halo + sp;
          vec3 c = mix(vCol, vec3(1.0), core * 0.58) * intensity * vAlpha;
          gl_FragColor = vec4(c, clamp(intensity * vAlpha, 0.0, 1.0));
        }
      `,
    });
    realStarPoints = new THREE.Points(geo, mat);
    realStarPoints.renderOrder = -90;
    realStarPoints.frustumCulled = false;
    celestialRig.add(realStarPoints);
  }

  // 3) Spherical Horizon-Locked Northern Aurora Dome (STRICTLY az -52..+52°, alt 3..32°)
  const auroraUniforms = {
    uMap: { value: null },
    uHasMap: { value: 0.0 },
    uVis: { value: 0.0 },
    uTime: { value: 0.0 },
  };
  const auroraMesh = new THREE.Mesh(
    new THREE.SphereGeometry(2200, 64, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      uniforms: auroraUniforms,
      vertexShader: `
        varying vec3 vLocalDir;
        void main() {
          vLocalDir = normalize(position);
          vec4 wp = modelMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform float uHasMap;
        uniform float uVis;
        uniform float uTime;
        varying vec3 vLocalDir;
        void main() {
          if (uVis <= 0.004) discard;
          // Horizon angles matching Island compass: North (-Z) => az = 0°
          float azDeg = degrees(atan(vLocalDir.x, -vLocalDir.z));
          float altDeg = degrees(asin(clamp(vLocalDir.y, -1.0, 1.0)));
          // Strict 4-edge spherical smoothstep mask (ZERO rectangular edges, ZERO East/West leak!)
          float azMask = smoothstep(-52.0, -24.0, azDeg) * (1.0 - smoothstep(24.0, 52.0, azDeg));
          float altMask = smoothstep(3.0, 9.5, altDeg) * (1.0 - smoothstep(20.0, 32.0, altDeg));
          float mask = azMask * altMask;
          if (mask <= 0.002) discard;

          float uBase = (azDeg + 52.0) / 104.0;
          float vBase = clamp((32.0 - altDeg) / 29.0, 0.0, 1.0);
          float wave = sin(uBase * 9.0 + uTime * 0.24) * 0.022 + sin(uBase * 18.0 - uTime * 0.35) * 0.009;
          vec3 col = vec3(0.0);
          if (uHasMap > 0.5) {
            vec2 uv1 = vec2(clamp(uBase + wave, 0.01, 0.99), clamp(vBase + cos(uBase * 6.0 + uTime * 0.18) * 0.03, 0.01, 0.99));
            vec2 uv2 = vec2(clamp(1.0 - uBase - wave * 0.7, 0.01, 0.99), clamp(vBase * 1.05, 0.01, 0.99));
            vec3 p1 = texture2D(uMap, uv1).rgb;
            vec3 p2 = texture2D(uMap, uv2).rgb;
            col = (p1 * 0.88 + p2 * 0.26);
          }
          // Subtle silky animated emerald->violet atmospheric curtain sheen layered with real USAF photo
          float ray = pow(0.5 + 0.5 * sin(uBase * 34.0 + uTime * 0.55 + vBase * 2.6), 2.4);
          vec3 sheen = mix(vec3(0.06, 0.92, 0.58), vec3(0.32, 0.24, 0.92), smoothstep(0.18, 0.88, 1.0 - vBase));
          col += sheen * ray * (0.20 + 0.08 * sin(uTime * 0.42)) * mask;
          float breath = 0.86 + 0.14 * sin(uTime * 0.32);
          float alpha = mask * uVis * breath;
          gl_FragColor = vec4(col * alpha * 0.92, alpha);
        }
      `,
    })
  );
  auroraMesh.renderOrder = -85;
  auroraMesh.frustumCulled = false;
  worldHorizonGroup.add(auroraMesh);

  // 4) Real NASA LRO 3D Moon Billboard with True Phase Terminator Shader
  const moonUniforms = {
    uMap: { value: null },
    uHasMap: { value: 0.0 },
    uVis: { value: 0.0 },
    uPhaseDeg: { value: 180.0 },
  };
  const moonPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      uniforms: moonUniforms,
      vertexShader: `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform float uHasMap;
        uniform float uVis;
        uniform float uPhaseDeg;
        varying vec2 vUv;
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          if (r > 1.35 || uVis <= 0.01) discard;
          float halo = exp(-r * r * 2.6) * 0.24 * step(0.45, r);
          if (r > 0.97) {
            float soft = (1.0 - smoothstep(0.97, 1.35, r)) * halo;
            gl_FragColor = vec4(vec3(0.95, 0.91, 0.80) * soft * uVis, soft * uVis);
            return;
          }
          vec3 albedo = uHasMap > 0.5 ? texture2D(uMap, vUv).rgb : vec3(0.84, 0.83, 0.80);
          float z = sqrt(max(0.0, 1.0 - r * r));
          vec3 N = normalize(vec3(p.x, p.y, z));
          // Approximate real illumination angle from Astronomy.MoonPhase (0=new, 90=1st Q, 180=full, 270=3rd Q)
          float th = radians(uPhaseDeg);
          vec3 L = normalize(vec3(sin(th), 0.08, -cos(th)));
          float lit = smoothstep(-0.08, 0.20, dot(N, L));
          vec3 col = albedo * mix(0.06, 1.12, lit);
          float edge = 1.0 - smoothstep(0.91, 0.97, r);
          gl_FragColor = vec4(col, edge * uVis);
        }
      `,
    })
  );
  moonPlane.renderOrder = -78;
  moonPlane.frustumCulled = false;
  moonPlane.visible = false;
  worldHorizonGroup.add(moonPlane);

  // Soft additive glow sprite texture for Galilean moons
  const gCanvas = document.createElement('canvas');
  gCanvas.width = 64; gCanvas.height = 64;
  const gCtx = gCanvas.getContext('2d');
  const gRad = gCtx.createRadialGradient(32, 32, 1, 32, 32, 30);
  gRad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  gRad.addColorStop(0.28, 'rgba(210,238,255,0.75)');
  gRad.addColorStop(1.0, 'rgba(0,0,0,0.0)');
  gCtx.fillStyle = gRad; gCtx.fillRect(0, 0, 64, 64);
  const glintTex = new THREE.CanvasTexture(gCanvas);

  // 5) Real Photographic Billboards for all 7 Planets + 12 Messier DSOs
  const planetMeshes = {};
  PLANETS.forEach((p) => {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    m.renderOrder = -80;
    m.frustumCulled = false;
    m.visible = false;
    worldHorizonGroup.add(m);
    planetMeshes[p.key] = m;
  });

  const jupMoonSprites = [0, 1, 2, 3].map(() => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glintTex,
      color: '#E0F2FE',
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    }));
    sp.renderOrder = -79;
    sp.visible = false;
    worldHorizonGroup.add(sp);
    return sp;
  });

  const dsoMeshes = {};
  Object.keys(DSO_SCALES).forEach((id) => {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    m.renderOrder = -82;
    m.frustumCulled = false;
    m.visible = false;
    worldHorizonGroup.add(m);
    dsoMeshes[id] = m;
  });

  function loadCatalogAndAssets() {
    if (!catalogRequested) {
      catalogRequested = true;
      catalogLoading = true;
      fetch('./assets/sky_catalog.json?v=60')
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data) {
            catalog = data;
            buildRealStarPoints(data.stars);
            cachedSky = null;
            if (guideOpen) renderSpaceGuide();
          }
        })
        .catch(() => {})
        .finally(() => { catalogLoading = false; });
    }
    if (!assetsRequested) {
      assetsRequested = true;
      Object.entries(SKY_ASSET_URLS).forEach(([key, url]) => {
        texLoader.load(url, (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          if (key === 'milkyway') {
            tex.flipY = false;
            tex.wrapS = THREE.RepeatWrapping;
            tex.wrapT = THREE.ClampToEdgeWrapping;
            mwUniforms.uMap.value = tex;
            mwUniforms.uHasMap.value = 1.0;
          } else if (key === 'aurora') {
            tex.flipY = true;
            tex.wrapS = THREE.ClampToEdgeWrapping;
            tex.wrapT = THREE.ClampToEdgeWrapping;
            auroraUniforms.uMap.value = tex;
            auroraUniforms.uHasMap.value = 1.0;
          } else if (key === 'moon') {
            tex.flipY = true;
            moonUniforms.uMap.value = tex;
            moonUniforms.uHasMap.value = 1.0;
          } else if (key.startsWith('m')) {
            const id = key.toUpperCase();
            if (dsoMeshes[id]) { dsoMeshes[id].material.map = tex; dsoMeshes[id].material.needsUpdate = true; }
          } else {
            const pKey = key.charAt(0).toUpperCase() + key.slice(1);
            if (planetMeshes[pKey]) { planetMeshes[pKey].material.map = tex; planetMeshes[pKey].material.needsUpdate = true; }
          }
          textures[key] = tex;
          loadedTexCount++;
        });
      });
    }
  }

  // Telescope State
  let isOpen = false;
  let guideOpen = false;
  let savedCam = null;
  let viewAz = 180;
  let viewAlt = -10;
  let targetAz = 180;
  let targetAlt = -10;
  let zoom = 1.0;
  let targetZoom = 1.0;
  let showGuide = true;
  let auroraEnabled = false;
  let timeOffsetHours = 0;
  let lastEphemerisMs = 0;
  let cachedSky = null;
  let hitTargets = [];
  let selectedInfo = null;
  let dragMoved = false;
  let dragging = false;
  let lastPt = { x: 0, y: 0 };
  let pinchStartDist = 0;
  let pinchStartZoom = 1;
  let domBound = false;
  let overlayCanvas = null;
  let overlayCtx = null;
  let modalEl = null;

  function getSimDate() {
    return new Date(Date.now() + timeOffsetHours * 3600 * 1000);
  }

  function refreshEphemeris(force = false) {
    const A = window.Astronomy;
    if (!A) return null;
    const nowMs = Date.now();
    if (!force && cachedSky && nowMs - lastEphemerisMs < 900) return cachedSky;
    lastEphemerisMs = nowMs;

    const date = getSimDate();
    const obs = new A.Observer(OBS_LAT, OBS_LON, OBS_ELEV);
    const lstDeg = ((A.SiderealTime(date) * 15.0 + OBS_LON) % 360 + 360) % 360;
    const lstRad = (lstDeg * Math.PI) / 180;

    const eqMoon = A.Equator('Moon', date, obs, true, true);
    const hzMoon = A.Horizon(date, obs, eqMoon.ra, eqMoon.dec, 'normal');
    const moonIll = A.Illumination('Moon', date);
    const moonPhaseDeg = A.MoonPhase(date);

    const planets = PLANETS.map((p) => {
      const eq = A.Equator(p.key, date, obs, true, true);
      const hz = A.Horizon(date, obs, eq.ra, eq.dec, 'normal');
      let moons = [];
      if (p.key === 'Jupiter' && typeof A.JupiterMoons === 'function') {
        try {
          const jm = A.JupiterMoons(date);
          moons = [jm.io, jm.europa, jm.ganymede, jm.callisto].map((mm) => ({ x: mm.x, y: mm.y }));
        } catch {}
      }
      return { ...p, az: hz.azimuth, alt: hz.altitude, moons };
    });

    const named = (catalog?.named || []).map((n) => {
      const hz = A.Horizon(date, obs, n[2] / 15.0, n[3], 'normal');
      return { ar: n[0], en: n[1], ra: n[2], dec: n[3], az: hz.azimuth, alt: hz.altitude, mag: n[4], dist: n[6], tip: n[7] };
    });

    const constellations = (catalog?.constellations || []).map((c) => {
      const hc = A.Horizon(date, obs, c.c[0] / 15.0, c.c[1], 'normal');
      const lines = c.l.map((seg) => seg.map((pt) => {
        const h = A.Horizon(date, obs, pt[0] / 15.0, pt[1], 'normal');
        return { az: h.azimuth, alt: h.altitude };
      }));
      return { ...c, az: hc.azimuth, alt: hc.altitude, lines };
    });

    const dso = (catalog?.dso || []).map((d) => {
      const hz = A.Horizon(date, obs, d.ra / 15.0, d.dec, 'normal');
      return { ...d, az: hz.azimuth, alt: hz.altitude };
    });

    cachedSky = {
      date, lstRad,
      moon: {
        key: 'Moon', photo: 'moon', ar: 'القمر', en: 'Moon',
        type: 'قمر الأرض الطبيعي', dist: '384,400 كم',
        tip: 'قمر الأرض الطبيعي بطوره الفعلي الليلة؛ قرّب العدسة لتأمّل فوهاته وبحاره الداكنة بوضوح.',
        az: hzMoon.azimuth, alt: hzMoon.altitude, frac: moonIll.phase_fraction, phaseDeg: moonPhaseDeg,
      },
      planets, named, constellations, dso,
    };

    const dtEl = document.getElementById('obs-datetime');
    if (dtEl) {
      dtEl.textContent = (Math.abs(timeOffsetHours) < 0.08 ? '🔴 لايف • ' : '⏱️ محاكاة • ') + formatArabicDateTime(date);
    }
    return cachedSky;
  }

  function findNextRiseOffset(kind, id) {
    const A = window.Astronomy;
    if (!A) return null;
    const obs = new A.Observer(OBS_LAT, OBS_LON, OBS_ELEV);
    const baseMs = Date.now() + timeOffsetHours * 3600 * 1000;
    const evalAlt = (dt) => {
      const eqSun = A.Equator('Sun', dt, obs, true, true);
      const sunAlt = A.Horizon(dt, obs, eqSun.ra, eqSun.dec, 'normal').altitude;
      let alt = -90;
      if (kind === 'Moon') {
        const eq = A.Equator('Moon', dt, obs, true, true);
        alt = A.Horizon(dt, obs, eq.ra, eq.dec, 'normal').altitude;
      } else if (kind === 'planet') {
        const eq = A.Equator(id, dt, obs, true, true);
        alt = A.Horizon(dt, obs, eq.ra, eq.dec, 'normal').altitude;
      } else if (kind === 'dso') {
        const d = catalog?.dso?.find((x) => x.id === id);
        if (!d) return { alt: -90, sunAlt };
        alt = A.Horizon(dt, obs, d.ra / 15.0, d.dec, 'normal').altitude;
      } else if (kind === 'const') {
        const c = catalog?.constellations?.find((x) => x.id === id);
        if (!c) return { alt: -90, sunAlt };
        alt = A.Horizon(dt, obs, c.c[0] / 15.0, c.c[1], 'normal').altitude;
      }
      return { alt, sunAlt };
    };

    // Pass 1: next 24 hours (prefer nighttime sunAlt < -5°)
    let bestDay = null;
    for (let h = 1; h <= 24; h++) {
      const dt = new Date(baseMs + h * 3600 * 1000);
      const res = evalAlt(dt);
      if (res.alt >= 14 && res.sunAlt < -5) return { offsetH: timeOffsetHours + h, date: dt };
      if (!bestDay && res.alt >= 14) bestDay = { offsetH: timeOffsetHours + h, date: dt };
    }
    // Pass 2: scan ahead up to 180 nights (in 3-day steps at local midnight)
    for (let d = 1; d <= 180; d += 3) {
      const dt = new Date(baseMs + d * 24 * 3600 * 1000);
      for (let h = 0; h < 24; h += 2) {
        const dt2 = new Date(dt.getTime() + h * 3600 * 1000);
        const res = evalAlt(dt2);
        if (res.alt >= 14 && res.sunAlt < -6) {
          return { offsetH: (dt2.getTime() - Date.now()) / 3600000, date: dt2 };
        }
      }
    }
    return bestDay;
  }

  function getOverlayGeom() {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const isMobile = W <= 768;
    if (isMobile) {
      const topSafe = 86;
      const botSafe = 86;
      const availH = Math.max(220, H - topSafe - botSafe);
      const targetDia = Math.min(W * 0.94, H * 0.66, availH * 0.96);
      const R = Math.max(130, Math.min(targetDia * 0.5, 340));
      const cx = W * 0.5;
      const cy = topSafe + availH * 0.5;
      return { W, H, cx, cy, R };
    }
    const topSafe = 68;
    const botSafe = 104;
    const availH = Math.max(220, H - topSafe - botSafe);
    const R = Math.max(120, Math.min(W * 0.44, availH * 0.48, 320));
    const cx = W * 0.5;
    const cy = topSafe + availH * 0.5;
    return { W, H, cx, cy, R };
  }

  function resizeOverlay() {
    if (!overlayCanvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = window.innerWidth;
    const H = window.innerHeight;
    overlayCanvas.width = Math.round(W * dpr);
    overlayCanvas.height = Math.round(H * dpr);
    overlayCanvas.style.width = `${W}px`;
    overlayCanvas.style.height = `${H}px`;
    if (overlayCtx) overlayCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function showInfoCard(item) {
    selectedInfo = item;
    const card = document.getElementById('obs-info-card');
    if (!card) return;
    if (!item) { card.classList.remove('open'); return; }
    document.getElementById('obs-info-ar').textContent = item.ar || '';
    document.getElementById('obs-info-en').textContent = item.en || '';
    document.getElementById('obs-info-type').textContent = item.type || 'جرم سماوي';
    document.getElementById('obs-info-dist').textContent = `البُعد: ${item.dist || '—'}`;
    document.getElementById('obs-info-tip').textContent = item.tip || '';
    const posEl = document.getElementById('obs-info-pos');
    if (posEl) {
      posEl.textContent = (Number.isFinite(item.alt) && Number.isFinite(item.az))
        ? `الارتفاع: ${item.alt.toFixed(0)}° • السمت: ${wrapAz(item.az).toFixed(0)}°`
        : '';
    }
    card.classList.add('open');
  }

  function syncGuideButtonLabel() {
    const btn = document.getElementById('obs-guide-btn');
    if (!btn) return;
    btn.classList.toggle('active', showGuide);
    btn.textContent = showGuide ? '🗺️ إخفاء الدليل' : '🗺️ إظهار الدليل';
  }

  function syncControlsUI(nightMix) {
    const zSlider = document.getElementById('obs-zoom-slider');
    const zVal = document.getElementById('obs-zoom-val');
    if (zSlider && document.activeElement !== zSlider) zSlider.value = String(targetZoom.toFixed(1));
    if (zVal) zVal.textContent = `${zoom.toFixed(1)}×`;

    const hSlider = document.getElementById('obs-hour-slider');
    if (hSlider && document.activeElement !== hSlider) {
      hSlider.value = String(Math.max(-12, Math.min(12, Math.round(timeOffsetHours * 4) / 4)));
    }
    const nightBtn = document.getElementById('obs-night-btn');
    if (nightBtn) nightBtn.style.display = nightMix < 0.45 ? 'inline-flex' : 'none';
  }

  function toggleSpaceGuide(force = null) {
    guideOpen = force === null ? !guideOpen : Boolean(force);
    if (guideOpen) showInfoCard(null);
    const panel = document.getElementById('obs-space-guide');
    if (panel) panel.classList.toggle('open', guideOpen);
    document.getElementById('obs-space-guide-btn')?.classList.toggle('active', guideOpen);
    if (guideOpen) renderSpaceGuide();
  }

  function aimAtWorldTarget(kind, id = null, forceRiseJump = false) {
    const sky = refreshEphemeris(true);
    toggleSpaceGuide(false);

    if (kind === 'aurora') {
      auroraEnabled = true;
      loadCatalogAndAssets();
      if (getNightMix() < 0.45) setNightMode();
      targetAz = 0; targetAlt = 15; targetZoom = 1.1;
      showInfoCard({
        ar: 'الشفق القطبي', en: 'Aurora Borealis', type: 'ظاهرة جوية مضيئة',
        dist: 'الأفق الشمالي (100–300 كم)',
        tip: 'ستائر ضوئية ساحرة تتراقص في الأفق الشمالي فوق بحر جزيرة نظامي في الليالي الصافية.',
        az: 0, alt: 15,
      });
      return true;
    }
    if (kind === 'tsunami') {
      const td = getTsunamiDir();
      const { az } = worldDirToAzAlt(td.x, 0, td.z);
      targetAz = az; targetAlt = -2.5; targetZoom = 2.0;
      showInfoCard({
        ar: 'الموجة الكبيرة', en: 'Horizon Tsunami', type: 'أفق جزيرة نظامي',
        dist: `متبقي ${Math.max(1, Number(getTsunamiDay()) || 7)} ليالي`,
        tip: 'الموجة الكبيرة تلوح في الأفق الشمالي الشرقي؛ قرّب العدسة لمتابعة قمتها وارتفاعها.',
        az, alt: -2.5,
      });
      return true;
    }
    if (kind === 'island') {
      const sp = getSummitPos();
      const dir = new THREE.Vector3(0 - sp.x, 3.0 - (sp.y + 1.85), 0 - sp.z).normalize();
      const { az, alt } = worldDirToAzAlt(dir.x, dir.y, dir.z);
      targetAz = az; targetAlt = Math.max(-38, Math.min(88, alt)); targetZoom = 1.6;
      showInfoCard({
        ar: 'المسجد الكبير والجزيرة', en: 'Nizamy Grand Mosque', type: 'معلم الجزيرة الرئيسي',
        dist: `~${Math.round(Math.hypot(sp.x, sp.z))} م من القمة`,
        tip: 'إطلالة مباشرة من قمة الجبل على المسجد الكبير وبيوت الجزيرة والمرسى؛ قرّب العدسة لاستكشاف التفاصيل.',
        az, alt,
      });
      return true;
    }
    if (kind === 'milkyway') {
      loadCatalogAndAssets();
      if (getNightMix() < 0.45) setNightMode();
      // Aim toward Sagittarius / Galactic Core or highest bright band
      const sgr = sky?.constellations?.find((c) => c.id === 'Sgr');
      if (sgr && sgr.alt < 6) {
        const jump = findNextRiseOffset('const', 'Sgr');
        if (jump) { timeOffsetHours = jump.offsetH; }
      }
      const sky2 = refreshEphemeris(true);
      const sgr2 = sky2?.constellations?.find((c) => c.id === 'Sgr');
      targetAz = sgr2 ? wrapAz(sgr2.az) : 185;
      targetAlt = sgr2 ? Math.max(12, Math.min(72, sgr2.alt)) : 32;
      targetZoom = 1.2;
      showInfoCard({
        ar: 'درب التبانة', en: 'Milky Way Galaxy', type: 'مجرتنا الحلزونية',
        dist: 'قلب المجرة: 26,000 سنة ضوئية',
        tip: 'مجرتنا الأم التي تضم مئات المليارات من النجوم؛ يظهر شريطها المضيء بوضوح في الليالي الصافية بعيداً عن أضواء المدن.',
        az: targetAz, alt: targetAlt,
      });
      return true;
    }

    if (!sky) return false;
    loadCatalogAndAssets();
    if (getNightMix() < 0.45) setNightMode();

    let obj = null;
    if (kind === 'Moon') obj = sky.moon;
    else if (kind === 'planet') obj = sky.planets.find((p) => p.key === id);
    else if (kind === 'dso') obj = sky.dso.find((d) => d.id === id);
    else if (kind === 'const') obj = sky.constellations.find((c) => c.id === id);
    if (!obj) return false;

    if (forceRiseJump || obj.alt < 3) {
      const jump = findNextRiseOffset(kind, id);
      if (jump) {
        timeOffsetHours = jump.offsetH;
        const sky2 = refreshEphemeris(true);
        if (kind === 'Moon') obj = sky2.moon;
        else if (kind === 'planet') obj = sky2.planets.find((p) => p.key === id);
        else if (kind === 'dso') obj = sky2.dso.find((d) => d.id === id);
        else if (kind === 'const') obj = sky2.constellations.find((c) => c.id === id);
      }
    }
    targetAz = wrapAz(obj.az);
    targetAlt = Math.max(3, Math.min(84, obj.alt));
    if (kind === 'Moon') targetZoom = 6.0;
    else if (kind === 'planet') targetZoom = (id === 'Saturn' || id === 'Jupiter') ? 7.5 : 5.5;
    else if (kind === 'dso') targetZoom = (id === 'M31' || id === 'M42' || id === 'M45') ? 4.2 : 5.0;
    else targetZoom = 1.45;

    syncControlsUI(1.0);
    showInfoCard(obj);
    return true;
  }

  function renderSpaceGuide() {
    const body = document.getElementById('obs-guide-body');
    if (!body) return;
    const sky = refreshEphemeris(false);
    const makeRow = ({ kind, id, ar, en, alt, thumb, icon, extra }) => {
      const isBelow = Number.isFinite(alt) && alt < 3;
      const altTxt = Number.isFinite(alt) ? (isBelow ? 'تحت الأفق الآن' : `↑ ${alt.toFixed(0)}°`) : '';
      return `
        <div class="sg-item ${isBelow ? 'below' : ''}">
          <button class="sg-main" type="button" data-sg-kind="${kind}" data-sg-id="${id || ''}">
            <span class="sg-thumb">${thumb ? `<img src="${thumb}" alt="${ar}" loading="lazy" decoding="async" />` : icon || '✨'}</span>
            <span class="sg-txt">
              <b>${ar}</b>
              <small>${en || ''}${extra ? ` • ${extra}` : ''}</small>
            </span>
            <span class="sg-badge ${isBelow ? 'warn' : 'ok'}">${altTxt}</span>
          </button>
          ${isBelow ? `<button class="sg-jump" type="button" data-sg-jump="1" data-sg-kind="${kind}" data-sg-id="${id || ''}">⏰ اذهب لوقت ظهوره</button>` : ''}
        </div>
      `;
    };

    const solarRows = [];
    if (sky?.moon) {
      solarRows.push(makeRow({ kind: 'Moon', id: 'Moon', ar: 'القمر', en: `إضاءة ${Math.round(sky.moon.frac * 100)}%`, alt: sky.moon.alt, thumb: SKY_ASSET_URLS.moon }));
    }
    (sky?.planets || PLANETS).forEach((p) => {
      solarRows.push(makeRow({ kind: 'planet', id: p.key, ar: p.ar, en: p.en, alt: p.alt, thumb: SKY_ASSET_URLS[p.photo] }));
    });

    const dsoRows = [
      makeRow({ kind: 'milkyway', id: 'MW', ar: 'درب التبانة', en: 'Milky Way', alt: 35, icon: '🌌' }),
      ...(sky?.dso || catalog?.dso || []).map((d) => {
        const key = d.id.toLowerCase();
        return makeRow({ kind: 'dso', id: d.id, ar: `${d.ar} (${d.id})`, en: d.type, alt: d.alt, thumb: SKY_ASSET_URLS[key] || null, icon: '✨' });
      }),
    ];

    const zodiacList = (sky?.constellations || []).filter((c) => c.cat === 'zodiac');
    const northList = (sky?.constellations || []).filter((c) => c.cat !== 'zodiac');

    const phenomenaRows = [
      makeRow({ kind: 'aurora', id: 'aurora', ar: 'الشفق القطبي (Aurora)', en: auroraEnabled ? 'مفعّل — الأفق الشمالي' : 'يشغّل الشفق ويوجّه للشمال', alt: 15, icon: '🌌' }),
      makeRow({ kind: 'tsunami', id: 'tsunami', ar: 'أفق الموجة الكبيرة', en: `متبقي ${Math.max(1, Number(getTsunamiDay()) || 7)} ليالي`, alt: null, icon: '🌊' }),
      makeRow({ kind: 'island', id: 'island', ar: 'الجزيرة والمسجد الكبير', en: 'إطلالة مباشرة من قمة الجبل', alt: null, icon: '🕌' }),
    ];

    body.innerHTML = `
      <div class="sg-section">
        <div class="sg-sec-title">🪐 المجموعة الشمسية</div>
        ${solarRows.join('')}
      </div>
      <div class="sg-section">
        <div class="sg-sec-title">✨ المجرات والسدم والعناقيد</div>
        ${dsoRows.join('')}
      </div>
      <div class="sg-section">
        <div class="sg-sec-title">⭐ الأبراج الفلكية الـ 12</div>
        ${zodiacList.map((c) => makeRow({ kind: 'const', id: c.id, ar: c.ar, en: c.en, alt: c.alt, icon: '♈' })).join('')}
        <div class="sg-sub-title">أشهر المجموعات الشمالية</div>
        ${northList.map((c) => makeRow({ kind: 'const', id: c.id, ar: c.ar, en: c.en, alt: c.alt, icon: '✨' })).join('')}
      </div>
      <div class="sg-section">
        <div class="sg-sec-title">🌊 الظواهر ومعالم الجزيرة</div>
        ${phenomenaRows.join('')}
      </div>
    `;

    body.querySelectorAll('[data-sg-kind]').forEach((btn) => {
      btn.addEventListener('click', () => {
        aimAtWorldTarget(btn.dataset.sgKind, btn.dataset.sgId || null, btn.dataset.sgJump === '1');
      });
    });
  }

  function renderOverlay(sky, nightMix) {
    if (!overlayCtx || !overlayCanvas) return;
    const { W, H, cx, cy, R } = getOverlayGeom();
    overlayCtx.clearRect(0, 0, W, H);
    hitTargets = [];

    // 1) Eyepiece dark vignette cutout (transparent circle in center reveals REAL 3D scene!)
    overlayCtx.save();
    overlayCtx.fillStyle = 'rgba(2, 8, 12, 0.94)';
    overlayCtx.beginPath();
    overlayCtx.rect(0, 0, W, H);
    overlayCtx.arc(cx, cy, R, 0, Math.PI * 2, true);
    overlayCtx.fill('evenodd');

    // Subtle soft inner optical falloff
    const vig = overlayCtx.createRadialGradient(cx, cy, R * 0.78, cx, cy, R);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(1,6,10,0.62)');
    overlayCtx.fillStyle = vig;
    overlayCtx.beginPath(); overlayCtx.arc(cx, cy, R, 0, Math.PI * 2); overlayCtx.fill();

    // 2) Clip sky guide lines & Arabic labels strictly inside the circular eyepiece
    overlayCtx.beginPath();
    overlayCtx.arc(cx, cy, R - 2, 0, Math.PI * 2);
    overlayCtx.clip();

    const projectWorldDir = (wDir) => {
      _vProj.copy(wDir).multiplyScalar(2000).add(camera.position).project(camera);
      if (_vProj.z < -1 || _vProj.z > 1) return null;
      return { x: (_vProj.x * 0.5 + 0.5) * W, y: (-_vProj.y * 0.5 + 0.5) * H };
    };

    const projectAzAlt = (az, alt) => {
      azAltToWorldDir(az, alt, _vTmp2);
      return projectWorldDir(_vTmp2);
    };

    if (sky && nightMix > 0.16) {
      const guideAlpha = Math.min(1, (nightMix - 0.16) / 0.45);
      // Constellation lines & labels
      if (showGuide) {
        overlayCtx.save();
        overlayCtx.globalAlpha = guideAlpha;
        overlayCtx.strokeStyle = 'rgba(94, 234, 212, 0.36)';
        overlayCtx.lineWidth = 1.25;
        for (const c of sky.constellations) {
          let visSeg = false;
          for (const seg of c.lines) {
            overlayCtx.beginPath();
            let pen = false;
            for (const pt of seg) {
              if (pt.alt < -2) { pen = false; continue; }
              const p = projectAzAlt(pt.az, pt.alt);
              if (!p) { pen = false; continue; }
              if (!pen) { overlayCtx.moveTo(p.x, p.y); pen = true; } else overlayCtx.lineTo(p.x, p.y);
              visSeg = true;
            }
            overlayCtx.stroke();
          }
          if (visSeg && c.alt > 2) {
            const pc = projectAzAlt(c.az, c.alt);
            if (pc && Math.hypot(pc.x - cx, pc.y - cy) < R - 18) {
              overlayCtx.font = '800 12.5px Cairo, sans-serif';
              overlayCtx.textAlign = 'center';
              strokeAndFillText(overlayCtx, c.ar, pc.x, pc.y, 'rgba(255, 232, 163, 0.96)');
              hitTargets.push({ x: pc.x, y: pc.y, r: 28, item: { ar: c.ar, en: c.en, type: c.type, dist: c.dist, tip: c.tip, az: c.az, alt: c.alt } });
            }
          }
        }
        overlayCtx.restore();
      }

      // Named bright stars
      for (const ns of sky.named) {
        if (ns.alt < 1.5 || ns.mag > 1.35) continue;
        const p = projectAzAlt(ns.az, ns.alt);
        if (!p || Math.hypot(p.x - cx, p.y - cy) > R - 10) continue;
        if (showGuide) {
          overlayCtx.font = '700 10.5px Cairo, sans-serif';
          overlayCtx.textAlign = 'center';
          strokeAndFillText(overlayCtx, ns.ar, p.x, p.y + 15, 'rgba(226, 252, 244, 0.92)');
        }
        hitTargets.push({ x: p.x, y: p.y, r: 18, item: { ar: ns.ar, en: ns.en, type: 'نجم ساطع', dist: ns.dist, tip: ns.tip, az: ns.az, alt: ns.alt } });
      }

      // DSO labels & hit targets
      for (const d of sky.dso) {
        if (d.alt < 1) continue;
        const p = projectAzAlt(d.az, d.alt);
        if (!p || Math.hypot(p.x - cx, p.y - cy) > R - 10) continue;
        if (showGuide && (['M31', 'M42', 'M45'].includes(d.id) || zoom >= 2.2)) {
          overlayCtx.font = '700 11px Cairo, sans-serif';
          overlayCtx.textAlign = 'center';
          strokeAndFillText(overlayCtx, d.ar, p.x, p.y + 22, '#BAE6FD');
        }
        hitTargets.push({ x: p.x, y: p.y, r: 26, item: { ...d } });
      }

      // Planets labels & hit targets
      for (const pl of sky.planets) {
        if (pl.alt < 0.5) continue;
        const p = projectAzAlt(pl.az, pl.alt);
        if (!p || Math.hypot(p.x - cx, p.y - cy) > R - 6) continue;
        if (showGuide) {
          overlayCtx.font = '900 12px Cairo, sans-serif';
          overlayCtx.textAlign = 'center';
          strokeAndFillText(overlayCtx, `● ${pl.ar}`, p.x, p.y - (16 + zoom * 2.4), '#FFE8A3');
        }
        hitTargets.push({ x: p.x, y: p.y, r: 28, item: { ...pl } });
      }

      // Moon label & hit target
      if (sky.moon.alt > -0.5) {
        const pm = projectAzAlt(sky.moon.az, sky.moon.alt);
        if (pm && Math.hypot(pm.x - cx, pm.y - cy) < R - 6) {
          if (showGuide) {
            overlayCtx.font = '900 12.5px Cairo, sans-serif';
            overlayCtx.textAlign = 'center';
            strokeAndFillText(overlayCtx, `🌕 القمر (${Math.round(sky.moon.frac * 100)}%)`, pm.x, pm.y - (22 + zoom * 3.0), '#FFF4CC');
          }
          hitTargets.push({ x: pm.x, y: pm.y, r: 32, item: { ...sky.moon } });
        }
      }
    }

    // Center optical reticle
    overlayCtx.strokeStyle = 'rgba(11, 231, 138, 0.34)';
    overlayCtx.lineWidth = 1.2;
    overlayCtx.beginPath();
    overlayCtx.moveTo(cx - 18, cy); overlayCtx.lineTo(cx - 6, cy);
    overlayCtx.moveTo(cx + 6, cy);  overlayCtx.lineTo(cx + 18, cy);
    overlayCtx.moveTo(cx, cy - 18); overlayCtx.lineTo(cx, cy - 6);
    overlayCtx.moveTo(cx, cy + 6);  overlayCtx.lineTo(cx, cy + 18);
    overlayCtx.stroke();
    overlayCtx.restore();

    // 3) Crisp gold & emerald eyepiece rim
    overlayCtx.strokeStyle = 'rgba(11, 231, 138, 0.28)';
    overlayCtx.lineWidth = 6;
    overlayCtx.beginPath(); overlayCtx.arc(cx, cy, R + 3, 0, Math.PI * 2); overlayCtx.stroke();
    overlayCtx.strokeStyle = 'rgba(250, 190, 35, 0.78)';
    overlayCtx.lineWidth = 2.6;
    overlayCtx.beginPath(); overlayCtx.arc(cx, cy, R, 0, Math.PI * 2); overlayCtx.stroke();

    const readEl = document.getElementById('obs-readout');
    if (readEl) {
      readEl.textContent = `السمت ${wrapAz(viewAz).toFixed(0)}° • الارتفاع ${viewAlt.toFixed(0)}° • ${zoom.toFixed(1)}×`;
      const controlsEl = document.querySelector('.obs-controls');
      const maxTop = controlsEl ? Math.max(60, Math.round(controlsEl.getBoundingClientRect().top - 30)) : Math.round(H - 108);
      readEl.style.top = `${Math.min(maxTop, Math.round(cy + R - 14))}px`;
    }
  }

  function bindDom() {
    if (domBound) return;
    modalEl = document.getElementById('observatory-modal');
    overlayCanvas = document.getElementById('obs-overlay-canvas');
    if (!modalEl || !overlayCanvas) return;
    overlayCtx = overlayCanvas.getContext('2d');
    domBound = true;

    window.addEventListener('resize', () => { if (isOpen) resizeOverlay(); });

    const stage = document.getElementById('obs-touch-layer') || overlayCanvas;
    stage.addEventListener('pointerdown', (e) => {
      if (e.target.closest?.('button, input, #obs-info-card, #obs-space-guide, .obs-controls, .obs-topbar')) return;
      dragging = true; dragMoved = false;
      lastPt = { x: e.clientX, y: e.clientY };
      stage.setPointerCapture?.(e.pointerId);
    });
    stage.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const dx = e.clientX - lastPt.x;
      const dy = e.clientY - lastPt.y;
      if (Math.hypot(dx, dy) > 3) dragMoved = true;
      lastPt = { x: e.clientX, y: e.clientY };
      const sens = 0.22 / Math.pow(zoom, 0.85);
      targetAz = wrapAz(targetAz - dx * sens);
      targetAlt = Math.max(-38, Math.min(88, targetAlt + dy * sens));
      // Auto-close info card when panning > 25° away from selected object
      if (selectedInfo && Number.isFinite(selectedInfo.az) && Number.isFinite(selectedInfo.alt)) {
        if (angularSepDeg(targetAz, targetAlt, selectedInfo.az, selectedInfo.alt) > 25) {
          showInfoCard(null);
        }
      }
    });
    const endDrag = (e) => {
      if (dragging && !dragMoved) {
        let best = null, bestD = 32;
        for (const ht of hitTargets) {
          const d = Math.hypot(ht.x - e.clientX, ht.y - e.clientY);
          if (d < Math.max(bestD, ht.r) && d < bestD + 16) { best = ht; bestD = d; }
        }
        if (best) showInfoCard(best.item);
        else showInfoCard(null);
      }
      dragging = false;
    };
    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', () => { dragging = false; });
    stage.addEventListener('wheel', (e) => {
      if (e.target.closest?.('#obs-space-guide')) return;
      e.preventDefault();
      targetZoom = Math.max(1.0, Math.min(12.0, targetZoom + (e.deltaY < 0 ? 0.6 : -0.6)));
      syncControlsUI(getNightMix());
    }, { passive: false });
    stage.addEventListener('touchstart', (e) => {
      if (e.touches.length === 2) {
        pinchStartDist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        pinchStartZoom = targetZoom;
      }
    }, { passive: true });
    stage.addEventListener('touchmove', (e) => {
      if (e.touches.length === 2 && pinchStartDist > 10) {
        const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        targetZoom = Math.max(1.0, Math.min(12.0, pinchStartZoom * (d / pinchStartDist)));
        syncControlsUI(getNightMix());
      }
    }, { passive: true });

    document.getElementById('obs-close-btn')?.addEventListener('click', close);
    document.getElementById('obs-info-close')?.addEventListener('click', () => showInfoCard(null));
    document.getElementById('obs-guide-btn')?.addEventListener('click', () => {
      showGuide = !showGuide;
      syncGuideButtonLabel();
    });
    document.getElementById('obs-space-guide-btn')?.addEventListener('click', () => toggleSpaceGuide());
    document.getElementById('obs-guide-close')?.addEventListener('click', () => toggleSpaceGuide(false));
    document.getElementById('obs-night-btn')?.addEventListener('click', () => {
      setNightMode();
      loadCatalogAndAssets();
      syncControlsUI(1.0);
    });
    document.getElementById('obs-zoom-slider')?.addEventListener('input', (e) => {
      targetZoom = Math.max(1.0, Math.min(12.0, Number(e.target.value) || 1.0));
      const zVal = document.getElementById('obs-zoom-val');
      if (zVal) zVal.textContent = `${targetZoom.toFixed(1)}×`;
    });
    document.getElementById('obs-hour-slider')?.addEventListener('input', (e) => {
      timeOffsetHours = Number(e.target.value) || 0;
      refreshEphemeris(true);
      if (guideOpen) renderSpaceGuide();
    });
    document.getElementById('obs-now-btn')?.addEventListener('click', () => {
      timeOffsetHours = 0;
      const hs = document.getElementById('obs-hour-slider');
      if (hs) hs.value = '0';
      refreshEphemeris(true);
      if (guideOpen) renderSpaceGuide();
    });
  }

  // Main per-frame update called from island_app.js animate()!
  function update(dt, elapsed, rawNightMix, isStorm) {
    const nightMix = isStorm ? 0.0 : rawNightMix;

    // Lazy-load 4K starless Milky Way, 4,300 stars & 512px NASA planets/DSOs ONLY when night arrives or telescope opens
    if (isOpen || nightMix > 0.18) {
      loadCatalogAndAssets();
    }

    // Center sky dome & horizon celestial layers on camera (infinity sky behavior!)
    celestialRig.position.copy(camera.position);
    worldHorizonGroup.position.copy(camera.position);

    // Update sky ephemeris & exact sidereal rotation even in normal Walk/Drone mode!
    const sky = (isOpen || nightMix > 0.05) ? refreshEphemeris(false) : null;
    if (sky) {
      fillEqToWorldMatrix(sky.lstRad, LAT_RAD, _eqMat);
      celestialRig.matrix.copy(_eqMat);
      celestialRig.matrix.setPosition(camera.position);
      celestialRig.matrixWorldNeedsUpdate = true;
    }

    // Visibility blending (smoothly hidden during daytime & storm!)
    const activeZoom = isOpen ? zoom : 1.0;
    const zoomFade = Math.max(0.14, Math.min(1.0, 1.0 / Math.pow(activeZoom, 0.68)));
    const starsVis = Math.max(0, Math.min(1, (nightMix - 0.15) / 0.55));
    const mwVis = Math.max(0, Math.min(1, (nightMix - 0.25) / 0.60));
    const aurVis = auroraEnabled ? Math.max(0, Math.min(1, (nightMix - 0.20) / 0.50)) * 0.92 : 0.0;

    mwUniforms.uVis.value = mwVis;
    mwUniforms.uZoomFade.value = zoomFade;
    milkyWayMesh.visible = mwVis > 0.005;

    starUniforms.uVis.value = starsVis;
    starUniforms.uZoom.value = activeZoom;
    starUniforms.uTime.value = elapsed;
    starUniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 2);
    if (realStarPoints) realStarPoints.visible = starsVis > 0.005;

    auroraUniforms.uVis.value = aurVis;
    auroraUniforms.uTime.value = elapsed;
    auroraMesh.visible = aurVis > 0.005;

    // Position real 3D Moon, 7 Planets & 12 Messier DSOs at their live (az, alt)
    if (sky && starsVis > 0.01) {
      const mScaleFactor = Math.pow(activeZoom, -0.18);
      if (sky.moon.alt > -3) {
        moonPlane.visible = true;
        azAltToWorldDir(sky.moon.az, sky.moon.alt, _vTmp);
        moonPlane.position.copy(_vTmp).multiplyScalar(2080);
        moonPlane.lookAt(camera.position);
        const mSz = 78 * mScaleFactor;
        moonPlane.scale.set(mSz, mSz, 1);
        moonUniforms.uVis.value = Math.min(1, starsVis * 1.15);
        moonUniforms.uPhaseDeg.value = sky.moon.phaseDeg;
      } else {
        moonPlane.visible = false;
      }

      const dsoFade = Math.max(0.28, Math.min(1.0, 1.0 / Math.pow(activeZoom, 0.25)));
      sky.planets.forEach((p) => {
        const m = planetMeshes[p.key];
        if (!m) return;
        const vis = p.alt > -1 && m.material.map;
        m.visible = Boolean(vis);
        if (!vis) return;
        azAltToWorldDir(p.az, p.alt, _vTmp);
        m.position.copy(_vTmp).multiplyScalar(2100);
        m.lookAt(camera.position);
        const w = p.size * mScaleFactor;
        const h = p.aspect ? w / p.aspect : w;
        m.scale.set(w, h, 1);
        m.material.opacity = starsVis * 0.96;

        // Live Jupiter Galilean Moons when zoomed >= 2x
        if (p.key === 'Jupiter') {
          const showMoons = isOpen && activeZoom >= 2.0 && p.moons?.length === 4;
          jupMoonSprites.forEach((sp, i) => {
            sp.visible = showMoons;
            if (!showMoons) return;
            const mm = p.moons[i];
            const right = _vTmp2.crossVectors(_camUp, _vTmp).normalize();
            sp.position.copy(m.position)
              .addScaledVector(right, mm.x * w * 0.22)
              .addScaledVector(_camUp, mm.y * w * 0.22);
            const ms = Math.max(2.6, 4.2 * mScaleFactor);
            sp.scale.set(ms, ms, 1);
            sp.material.opacity = starsVis * 0.88;
          });
        }
      });

      sky.dso.forEach((d) => {
        const m = dsoMeshes[d.id];
        if (!m) return;
        const vis = d.alt > -1 && m.material.map;
        m.visible = Boolean(vis);
        if (!vis) return;
        azAltToWorldDir(d.az, d.alt, _vTmp);
        m.position.copy(_vTmp).multiplyScalar(2140);
        m.lookAt(camera.position);
        const sc = DSO_SCALES[d.id] || { w: 42, h: 42 };
        m.scale.set(sc.w * mScaleFactor, sc.h * mScaleFactor, 1);
        m.material.opacity = starsVis * (['M31', 'M42', 'M45'].includes(d.id) ? 0.94 : 0.78) * dsoFade;
      });
    } else {
      moonPlane.visible = false;
      Object.values(planetMeshes).forEach((m) => { m.visible = false; });
      jupMoonSprites.forEach((sp) => { sp.visible = false; });
      Object.values(dsoMeshes).forEach((m) => { m.visible = false; });
    }

    // Real 3D Summit Telescope Camera Control
    if (isOpen) {
      const da = angleDiffDeg(targetAz, viewAz);
      const lerpK = Math.min(1, dt * 8.5 + 0.08);
      viewAz = wrapAz(viewAz + da * lerpK);
      viewAlt = Math.max(-38, Math.min(88, viewAlt + (targetAlt - viewAlt) * lerpK));
      zoom = zoom + (targetZoom - zoom) * Math.min(1, dt * 10.0 + 0.1);

      const sp = getSummitPos();
      camera.position.set(sp.x, sp.y + 1.85, sp.z);
      const nextFov = 58.0 / zoom;
      if (Math.abs(camera.fov - nextFov) > 0.01) {
        camera.fov = nextFov;
        camera.updateProjectionMatrix();
      }
      azAltToWorldDir(viewAz, viewAlt, _vWorld);
      camera.lookAt(camera.position.x + _vWorld.x * 120, camera.position.y + _vWorld.y * 120, camera.position.z + _vWorld.z * 120);

      syncControlsUI(nightMix);
      renderOverlay(sky, nightMix);
    }
  }

  function open(initialTarget = null) {
    bindDom();
    if (!modalEl) return;
    loadCatalogAndAssets();
    if (!isOpen) {
      savedCam = {
        pos: camera.position.clone(),
        quat: camera.quaternion.clone(),
        fov: camera.fov,
      };
      isOpen = true;
      document.body.classList.add('observatory-active');
      const tele = getTelescopeMesh();
      if (tele) tele.visible = false;
      onOpenStateChange(true);
    }
    modalEl.classList.add('open');
    resizeOverlay();
    syncGuideButtonLabel();

    if (initialTarget) {
      if (initialTarget === 'aurora' || initialTarget === 'tsunami' || initialTarget === 'island' || initialTarget === 'milkyway') {
        aimAtWorldTarget(initialTarget, null, false);
      } else if (initialTarget === 'Moon') {
        aimAtWorldTarget('Moon', 'Moon', false);
      } else if (PLANETS.some((p) => p.key === initialTarget)) {
        aimAtWorldTarget('planet', initialTarget, false);
      } else {
        aimAtWorldTarget('dso', initialTarget, false);
      }
    } else {
      // Default opening view: graceful view from summit toward Island/Mosque & Horizon (works great in BOTH day & night!)
      const sp = getSummitPos();
      const dir = new THREE.Vector3(0 - sp.x, 8.0 - (sp.y + 1.85), 0 - sp.z).normalize();
      const { az, alt } = worldDirToAzAlt(dir.x, dir.y, dir.z);
      viewAz = targetAz = getNightMix() > 0.45 ? 18 : az;
      viewAlt = targetAlt = getNightMix() > 0.45 ? 12 : Math.max(-18, alt);
      viewAz = targetAz; viewAlt = targetAlt;
      zoom = targetZoom = 1.0;
      showInfoCard(null);
    }
    syncControlsUI(getNightMix());
    refreshEphemeris(true);
    update(0.016, performance.now() * 0.001, getNightMix(), getIsStorm());
  }

  function close() {
    if (!isOpen) return;
    isOpen = false;
    toggleSpaceGuide(false);
    showInfoCard(null);
    modalEl?.classList.remove('open');
    document.body.classList.remove('observatory-active');
    const tele = getTelescopeMesh();
    if (tele) tele.visible = true;
    if (savedCam) {
      camera.position.copy(savedCam.pos);
      camera.quaternion.copy(savedCam.quat);
      camera.fov = savedCam.fov;
      camera.updateProjectionMatrix();
      savedCam = null;
    }
    onOpenStateChange(false);
  }

  return {
    open,
    close,
    update,
    isOpen: () => isOpen,
    aimAtWorldTarget,
    toggleSpaceGuide,
    setAurora: (v) => {
      auroraEnabled = Boolean(v);
      if (auroraEnabled) {
        loadCatalogAndAssets();
        if (getNightMix() < 0.45) setNightMode();
      }
    },
    setView: (az, alt, z = 1.0, snap = true) => {
      targetAz = wrapAz(az);
      targetAlt = Math.max(-38, Math.min(88, alt));
      targetZoom = Math.max(1.0, Math.min(12.0, z));
      if (snap) { viewAz = targetAz; viewAlt = targetAlt; zoom = targetZoom; }
      if (selectedInfo && Number.isFinite(selectedInfo.az) && Number.isFinite(selectedInfo.alt)) {
        if (angularSepDeg(targetAz, targetAlt, selectedInfo.az, selectedInfo.alt) > 25) {
          showInfoCard(null);
        }
      }
      syncControlsUI(getNightMix());
    },
    setShowGuide: (v) => { showGuide = Boolean(v); syncGuideButtonLabel(); },
    setTimeOffsetHours: (h) => { timeOffsetHours = Number(h) || 0; refreshEphemeris(true); },
    getState: () => {
      const geom = getOverlayGeom();
      return {
        open: isOpen,
        guideOpen,
        showGuide,
        auroraEnabled,
        viewAz: Number(viewAz.toFixed(1)),
        viewAlt: Number(viewAlt.toFixed(1)),
        zoom: Number(zoom.toFixed(2)),
        fov: Number(camera.fov.toFixed(2)),
        timeOffsetHours: Number(timeOffsetHours.toFixed(2)),
        loadedTexCount,
        totalTexCount: Object.keys(SKY_ASSET_URLS).length,
        catalogStars: catalog?.stars?.length || 0,
        catalogConstellations: catalog?.constellations?.length || 0,
        catalogDso: catalog?.dso?.length || 0,
        milkyWayReady: mwUniforms.uHasMap.value > 0.5,
        auroraReady: auroraUniforms.uHasMap.value > 0.5,
        selectedInfo: selectedInfo?.ar || null,
        hour: Number(getCurrentHour().toFixed(2)),
        nightMix: Number(getNightMix().toFixed(2)),
        lensRadius: Number(geom.R.toFixed(1)),
        lensDiameter: Number((geom.R * 2).toFixed(1)),
        lensCx: Number(geom.cx.toFixed(1)),
        lensCy: Number(geom.cy.toFixed(1)),
      };
    },
  };
}
