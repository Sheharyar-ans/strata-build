import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  LIGHTING_PRESETS,
  STAGES,
  type LightingKey,
  type LightingPreset
} from '../data/stages';
import { createSkyDome, type SkyDomeHandle } from './shaders';
import { VillaBuilder } from './VillaBuilder';

export interface EngineCallbacks {
  onProgress: (t: number, stageIndex: number) => void;
  onPlaybackChange: (isPlaying: boolean) => void;
  onReady: () => void;
}

export class SceneEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sky: SkyDomeHandle;
  private readonly villa: VillaBuilder;
  private readonly camPosCurve: THREE.CatmullRomCurve3;
  private readonly camTargetCurve: THREE.CatmullRomCurve3;
  private readonly pmremGenerator: THREE.PMREMGenerator;
  private readonly resizeObserver: ResizeObserver;
  private readonly viewObserver: IntersectionObserver;

  private currentT = 0;
  private targetT = 0;
  private isPlaying = true;
  private isInView = false;
  private userHasOrbited = false;
  private currentStageIndex = 0;
  private rafId = 0;
  private lastTime = performance.now();
  private elapsedTime = 0;

  private lightingDirty = false;
  private activeSunColor = new THREE.Color(LIGHTING_PRESETS.gold.sunColor);
  private activeHemiSky = new THREE.Color(LIGHTING_PRESETS.gold.hemiSky);
  private activeHemiGround = new THREE.Color(LIGHTING_PRESETS.gold.hemiGround);
  private activeSkyZenith = new THREE.Color(LIGHTING_PRESETS.gold.skyZenith);
  private activeSkyHorizon = new THREE.Color(LIGHTING_PRESETS.gold.skyHorizon);
  private activeSkyGround = new THREE.Color(LIGHTING_PRESETS.gold.skyGround);
  private activeSunGlow = new THREE.Color(LIGHTING_PRESETS.gold.sunGlowColor);
  private activeFogColor = new THREE.Color(LIGHTING_PRESETS.gold.fogColor);

  private activeSunPos = new THREE.Vector3(...LIGHTING_PRESETS.gold.sunPosition);
  private activeSunIntensity = LIGHTING_PRESETS.gold.sunIntensity;
  private activeHemiIntensity = LIGHTING_PRESETS.gold.hemiIntensity;
  private activeFogDensity = LIGHTING_PRESETS.gold.fogDensity;
  private activeInteriorGlow = LIGHTING_PRESETS.gold.interiorGlow;
  private activePoolGlow = LIGHTING_PRESETS.gold.poolGlow;
  private activeExposure = LIGHTING_PRESETS.gold.exposure;

  private targetLightPreset: LightingPreset = LIGHTING_PRESETS.gold;
  private readonly targetSunColor = new THREE.Color(LIGHTING_PRESETS.gold.sunColor);
  private readonly targetHemiSky = new THREE.Color(LIGHTING_PRESETS.gold.hemiSky);
  private readonly targetHemiGround = new THREE.Color(LIGHTING_PRESETS.gold.hemiGround);
  private readonly targetSkyZenith = new THREE.Color(LIGHTING_PRESETS.gold.skyZenith);
  private readonly targetSkyHorizon = new THREE.Color(LIGHTING_PRESETS.gold.skyHorizon);
  private readonly targetSkyGround = new THREE.Color(LIGHTING_PRESETS.gold.skyGround);
  private readonly targetSunGlow = new THREE.Color(LIGHTING_PRESETS.gold.sunGlowColor);
  private readonly targetFogColor = new THREE.Color(LIGHTING_PRESETS.gold.fogColor);
  private readonly targetSunPos = new THREE.Vector3(...LIGHTING_PRESETS.gold.sunPosition);

  private readonly tmpCamPos = new THREE.Vector3();
  private readonly tmpCamTarget = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, container: HTMLElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    this.container = container;
    this.callbacks = callbacks;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      this.isPlaying = false;
    }

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(width, height, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = LIGHTING_PRESETS.gold.exposure;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(
      LIGHTING_PRESETS.gold.fogColor,
      LIGHTING_PRESETS.gold.fogDensity
    );

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const envTexture = this.pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTexture;
    this.scene.environmentIntensity = 0.42;

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 360);

    this.camPosCurve = new THREE.CatmullRomCurve3(
      STAGES.map((s) => new THREE.Vector3(...s.cameraPos)),
      false,
      'catmullrom',
      0.5
    );
    this.camTargetCurve = new THREE.CatmullRomCurve3(
      STAGES.map((s) => new THREE.Vector3(...s.cameraTarget)),
      false,
      'catmullrom',
      0.5
    );

    const initialPos = this.camPosCurve.getPointAt(0);
    const initialTarget = this.camTargetCurve.getPointAt(0);
    this.camera.position.copy(initialPos);
    this.camera.lookAt(initialTarget);

    // Direct 360° drag orbit without ever trapping vertical page wheel scrolling
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.enableZoom = false;
    this.controls.enablePan = false;
    this.controls.minDistance = 12;
    this.controls.maxDistance = 54;
    this.controls.minPolarAngle = 0.2;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.08;
    this.controls.enabled = true;
    this.controls.target.copy(initialTarget);
    this.controls.addEventListener('start', () => {
      this.userHasOrbited = true;
      this.canvas.classList.add('is-dragging');
    });
    this.controls.addEventListener('end', () => {
      this.canvas.classList.remove('is-dragging');
    });

    this.sky = createSkyDome();
    this.scene.add(this.sky.mesh);

    this.hemiLight = new THREE.HemisphereLight(
      LIGHTING_PRESETS.gold.hemiSky,
      LIGHTING_PRESETS.gold.hemiGround,
      LIGHTING_PRESETS.gold.hemiIntensity
    );
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(
      LIGHTING_PRESETS.gold.sunColor,
      LIGHTING_PRESETS.gold.sunIntensity
    );
    this.sunLight.position.set(...LIGHTING_PRESETS.gold.sunPosition);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 110;
    const d = 28;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);

    this.villa = new VillaBuilder();
    this.scene.add(this.villa.root);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    window.addEventListener('resize', this.handleResize);

    // Only run the WebGL render loop when the 3D section is near or inside the viewport
    this.viewObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((e) => e.isIntersecting);
        if (visible && !this.isInView) {
          this.isInView = true;
          this.lastTime = performance.now();
          if (!this.rafId) {
            this.rafId = requestAnimationFrame(this.tick);
          }
        } else if (!visible && this.isInView) {
          this.isInView = false;
          if (this.rafId) {
            cancelAnimationFrame(this.rafId);
            this.rafId = 0;
          }
        }
      },
      { rootMargin: '180px 0px', threshold: 0 }
    );
    this.viewObserver.observe(this.container);

    this.applyLightingValues(0);

    // Paint initial frame once and pause until scrolled into view
    this.villa.update(
      0,
      0,
      this.activeInteriorGlow,
      this.activePoolGlow,
      0,
      this.sky.uniforms.uSunDir.value,
      this.sky.uniforms.uHorizonColor.value
    );
    this.renderer.render(this.scene, this.camera);
    this.callbacks.onReady();
    this.callbacks.onPlaybackChange(this.isPlaying);
  }

  private handleResize = (): void => {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(w, h, false);
    if (!this.isInView) {
      this.renderer.render(this.scene, this.camera);
    }
  };

  public setProgress(t: number): void {
    this.targetT = Math.max(0, Math.min(1, t));
  }

  public jumpToStage(stageIndex: number): void {
    const stage = STAGES[Math.max(0, Math.min(STAGES.length - 1, stageIndex))];
    this.isPlaying = false;
    this.userHasOrbited = false;
    this.targetT = stage.anchor;
    this.callbacks.onPlaybackChange(this.isPlaying);
  }

  public togglePlay(): void {
    this.userHasOrbited = false;
    if (!this.isPlaying && this.targetT >= 0.995) {
      this.targetT = 0;
      this.currentT = 0;
    }
    this.isPlaying = !this.isPlaying;
    this.callbacks.onPlaybackChange(this.isPlaying);
  }

  public setLighting(key: LightingKey): void {
    const p = LIGHTING_PRESETS[key];
    this.targetLightPreset = p;
    this.targetSunPos.set(...p.sunPosition);
    this.targetSunColor.set(p.sunColor);
    this.targetHemiSky.set(p.hemiSky);
    this.targetHemiGround.set(p.hemiGround);
    this.targetSkyZenith.set(p.skyZenith);
    this.targetSkyHorizon.set(p.skyHorizon);
    this.targetSkyGround.set(p.skyGround);
    this.targetSunGlow.set(p.sunGlowColor);
    this.targetFogColor.set(p.fogColor);
    this.lightingDirty = true;
  }

  private computeStageIndex(t: number): number {
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < STAGES.length; i++) {
      const d = Math.abs(t - STAGES[i].anchor);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    return best;
  }

  private applyLightingValues(lerpAlpha: number): void {
    const b = this.targetLightPreset;

    if (lerpAlpha > 0) {
      const k = Math.min(1, lerpAlpha);
      this.activeSunPos.lerp(this.targetSunPos, k);
      this.activeSunIntensity = THREE.MathUtils.lerp(this.activeSunIntensity, b.sunIntensity, k);
      this.activeHemiIntensity = THREE.MathUtils.lerp(this.activeHemiIntensity, b.hemiIntensity, k);
      this.activeFogDensity = THREE.MathUtils.lerp(this.activeFogDensity, b.fogDensity, k);
      this.activeInteriorGlow = THREE.MathUtils.lerp(this.activeInteriorGlow, b.interiorGlow, k);
      this.activePoolGlow = THREE.MathUtils.lerp(this.activePoolGlow, b.poolGlow, k);
      this.activeExposure = THREE.MathUtils.lerp(this.activeExposure, b.exposure, k);

      this.activeSunColor.lerp(this.targetSunColor, k);
      this.activeHemiSky.lerp(this.targetHemiSky, k);
      this.activeHemiGround.lerp(this.targetHemiGround, k);
      this.activeSkyZenith.lerp(this.targetSkyZenith, k);
      this.activeSkyHorizon.lerp(this.targetSkyHorizon, k);
      this.activeSkyGround.lerp(this.targetSkyGround, k);
      this.activeSunGlow.lerp(this.targetSunGlow, k);
      this.activeFogColor.lerp(this.targetFogColor, k);

      if (
        Math.abs(this.activeSunIntensity - b.sunIntensity) < 0.004 &&
        Math.abs(this.activeInteriorGlow - b.interiorGlow) < 0.004 &&
        this.activeSunPos.distanceToSquared(this.targetSunPos) < 0.01
      ) {
        this.lightingDirty = false;
      }
    }

    this.sunLight.position.copy(this.activeSunPos);
    this.sunLight.color.copy(this.activeSunColor);
    this.sunLight.intensity = this.activeSunIntensity;

    this.hemiLight.color.copy(this.activeHemiSky);
    this.hemiLight.groundColor.copy(this.activeHemiGround);
    this.hemiLight.intensity = this.activeHemiIntensity;

    this.sky.uniforms.uZenithColor.value.copy(this.activeSkyZenith);
    this.sky.uniforms.uHorizonColor.value.copy(this.activeSkyHorizon);
    this.sky.uniforms.uGroundColor.value.copy(this.activeSkyGround);
    this.sky.uniforms.uSunColor.value.copy(this.activeSunGlow);
    this.sky.uniforms.uSunDir.value.copy(this.activeSunPos).normalize();

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(this.activeFogColor);
      this.scene.fog.density = this.activeFogDensity;
    }

    this.renderer.toneMappingExposure = this.activeExposure;
  }

  private tick = (now: number): void => {
    this.rafId = 0;
    if (!this.isInView) return;

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsedTime += dt;

    if (this.isPlaying) {
      if (this.targetT < 1) {
        this.targetT = Math.min(1, this.targetT + dt / 24);
      } else {
        this.isPlaying = false;
        this.callbacks.onPlaybackChange(this.isPlaying);
      }
    }

    this.currentT = THREE.MathUtils.lerp(this.currentT, this.targetT, 1 - Math.exp(-dt * 5.2));
    if (this.lightingDirty) {
      this.applyLightingValues(1 - Math.exp(-dt * 4.0));
    }

    if (!this.userHasOrbited) {
      this.camPosCurve.getPointAt(this.currentT, this.tmpCamPos);
      this.camTargetCurve.getPointAt(this.currentT, this.tmpCamTarget);

      const hoverAmp = this.currentT > 0.96 ? 0.9 : 0.25;
      this.tmpCamPos.x += Math.sin(this.elapsedTime * 0.25) * hoverAmp;
      this.tmpCamPos.y += Math.cos(this.elapsedTime * 0.32) * (hoverAmp * 0.25);

      this.camera.position.lerp(this.tmpCamPos, 1 - Math.exp(-dt * 4.5));
      this.controls.target.lerp(this.tmpCamTarget, 1 - Math.exp(-dt * 4.5));
    }
    this.controls.update();

    this.villa.update(
      this.currentT,
      this.elapsedTime,
      this.activeInteriorGlow,
      this.activePoolGlow,
      0,
      this.sky.uniforms.uSunDir.value,
      this.sky.uniforms.uHorizonColor.value
    );

    const stageIdx = this.computeStageIndex(this.currentT);
    if (stageIdx !== this.currentStageIndex) {
      this.currentStageIndex = stageIdx;
    }
    this.callbacks.onProgress(this.currentT, this.currentStageIndex);

    this.renderer.render(this.scene, this.camera);
    this.rafId = requestAnimationFrame(this.tick);
  };

  public dispose(): void {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.viewObserver.disconnect();
    this.resizeObserver.disconnect();
    window.removeEventListener('resize', this.handleResize);
    this.controls.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();
  }
}
