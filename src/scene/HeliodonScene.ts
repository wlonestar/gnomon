import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  computeDaySummary,
  computeGnomonShadowTip,
  computeSolarPosition,
  daysInYear,
  DEG2RAD,
  equationOfTimeMinutes,
  formatSolarTime,
  getCurrentYear,
  normalizeHour,
  sampleAnnualHourLoop,
  sampleDailyPath,
  type SolarPosition,
} from '../solar/astronomy';
import { getSolarTermDetents } from '../solar/presets';
import {
  createCompassDialTexture,
  createDraftingSprite,
  type CompassDialHandle,
  type DraftingSpriteHandle,
} from './dialTexture';

export type CameraPreset = 'perspective' | 'elevation' | 'plan';
export type SubjectMode = 'pavilion' | 'gnomon';

export interface HeliodonState {
  year?: number;
  latitude: number;
  dayOfYear: number;
  solarHour: number;
  meanSolarHour?: number;
  subjectMode: SubjectMode;
  showAnalemma: boolean;
  showProtractor: boolean;
  showSolarBand: boolean;
}

const DOME_RADIUS = 10;
const GNOMON_HEIGHT = 2.0;

// Pearlescent daylight Liquid Glass palette
const COLORS = {
  skyZenithDay: 0xcbe0f8,
  skyHorizonDay: 0xf4f8fe,
  skyZenithTwilight: 0xd9dce8,
  skyHorizonTwilight: 0xf9e9db,
  skyZenithNight: 0xb7c9e2,
  skyHorizonNight: 0xdce6f4,
  inkDome: 0x334763,
  inkSubtle: 0x5c6f89,
  summer: 0xe04e26,
  equinox: 0x1f8f72,
  winter: 0x2374e1,
  currentDay: 0xf06818,
  currentNight: 0x6c7c92,
  sunCore: 0xffd77e,
  sunRim: 0xef5d1a,
  bandFill: 0xf0aa5a,
  altWedge: 0xf07424,
  azWedge: 0x2c7be5,
  analemma: 0x5b687c,
  shadowTrace: 0x29466a,
  brass: 0xc59a45,
  bronze: 0x4b586b,
  plaster: 0xf9fbff,
  plasterTrim: 0xe2eaf5,
  courtyardPlinth: 0xe9f0f9,
} as const;

interface CameraTarget {
  pos: THREE.Vector3;
  lookAt: THREE.Vector3;
}

const CAMERA_PRESETS: Record<CameraPreset, CameraTarget> = {
  perspective: {
    pos: new THREE.Vector3(17.2, 12.8, 18.8),
    lookAt: new THREE.Vector3(0, 2.2, 0),
  },
  elevation: {
    pos: new THREE.Vector3(28.5, 5.2, 0.01),
    lookAt: new THREE.Vector3(0, 3.8, 0),
  },
  plan: {
    pos: new THREE.Vector3(0.01, 32.0, 2.0),
    lookAt: new THREE.Vector3(0, 0, 0),
  },
};

function disposeGroup(group: THREE.Group): void {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    child.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.LineSegments) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      } else if (obj instanceof THREE.Sprite) {
        if (obj.material.map) obj.material.map.dispose();
        obj.material.dispose();
      }
    });
  }
}

