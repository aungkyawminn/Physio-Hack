/**
 * Physio Hack — Sunset Coast Cruise True 3D Three.js WebGL Sanctuary Renderer
 *
 * Visual Craft & Performance Standards:
 * - Modern Three.js r160+ PBR pipeline (ACESFilmicToneMapping, SRGBColorSpace, RoomEnvironment PMREM).
 * - Software-WebGL guard (`isSoftwareGl`) probed via GPU renderer string: adapts rendering cost
 *   (DPR, shadows, antialias, fence-sync `afterDraw` pacing) without changing scene content.
 * - Composite 12-part procedural Coastal Convertible (`THREE.Group`) with clearcoat paint,
 *   rotating cockpit steering wheel synced to hand input, turning front wheels, brake light glow,
 *   and grounded radial contact shadow plane.
 * - Dynamic curved coastal highway ribbon, sunlit ocean surf on left, terraced terracotta cliffs +
 *   InstancedMesh palm trees & boardwalk posts on right, pooled Sunbeam Checkpoint Arches & Breeze Orbs.
 * - Zero external asset 404 dependencies (100% procedural textures & geometry) and zero GC in render loop.
 */

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { roadCenterAt, roadSlopeAt } from './coastalDriveEngine.js';
import {
  SKY_MODES,
  computeCoastalSkyState,
  getLocalDecimalHour,
  normalizeHour,
  shortestHourDelta,
} from './coastalSkySystem.js';

// Pre-allocated reusable math helpers (zero GC inside per-frame render)
const _dummy = new THREE.Object3D();
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _color = new THREE.Color();
const _targetColor = new THREE.Color();
const _sunDir = new THREE.Vector3();
const _moonDir = new THREE.Vector3();

export function detectSoftwareWebGL() {
  if (typeof document === 'undefined') return true;
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/**
 * Procedural golden-hour coastal asphalt road texture (SRGBColorSpace + max anisotropy).
 */
function createAsphaltTexture(maxAnisotropy = 4) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Warm sunlit charcoal asphalt base
  const baseGrad = ctx.createLinearGradient(0, 0, 512, 0);
  baseGrad.addColorStop(0, '#3C363C');
  baseGrad.addColorStop(0.12, '#302D35');
  baseGrad.addColorStop(0.5, '#2A2830');
  baseGrad.addColorStop(0.88, '#302D35');
  baseGrad.addColorStop(1, '#3C363C');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt mineral grain
  for (let i = 0; i < 2400; i += 1) {
    const x = (i * 97) % 512;
    const y = (i * 193) % 512;
    const shade = i % 3 === 0 ? 'rgba(255,235,210,0.06)' : 'rgba(15,12,20,0.12)';
    ctx.fillStyle = shade;
    ctx.fillRect(x, y, 2, 2);
  }

  // Warm cream coastal shoulder lines
  ctx.fillStyle = '#F7E7CE';
  ctx.fillRect(24, 0, 10, 512);
  ctx.fillRect(478, 0, 10, 512);

  // Golden sunset center dashed lane divider
  ctx.fillStyle = '#FBBF24';
  ctx.fillRect(250, 32, 12, 180);
  ctx.fillRect(250, 288, 12, 180);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  return tex;
}

/**
 * Procedural GLSL Day-to-Night Coastal Sky Dome ShaderMaterial:
 * 4-stop vertical atmospheric gradient, Mie sun/moon horizon glow, drifting coastal cloud wisps,
 * and procedural twinkling stars at dusk/night — color-matched to Three.js ACESFilmic + FogExp2.
 */
function createDynamicSkyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
    uniforms: {
      uZenithColor: { value: new THREE.Color(0x1d2246) },
      uMidColor: { value: new THREE.Color(0xa74b63) },
      uHorizonColor: { value: new THREE.Color(0xf7bc7e) },
      uGroundColor: { value: new THREE.Color(0xe9b189) },
      uCloudColor: { value: new THREE.Color(0xffe0ba) },
      uCloudOpacity: { value: 0.34 },
      uSunDir: { value: new THREE.Vector3(-0.24, 0.14, -0.96).normalize() },
      uSunColor: { value: new THREE.Color(0xffe4a0) },
      uSunGlowStrength: { value: 0.9 },
      uMoonDir: { value: new THREE.Vector3(-0.22, 0.45, -0.86).normalize() },
      uMoonOpacity: { value: 0.0 },
      uStarOpacity: { value: 0.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenithColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGroundColor;
      uniform vec3 uCloudColor;
      uniform float uCloudOpacity;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunGlowStrength;
      uniform vec3 uMoonDir;
      uniform float uMoonOpacity;
      uniform float uStarOpacity;
      uniform float uTime;

      varying vec3 vDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float valueNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float cloudFbm(vec2 p) {
        float v = 0.0;
        v += 0.56 * valueNoise(p);
        v += 0.28 * valueNoise(p * 2.1 + vec2(4.7, 1.9));
        v += 0.16 * valueNoise(p * 4.3 + vec2(-2.1, 6.4));
        return v;
      }

      void main() {
        vec3 dir = normalize(vDir);
        float h = dir.y;

        // 4-stop smooth atmospheric vertical gradient
        vec3 skyCol;
        if (h < 0.0) {
          float downT = smoothstep(0.0, -0.32, h);
          skyCol = mix(uHorizonColor, uGroundColor, downT);
        } else {
          float midT = smoothstep(0.0, 0.28, h);
          float topT = smoothstep(0.22, 0.82, h);
          skyCol = mix(uHorizonColor, uMidColor, midT);
          skyCol = mix(skyCol, uZenithColor, topT);
        }

        // Warm Mie sun atmospheric scatter glow
        float sunCos = max(0.0, dot(dir, normalize(uSunDir)));
        float sunHalo = pow(sunCos, 6.0) * 0.42 + pow(sunCos, 36.0) * 0.72;
        float horizonMask = smoothstep(-0.12, 0.08, h);
        skyCol += uSunColor * sunHalo * uSunGlowStrength * horizonMask;

        // Cool silver lunar atmospheric glow at dusk/night
        float moonCos = max(0.0, dot(dir, normalize(uMoonDir)));
        float moonHalo = pow(moonCos, 10.0) * 0.22 + pow(moonCos, 48.0) * 0.45;
        skyCol += vec3(0.58, 0.74, 1.0) * moonHalo * uMoonOpacity * horizonMask;

        // Soft drifting coastal cloud bands
        if (h > 0.02 && uCloudOpacity > 0.01) {
          vec2 cloudUv = dir.xz / (h + 0.26) * 1.15;
          cloudUv.x += uTime * 0.014;
          cloudUv.y += uTime * 0.005;
          float n = cloudFbm(cloudUv * vec2(1.0, 1.8));
          float cloudShape = smoothstep(0.47, 0.78, n);
          float bandMask = smoothstep(0.02, 0.16, h) * (1.0 - smoothstep(0.52, 0.88, h));
          skyCol = mix(skyCol, uCloudColor, cloudShape * bandMask * uCloudOpacity);
        }

        // Procedural twinkling pinpoint starfield in the upper dome during evening/night
        if (h > 0.05 && uStarOpacity > 0.01) {
          float az = atan(dir.z, dir.x);
          float el = asin(clamp(dir.y, -1.0, 1.0));
          float elevMask = smoothstep(0.05, 0.24, h);

          // Primary bright constellation stars
          vec2 starGrid1 = vec2(az * 84.0, el * 102.0);
          vec2 cell1 = floor(starGrid1);
          vec2 local1 = fract(starGrid1) - 0.5;
          float rnd1 = hash21(cell1);
          if (rnd1 > 0.974) {
            vec2 jitter1 = vec2(hash21(cell1 + 13.7) - 0.5, hash21(cell1 + 29.1) - 0.5) * 0.55;
            float d1 = length(local1 - jitter1);
            float core1 = smoothstep(0.14, 0.015, d1);
            float twinkle1 = 0.72 + 0.28 * sin(uTime * (1.8 + fract(rnd1 * 91.0) * 2.4) + rnd1 * 62.8);
            vec3 tint1 = mix(vec3(0.84, 0.91, 1.0), vec3(1.0, 0.95, 0.84), fract(rnd1 * 37.0));
            skyCol += tint1 * core1 * twinkle1 * elevMask * uStarOpacity * 1.25;
          }

          // Secondary fine star dust layer
          vec2 starGrid2 = vec2(az * 140.0 + 7.3, el * 165.0 + 3.1);
          vec2 cell2 = floor(starGrid2);
          vec2 local2 = fract(starGrid2) - 0.5;
          float rnd2 = hash21(cell2);
          if (rnd2 > 0.982) {
            float d2 = length(local2);
            float core2 = smoothstep(0.12, 0.01, d2);
            skyCol += vec3(0.85, 0.92, 1.0) * core2 * elevMask * uStarOpacity * 0.65;
          }
        }

        gl_FragColor = vec4(skyCol, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * Procedural radiant solar disk texture with soft coronal falloff (no harsh polygon circle edge).
 */
function createSunGlowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0.0, 'rgba(255, 252, 232, 1.0)');
  grad.addColorStop(0.32, 'rgba(255, 232, 168, 0.96)');
  grad.addColorStop(0.52, 'rgba(255, 198, 120, 0.42)');
  grad.addColorStop(0.78, 'rgba(255, 160, 96, 0.12)');
  grad.addColorStop(1.0, 'rgba(255, 150, 90, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural soft glowing coastal full moon texture with subtle lunar maria and silver halo.
 */
function createMoonDiskTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  // Outer silver-blue lunar halo
  const halo = ctx.createRadialGradient(64, 64, 18, 64, 64, 62);
  halo.addColorStop(0.0, 'rgba(232, 242, 255, 0.72)');
  halo.addColorStop(0.42, 'rgba(182, 210, 255, 0.24)');
  halo.addColorStop(1.0, 'rgba(130, 175, 255, 0.0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 128, 128);

  // Crisp luminous lunar disc
  ctx.save();
  ctx.beginPath();
  ctx.arc(64, 64, 24, 0, Math.PI * 2);
  ctx.clip();
  const discGrad = ctx.createRadialGradient(58, 56, 4, 64, 64, 26);
  discGrad.addColorStop(0.0, '#ffffff');
  discGrad.addColorStop(0.7, '#e2edff');
  discGrad.addColorStop(1.0, '#b9d1f4');
  ctx.fillStyle = discGrad;
  ctx.fillRect(38, 38, 52, 52);

  // Subtle lunar surface maria patches
  ctx.fillStyle = 'rgba(148, 174, 214, 0.26)';
  ctx.beginPath();
  ctx.arc(57, 60, 7, 0, Math.PI * 2);
  ctx.arc(71, 69, 6, 0, Math.PI * 2);
  ctx.arc(67, 54, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural warm tapered headlight road-beam texture (additive wash for evening/night sessions).
 */
function createHeadlightBeamTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 128, 256);

  // Tapered cone from bottom (car nose, y=256) flaring forward (y=0)
  for (let y = 0; y < 256; y += 1) {
    const t = 1 - y / 255; // 0 at bumper, 1 at far tip
    const halfWidth = 14 + t * 48;
    const longitudinalFade = Math.sin(Math.min(1, t * 4.5) * Math.PI * 0.5) * Math.pow(1 - t, 1.55);
    const grad = ctx.createLinearGradient(64 - halfWidth, y, 64 + halfWidth, y);
    grad.addColorStop(0.0, 'rgba(255, 240, 200, 0.0)');
    grad.addColorStop(0.32, `rgba(255, 242, 206, ${(0.34 * longitudinalFade).toFixed(4)})`);
    grad.addColorStop(0.5, `rgba(255, 249, 224, ${(0.56 * longitudinalFade).toFixed(4)})`);
    grad.addColorStop(0.68, `rgba(255, 242, 206, ${(0.34 * longitudinalFade).toFixed(4)})`);
    grad.addColorStop(1.0, 'rgba(255, 240, 200, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(64 - halfWidth, y, halfWidth * 2, 1.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural soft-feathered horizontal wave shimmer ribbon texture for sun/moon ocean reflections.
 */
function createOceanShimmerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 128, 256);

  for (let y = 0; y < 256; y += 2) {
    const v = y / 255;
    const waveMod = 0.55 + 0.45 * Math.sin(y * 0.42 + Math.sin(y * 0.13) * 2.1);
    const edgeFade = Math.sin(v * Math.PI);
    const alpha = waveMod * edgeFade * 0.72;
    const grad = ctx.createLinearGradient(0, y, 128, y);
    grad.addColorStop(0.0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.28, `rgba(255,255,255,${(alpha * 0.45).toFixed(4)})`);
    grad.addColorStop(0.5, `rgba(255,255,255,${alpha.toFixed(4)})`);
    grad.addColorStop(0.72, `rgba(255,255,255,${(alpha * 0.45).toFixed(4)})`);
    grad.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y, 128, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural soft radial contact shadow texture for grounded convertible shadow.
 */
function createContactShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 12, 64, 64, 60);
  grad.addColorStop(0, 'rgba(12, 10, 18, 0.72)');
  grad.addColorStop(0.55, 'rgba(12, 10, 18, 0.36)');
  grad.addColorStop(1, 'rgba(12, 10, 18, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Build composite 12-part procedural Coastal Convertible (`THREE.Group`), bottom-center pivoted at y = 0.
 */
function buildCoastalConvertible(isSoftwareGl) {
  const carGroup = new THREE.Group();

  // Materials with clear roughness/metalness contrast (>0.25 delta between adjacent parts)
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: 0x1e9e91, // Seafoam coastal teal
    metalness: 0.42,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1,
  });

  const creamTrimMat = new THREE.MeshPhysicalMaterial({
    color: 0xfbf3e4,
    metalness: 0.15,
    roughness: 0.28,
    clearcoat: 0.75,
    clearcoatRoughness: 0.15,
  });

  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0xc27b4b, // Warm saddle tan leather
    metalness: 0.04,
    roughness: 0.82,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    metalness: 0.92,
    roughness: 0.14,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdcf7f5,
    metalness: 0.05,
    roughness: 0.08,
    transmission: isSoftwareGl ? 0 : 0.78,
    transparent: true,
    opacity: isSoftwareGl ? 0.42 : 0.92,
    ior: 1.5,
    clearcoat: 1.0,
    depthWrite: false,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1c1e24,
    metalness: 0.06,
    roughness: 0.9,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8dc,
    emissive: 0xfde68a,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });

  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xef4444,
    emissiveIntensity: 0.85,
    roughness: 0.24,
  });

  const bodyRig = new THREE.Group();
  carGroup.add(bodyRig);

  // 1. Sculpted beveled primary chassis via ExtrudeGeometry (side profile extruded across width)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-2.15, 0.36);
  hullShape.lineTo(2.1, 0.36);
  hullShape.quadraticCurveTo(2.28, 0.44, 2.22, 0.72); // sculpted front nose
  hullShape.lineTo(1.02, 0.96); // long classic hood
  hullShape.lineTo(0.68, 0.92); // cockpit cutout front
  hullShape.lineTo(-0.88, 0.92); // open-top cockpit waist
  hullShape.lineTo(-1.15, 1.02); // rear decklip
  hullShape.lineTo(-2.12, 0.94); // classic coastal tail
  hullShape.quadraticCurveTo(-2.26, 0.68, -2.15, 0.36);

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 1.72,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.1,
    bevelSegments: 3,
  });
  hullGeo.center();
  // Rotate so +Z is rearward and -Z is forward (facing down the road)
  hullGeo.rotateY(Math.PI * 0.5);
  const hullMesh = new THREE.Mesh(hullGeo, paintMat);
  hullMesh.position.set(0, 0.72, 0);
  hullMesh.castShadow = !isSoftwareGl;
  hullMesh.receiveShadow = !isSoftwareGl;
  bodyRig.add(hullMesh);

  // 2. Pearl-cream coastal racing side accents & sculpted hood stripe
  const hoodStripe = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 1.48), creamTrimMat);
  hoodStripe.position.set(0, 1.07, -1.26);
  hoodStripe.rotation.x = 0.08;
  bodyRig.add(hoodStripe);

  const sideTrimL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 3.3), creamTrimMat);
  sideTrimL.position.set(-0.98, 0.68, 0.05);
  const sideTrimR = sideTrimL.clone();
  sideTrimR.position.x = 0.98;
  bodyRig.add(sideTrimL, sideTrimR);

  // 3. Open-top tan leather cabin interior & twin sculpted bucket headrests (hidden in cockpit camera to prevent near-plane clipping)
  const rearCabinGroup = new THREE.Group();
  const cabinTub = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.34, 1.46), leatherMat);
  cabinTub.position.set(0, 0.86, 0.16);
  bodyRig.add(cabinTub);

  const seatGeo = new THREE.BoxGeometry(0.56, 0.42, 0.22);
  const seatL = new THREE.Mesh(seatGeo, leatherMat);
  seatL.position.set(-0.36, 1.12, 0.68);
  seatL.rotation.x = -0.18;
  const seatR = seatL.clone();
  seatR.position.x = 0.36;
  rearCabinGroup.add(seatL, seatR);

  // Chrome roll hoop behind headrests
  const rollBarGeo = new THREE.TorusGeometry(0.32, 0.036, 8, 18, Math.PI);
  const rollBarL = new THREE.Mesh(rollBarGeo, chromeMat);
  rollBarL.position.set(-0.36, 1.16, 0.88);
  const rollBarR = rollBarL.clone();
  rollBarR.position.x = 0.36;
  rearCabinGroup.add(rollBarL, rollBarR);
  bodyRig.add(rearCabinGroup);

  // 4. Wrap-around angled windshield, chrome side pillars, side mirrors & top header
  const windshieldGroup = new THREE.Group();
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.46, 0.06), glassMat);
  windshield.position.set(0, 1.24, -0.58);
  windshield.rotation.x = 0.42;
  windshield.renderOrder = 3;
  windshieldGroup.add(windshield);

  const wsTopFrame = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.05, 0.07), chromeMat);
  wsTopFrame.position.set(0, 1.44, -0.49);
  windshieldGroup.add(wsTopFrame);
  bodyRig.add(windshieldGroup);

  const pillarGeo = new THREE.BoxGeometry(0.05, 0.48, 0.06);
  const pillarL = new THREE.Mesh(pillarGeo, chromeMat);
  pillarL.position.set(-0.8, 1.24, -0.58);
  pillarL.rotation.x = 0.42;
  const pillarR = pillarL.clone();
  pillarR.position.x = 0.8;
  windshieldGroup.add(pillarL, pillarR);

  // Sculpted chrome side-view mirrors framing the ocean and coastal cliffs in Cockpit View
  const mirrorCapGeo = new THREE.BoxGeometry(0.22, 0.11, 0.12);
  const mirrorStemGeo = new THREE.BoxGeometry(0.14, 0.035, 0.04);
  const mirrorL = new THREE.Group();
  mirrorL.position.set(-1.02, 1.12, -0.66);
  const mirrorCapL = new THREE.Mesh(mirrorCapGeo, paintMat);
  const mirrorStemL = new THREE.Mesh(mirrorStemGeo, chromeMat);
  mirrorStemL.position.set(0.12, -0.04, 0);
  mirrorL.add(mirrorCapL, mirrorStemL);
  const mirrorR = new THREE.Group();
  mirrorR.position.set(1.02, 1.12, -0.66);
  const mirrorCapR = new THREE.Mesh(mirrorCapGeo, paintMat);
  const mirrorStemR = new THREE.Mesh(mirrorStemGeo, chromeMat);
  mirrorStemR.position.set(-0.12, -0.04, 0);
  mirrorR.add(mirrorCapR, mirrorStemR);
  bodyRig.add(mirrorL, mirrorR);

  // 5. Rotating Miniature Cockpit Steering Wheel (visible in Chase View; hidden in Cockpit View where interactive HUD wheel takes over)
  const wheelPivot = new THREE.Group();
  wheelPivot.position.set(-0.36, 1.09, -0.28);
  wheelPivot.rotation.x = -0.45;
  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.026, 8, 18), leatherMat);
  const wheelSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.03, 0.02), chromeMat);
  wheelPivot.add(wheelRim, wheelSpoke);
  bodyRig.add(wheelPivot);

  // 6. Chrome front & rear bumpers + twin exhaust tips
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.12, 0.16), chromeMat);
  frontBumper.position.set(0, 0.42, -2.26);
  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.12, 0.16), chromeMat);
  rearBumper.position.set(0, 0.44, 2.26);
  bodyRig.add(frontBumper, rearBumper);

  // 7. Twin warm glowing headlights + twin ruby rear brake lights
  const hlGeo = new THREE.CylinderGeometry(0.13, 0.14, 0.12, 14);
  hlGeo.rotateX(Math.PI * 0.5);
  const hlL = new THREE.Mesh(hlGeo, headlightMat);
  hlL.position.set(-0.66, 0.78, -2.22);
  const hlR = hlL.clone();
  hlR.position.x = 0.66;
  bodyRig.add(hlL, hlR);

  const tlGeo = new THREE.BoxGeometry(0.42, 0.15, 0.09);
  const tlL = new THREE.Mesh(tlGeo, tailLightMat);
  tlL.position.set(-0.62, 0.84, 2.28);
  const tlR = tlL.clone();
  tlR.position.x = 0.62;
  bodyRig.add(tlL, tlR);

  // 8. Four spinning wheels (front 2 inside steer pivots)
  const wheelTireGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 18);
  wheelTireGeo.rotateZ(Math.PI * 0.5);
  const rimGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.3, 14);
  rimGeo.rotateZ(Math.PI * 0.5);

  const wheelMeshes = [];
  const frontSteerPivots = [];
  const wheelCoords = [
    { x: -0.96, z: -1.36, front: true },
    { x: 0.96, z: -1.36, front: true },
    { x: -0.96, z: 1.32, front: false },
    { x: 0.96, z: 1.32, front: false },
  ];

  for (let i = 0; i < wheelCoords.length; i += 1) {
    const wc = wheelCoords[i];
    const pivot = new THREE.Group();
    pivot.position.set(wc.x, 0.36, wc.z);

    const spinGroup = new THREE.Group();
    const tire = new THREE.Mesh(wheelTireGeo, tireMat);
    tire.castShadow = !isSoftwareGl;
    const rim = new THREE.Mesh(rimGeo, chromeMat);
    spinGroup.add(tire, rim);
    pivot.add(spinGroup);
    carGroup.add(pivot);

    wheelMeshes.push(spinGroup);
    if (wc.front) frontSteerPivots.push(pivot);
  }

  // 9. Grounded radial contact shadow plane (offset at y = 0.025 to prevent Z-fighting)
  const shadowTex = createContactShadowTexture();
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.62,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.65, 5.1), shadowMat);
  shadowPlane.rotation.x = -Math.PI * 0.5;
  shadowPlane.position.set(0, 0.025, 0);
  carGroup.add(shadowPlane);

  // 10. Twin Sleek Golden Breeze Slipstream Ribbons behind rear fenders (visible during Open-Palm Boost)
  const boostAuraMat = new THREE.MeshBasicMaterial({
    color: 0xfde68a,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const boostAura = new THREE.Group();
  const streakGeo = new THREE.PlaneGeometry(0.14, 1.6);
  streakGeo.rotateX(-Math.PI * 0.5);
  const streakL = new THREE.Mesh(streakGeo, boostAuraMat);
  streakL.position.set(-0.78, 0.52, 3.05);
  const streakR = new THREE.Mesh(streakGeo, boostAuraMat);
  streakR.position.set(0.78, 0.52, 3.05);
  boostAura.add(streakL, streakR);
  bodyRig.add(boostAura);

  // 11. Twin Forward Evening/Night Headlight Beams (grounded road wash + warm PointLight pool)
  const headlightBeamTex = createHeadlightBeamTexture();
  const headlightBeamMat = new THREE.MeshBasicMaterial({
    map: headlightBeamTex,
    color: 0xfff3cf,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const headlightBeamGroup = new THREE.Group();
  const beamGeo = new THREE.PlaneGeometry(4.6, 28);
  beamGeo.rotateX(-Math.PI * 0.5);
  const beamL = new THREE.Mesh(beamGeo, headlightBeamMat);
  beamL.position.set(-0.86, 0.06, -15.8);
  beamL.rotation.y = 0.045;
  beamL.renderOrder = 2;
  const beamR = new THREE.Mesh(beamGeo, headlightBeamMat);
  beamR.position.set(0.86, 0.06, -15.8);
  beamR.rotation.y = -0.045;
  beamR.renderOrder = 2;
  headlightBeamGroup.add(beamL, beamR);
  carGroup.add(headlightBeamGroup);

  const headlightPoolLight = new THREE.PointLight(0xffeec2, 0, 44, 1.3);
  headlightPoolLight.position.set(0, 1.45, -8.5);
  carGroup.add(headlightPoolLight);

  return {
    carGroup,
    bodyRig,
    rearCabinGroup,
    windshieldGroup,
    wheelPivot,
    wheelMeshes,
    frontSteerPivots,
    headlightMat,
    tailLightMat,
    boostAura,
    boostAuraMat,
    headlightBeamMat,
    headlightBeamGroup,
    headlightPoolLight,
    headlightBeamTex,
  };
}

/**
 * Build a sculpted 7-frond arching tropical palm canopy BufferGeometry (zero cones, crisp sunset silhouettes).
 */
function createPalmCrownGeometry() {
  const positions = [];
  const indices = [];
  const frondCount = 7;
  const segments = 5;

  for (let f = 0; f < frondCount; f += 1) {
    const yaw = (f / frondCount) * Math.PI * 2 + (f % 2) * 0.14;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const len = 2.45 + (f % 3) * 0.24;
    const archPeak = 0.62 + (f % 2) * 0.16;
    const droop = 0.85 + (f % 3) * 0.14;
    const baseIndex = positions.length / 3;

    for (let s = 0; s <= segments; s += 1) {
      const t = s / segments;
      const r = t * len;
      // Graceful parabolic arch upward then drooping tips
      const y = 6.08 + Math.sin(t * Math.PI * 0.78) * archPeak - t * t * droop;
      const halfW = Math.sin(Math.min(1, t * 1.15) * Math.PI) * 0.36 + (1 - t) * 0.08;
      const creaseLift = 0.08 * (1 - t * 0.4);

      // Center midrib vertex + left/right leaflet edge vertices
      const cx = cosY * r;
      const cz = sinY * r;
      const px = -sinY * halfW;
      const pz = cosY * halfW;

      positions.push(
        cx, y + creaseLift, cz,
        cx + px, y - 0.05, cz + pz,
        cx - px, y - 0.05, cz - pz
      );

      if (s < segments) {
        const cur = baseIndex + s * 3;
        const nxt = cur + 3;
        // Left blade quad + Right blade quad (double-sided material handles both views)
        indices.push(cur, cur + 1, nxt, cur + 1, nxt + 1, nxt);
        indices.push(cur, nxt, cur + 2, cur + 2, nxt, nxt + 2);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Create a single pooled 3D Sunbeam Checkpoint Arch (`THREE.Group`).
 */
function createCheckpointArchMesh() {
  const group = new THREE.Group();

  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0xe6b873,
    metalness: 0.3,
    roughness: 0.35,
  });
  const glowArchMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.45,
    metalness: 0.15,
    roughness: 0.25,
    transparent: true,
    opacity: 0.92,
  });

  const pillarGeo = new THREE.CylinderGeometry(0.14, 0.2, 3.6, 10);
  const leftPillar = new THREE.Mesh(pillarGeo, pillarMat);
  leftPillar.position.set(-2.35, 1.8, 0);
  const rightPillar = new THREE.Mesh(pillarGeo, pillarMat);
  rightPillar.position.set(2.35, 1.8, 0);

  const archRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.35, 0.14, 10, 26, Math.PI),
    glowArchMat
  );
  archRing.position.set(0, 3.55, 0);

  const sunCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), glowArchMat);
  sunCrest.position.set(0, 6.2, 0);

  group.add(leftPillar, rightPillar, archRing, sunCrest);
  return { group, glowArchMat, sunCrest };
}

