import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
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
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly controls: OrbitControls;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly sky: SkyDomeHandle;
  private readonly villa: VillaBuilder;
  private readonly camPosCurve: THREE.CatmullRomCurve3;
  private readonly camTargetCurve: THREE.CatmullRomCurve3;
  private readonly pmremGenerator: THREE.PMREMGenerator;
  private readonly resizeObserver: ResizeObserver;

  private currentT = 0;
  private targetT = 0;
  private isPlaying = true;
  private userHasOrbited = false;
  private currentStageIndex = 0;
  private rafId = 0;
  private lastTime = performance.now();
  private elapsedTime = 0;

  private activeLightPreset: LightingPreset = { ...LIGHTING_PRESETS.gold };
  private targetLightPreset: LightingPreset = LIGHTING_PRESETS.gold;
  private readonly tmpSunPos = new THREE.Vector3();
  private readonly tmpTargetSunPos = new THREE.Vector3();
  private readonly tmpCamPos = new THREE.Vector3();
  private readonly tmpCamTarget = new THREE.Vector3();
  private readonly tmpColorA = new THREE.Color();
  private readonly tmpColorB = new THREE.Color();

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
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = LIGHTING_PRESETS.gold.exposure;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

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
    this.sunLight.shadow.mapSize.set(2048, 2048);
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

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      LIGHTING_PRESETS.gold.bloomStrength,
      0.55,
      0.84
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    window.addEventListener('resize', this.handleResize);
    this.applyLightingValues(0);

    this.villa.update(
      0,
      0,
      this.activeLightPreset.interiorGlow,
      this.activeLightPreset.poolGlow,
      0,
      this.sky.uniforms.uSunDir.value,
      this.sky.uniforms.uHorizonColor.value
    );
    this.composer.render();
    this.callbacks.onReady();
    this.callbacks.onPlaybackChange(this.isPlaying);

    this.rafId = requestAnimationFrame(this.tick);
  }

  private handleResize = (): void => {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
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
    this.targetLightPreset = LIGHTING_PRESETS[key];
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
    const a = this.activeLightPreset;
    const b = this.targetLightPreset;

    if (lerpAlpha > 0) {
      const k = Math.min(1, lerpAlpha);
      this.tmpSunPos.set(...a.sunPosition);
      this.tmpTargetSunPos.set(...b.sunPosition);
      this.tmpSunPos.lerp(this.tmpTargetSunPos, k);
      a.sunPosition = [this.tmpSunPos.x, this.tmpSunPos.y, this.tmpSunPos.z];

      a.sunIntensity = THREE.MathUtils.lerp(a.sunIntensity, b.sunIntensity, k);
      a.hemiIntensity = THREE.MathUtils.lerp(a.hemiIntensity, b.hemiIntensity, k);
      a.fogDensity = THREE.MathUtils.lerp(a.fogDensity, b.fogDensity, k);
      a.interiorGlow = THREE.MathUtils.lerp(a.interiorGlow, b.interiorGlow, k);
      a.poolGlow = THREE.MathUtils.lerp(a.poolGlow, b.poolGlow, k);
      a.bloomStrength = THREE.MathUtils.lerp(a.bloomStrength, b.bloomStrength, k);
      a.exposure = THREE.MathUtils.lerp(a.exposure, b.exposure, k);

      const lerpHex = (c1: string, c2: string): string => {
        this.tmpColorA.set(c1);
        this.tmpColorB.set(c2);
        return '#' + this.tmpColorA.lerp(this.tmpColorB, k).getHexString();
      };

      a.sunColor = lerpHex(a.sunColor, b.sunColor);
      a.hemiSky = lerpHex(a.hemiSky, b.hemiSky);
      a.hemiGround = lerpHex(a.hemiGround, b.hemiGround);
      a.skyZenith = lerpHex(a.skyZenith, b.skyZenith);
      a.skyHorizon = lerpHex(a.skyHorizon, b.skyHorizon);
      a.skyGround = lerpHex(a.skyGround, b.skyGround);
      a.sunGlowColor = lerpHex(a.sunGlowColor, b.sunGlowColor);
      a.fogColor = lerpHex(a.fogColor, b.fogColor);
    }

    this.sunLight.position.set(...a.sunPosition);
    this.sunLight.color.set(a.sunColor);
    this.sunLight.intensity = a.sunIntensity;

    this.hemiLight.color.set(a.hemiSky);
    this.hemiLight.groundColor.set(a.hemiGround);
    this.hemiLight.intensity = a.hemiIntensity;

    this.sky.uniforms.uZenithColor.value.set(a.skyZenith);
    this.sky.uniforms.uHorizonColor.value.set(a.skyHorizon);
    this.sky.uniforms.uGroundColor.value.set(a.skyGround);
    this.sky.uniforms.uSunColor.value.set(a.sunGlowColor);
    this.sky.uniforms.uSunDir.value.set(...a.sunPosition).normalize();

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.set(a.fogColor);
      this.scene.fog.density = a.fogDensity;
    }

    this.bloomPass.strength = a.bloomStrength;
    this.renderer.toneMappingExposure = a.exposure;
  }

  private tick = (now: number): void => {
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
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
    this.applyLightingValues(1 - Math.exp(-dt * 3.0));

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
      this.activeLightPreset.interiorGlow,
      this.activeLightPreset.poolGlow,
      0,
      this.sky.uniforms.uSunDir.value,
      this.sky.uniforms.uHorizonColor.value
    );

    const stageIdx = this.computeStageIndex(this.currentT);
    if (stageIdx !== this.currentStageIndex) {
      this.currentStageIndex = stageIdx;
    }
    this.callbacks.onProgress(this.currentT, this.currentStageIndex);

    this.composer.render();
    this.rafId = requestAnimationFrame(this.tick);
  };

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    window.removeEventListener('resize', this.handleResize);
    this.controls.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();
  }
}