export class HeliodonScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;

  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;

  private pavilionGroup: THREE.Group;
  private gnomonGroup: THREE.Group;

  // Dynamic geometry groups
  private seasonalBandGroup = new THREE.Group();
  private referenceArcsGroup = new THREE.Group();
  private currentDayArcGroup = new THREE.Group();
  private analemmaGroup = new THREE.Group();
  private shadowTraceGroup = new THREE.Group();
  private protractorGroup = new THREE.Group();

  // Persistent live sun + ray objects
  private sunGroup = new THREE.Group();
  private sunCoreMesh!: THREE.Mesh;
  private sunHaloMesh!: THREE.Mesh;
  private sunNightRing!: THREE.LineLoop;
  private primaryRayLine!: THREE.Line;
  private gnomonShadowRayLine!: THREE.Line;
  private groundShadowTipDot!: THREE.Mesh;
  private groundAzimuthLine!: THREE.Line;
  private verticalDropLine!: THREE.Line;
  private rayArrowGroup = new THREE.Group();

  // Persistent 3D sprites for live angle readouts & static tags
  private altBadge = createDraftingSprite({ text: 'α 0.0°', accentColor: '#e04e26', scale: 0.009 });
  private azBadge = createDraftingSprite({ text: 'A 180.0°', accentColor: '#2374e1', scale: 0.0085 });
  private shadowBadge = createDraftingSprite({ text: '1.00×', accentColor: '#29466a', scale: 0.0082 });
  private dialHandle!: CompassDialHandle;
  private zenithTag!: DraftingSpriteHandle;

  // Atmospheric sky gradient dome uniforms (refracts gently through Liquid Glass panels)
  private skyUniforms = {
    uZenithColor: { value: new THREE.Color(COLORS.skyZenithDay) },
    uHorizonColor: { value: new THREE.Color(COLORS.skyHorizonDay) },
    uSunGlowColor: { value: new THREE.Color(0xfff1d6) },
    uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.5) },
    uSunStrength: { value: 0.28 },
  };
  private skyZenithTarget = new THREE.Color(COLORS.skyZenithDay);
  private skyHorizonTarget = new THREE.Color(COLORS.skyHorizonDay);
  private skyGlowStrengthTarget = 0.28;

  // Caching to avoid redundant geometry rebuilds during high-FPS scrub (null = never built yet)
  private lastLatForSeason: number | null = null;
  private lastYearForSeason: number | null = null;
  private lastLatForDay: number | null = null;
  private lastDayForDay: number | null = null;
  private lastYearForDay: number | null = null;
  private lastLatForAnalemma: number | null = null;
  private lastMeanHourForAnalemma: number | null = null;
  private lastYearForAnalemma: number | null = null;

  // Smooth camera transition state
  private cameraLerp: { targetPos: THREE.Vector3; targetLook: THREE.Vector3; active: boolean } = {
    targetPos: new THREE.Vector3(),
    targetLook: new THREE.Vector3(),
    active: false,
  };

  private resizeObserver: ResizeObserver;
  private lastCanvasWidth = 0;
  private lastCanvasHeight = 0;
  private rafId = 0;
  private destroyed = false;

  constructor(container: HTMLElement) {
    this.container = container;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(COLORS.skyHorizonDay);

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 180);
    this.camera.position.copy(CAMERA_PRESETS.perspective.pos);
    this.applyCameraFraming(width, height);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.lastCanvasWidth = width;
    this.lastCanvasHeight = height;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.minDistance = 8.5;
    this.controls.maxDistance = 42;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.target.copy(CAMERA_PRESETS.perspective.lookAt);
    this.controls.addEventListener('start', () => {
      this.cameraLerp.active = false;
    });

    // Lighting (calibrated for luminous alabaster pavilion vs cool azure architectural shadows)
    this.hemiLight = new THREE.HemisphereLight(0xf6faff, 0xc3d3e8, 0.76);
    this.scene.add(this.hemiLight);

    this.fillLight = new THREE.DirectionalLight(0xdcebff, 0.28);
    this.fillLight.position.set(-14, 12, -10);
    this.scene.add(this.fillLight);

    this.sunLight = new THREE.DirectionalLight(0xfff5e2, 2.45);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 48;
    const d = 11.5;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Build atmospheric sky dome & static instrument elements
    this.buildSkyAtmosphere();
    this.buildBaseInstrument();
    this.buildCelestialDomeWireframe();

    this.gnomonGroup = this.buildGnomon();
    this.scene.add(this.gnomonGroup);

    this.pavilionGroup = this.buildArchitecturalPavilion();
    this.scene.add(this.pavilionGroup);

    this.buildLiveSunAndRays();

    // Add dynamic groups
    this.scene.add(this.seasonalBandGroup);
    this.scene.add(this.referenceArcsGroup);
    this.scene.add(this.currentDayArcGroup);
    this.scene.add(this.analemmaGroup);
    this.scene.add(this.shadowTraceGroup);
    this.scene.add(this.protractorGroup);
    this.scene.add(this.sunGroup);
    this.scene.add(this.rayArrowGroup);
    this.scene.add(this.altBadge.sprite);
    this.scene.add(this.azBadge.sprite);
    this.scene.add(this.shadowBadge.sprite);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    // Repaint all 3D canvas textures once web fonts finish loading so 3D labels match DOM typography
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (this.destroyed) return;
        this.dialHandle.redraw();
        this.zenithTag.redraw();
        this.altBadge.redraw();
        this.azBadge.redraw();
        this.shadowBadge.redraw();
        if (this.lastLatForSeason !== null && this.lastYearForSeason !== null) {
          this.rebuildSeasonalGeometry(this.lastLatForSeason, this.lastYearForSeason);
        }
        if (
          this.lastLatForDay !== null &&
          this.lastDayForDay !== null &&
          this.lastYearForDay !== null
        ) {
          this.rebuildCurrentDayGeometry(this.lastLatForDay, this.lastDayForDay, this.lastYearForDay);
        }
      });
    }

    this.animate();
  }

  /**
   * Smooth atmospheric sky dome with solar scatter so floating Liquid Glass panels
   * refract a live luminous gradient that responds gently to sun altitude.
   */
  private buildSkyAtmosphere(): void {
    const skyGeo = new THREE.SphereGeometry(95, 48, 32);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: this.skyUniforms,
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uZenithColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunGlowColor;
        uniform vec3 uSunDir;
        uniform float uSunStrength;
        varying vec3 vWorldDir;
        void main() {
          float h = clamp(vWorldDir.y, -0.15, 1.0);
          float t = pow(clamp((h + 0.08) / 1.08, 0.0, 1.0), 0.62);
          vec3 col = mix(uHorizonColor, uZenithColor, t);
          float sunDot = max(dot(normalize(vWorldDir), normalize(uSunDir)), 0.0);
          float halo = pow(sunDot, 5.0) * uSunStrength;
          col = mix(col, uSunGlowColor, clamp(halo, 0.0, 0.55));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    skyMesh.renderOrder = -10;
    this.scene.add(skyMesh);
  }

  private buildBaseInstrument(): void {
    // Matte ceramic circular compass & shadow-ratio plate
    this.dialHandle = createCompassDialTexture({
      domeRadius: DOME_RADIUS,
      gnomonHeight: GNOMON_HEIGHT,
    });

    const dialGeo = new THREE.CircleGeometry(DOME_RADIUS + 0.42, 128);
    const dialMat = new THREE.MeshStandardMaterial({
      map: this.dialHandle.texture,
      roughness: 0.88,
      metalness: 0.02,
    });
    const dialMesh = new THREE.Mesh(dialGeo, dialMat);
    dialMesh.rotation.x = -Math.PI / 2;
    dialMesh.position.y = 0;
    dialMesh.receiveShadow = true;
    this.scene.add(dialMesh);

    // Machined satin silver-titanium instrument plinth
    const plinthGeo = new THREE.CylinderGeometry(DOME_RADIUS + 0.44, DOME_RADIUS + 0.56, 0.28, 128);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0xdde5f0,
      roughness: 0.62,
      metalness: 0.14,
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = -0.145;
    plinth.receiveShadow = true;
    this.scene.add(plinth);

    // Anodized slate-silver bevel collar around plate perimeter
    const rimGeo = new THREE.TorusGeometry(DOME_RADIUS + 0.43, 0.032, 12, 128);
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0x7b899e,
      roughness: 0.36,
      metalness: 0.45,
    });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.005;
    this.scene.add(rim);

    // Soft translucent horizon haze apron blending the instrument into the atmospheric sky
    const tableGeo = new THREE.CircleGeometry(54, 64);
    const tableMat = new THREE.MeshBasicMaterial({
      color: 0xe6effa,
      transparent: true,
      opacity: 0.42,
    });
    const table = new THREE.Mesh(tableGeo, tableMat);
    table.rotation.x = -Math.PI / 2;
    table.position.y = -0.3;
    this.scene.add(table);
  }

  private buildCelestialDomeWireframe(): void {
    const group = new THREE.Group();

    // Horizon ring (0 deg)
    const makeAltitudeRing = (altDeg: number, opacity: number) => {
      const altRad = altDeg * DEG2RAD;
      const r = DOME_RADIUS * Math.cos(altRad);
      const y = DOME_RADIUS * Math.sin(altRad);
      const pts: THREE.Vector3[] = [];
      const segments = 120;
      for (let i = 0; i <= segments; i++) {
        const theta = (i / segments) * Math.PI * 2;
        pts.push(new THREE.Vector3(r * Math.sin(theta), y, -r * Math.cos(theta)));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color: COLORS.inkDome,
        transparent: true,
        opacity,
      });
      return new THREE.Line(geo, mat);
    };

    group.add(makeAltitudeRing(0, 0.34));
    [15, 30, 45, 60, 75].forEach((alt) => {
      group.add(makeAltitudeRing(alt, alt === 45 ? 0.16 : 0.095));
    });

    // Meridian and azimuth ribs (N-S, E-W prominent, 30-deg secondary)
    for (let azDeg = 0; azDeg < 180; azDeg += 30) {
      const azRad = azDeg * DEG2RAD;
      const isCardinal = azDeg === 0 || azDeg === 90;
      const pts: THREE.Vector3[] = [];
      const segs = 72;
      for (let i = 0; i <= segs; i++) {
        const t = (i / segs) * Math.PI; // 0 to PI over the top
        const horiz = DOME_RADIUS * Math.cos(t);
        const y = DOME_RADIUS * Math.sin(t);
        pts.push(new THREE.Vector3(horiz * Math.sin(azRad), y, -horiz * Math.cos(azRad)));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color: COLORS.inkDome,
        transparent: true,
        opacity: isCardinal ? 0.22 : 0.085,
      });
      group.add(new THREE.Line(geo, mat));
    }

    // Zenith crosshair at (0, DOME_RADIUS, 0)
    const zCrossPts = [
      new THREE.Vector3(-0.32, DOME_RADIUS, 0),
      new THREE.Vector3(0.32, DOME_RADIUS, 0),
      new THREE.Vector3(0, DOME_RADIUS, -0.32),
      new THREE.Vector3(0, DOME_RADIUS, 0.32),
    ];
    const zCrossGeo = new THREE.BufferGeometry().setFromPoints(zCrossPts);
    const zCrossMat = new THREE.LineBasicMaterial({
      color: COLORS.inkDome,
      transparent: true,
      opacity: 0.45,
    });
    group.add(new THREE.LineSegments(zCrossGeo, zCrossMat));

    this.zenithTag = createDraftingSprite({
      text: '90°',
      accentColor: '#5c6f89',
      scale: 0.0074,
    });
    this.zenithTag.sprite.position.set(0, DOME_RADIUS + 0.55, 0);
    group.add(this.zenithTag.sprite);

    this.scene.add(group);
  }

  private buildGnomon(): THREE.Group {
    const group = new THREE.Group();

    const brassMat = new THREE.MeshStandardMaterial({
      color: COLORS.brass,
      roughness: 0.38,
      metalness: 0.62,
    });
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: COLORS.bronze,
      roughness: 0.55,
      metalness: 0.4,
    });

    // Machined bronze base pedestal at exact origin
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.08, 32), bronzeMat);
    base.position.y = 0.04;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    // Calibrated vertical gnomon rod of exact height GNOMON_HEIGHT = 2.0
    const rod = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.044, GNOMON_HEIGHT - 0.06, 20),
      brassMat
    );
    rod.position.y = (GNOMON_HEIGHT - 0.06) / 2 + 0.03;
    rod.castShadow = true;
    rod.receiveShadow = true;
    group.add(rod);

    // Calibration collars at 0.5H and 1.0H
    for (const h of [0.5, 1.0, 1.5]) {
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.025, 20), bronzeMat);
      collar.position.y = h;
      collar.castShadow = true;
      group.add(collar);
    }

    // Finial tip centered at exact (0, GNOMON_HEIGHT, 0)
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.068, 20, 16), brassMat);
    finial.position.y = GNOMON_HEIGHT;
    finial.castShadow = true;
    group.add(finial);

    return group;
  }

  /**
   * Minimalist museum-grade architectural study pavilion offset on the west side of the terrace,
   * leaving the central gnomon at (0,0,0) completely unobstructed for exact L/H readings while
   * demonstrating south/north overhang shading, window aperture light penetration, and massing shadows.
   */
  private buildArchitecturalPavilion(): THREE.Group {
    const group = new THREE.Group();
    // Placed neatly at x = -3.1, z = -0.35 so center gnomon shadow & protractor stay 100% clear
    group.position.set(-3.1, 0, -0.35);

    const plasterMat = new THREE.MeshStandardMaterial({
      color: COLORS.plaster,
      roughness: 0.88,
      metalness: 0.02,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: COLORS.plasterTrim,
      roughness: 0.82,
      metalness: 0.04,
    });
    const plinthMat = new THREE.MeshStandardMaterial({
      color: COLORS.courtyardPlinth,
      roughness: 0.9,
      metalness: 0.02,
    });
    const accentWallMat = new THREE.MeshStandardMaterial({
      color: 0xebf1f9,
      roughness: 0.86,
      metalness: 0.03,
    });

    const addBox = (
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      mat: THREE.Material
    ) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      return mesh;
    };

    // Stepped courtyard plinth
    addBox(2.5, 0.12, 3.0, 0, 0.06, 0, plinthMat);

    // Main sunlit hall volume with open south/east window gallery (shows sunlight depth inside!)
    // Rear solid west wall
    addBox(0.18, 1.48, 2.35, -0.92, 0.12 + 0.74, -0.05, plasterMat);
    // North solid wall
    addBox(1.82, 1.48, 0.18, -0.1, 0.12 + 0.74, -1.14, plasterMat);
    // South wall with deep window sill & lintel (lets low winter light stream onto floor!)
    addBox(1.82, 0.42, 0.18, -0.1, 0.12 + 0.21, 1.04, plasterMat);
    addBox(1.82, 0.26, 0.18, -0.1, 0.12 + 1.35, 1.04, plasterMat);
    // Corner mullion & east colonnade pillars
    addBox(0.14, 1.48, 0.14, 0.74, 0.12 + 0.74, 1.04, trimMat);
    addBox(0.14, 1.48, 0.14, 0.74, 0.12 + 0.74, 0.0, trimMat);
    addBox(0.14, 1.48, 0.14, 0.74, 0.12 + 0.74, -1.14, trimMat);

    // Cantilevered architectural roof slab with deep South & East brise-soleil overhang
    addBox(2.45, 0.14, 2.86, 0.02, 0.12 + 1.55, 0.08, trimMat);

    // Clerestory light monitor box on roof (gives distinct architectural silhouette & shadow)
    addBox(0.86, 0.42, 1.15, -0.35, 0.12 + 1.83, -0.25, accentWallMat);
    addBox(0.98, 0.08, 1.28, -0.35, 0.12 + 2.08, -0.25, trimMat);

    // Slender free-standing courtyard screen wall (casts clean linear shadow lines)
    addBox(0.12, 0.85, 1.15, 0.74, 0.12 + 0.425, -0.58, accentWallMat);

    return group;
  }

  private buildLiveSunAndRays(): void {
    // Glowing solar disc core
    const coreGeo = new THREE.SphereGeometry(0.34, 32, 24);
    const coreMat = new THREE.MeshBasicMaterial({ color: COLORS.sunCore });
    this.sunCoreMesh = new THREE.Mesh(coreGeo, coreMat);
    this.sunGroup.add(this.sunCoreMesh);

    // Architectural concentric ring halo around the sun
    const haloGeo = new THREE.RingGeometry(0.42, 0.56, 40);
    const haloMat = new THREE.MeshBasicMaterial({
      color: COLORS.sunRim,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
    });
    this.sunHaloMesh = new THREE.Mesh(haloGeo, haloMat);
    this.sunGroup.add(this.sunHaloMesh);

    // Wireframe indicator ring when sun is below the horizon
    const ringPts: THREE.Vector3[] = [];
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      ringPts.push(new THREE.Vector3(Math.cos(a) * 0.38, Math.sin(a) * 0.38, 0));
    }
    this.sunNightRing = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(ringPts),
      new THREE.LineBasicMaterial({ color: COLORS.currentNight, transparent: true, opacity: 0.65 })
    );
    this.sunNightRing.visible = false;
    this.sunGroup.add(this.sunNightRing);

    // Primary sun ray from sun orb to origin (0, 0, 0)
    const rayGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 1, 0),
    ]);
    const rayMat = new THREE.LineBasicMaterial({
      color: COLORS.currentDay,
      transparent: true,
      opacity: 0.92,
    });
    this.primaryRayLine = new THREE.Line(rayGeo, rayMat);
    this.scene.add(this.primaryRayLine);

    // Dashed drafting line from gnomon top (0, H, 0) to ground shadow tip
    const gRayGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, GNOMON_HEIGHT, 0),
      new THREE.Vector3(0, 0, 0),
    ]);
    const gRayMat = new THREE.LineDashedMaterial({
      color: COLORS.shadowTrace,
      dashSize: 0.22,
      gapSize: 0.14,
      transparent: true,
      opacity: 0.75,
    });
    this.gnomonShadowRayLine = new THREE.Line(gRayGeo, gRayMat);
    this.scene.add(this.gnomonShadowRayLine);

    // Shadow tip marker on ground plate
    this.groundShadowTipDot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.03, 20),
      new THREE.MeshBasicMaterial({ color: COLORS.shadowTrace })
    );
    this.groundShadowTipDot.position.y = 0.02;
    this.scene.add(this.groundShadowTipDot);

    // Ground horizontal azimuth projection line (from origin to sun footprint on horizon)
    const azGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.03, 0),
      new THREE.Vector3(0, 0.03, 1),
    ]);
    const azMat = new THREE.LineBasicMaterial({
      color: COLORS.azWedge,
      transparent: true,
      opacity: 0.65,
    });
    this.groundAzimuthLine = new THREE.Line(azGeo, azMat);
    this.scene.add(this.groundAzimuthLine);

    // Vertical plumb line dropping from sun on dome down to ground azimuth footprint
    const dropGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 1, 0),
    ]);
    const dropMat = new THREE.LineDashedMaterial({
      color: COLORS.inkSubtle,
      dashSize: 0.22,
      gapSize: 0.18,
      transparent: true,
      opacity: 0.55,
    });
    this.verticalDropLine = new THREE.Line(dropGeo, dropMat);
    this.scene.add(this.verticalDropLine);

    // Subtle directional chevrons/cones along the main sunlight ray showing light travel direction
    const coneGeo = new THREE.ConeGeometry(0.11, 0.34, 12);
    const coneMat = new THREE.MeshBasicMaterial({
      color: COLORS.currentDay,
      transparent: true,
      opacity: 0.85,
    });
    for (let i = 0; i < 3; i++) {
      const cone = new THREE.Mesh(coneGeo, coneMat);
      this.rayArrowGroup.add(cone);
    }
  }

  /**
   * Rebuilds the solstice/equinox reference arcs and translucent annual solar band when latitude or year changes.
   */
  private rebuildSeasonalGeometry(latitude: number, year: number): void {
    disposeGroup(this.seasonalBandGroup);
    disposeGroup(this.referenceArcsGroup);

    const terms = getSolarTermDetents(year, 'UTC');
    const vernalDay = terms.find((t) => t.id === 'vernal')?.dayOfYear ?? 80;
    const summerDay = terms.find((t) => t.id === 'summer')?.dayOfYear ?? 172;
    const winterDay = terms.find((t) => t.id === 'winter')?.dayOfYear ?? 355;
    const yearLen = daysInYear(year);

    const summerPath = sampleDailyPath(latitude, summerDay, 144, year);
    const equinoxPath = sampleDailyPath(latitude, vernalDay, 144, year);
    const winterPath = sampleDailyPath(latitude, winterDay, 144, year);

    // 1. Translucent annual solar sweep ribbon between Summer Solstice & Winter Solstice (above horizon)
    const latSteps = 16;
    const hourSteps = 120;
    const positions: number[] = [];
    const indices: number[] = [];

    // Interpolate declination smoothly from winter (-23.44) to summer (+23.44)
    const halfSpan = ((summerDay - winterDay) % yearLen + yearLen) % yearLen;
    const sampleGrid: THREE.Vector3[][] = [];

    for (let j = 0; j <= latSteps; j++) {
      const day = winterDay + (j / latSteps) * halfSpan;
      const row: THREE.Vector3[] = [];
      for (let i = 0; i <= hourSteps; i++) {
        const hour = (i / hourSteps) * 24;
        const p = computeSolarPosition(latitude, day, hour, year);
        row.push(
          new THREE.Vector3(
            p.sceneDir.x * DOME_RADIUS,
            p.sceneDir.y * DOME_RADIUS,
            p.sceneDir.z * DOME_RADIUS
          )
        );
      }
      sampleGrid.push(row);
    }

    // Emit triangles only for quads mostly above horizon (y >= -0.05), clamping bottom cleanly to horizon
    let vertIndex = 0;
    for (let j = 0; j < latSteps; j++) {
      for (let i = 0; i < hourSteps; i++) {
        const p00 = sampleGrid[j][i];
        const p10 = sampleGrid[j][i + 1];
        const p01 = sampleGrid[j + 1][i];
        const p11 = sampleGrid[j + 1][i + 1];
        if (p00.y <= 0 && p10.y <= 0 && p01.y <= 0 && p11.y <= 0) continue;

        const clampToDome = (v: THREE.Vector3) => {
          if (v.y >= 0) return v;
          const horizLen = Math.hypot(v.x, v.z);
          if (horizLen < 1e-5) return new THREE.Vector3(0, 0, 0);
          const scale = DOME_RADIUS / horizLen;
          return new THREE.Vector3(v.x * scale, 0.01, v.z * scale);
        };

        const c00 = clampToDome(p00);
        const c10 = clampToDome(p10);
        const c01 = clampToDome(p01);
        const c11 = clampToDome(p11);

        positions.push(
          c00.x, c00.y, c00.z,
          c10.x, c10.y, c10.z,
          c01.x, c01.y, c01.z,
          c11.x, c11.y, c11.z
        );
        indices.push(vertIndex, vertIndex + 1, vertIndex + 2);
        indices.push(vertIndex + 1, vertIndex + 3, vertIndex + 2);
        vertIndex += 4;
      }
    }

    if (positions.length > 0) {
      const bandGeo = new THREE.BufferGeometry();
      bandGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      bandGeo.setIndex(indices);
      bandGeo.computeVertexNormals();
      const bandMat = new THREE.MeshBasicMaterial({
        color: COLORS.bandFill,
        transparent: true,
        opacity: 0.13,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      this.seasonalBandGroup.add(new THREE.Mesh(bandGeo, bandMat));
    }

    // 2. Crisp reference arcs for Summer Solstice, Equinox, Winter Solstice
    const addReferenceCurve = (
      samples: SolarPosition[],
      color: number,
      dayOpacity: number,
      label?: { text: string; hex: string }
    ) => {
      const aboveSegments: THREE.Vector3[][] = [];
      let currentSeg: THREE.Vector3[] = [];

      for (const s of samples) {
        if (s.sceneDir.y >= -0.002) {
          currentSeg.push(
            new THREE.Vector3(
              s.sceneDir.x * DOME_RADIUS,
              Math.max(0.01, s.sceneDir.y * DOME_RADIUS),
              s.sceneDir.z * DOME_RADIUS
            )
          );
        } else if (currentSeg.length > 1) {
          aboveSegments.push(currentSeg);
          currentSeg = [];
        } else {
          currentSeg = [];
        }
      }
      if (currentSeg.length > 1) aboveSegments.push(currentSeg);

      for (const seg of aboveSegments) {
        const geo = new THREE.BufferGeometry().setFromPoints(seg);
        const mat = new THREE.LineBasicMaterial({
          color,
          transparent: true,
          opacity: dayOpacity,
        });
        this.referenceArcsGroup.add(new THREE.Line(geo, mat));
      }

      // Place subtle seasonal label near solar noon if above horizon
      if (label) {
        const noon = samples[Math.floor(samples.length / 2)];
        if (noon && noon.altitudeDeg > 4) {
          const tag = createDraftingSprite({
            text: label.text,
            accentColor: label.hex,
            scale: 0.0075,
          });
          tag.sprite.position.set(
            noon.sceneDir.x * (DOME_RADIUS + 0.62),
            noon.sceneDir.y * (DOME_RADIUS + 0.62),
            noon.sceneDir.z * (DOME_RADIUS + 0.62)
          );
          this.referenceArcsGroup.add(tag.sprite);
        }
      }
    };

    addReferenceCurve(summerPath, COLORS.summer, 0.72, { text: '夏至', hex: '#e04e26' });
    addReferenceCurve(equinoxPath, COLORS.equinox, 0.58, { text: '春/秋分', hex: '#1f8f72' });
    addReferenceCurve(winterPath, COLORS.winter, 0.72, { text: '冬至', hex: '#2374e1' });
  }

  /**
   * Rebuilds the highlighted current-date solar arc, hourly markers, horizon pins,
   * and ground gnomon shadow-tip hyperbola whenever latitude or dayOfYear changes.
   */
  private rebuildCurrentDayGeometry(latitude: number, dayOfYear: number, year: number): void {
    disposeGroup(this.currentDayArcGroup);
    disposeGroup(this.shadowTraceGroup);

    const path = sampleDailyPath(latitude, dayOfYear, 168, year);
    const summary = computeDaySummary(latitude, dayOfYear, year);

    // Split into above-horizon bold tubes & below-horizon faint arc
    const aboveRuns: THREE.Vector3[][] = [];
    const belowRuns: THREE.Vector3[][] = [];
    let curAbove: THREE.Vector3[] = [];
    let curBelow: THREE.Vector3[] = [];

    for (const p of path) {
      const pt = new THREE.Vector3(
        p.sceneDir.x * DOME_RADIUS,
        p.sceneDir.y * DOME_RADIUS,
        p.sceneDir.z * DOME_RADIUS
      );
      if (p.sceneDir.y >= 0) {
        curAbove.push(pt);
        if (curBelow.length > 1) belowRuns.push(curBelow);
        curBelow = [];
      } else {
        curBelow.push(pt);
        if (curAbove.length > 1) aboveRuns.push(curAbove);
        curAbove = [];
      }
    }
    if (curAbove.length > 1) aboveRuns.push(curAbove);
    if (curBelow.length > 1) belowRuns.push(curBelow);

    for (const run of aboveRuns) {
      if (run.length < 3) continue;
      const curve = new THREE.CatmullRomCurve3(run);
      const tubeGeo = new THREE.TubeGeometry(curve, Math.max(24, run.length), 0.064, 10, false);
      const tubeMat = new THREE.MeshBasicMaterial({ color: COLORS.currentDay });
      this.currentDayArcGroup.add(new THREE.Mesh(tubeGeo, tubeMat));
    }

    for (const run of belowRuns) {
      const geo = new THREE.BufferGeometry().setFromPoints(run);
      const mat = new THREE.LineBasicMaterial({
        color: COLORS.currentNight,
        transparent: true,
        opacity: 0.22,
      });
      this.currentDayArcGroup.add(new THREE.Line(geo, mat));
    }

    // Hour tick beads along the daytime arc (every 1 hour, larger beads at 06/09/12/15/18)
    const beadSmallGeo = new THREE.SphereGeometry(0.085, 10, 8);
    const beadMajorGeo = new THREE.SphereGeometry(0.125, 12, 10);
    const beadMat = new THREE.MeshBasicMaterial({ color: 0x3b2c1d });
    const noonBeadMat = new THREE.MeshBasicMaterial({ color: COLORS.summer });

    for (let h = 0; h < 24; h++) {
      const hp = computeSolarPosition(latitude, dayOfYear, h, year);
      if (!hp.isDaylight) continue;
      const isNoon = h === 12;
      const isMajor = h % 3 === 0;
      const mesh = new THREE.Mesh(
        isMajor ? beadMajorGeo : beadSmallGeo,
        isNoon ? noonBeadMat : beadMat
      );
      mesh.position.set(
        hp.sceneDir.x * DOME_RADIUS,
        hp.sceneDir.y * DOME_RADIUS,
        hp.sceneDir.z * DOME_RADIUS
      );
      this.currentDayArcGroup.add(mesh);
    }

    // Sunrise & Sunset horizon markers
    const addHorizonPin = (hour: number | null, label: string, color: number) => {
      if (hour === null) return;
      const p = computeSolarPosition(latitude, dayOfYear, hour, year);
      const pinPos = new THREE.Vector3(p.sceneDir.x * DOME_RADIUS, 0.05, p.sceneDir.z * DOME_RADIUS);
      const pin = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.18, 0),
        new THREE.MeshBasicMaterial({ color })
      );
      pin.position.copy(pinPos);
      this.currentDayArcGroup.add(pin);

      const tag = createDraftingSprite({
        text: `${label} ${formatSolarTime(hour)}`,
        accentColor: `#${color.toString(16).padStart(6, '0')}`,
        scale: 0.0072,
      });
      tag.sprite.position.set(pinPos.x * 1.07, 0.58, pinPos.z * 1.07);
      this.currentDayArcGroup.add(tag.sprite);
    };

    addHorizonPin(summary.sunriseHour, '日出', COLORS.currentDay);
    addHorizonPin(summary.sunsetHour, '日落', COLORS.winter);

    // Full-day ground gnomon shadow-tip curve (on y = 0.024)
    const shadowRuns: THREE.Vector3[][] = [];
    let curShadow: THREE.Vector3[] = [];
    for (const p of path) {
      const tip = computeGnomonShadowTip(p, GNOMON_HEIGHT, DOME_RADIUS - 0.55);
      if (tip && !tip.clipped) {
        curShadow.push(new THREE.Vector3(tip.x, 0.026, tip.z));
      } else {
        if (curShadow.length > 1) shadowRuns.push(curShadow);
        curShadow = [];
      }
    }
    if (curShadow.length > 1) shadowRuns.push(curShadow);

    for (const run of shadowRuns) {
      const geo = new THREE.BufferGeometry().setFromPoints(run);
      const mat = new THREE.LineBasicMaterial({
        color: COLORS.shadowTrace,
        transparent: true,
        opacity: 0.65,
      });
      this.shadowTraceGroup.add(new THREE.Line(geo, mat));
    }
  }

  /**
   * Rebuilds the annual same-clock-time analemma (figure-8) loop on the celestial dome.
   * Fixed in the ground reference frame for `meanSolarHour` so changing date moves the sun along it.
   */
  private rebuildAnalemmaGeometry(latitude: number, meanSolarHour: number, year: number): void {
    disposeGroup(this.analemmaGroup);

    const loop = sampleAnnualHourLoop(latitude, meanSolarHour, true, 180, year);
    const aboveSegs: THREE.Vector3[][] = [];
    let cur: THREE.Vector3[] = [];

    for (const p of loop) {
      if (p.sceneDir.y >= 0) {
        cur.push(
          new THREE.Vector3(
            p.sceneDir.x * DOME_RADIUS,
            Math.max(0.02, p.sceneDir.y * DOME_RADIUS),
            p.sceneDir.z * DOME_RADIUS
          )
        );
      } else {
        if (cur.length > 1) aboveSegs.push(cur);
        cur = [];
      }
    }
    if (cur.length > 1) aboveSegs.push(cur);

    for (const seg of aboveSegs) {
      const geo = new THREE.BufferGeometry().setFromPoints(seg);
      const mat = new THREE.LineDashedMaterial({
        color: COLORS.analemma,
        dashSize: 0.24,
        gapSize: 0.2,
        transparent: true,
        opacity: 0.62,
      });
      const line = new THREE.Line(geo, mat);
      line.computeLineDistances();
      this.analemmaGroup.add(line);
    }
  }

  /**
   * Rebuilds the live vertical altitude wedge and horizontal azimuth sweep arc for the current sun position.
   */
  private updateProtractorAndRays(pos: SolarPosition, showProtractor: boolean): void {
    disposeGroup(this.protractorGroup);

    const sunPos = new THREE.Vector3(
      pos.sceneDir.x * DOME_RADIUS,
      pos.sceneDir.y * DOME_RADIUS,
      pos.sceneDir.z * DOME_RADIUS
    );

    // Sun orb visuals
    this.sunGroup.position.copy(sunPos);
    this.sunCoreMesh.visible = pos.isDaylight;
    this.sunHaloMesh.visible = pos.isDaylight;
    this.sunNightRing.visible = !pos.isDaylight;

    // Color warm-shift near sunrise/sunset
    if (pos.isDaylight) {
      const lowFactor = 1 - Math.min(pos.altitudeDeg / 22, 1);
      const coreColor = new THREE.Color(COLORS.sunCore).lerp(new THREE.Color(0xff8c42), lowFactor * 0.65);
      (this.sunCoreMesh.material as THREE.MeshBasicMaterial).color.copy(coreColor);
    }

    // Atmospheric sky dome tone shifts gently across daylight, golden hour, and twilight
    this.skyUniforms.uSunDir.value.set(
      pos.sceneDir.x,
      Math.max(-0.08, pos.sceneDir.y),
      pos.sceneDir.z
    );
    if (pos.altitudeDeg >= 8) {
      this.skyZenithTarget.setHex(COLORS.skyZenithDay);
      this.skyHorizonTarget.setHex(COLORS.skyHorizonDay);
      this.skyGlowStrengthTarget = 0.28;
    } else if (pos.altitudeDeg > 0) {
      const t = pos.altitudeDeg / 8;
      this.skyZenithTarget
        .setHex(COLORS.skyZenithTwilight)
        .lerp(new THREE.Color(COLORS.skyZenithDay), t);
      this.skyHorizonTarget
        .setHex(COLORS.skyHorizonTwilight)
        .lerp(new THREE.Color(COLORS.skyHorizonDay), t);
      this.skyGlowStrengthTarget = 0.42 - 0.14 * t;
    } else {
      this.skyZenithTarget.setHex(COLORS.skyZenithNight);
      this.skyHorizonTarget.setHex(COLORS.skyHorizonNight);
      this.skyGlowStrengthTarget = 0.04;
    }

    // Directional shadow-casting sunlight
    if (pos.isDaylight) {
      const lightDist = 24;
      this.sunLight.position.set(
        pos.sceneDir.x * lightDist,
        Math.max(0.25, pos.sceneDir.y * lightDist),
        pos.sceneDir.z * lightDist
      );
      const elevBoost = Math.pow(Math.sin(pos.altitudeDeg * DEG2RAD), 0.45);
      this.sunLight.intensity = 0.8 + 2.05 * elevBoost;
      this.sunLight.castShadow = pos.altitudeDeg > 1.2;

      const lowFactor = 1 - Math.min(pos.altitudeDeg / 24, 1);
      this.sunLight.color.setHex(0xfff4de).lerp(new THREE.Color(0xffbe82), lowFactor * 0.65);
      this.hemiLight.intensity = 0.58 + 0.16 * elevBoost;
    } else {
      this.sunLight.intensity = 0;
      this.sunLight.castShadow = false;
      this.hemiLight.intensity = 0.52;
    }

    // Primary incident sunlight ray & directional cones
    this.primaryRayLine.visible = pos.isDaylight;
    this.rayArrowGroup.visible = pos.isDaylight;
    if (pos.isDaylight) {
      const posAttr = this.primaryRayLine.geometry.getAttribute('position') as THREE.BufferAttribute;
      posAttr.setXYZ(0, sunPos.x, sunPos.y, sunPos.z);
      posAttr.setXYZ(1, 0, 0, 0);
      posAttr.needsUpdate = true;

      const dirToOrigin = new THREE.Vector3(-pos.sceneDir.x, -pos.sceneDir.y, -pos.sceneDir.z).normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dirToOrigin);
      const fracs = [0.24, 0.5, 0.76];
      this.rayArrowGroup.children.forEach((cone, idx) => {
        const f = fracs[idx];
        cone.position.set(sunPos.x * f, sunPos.y * f, sunPos.z * f);
        cone.quaternion.copy(quat);
      });
    }

    // Ground horizontal azimuth vector & vertical plumb line
    const horizLen = Math.hypot(pos.sceneDir.x, pos.sceneDir.z);
    const showAngleGeometry = pos.isDaylight && showProtractor && horizLen > 0.01;

    this.groundAzimuthLine.visible = pos.isDaylight;
    this.verticalDropLine.visible = pos.isDaylight;

    if (pos.isDaylight) {
      const fx = pos.sceneDir.x * DOME_RADIUS;
      const fz = pos.sceneDir.z * DOME_RADIUS;
      const azAttr = this.groundAzimuthLine.geometry.getAttribute('position') as THREE.BufferAttribute;
      azAttr.setXYZ(0, 0, 0.03, 0);
      azAttr.setXYZ(1, fx, 0.03, fz);
      azAttr.needsUpdate = true;

      const dropAttr = this.verticalDropLine.geometry.getAttribute('position') as THREE.BufferAttribute;
      dropAttr.setXYZ(0, sunPos.x, sunPos.y, sunPos.z);
      dropAttr.setXYZ(1, fx, 0.03, fz);
      dropAttr.needsUpdate = true;
      this.verticalDropLine.computeLineDistances();
    }

    // Exact gnomon shadow tip indicator & dashed ray from finial (0, H, 0) to ground tip
    const shadowTip = computeGnomonShadowTip(pos, GNOMON_HEIGHT, DOME_RADIUS - 0.5);
    if (shadowTip && pos.isDaylight) {
      this.gnomonShadowRayLine.visible = true;
      this.groundShadowTipDot.visible = true;

      const gAttr = this.gnomonShadowRayLine.geometry.getAttribute('position') as THREE.BufferAttribute;
      gAttr.setXYZ(0, 0, GNOMON_HEIGHT, 0);
      gAttr.setXYZ(1, shadowTip.x, 0.02, shadowTip.z);
      gAttr.needsUpdate = true;
      this.gnomonShadowRayLine.computeLineDistances();

      this.groundShadowTipDot.position.set(shadowTip.x, 0.025, shadowTip.z);

      this.shadowBadge.sprite.visible = showProtractor && pos.altitudeDeg > 4 && !shadowTip.clipped && shadowTip.length > 0.75;
      if (this.shadowBadge.sprite.visible && pos.shadowRatio !== null) {
        this.shadowBadge.update({
          text: `${pos.shadowRatio.toFixed(2)}×`,
        });
        this.shadowBadge.sprite.position.set(shadowTip.x, 0.62, shadowTip.z);
      }
    } else {
      this.gnomonShadowRayLine.visible = false;
      this.groundShadowTipDot.visible = false;
      this.shadowBadge.sprite.visible = false;
    }

    // Protractor wedges (Altitude α vertical wedge + Azimuth A horizontal sweep)
    this.altBadge.sprite.visible = showAngleGeometry;
    this.azBadge.sprite.visible = showAngleGeometry && pos.azimuthDeg > 2;

    if (showAngleGeometry) {
      const ux = pos.sceneDir.x / horizLen;
      const uz = pos.sceneDir.z / horizLen;
      const altRad = pos.altitudeDeg * DEG2RAD;
      const altRadius = 4.6;
      const segs = Math.max(12, Math.ceil(pos.altitudeDeg / 2));

      // Vertical Altitude Wedge mesh
      const altPositions: number[] = [0, 0.03, 0];
      const altIndices: number[] = [];
      const altArcPts: THREE.Vector3[] = [];
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * altRad;
        const rH = altRadius * Math.cos(a);
        const y = altRadius * Math.sin(a) + 0.03;
        const vx = ux * rH;
        const vz = uz * rH;
        altPositions.push(vx, y, vz);
        altArcPts.push(new THREE.Vector3(vx, y, vz));
        if (i > 0) {
          altIndices.push(0, i, i + 1);
        }
      }
      const altGeo = new THREE.BufferGeometry();
      altGeo.setAttribute('position', new THREE.Float32BufferAttribute(altPositions, 3));
      altGeo.setIndex(altIndices);
      this.protractorGroup.add(
        new THREE.Mesh(
          altGeo,
          new THREE.MeshBasicMaterial({
            color: COLORS.altWedge,
            transparent: true,
            opacity: 0.21,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        )
      );
      this.protractorGroup.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(altArcPts),
          new THREE.LineBasicMaterial({ color: COLORS.summer, transparent: true, opacity: 0.92 })
        )
      );

      // Protractor tick notches every 15 deg along the altitude wedge
      for (let deg = 15; deg < pos.altitudeDeg - 2; deg += 15) {
        const r = deg * DEG2RAD;
        const p1 = new THREE.Vector3(
          ux * (altRadius - 0.26) * Math.cos(r),
          (altRadius - 0.26) * Math.sin(r) + 0.03,
          uz * (altRadius - 0.26) * Math.cos(r)
        );
        const p2 = new THREE.Vector3(
          ux * altRadius * Math.cos(r),
          altRadius * Math.sin(r) + 0.03,
          uz * altRadius * Math.cos(r)
        );
        this.protractorGroup.add(
          new THREE.Line(
            new THREE.BufferGeometry().setFromPoints([p1, p2]),
            new THREE.LineBasicMaterial({ color: COLORS.summer, transparent: true, opacity: 0.72 })
          )
        );
      }

      // Position live Altitude Badge cleanly along wedge bisector (lifted clear of ground badges)
      const midAlt = altRad * 0.56;
      const badgeR = altRadius + 1.05;
      this.altBadge.update({ text: `α ${pos.altitudeDeg.toFixed(1)}°` });
      this.altBadge.sprite.position.set(
        ux * badgeR * Math.cos(midAlt),
        Math.max(1.25, badgeR * Math.sin(midAlt) + 0.25),
        uz * badgeR * Math.cos(midAlt)
      );

      // Horizontal Azimuth Sweep Sector from True North (0 deg = -Z) clockwise to azimuthDeg
      const azRad = pos.azimuthDeg * DEG2RAD;
      const azRadius = 3.2;
      const azSegs = Math.max(12, Math.ceil(pos.azimuthDeg / 4));
      const azPositions: number[] = [0, 0.032, 0];
      const azIndices: number[] = [];
      const azArcPts: THREE.Vector3[] = [];
      for (let i = 0; i <= azSegs; i++) {
        const a = (i / azSegs) * azRad;
        const vx = azRadius * Math.sin(a);
        const vz = -azRadius * Math.cos(a);
        azPositions.push(vx, 0.032, vz);
        azArcPts.push(new THREE.Vector3(vx, 0.035, vz));
        if (i > 0) {
          azIndices.push(0, i, i + 1);
        }
      }
      const azGeo = new THREE.BufferGeometry();
      azGeo.setAttribute('position', new THREE.Float32BufferAttribute(azPositions, 3));
      azGeo.setIndex(azIndices);
      this.protractorGroup.add(
        new THREE.Mesh(
          azGeo,
          new THREE.MeshBasicMaterial({
            color: COLORS.azWedge,
            transparent: true,
            opacity: 0.13,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        )
      );
      this.protractorGroup.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(azArcPts),
          new THREE.LineBasicMaterial({ color: COLORS.winter, transparent: true, opacity: 0.85 })
        )
      );

      if (this.azBadge.sprite.visible) {
        const midAz = azRad * 0.5;
        const azBadgeR = azRadius + 0.65;
        this.azBadge.update({ text: `A ${pos.azimuthDeg.toFixed(1)}°` });
        this.azBadge.sprite.position.set(
          azBadgeR * Math.sin(midAz),
          0.35,
          -azBadgeR * Math.cos(midAz)
        );
      }
    } else if (pos.isDaylight && showProtractor && horizLen <= 0.01) {
      // Exact Zenith (90 deg overhead!)
      this.altBadge.sprite.visible = true;
      this.altBadge.update({ text: 'α 90.0°' });
      this.altBadge.sprite.position.set(0.9, 4.6, 0);
    }
  }

  public syncState(state: HeliodonState): SolarPosition {
    const year = state.year ?? getCurrentYear();
    this.pavilionGroup.visible = state.subjectMode === 'pavilion';
    this.seasonalBandGroup.visible = state.showSolarBand;
    this.analemmaGroup.visible = state.showAnalemma;

    if (
      this.lastLatForSeason === null ||
      this.lastYearForSeason !== year ||
      Math.abs(state.latitude - this.lastLatForSeason) > 0.005
    ) {
      this.rebuildSeasonalGeometry(state.latitude, year);
      this.lastLatForSeason = state.latitude;
      this.lastYearForSeason = year;
    }

    if (
      this.lastLatForDay === null ||
      this.lastDayForDay === null ||
      this.lastYearForDay !== year ||
      Math.abs(state.latitude - this.lastLatForDay) > 0.005 ||
      Math.abs(state.dayOfYear - this.lastDayForDay) > 0.05
    ) {
      this.rebuildCurrentDayGeometry(state.latitude, state.dayOfYear, year);
      this.lastLatForDay = state.latitude;
      this.lastDayForDay = state.dayOfYear;
      this.lastYearForDay = year;
    }

    const meanSolarHour =
      state.meanSolarHour ??
      normalizeHour(state.solarHour - equationOfTimeMinutes(state.dayOfYear, year) / 60);

    if (
      state.showAnalemma &&
      (this.lastLatForAnalemma === null ||
        this.lastMeanHourForAnalemma === null ||
        this.lastYearForAnalemma !== year ||
        Math.abs(state.latitude - this.lastLatForAnalemma) > 0.02 ||
        Math.abs(meanSolarHour - this.lastMeanHourForAnalemma) > 0.005)
    ) {
      this.rebuildAnalemmaGeometry(state.latitude, meanSolarHour, year);
      this.lastLatForAnalemma = state.latitude;
      this.lastMeanHourForAnalemma = meanSolarHour;
      this.lastYearForAnalemma = year;
    }

    const pos = computeSolarPosition(state.latitude, state.dayOfYear, state.solarHour, year);
    this.updateProtractorAndRays(pos, state.showProtractor);
    return pos;
  }

  public setCameraPreset(preset: CameraPreset): void {
    const target = CAMERA_PRESETS[preset];
    this.cameraLerp.targetPos.copy(target.pos);
    this.cameraLerp.targetLook.copy(target.lookAt);
    this.cameraLerp.active = true;
  }

  /**
   * Offsets the projection frustum on desktop so the 3D heliodon centers optically in the
   * unobstructed left canvas while the atmospheric sky extends behind the floating glass rail.
   * On narrow mobile viewports, slightly widens vertical FOV so top dome badges stay clear of the header.
   */
  private applyCameraFraming(width: number, height: number): void {
    this.camera.fov = width <= 960 ? 45 : 40;
    this.camera.aspect = width / height;
    const occupiedRight = width > 1180 ? 386 : width > 960 ? 362 : 0;
    if (occupiedRight > 0) {
      const offsetX = Math.round(occupiedRight * 0.5);
      this.camera.setViewOffset(width, height, offsetX, 0, width, height);
    } else {
      this.camera.setViewOffset(width, height, 0, -6, width, height);
    }
    this.camera.updateProjectionMatrix();
  }

  private handleResize(): void {
    if (this.destroyed) return;
    const width = Math.max(Math.round(this.container.clientWidth), 1);
    const height = Math.max(Math.round(this.container.clientHeight), 1);
    if (width === this.lastCanvasWidth && height === this.lastCanvasHeight) return;
    this.lastCanvasWidth = width;
    this.lastCanvasHeight = height;
    this.applyCameraFraming(width, height);
    this.renderer.setSize(width, height);
    // Synchronously repaint after canvas buffer reallocation so the compositor never sees a cleared frame
    this.renderer.render(this.scene, this.camera);
  }

  private animate = (): void => {
    if (this.destroyed) return;
    this.rafId = requestAnimationFrame(this.animate);

    // Smooth camera preset ease-out interpolation
    if (this.cameraLerp.active) {
      this.camera.position.lerp(this.cameraLerp.targetPos, 0.11);
      this.controls.target.lerp(this.cameraLerp.targetLook, 0.11);
      if (
        this.camera.position.distanceTo(this.cameraLerp.targetPos) < 0.04 &&
        this.controls.target.distanceTo(this.cameraLerp.targetLook) < 0.04
      ) {
        this.camera.position.copy(this.cameraLerp.targetPos);
        this.controls.target.copy(this.cameraLerp.targetLook);
        this.cameraLerp.active = false;
      }
    }

    // Billboard sun halo & night ring toward camera
    this.sunHaloMesh.quaternion.copy(this.camera.quaternion);
    this.sunNightRing.quaternion.copy(this.camera.quaternion);

    // Smooth atmospheric sky gradient modulation
    this.skyUniforms.uZenithColor.value.lerp(this.skyZenithTarget, 0.08);
    this.skyUniforms.uHorizonColor.value.lerp(this.skyHorizonTarget, 0.08);
    this.skyUniforms.uSunStrength.value +=
      (this.skyGlowStrengthTarget - this.skyUniforms.uSunStrength.value) * 0.08;

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