/**
 * Create the complete Three.js Sunset Coast Cruise scene controller.
 */
export function createCoastalDriveScene3D(containerEl) {
  if (!containerEl || typeof window === 'undefined') return null;

  const isSoftwareGl = detectSoftwareWebGL();
  let width = Math.max(320, containerEl.clientWidth || window.innerWidth || 1280);
  let height = Math.max(240, containerEl.clientHeight || window.innerHeight || 720);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
  } catch {
    return null;
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height, false);
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';
  containerEl.innerHTML = '';
  containerEl.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const fogColor = 0xf2b086; // Warm sunset peach-apricot horizon fog
  scene.background = new THREE.Color(fogColor);
  scene.fog = new THREE.FogExp2(fogColor, 0.0056);

  // Mandatory procedural studio environment map for crisp PBR clearcoat reflections
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(56, width / height, 0.3, 420);
  camera.position.set(0, 3.6, 8.2);

  // Warm Sunset Key Light + Cool Twilight Sky / Warm Sand Hemisphere Fill
  const hemiLight = new THREE.HemisphereLight(0xa5b4fc, 0xd99b66, 0.85);
  scene.add(hemiLight);

  const sunKeyLight = new THREE.DirectionalLight(0xffcb8c, 2.05);
  sunKeyLight.position.set(-42, 26, -65);
  sunKeyLight.castShadow = !isSoftwareGl;
  if (!isSoftwareGl) {
    sunKeyLight.shadow.mapSize.set(1024, 1024);
    sunKeyLight.shadow.camera.near = 10;
    sunKeyLight.shadow.camera.far = 160;
    sunKeyLight.shadow.camera.left = -22;
    sunKeyLight.shadow.camera.right = 22;
    sunKeyLight.shadow.camera.top = 22;
    sunKeyLight.shadow.camera.bottom = -22;
    sunKeyLight.shadow.bias = -0.0005;
    sunKeyLight.shadow.normalBias = 0.02;
  }
  scene.add(sunKeyLight);
  scene.add(sunKeyLight.target);

  // Real-Time Procedural GLSL Day-to-Night Sky Dome + Celestial Sun & Moon Discs
  const skyMat = createDynamicSkyMaterial();
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(315, 28, 20), skyMat);
  scene.add(skyDome);

  const sunGlowTex = createSunGlowTexture();
  const sunDiskMat = new THREE.MeshBasicMaterial({
    map: sunGlowTex,
    color: 0xffe4a0,
    transparent: true,
    opacity: 1,
    blending: THREE.AdditiveBlending,
    fog: false,
    depthWrite: false,
  });
  const sunDisk = new THREE.Mesh(new THREE.PlaneGeometry(54, 54), sunDiskMat);
  sunDisk.renderOrder = 1;
  scene.add(sunDisk);

  const moonDiskTex = createMoonDiskTexture();
  const moonDiskMat = new THREE.MeshBasicMaterial({
    map: moonDiskTex,
    color: 0xe6f0ff,
    transparent: true,
    opacity: 0,
    fog: false,
    depthWrite: false,
  });
  const moonDisk = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), moonDiskMat);
  moonDisk.renderOrder = 1;
  scene.add(moonDisk);

  // Dynamic Curved Coastal Road Ribbon (76 segments stretching 220m ahead)
  const ROAD_SEGMENTS = 76;
  const ROAD_STEP_M = 3.0;
  const ROAD_HALF_W = 5.4; // visual asphalt + curb width
  const roadVertCount = (ROAD_SEGMENTS + 1) * 2;
  const roadPositions = new Float32Array(roadVertCount * 3);
  const roadUvs = new Float32Array(roadVertCount * 2);
  const roadIndices = [];

  for (let i = 0; i <= ROAD_SEGMENTS; i += 1) {
    roadUvs[i * 4 + 0] = 0;
    roadUvs[i * 4 + 1] = i * 0.35;
    roadUvs[i * 4 + 2] = 1;
    roadUvs[i * 4 + 3] = i * 0.35;
    if (i < ROAD_SEGMENTS) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      // CCW winding facing +Y upward: (b-a) x (c-a) = (+X) x (-Z) = +Y
      roadIndices.push(a, b, c, b, d, c);
    }
  }
  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.BufferAttribute(roadPositions, 3));
  roadGeo.setAttribute('uv', new THREE.BufferAttribute(roadUvs, 2));
  roadGeo.setIndex(roadIndices);

  const maxAniso = renderer.capabilities?.getMaxAnisotropy?.() || 4;
  const asphaltTex = createAsphaltTexture(maxAniso);
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    roughness: 0.78,
    metalness: 0.06,
  });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = !isSoftwareGl;
  roadMesh.frustumCulled = false;
  scene.add(roadMesh);

  // Dynamic Right-Flank Terracotta Coastal Sand & Hillside Ribbon + Left-Flank Sunlit Beach Embankment
  const terrainVertCount = (ROAD_SEGMENTS + 1) * 4;
  const terrainPositions = new Float32Array(terrainVertCount * 3);
  const terrainColors = new Float32Array(terrainVertCount * 3);
  const terrainIndices = [];
  for (let i = 0; i < ROAD_SEGMENTS; i += 1) {
    const r = i * 4;
    const n = (i + 1) * 4;
    // Strip 0->1 (sandy verge), 1->2 (lower dune), 2->3 (coastal sandstone cliff) — CCW facing +Y
    for (let s = 0; s < 3; s += 1) {
      terrainIndices.push(r + s, r + s + 1, n + s, r + s + 1, n + s + 1, n + s);
    }
  }
  const terrainGeo = new THREE.BufferGeometry();
  terrainGeo.setAttribute('position', new THREE.BufferAttribute(terrainPositions, 3));
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(terrainColors, 3));
  terrainGeo.setIndex(terrainIndices);
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.frustumCulled = false;
  scene.add(terrainMesh);

  // Left-Flank Warm Beach Embankment sloping from highway curb down into the ocean surf
  const beachVertCount = (ROAD_SEGMENTS + 1) * 3;
  const beachPositions = new Float32Array(beachVertCount * 3);
  const beachColors = new Float32Array(beachVertCount * 3);
  const beachIndices = [];
  for (let i = 0; i < ROAD_SEGMENTS; i += 1) {
    const r = i * 3;
    const n = (i + 1) * 3;
    // Left-to-right vertices: 0 (water edge) -> 1 (beach shoulder) -> 2 (road left curb), CCW facing +Y
    for (let s = 0; s < 2; s += 1) {
      beachIndices.push(r + s, r + s + 1, n + s, r + s + 1, n + s + 1, n + s);
    }
  }
  const beachGeo = new THREE.BufferGeometry();
  beachGeo.setAttribute('position', new THREE.BufferAttribute(beachPositions, 3));
  beachGeo.setAttribute('color', new THREE.BufferAttribute(beachColors, 3));
  beachGeo.setIndex(beachIndices);
  const beachMesh = new THREE.Mesh(beachGeo, terrainMat);
  beachMesh.frustumCulled = false;
  scene.add(beachMesh);

  // Left-Flank Open Coastal Ocean Surface (sits cleanly at y = -0.68 beneath left beach slope)
  const oceanMat = new THREE.MeshStandardMaterial({
    color: 0x16697a,
    roughness: 0.24,
    metalness: 0.35,
  });
  const oceanPlane = new THREE.Mesh(new THREE.PlaneGeometry(340, 460), oceanMat);
  oceanPlane.rotation.x = -Math.PI * 0.5;
  oceanPlane.position.set(-150, -0.68, -140);
  scene.add(oceanPlane);

  // Soft feathered sun/moon water reflection shimmer ribbon across the ocean
  const shimmerTex = createOceanShimmerTexture();
  const sunReflectMat = new THREE.MeshBasicMaterial({
    map: shimmerTex,
    color: 0xfbd38d,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sunReflectPlane = new THREE.Mesh(new THREE.PlaneGeometry(36, 260), sunReflectMat);
  sunReflectPlane.rotation.x = -Math.PI * 0.5;
  sunReflectPlane.position.set(-48, -0.58, -135);
  scene.add(sunReflectPlane);

  // InstancedMesh Coastal Palm Trees (42 trunks + 42 sculpted 7-frond canopies, ±15% scale & tint variation)
  const PALM_COUNT = 42;
  const trunkGeo = new THREE.CylinderGeometry(0.13, 0.25, 6.2, 8);
  trunkGeo.translate(0, 3.1, 0);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x8b6245,
    roughness: 0.9,
    metalness: 0.02,
  });
  const palmTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, PALM_COUNT);
  palmTrunks.frustumCulled = false;

  const crownGeo = createPalmCrownGeometry();
  const crownMat = new THREE.MeshStandardMaterial({
    color: 0x2f7d57,
    roughness: 0.72,
    metalness: 0.04,
    side: THREE.DoubleSide,
    flatShading: true,
  });
  const palmCrowns = new THREE.InstancedMesh(crownGeo, crownMat, PALM_COUNT);
  palmCrowns.frustumCulled = false;

  const palmSeeds = Array.from({ length: PALM_COUNT }, (_, i) => ({
    side: i % 3 === 0 ? -1 : 1, // Occasional ocean-verge palm + lush cliff-side grove
    offset: i % 3 === 0 ? 7.4 + (i % 2) * 1.1 : 8.4 + (i % 5) * 3.1,
    scale: 0.85 + ((i * 37) % 30) / 100, // ±15% natural scale variation
    lean: (((i * 19) % 20) - 10) * 0.012,
    tintShift: (((i * 29) % 16) - 8) * 0.008,
  }));

  for (let i = 0; i < PALM_COUNT; i += 1) {
    _color.setHex(0x2f7d57).offsetHSL(palmSeeds[i].tintShift, 0.04, palmSeeds[i].tintShift * 0.6);
    palmCrowns.setColorAt(i, _color);
    _color.setHex(0x8b6245).offsetHSL(0, 0, palmSeeds[i].tintShift * 0.5);
    palmTrunks.setColorAt(i, _color);
  }
  if (palmCrowns.instanceColor) palmCrowns.instanceColor.needsUpdate = true;
  if (palmTrunks.instanceColor) palmTrunks.instanceColor.needsUpdate = true;
  scene.add(palmTrunks, palmCrowns);

  // InstancedMesh Ocean-Side Wooden Boardwalk Guard Posts (48 posts)
  const POST_COUNT = 48;
  const postGeo = new THREE.BoxGeometry(0.18, 0.95, 0.18);
  postGeo.translate(0, 0.475, 0);
  const postMat = new THREE.MeshStandardMaterial({
    color: 0xf4e4cb,
    roughness: 0.72,
    metalness: 0.05,
  });
  const guardPosts = new THREE.InstancedMesh(postGeo, postMat, POST_COUNT);
  guardPosts.frustumCulled = false;
  scene.add(guardPosts);

  // Sculpted 12-Part Coastal Convertible
  const car = buildCoastalConvertible(isSoftwareGl);
  scene.add(car.carGroup);

  // Pooled 3D Sunbeam Checkpoint Arches (6)
  const archPool = Array.from({ length: 6 }, () => {
    const a = createCheckpointArchMesh();
    scene.add(a.group);
    return a;
  });

  // Pooled 3D Amber Breeze Orbs (18)
  const orbCoreGeo = new THREE.OctahedronGeometry(0.55, 0);
  const orbRingGeo = new THREE.TorusGeometry(0.82, 0.065, 8, 20);
  const orbCoreMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.25,
  });
  const orbRingMat = new THREE.MeshBasicMaterial({
    color: 0x6ee7b7,
    transparent: true,
    opacity: 0.72,
  });
  const orbPool = Array.from({ length: 18 }, () => {
    const g = new THREE.Group();
    const core = new THREE.Mesh(orbCoreGeo, orbCoreMat);
    const ring = new THREE.Mesh(orbRingGeo, orbRingMat);
    g.add(core, ring);
    scene.add(g);
    return { group: g, core, ring };
  });

  // Pre-warm shaders on hardware GPUs (skip on software WebGL per Three.js skill)
  if (!isSoftwareGl) {
    try {
      renderer.compile(scene, camera);
    } catch {
      // Ignore compile warning
    }
  }

  let contextLost = false;
  const onContextLost = (e) => {
    e.preventDefault();
    contextLost = true;
  };
  const onContextRestored = () => {
    contextLost = false;
  };
  renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);
  renderer.domElement.addEventListener('webglcontextrestored', onContextRestored, false);

  let wheelSpinRad = 0;
  let cameraView = 'cockpit'; // 'cockpit' (Driver's Hood View) | 'chase' (Scenic Third-Person)
  let camX = 0;
  let camY = 1.72;
  let camZ = -0.08;
  let camRoll = 0;
  let camFov = 58;
  let disposed = false;

  function setCameraView(nextView = 'cockpit') {
    cameraView = nextView === 'chase' ? 'chase' : 'cockpit';
  }

  function getCameraView() {
    return cameraView;
  }

  // Real-time local clock sky state (defaults to live local time; supports smooth preset transitions)
  let skyModeId = 'auto';
  let customSkyHour = null;
  let displayedHour = getLocalDecimalHour(new Date());
  let skyInitialized = false;
  let lastSkySnapshot = computeCoastalSkyState(displayedHour);
  let lastLocalClockCheckMs = 0;
  let cachedLocalHour = displayedHour;

  function resolveTargetHour(nowMs) {
    if (customSkyHour !== null) return customSkyHour;
    const preset = SKY_MODES.find((m) => m.id === skyModeId);
    if (preset && preset.fixedHour !== null) return preset.fixedHour;
    // Refresh system clock every 1000ms (zero overhead per frame, tracks live minutes smoothly)
    if (nowMs - lastLocalClockCheckMs >= 1000 || !skyInitialized) {
      lastLocalClockCheckMs = nowMs;
      cachedLocalHour = getLocalDecimalHour(new Date());
    }
    return cachedLocalHour;
  }

  function setSkyMode(modeId = 'auto', overrideHour = null, immediate = false) {
    if (overrideHour !== null && Number.isFinite(Number(overrideHour))) {
      skyModeId = 'custom';
      customSkyHour = normalizeHour(overrideHour);
    } else {
      const valid = SKY_MODES.some((m) => m.id === modeId);
      skyModeId = valid ? modeId : 'auto';
      customSkyHour = null;
    }
    if (immediate) {
      skyInitialized = false;
    }
  }

  function getSkySnapshot() {
    return {
      modeId: skyModeId,
      hour: lastSkySnapshot.hour,
      phaseId: lastSkySnapshot.phaseId,
      clockLabel: lastSkySnapshot.clockLabel,
      headlightStrength: lastSkySnapshot.headlightStrength,
      starOpacity: lastSkySnapshot.starOpacity,
      isNightOrEvening: lastSkySnapshot.isNightOrEvening,
    };
  }

  function applySkyAtmosphere(dt, elapsedSec) {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const targetHour = resolveTargetHour(nowMs);
    if (!skyInitialized) {
      displayedHour = targetHour;
      skyInitialized = true;
    } else {
      const deltaH = shortestHourDelta(displayedHour, targetHour);
      if (Math.abs(deltaH) > 0.0005) {
        // Smooth transition when cycling presets or as live clock ticks
        const step = deltaH * (1 - Math.exp(-3.4 * dt));
        displayedHour = normalizeHour(displayedHour + step);
      } else {
        displayedHour = targetHour;
      }
    }

    const sky = computeCoastalSkyState(displayedHour);
    lastSkySnapshot = sky;

    // 1. Update GLSL Sky Dome uniforms (converting sRGB keyframes to linear Three.js Color)
    skyMat.uniforms.uZenithColor.value.setRGB(
      sky.zenithColor[0], sky.zenithColor[1], sky.zenithColor[2], THREE.SRGBColorSpace
    );
    skyMat.uniforms.uMidColor.value.setRGB(
      sky.midSkyColor[0], sky.midSkyColor[1], sky.midSkyColor[2], THREE.SRGBColorSpace
    );
    skyMat.uniforms.uHorizonColor.value.setRGB(
      sky.horizonColor[0], sky.horizonColor[1], sky.horizonColor[2], THREE.SRGBColorSpace
    );
    skyMat.uniforms.uGroundColor.value.setRGB(
      sky.groundGlowColor[0], sky.groundGlowColor[1], sky.groundGlowColor[2], THREE.SRGBColorSpace
    );
    skyMat.uniforms.uCloudColor.value.setRGB(
      sky.cloudColor[0], sky.cloudColor[1], sky.cloudColor[2], THREE.SRGBColorSpace
    );
    skyMat.uniforms.uCloudOpacity.value = sky.cloudOpacity;
    skyMat.uniforms.uSunColor.value.setRGB(
      sky.sunColor[0], sky.sunColor[1], sky.sunColor[2], THREE.SRGBColorSpace
    );
    skyMat.uniforms.uSunGlowStrength.value = sky.sunGlowStrength;
    skyMat.uniforms.uMoonOpacity.value = sky.moonOpacity;
    skyMat.uniforms.uStarOpacity.value = sky.starOpacity;
    skyMat.uniforms.uTime.value = elapsedSec;

    // Celestial unit directions (projected in front of coastal horizon along -Z)
    const sunElevRad = THREE.MathUtils.degToRad(sky.sunElevationDeg);
    _sunDir.set(
      sky.sunAzimuthX * Math.cos(sunElevRad),
      Math.sin(sunElevRad),
      -Math.cos(sunElevRad)
    ).normalize();
    skyMat.uniforms.uSunDir.value.copy(_sunDir);

    const moonElevRad = THREE.MathUtils.degToRad(sky.moonElevationDeg);
    _moonDir.set(
      sky.moonAzimuthX * Math.cos(moonElevRad),
      Math.sin(moonElevRad),
      -Math.cos(moonElevRad)
    ).normalize();
    skyMat.uniforms.uMoonDir.value.copy(_moonDir);

    // 2. Sync Scene Fog, Background, Environment Reflection Intensity & Tone Mapping Exposure
    _targetColor.setRGB(sky.fogColor[0], sky.fogColor[1], sky.fogColor[2], THREE.SRGBColorSpace);
    scene.background.copy(_targetColor);
    scene.fog.color.copy(_targetColor);
    scene.fog.density = sky.fogDensity;
    scene.environmentIntensity = sky.envIntensity;
    renderer.toneMappingExposure = sky.exposure;

    // 3. Sync Hemisphere & Directional Sun/Moon Key Light
    hemiLight.color.setRGB(
      sky.hemiSkyColor[0], sky.hemiSkyColor[1], sky.hemiSkyColor[2], THREE.SRGBColorSpace
    );
    hemiLight.groundColor.setRGB(
      sky.hemiGroundColor[0], sky.hemiGroundColor[1], sky.hemiGroundColor[2], THREE.SRGBColorSpace
    );
    hemiLight.intensity = sky.hemiIntensity;

    sunKeyLight.color.setRGB(
      sky.keyLightColor[0], sky.keyLightColor[1], sky.keyLightColor[2], THREE.SRGBColorSpace
    );
    sunKeyLight.intensity = sky.keyLightIntensity;

    // 4. Sync Ocean Surface, Water Reflection Shimmer & Subtle Coastal Terrain Atmospheric Tint
    oceanMat.color.setRGB(
      sky.oceanColor[0], sky.oceanColor[1], sky.oceanColor[2], THREE.SRGBColorSpace
    );
    sunReflectMat.color.setRGB(
      sky.shimmerColor[0], sky.shimmerColor[1], sky.shimmerColor[2], THREE.SRGBColorSpace
    );
    sunReflectMat.opacity = sky.shimmerOpacity;
    terrainMat.color.setRGB(sky.terrainTint[0], sky.terrainTint[1], sky.terrainTint[2]);

    // 5. Sync Sun & Moon Discs visibility & color
    sunDiskMat.color.setRGB(
      sky.sunColor[0], sky.sunColor[1], sky.sunColor[2], THREE.SRGBColorSpace
    );
    sunDiskMat.opacity = sky.sunDiskOpacity;
    sunDisk.visible = sky.sunDiskOpacity > 0.02;

    moonDiskMat.opacity = sky.moonOpacity;
    moonDisk.visible = sky.moonOpacity > 0.02;

    // 6. Evening/Night Convertible Headlights & Checkpoint Glow Boost
    const hl = sky.headlightStrength;
    car.headlightMat.emissiveIntensity = 0.45 + hl * 2.95;
    car.headlightBeamMat.opacity = hl * 0.78;
    car.headlightBeamGroup.visible = hl > 0.02;
    car.headlightPoolLight.intensity = hl * 12.5;
    orbCoreMat.emissiveIntensity = 1.35 * sky.archEmissiveBoost;

    return sky;
  }

  function resize(nextW, nextH) {
    if (disposed) return;
    width = Math.max(320, Math.round(nextW || containerEl.clientWidth || 1280));
    height = Math.max(240, Math.round(nextH || containerEl.clientHeight || 720));
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
  }

  /**
   * Update curved highway ribbon, coastal cliffs, instanced palms, car kinematics, and chase camera.
   * World Z maps forward motion onto negative Three.js Z relative to the player (`localZ = -(worldZ - distanceM)`).
   */
  function updateAndRender(renderState, dtSec = 0.016) {
    if (disposed || contextLost || !renderState) return;
    const dt = Math.min(0.05, Math.max(0.001, Number(dtSec) || 0.016));
    const dist = renderState.distanceM || 0;
    const carCenterRoadX = roadCenterAt(dist);
    const carWorldX = carCenterRoadX + (renderState.laneX || 0);
    const roadSlope = roadSlopeAt(dist);
    const elapsed = renderState.elapsedSec || 0;
    const sky = applySkyAtmosphere(dt, elapsed);

    // 1. Update Curved Highway Ribbon, Left Beach Embankment & Right Terracotta Cliffs
    const roadPosAttr = roadGeo.attributes.position;
    const roadUvAttr = roadGeo.attributes.uv;
    const terrPosAttr = terrainGeo.attributes.position;
    const terrColAttr = terrainGeo.attributes.color;
    const beachPosAttr = beachGeo.attributes.position;
    const beachColAttr = beachGeo.attributes.color;
    const uvScroll = dist * 0.14;

    for (let i = 0; i <= ROAD_SEGMENTS; i += 1) {
      const localAhead = -18 + i * ROAD_STEP_M; // -18m behind camera to +210m ahead
      const worldZ = dist + localAhead;
      const centerX = roadCenterAt(worldZ) - carCenterRoadX;
      const threeZ = -localAhead;

      roadPosAttr.setXYZ(i * 2, centerX - ROAD_HALF_W, 0.01, threeZ);
      roadPosAttr.setXYZ(i * 2 + 1, centerX + ROAD_HALF_W, 0.01, threeZ);

      const vCoord = localAhead * 0.14 + uvScroll;
      roadUvAttr.setXY(i * 2, 0, vCoord);
      roadUvAttr.setXY(i * 2 + 1, 1, vCoord);

      // Left-flank warm golden beach sloping into ocean surf (linear RGB calibrated for ACESFilmic)
      const bIdx = i * 3;
      beachPosAttr.setXYZ(bIdx + 0, centerX - ROAD_HALF_W - 8.5, -0.78, threeZ);
      beachPosAttr.setXYZ(bIdx + 1, centerX - ROAD_HALF_W - 3.6, -0.14, threeZ);
      beachPosAttr.setXYZ(bIdx + 2, centerX - ROAD_HALF_W + 0.08, -0.02, threeZ);
      beachColAttr.setXYZ(bIdx + 0, 0.56, 0.42, 0.26); // warm wet shoreline sand
      beachColAttr.setXYZ(bIdx + 1, 0.66, 0.48, 0.28); // sunlit golden beach
      beachColAttr.setXYZ(bIdx + 2, 0.52, 0.38, 0.24); // coastal curb shoulder

      // Right-flank sunlit sand verge -> coastal dune -> warm terracotta sandstone cliff ridge
      const hillWave = 4.8 + Math.sin(worldZ * 0.032) * 3.4 + Math.cos(worldZ * 0.017) * 2.4;
      const baseIdx = i * 4;
      terrPosAttr.setXYZ(baseIdx + 0, centerX + ROAD_HALF_W - 0.08, -0.02, threeZ);
      terrPosAttr.setXYZ(baseIdx + 1, centerX + ROAD_HALF_W + 7.5, 0.42, threeZ);
      terrPosAttr.setXYZ(baseIdx + 2, centerX + ROAD_HALF_W + 22, hillWave, threeZ);
      terrPosAttr.setXYZ(baseIdx + 3, centerX + ROAD_HALF_W + 58, hillWave * 2.1 + 5.5, threeZ);

      // Linear RGB terracotta sandstone gradient (rich Big Sur golden hour, never washed out)
      terrColAttr.setXYZ(baseIdx + 0, 0.58, 0.41, 0.23); // golden sand verge
      terrColAttr.setXYZ(baseIdx + 1, 0.46, 0.31, 0.17); // coastal sage-dune
      terrColAttr.setXYZ(baseIdx + 2, 0.44, 0.2, 0.12); // warm terracotta cliff
      terrColAttr.setXYZ(baseIdx + 3, 0.31, 0.13, 0.1); // deep sunset ridge
    }
    roadPosAttr.needsUpdate = true;
    roadUvAttr.needsUpdate = true;
    roadGeo.computeVertexNormals();
    beachPosAttr.needsUpdate = true;
    beachColAttr.needsUpdate = true;
    beachGeo.computeVertexNormals();
    terrPosAttr.needsUpdate = true;
    terrColAttr.needsUpdate = true;
    terrainGeo.computeVertexNormals();

    // 2. Update Instanced Palm Trees & Ocean Boardwalk Guard Posts (seamless modulo wrap)
    const palmSpan = 210;
    const palmStep = palmSpan / PALM_COUNT;
    for (let i = 0; i < PALM_COUNT; i += 1) {
      const seed = palmSeeds[i];
      const baseTrackZ = Math.floor(dist / palmSpan) * palmSpan + i * palmStep;
      let worldZ = baseTrackZ;
      if (worldZ < dist - 14) worldZ += palmSpan;
      const localAhead = worldZ - dist;
      const centerX = roadCenterAt(worldZ) - carCenterRoadX;
      const px = centerX + seed.side * seed.offset;
      const py = seed.side > 0 ? 0.18 : -0.1;
      const pz = -localAhead;

      _dummy.position.set(px, py, pz);
      _dummy.rotation.set(seed.lean, (i * 1.1) % (Math.PI * 2), seed.lean * seed.side);
      _dummy.scale.setScalar(seed.scale);
      _dummy.updateMatrix();
      palmTrunks.setMatrixAt(i, _dummy.matrix);
      palmCrowns.setMatrixAt(i, _dummy.matrix);
    }
    palmTrunks.instanceMatrix.needsUpdate = true;
    palmCrowns.instanceMatrix.needsUpdate = true;

    const postSpan = 192;
    const postStep = postSpan / POST_COUNT;
    for (let i = 0; i < POST_COUNT; i += 1) {
      let worldZ = Math.floor(dist / postSpan) * postSpan + i * postStep;
      if (worldZ < dist - 12) worldZ += postSpan;
      const localAhead = worldZ - dist;
      const centerX = roadCenterAt(worldZ) - carCenterRoadX;
      _dummy.position.set(centerX - ROAD_HALF_W - 0.55, 0, -localAhead);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      guardPosts.setMatrixAt(i, _dummy.matrix);
    }
    guardPosts.instanceMatrix.needsUpdate = true;

    // 3. Update Pooled Sunbeam Checkpoint Arches
    const checkpoints = renderState.checkpoints || [];
    for (let i = 0; i < archPool.length; i += 1) {
      const arch = archPool[i];
      const cp = checkpoints[i];
      if (!cp) {
        arch.group.visible = false;
        continue;
      }
      const localAhead = cp.z - dist;
      if (localAhead < -12 || localAhead > 210) {
        arch.group.visible = false;
        continue;
      }
      arch.group.visible = true;
      const centerX = roadCenterAt(cp.z) - carCenterRoadX;
      const slopeAtCp = roadSlopeAt(cp.z);
      arch.group.position.set(centerX + cp.laneX, 0, -localAhead);
      arch.group.rotation.y = -Math.atan(slopeAtCp) * 0.7;
      arch.sunCrest.rotation.y = elapsed * 1.8 + i;
      arch.sunCrest.position.y = 6.2 + Math.sin(elapsed * 2.8 + i) * 0.22;

      if (cp.passed) {
        arch.glowArchMat.emissive.setHex(0x34d399);
        arch.glowArchMat.color.setHex(0xa7f3d0);
        arch.glowArchMat.emissiveIntensity = 1.45 * sky.archEmissiveBoost;
        arch.glowArchMat.opacity = Math.max(0.25, 1 - cp.passAnim * 0.7);
      } else {
        arch.glowArchMat.emissive.setHex(0xf59e0b);
        arch.glowArchMat.color.setHex(0xfef08a);
        arch.glowArchMat.emissiveIntensity = 1.45 * sky.archEmissiveBoost;
        arch.glowArchMat.opacity = 0.92;
      }
    }

    // 4. Update Pooled Amber Breeze Orbs
    const orbs = renderState.orbs || [];
    for (let i = 0; i < orbPool.length; i += 1) {
      const orbObj = orbPool[i];
      const data = orbs[i];
      if (!data || data.collected) {
        orbObj.group.visible = false;
        continue;
      }
      const localAhead = data.z - dist;
      if (localAhead < -8 || localAhead > 190) {
        orbObj.group.visible = false;
        continue;
      }
      orbObj.group.visible = true;
      const centerX = roadCenterAt(data.z) - carCenterRoadX;
      orbObj.group.position.set(
        centerX + data.laneX,
        1.15 + Math.sin(elapsed * 3.1 + i * 0.7) * 0.2,
        -localAhead
      );
      orbObj.core.rotation.y = elapsed * 2.1 + i;
      orbObj.ring.rotation.x = Math.PI * 0.35;
      orbObj.ring.rotation.z = elapsed * 1.5 + i;
    }

    // 5. Update Sculpted 12-Part Coastal Convertible Kinematics
    const carLocalX = renderState.laneX || 0;
    const steer = renderState.steerAngle || 0;
    car.carGroup.position.set(carLocalX, 0, 0);
    // Gentle yaw into steering direction & subtle chassis body roll
    car.carGroup.rotation.y = -steer * 0.16;
    car.bodyRig.rotation.z = steer * 0.055;
    car.bodyRig.position.y = Math.sin(elapsed * 9.5) * 0.015; // subtle suspension hum

    // Miniature cockpit steering wheel rotates directly with player's air wheel!
    car.wheelPivot.rotation.z = -steer * 1.05;

    // Spin all 4 tires & turn front 2 wheels
    wheelSpinRad += ((renderState.speedMps || 24) / 0.36) * dt;
    for (let i = 0; i < car.wheelMeshes.length; i += 1) {
      car.wheelMeshes[i].rotation.x = -wheelSpinRad;
    }
    for (let i = 0; i < car.frontSteerPivots.length; i += 1) {
      car.frontSteerPivots[i].rotation.y = -steer * 0.32;
    }

    // Ruby brake lights intensify during soft-fist brake + warm evening baseline; golden ribbons shimmer during boost
    car.tailLightMat.emissiveIntensity =
      0.65 + sky.headlightStrength * 0.75 + (renderState.brakeFactor || 0) * 2.4;
    car.boostAuraMat.opacity = (renderState.boostFactor || 0) * 0.58;
    car.boostAura.scale.set(1, 1, 0.85 + (renderState.boostFactor || 0) * 0.55);

    // 6. Smooth Damped Driver Cockpit / Scenic Chase Camera
    const isCockpit = cameraView === 'cockpit';
    car.rearCabinGroup.visible = !isCockpit;
    car.windshieldGroup.visible = !isCockpit;
    car.wheelPivot.visible = !isCockpit;

    const targetCamX = isCockpit
      ? carLocalX + roadSlope * 0.25
      : carLocalX * 0.72 + roadSlope * 1.8;
    const targetCamY = isCockpit ? 1.66 : 3.35;
    const targetCamZ = isCockpit ? 0.68 : 8.3;
    const targetRoll = isCockpit ? -steer * 0.042 : -steer * 0.032;
    const targetFov =
      (isCockpit ? 60 : 54) +
      (renderState.boostFactor || 0) * 5.5 -
      (renderState.brakeFactor || 0) * 2.0;

    camX = THREE.MathUtils.damp(camX, targetCamX, isCockpit ? 9.0 : 5.2, dt);
    camY = THREE.MathUtils.damp(camY, targetCamY, 6.5, dt);
    camZ = THREE.MathUtils.damp(camZ, targetCamZ, 6.5, dt);
    camRoll = THREE.MathUtils.damp(camRoll, targetRoll, 5.2, dt);
    camFov = THREE.MathUtils.damp(camFov, targetFov, 4.2, dt);
    if (Math.abs(camera.fov - camFov) > 0.05) {
      camera.fov = camFov;
      camera.updateProjectionMatrix();
    }

    camera.position.set(camX, camY, camZ);
    const lookAheadX = isCockpit
      ? roadCenterAt(dist + 30) - carCenterRoadX + carLocalX * 0.75 + steer * 2.2
      : roadCenterAt(dist + 26) - carCenterRoadX + carLocalX * 0.35;
    const lookAheadY = isCockpit ? 1.18 : 0.85;
    const lookAheadZ = isCockpit ? -30 : -24;
    _vec3A.set(lookAheadX, lookAheadY, lookAheadZ);
    camera.lookAt(_vec3A);
    camera.rotation.z += camRoll;

    // Anchor sky dome, dynamic celestial sun/moon discs, ocean shimmer, and key light relative to camera
    skyDome.position.copy(camera.position);

    const celestialDist = 265;
    if (sunDisk.visible) {
      sunDisk.position.set(
        camera.position.x + _sunDir.x * celestialDist,
        camera.position.y + _sunDir.y * celestialDist,
        camera.position.z + _sunDir.z * celestialDist
      );
      sunDisk.lookAt(camera.position);
    }
    if (moonDisk.visible) {
      moonDisk.position.set(
        camera.position.x + _moonDir.x * celestialDist,
        camera.position.y + _moonDir.y * celestialDist,
        camera.position.z + _moonDir.z * celestialDist
      );
      moonDisk.lookAt(camera.position);
    }

    const activeShimmerAz = sky.moonOpacity > sky.sunDiskOpacity ? sky.moonAzimuthX : sky.sunAzimuthX;
    sunReflectPlane.position.x = camera.position.x + Math.min(-18, activeShimmerAz * 140 - 16);
    oceanPlane.position.x = camera.position.x - 165;

    // Orient directional key light along the active sun or moon arc (keeps ground shadows crisp)
    const activeLightDir = sky.moonOpacity > sky.sunDiskOpacity ? _moonDir : _sunDir;
    _vec3B.set(carWorldX - carCenterRoadX, 0, 0);
    sunKeyLight.position.set(
      _vec3B.x + activeLightDir.x * 80,
      Math.max(18, activeLightDir.y * 85),
      activeLightDir.z * 70
    );
    sunKeyLight.target.position.set(_vec3B.x, 0, -14);
    sunKeyLight.target.updateMatrixWorld();

    renderer.render(scene, camera);
  }

  /**
   * Software-WebGL fence-sync pacing helper (prevents starving main thread on SwiftShader/llvmpipe).
   */
  function scheduleAfterDraw(cb) {
    if (disposed) return 0;
    if (!isSoftwareGl) {
      return requestAnimationFrame(cb);
    }
    const gl = renderer.getContext();
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          window.setTimeout(cb, 80);
        }
      };
      return window.setTimeout(poll, 6);
    }
    return window.setTimeout(cb, 80);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
    renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

    scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if (m.map) m.map.dispose();
          m.dispose();
        });
      }
    });
    envTex.dispose();
    asphaltTex.dispose();
    sunGlowTex.dispose();
    moonDiskTex.dispose();
    shimmerTex.dispose();
    car.headlightBeamTex.dispose();
    renderer.dispose();
    if (renderer.domElement.parentNode === containerEl) {
      containerEl.removeChild(renderer.domElement);
    }
  }

  return {
    isSoftwareGl,
    resize,
    updateAndRender,
    setSkyMode,
    getSkySnapshot,
    setCameraView,
    getCameraView,
    scheduleAfterDraw,
    dispose,
  };
}
