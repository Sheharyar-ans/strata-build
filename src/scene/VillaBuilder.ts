import * as THREE from 'three';
import { createProceduralTextures, type ProceduralTextures } from './textures';
import {
  createPoolWater,
  createSurveyGrid,
  type SurveyGridHandle,
  type WaterShaderHandle
} from './shaders';

type AnimMode = 'rise' | 'scaleY' | 'scaleX' | 'scaleZ' | 'pop' | 'slideDown';

interface AnimatedPart {
  object: THREE.Object3D;
  startT: number;
  endT: number;
  mode: AnimMode;
  basePos: THREE.Vector3;
  baseScale: THREE.Vector3;
  heightOffset: number;
  fadeMaterials: THREE.Material[];
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

function phase(t: number, start: number, end: number): number {
  if (end <= start) return t >= end ? 1 : 0;
  return easeOutCubic((t - start) / (end - start));
}

function terrainHeight(x: number, z: number): number {
  // Flat build pad in center: x in [-14, 14], z in [-11, 9]
  const dx = Math.max(0, Math.abs(x) - 13.5);
  const dzBack = Math.max(0, -11 - z);
  const dzFront = Math.max(0, z - 8.5);

  const padDist = Math.sqrt(dx * dx + dzBack * dzBack + dzFront * dzFront);
  const padBlend = clamp01(padDist / 7.5);

  // Rolling hills + back ridge + front valley drop
  const ridge = Math.max(0, (-z - 11) * 0.24);
  const valleyDrop = -Math.max(0, (z - 9.5) * 0.26);
  const undulation =
    Math.sin(x * 0.08) * Math.cos(z * 0.08) * 1.45 +
    Math.sin(x * 0.18 + 1.1) * Math.sin(z * 0.14) * 0.55;

  return (ridge + valleyDrop + undulation) * padBlend;
}

export class VillaBuilder {
  public readonly root = new THREE.Group();
  private readonly textures: ProceduralTextures;
  private readonly parts: AnimatedPart[] = [];
  private readonly blueprintLines: THREE.LineSegments[] = [];
  private readonly blueprintLineMat: THREE.LineBasicMaterial;
  private readonly glassMat: THREE.MeshPhysicalMaterial;
  private readonly warmGlowMat: THREE.MeshStandardMaterial;
  private readonly interiorGlowMat: THREE.MeshStandardMaterial;
  private readonly fireGlowMat: THREE.MeshStandardMaterial;
  private readonly poolWater: WaterShaderHandle;
  private readonly surveyGrid: SurveyGridHandle;
  private readonly surveyGroup = new THREE.Group();
  private readonly craneGroup = new THREE.Group();
  private readonly craneJib = new THREE.Group();
  private readonly foliageGroups: Array<{ group: THREE.Group; phaseOffset: number }> = [];
  private readonly interiorLights: THREE.PointLight[] = [];
  private readonly poolLight: THREE.PointLight;
  private readonly fireLight: THREE.PointLight;

  constructor() {
    this.textures = createProceduralTextures();

    this.blueprintLineMat = new THREE.LineBasicMaterial({
      color: new THREE.Color('#7ecbff'),
      transparent: true,
      opacity: 0
    });

    this.glassMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#b8d4de'),
      metalness: 0.05,
      roughness: 0.06,
      transmission: 0.52,
      transparent: true,
      opacity: 0.56,
      ior: 1.5,
      reflectivity: 0.9,
      side: THREE.DoubleSide
    });

    this.warmGlowMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffdba4'),
      emissive: new THREE.Color('#ffaa4f'),
      emissiveIntensity: 1.0,
      roughness: 0.3
    });

    this.interiorGlowMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffebc9'),
      emissive: new THREE.Color('#ffb969'),
      emissiveIntensity: 0.9,
      roughness: 0.4
    });

    this.fireGlowMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ff9d42'),
      emissive: new THREE.Color('#ff5e1a'),
      emissiveIntensity: 2.2,
      roughness: 0.2
    });

    this.poolWater = createPoolWater(15.2, 5.2);
    this.surveyGrid = createSurveyGrid(28, 22);

    this.poolLight = new THREE.PointLight('#4ad6e6', 0, 18, 1.8);
    this.fireLight = new THREE.PointLight('#ff8438', 0, 12, 2.0);

    this.buildEnvironment();
    this.buildSurveyMarkers();
    this.buildEarthworkAndFoundation();
    this.buildStructuralFrame();
    this.buildConstructionCrane();
    this.buildArchitecturalShell();
    this.buildInteriorsAndPool();
    this.buildLandscaping();
  }

  private addBox(
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    startT: number,
    endT: number,
    mode: AnimMode = 'scaleY',
    withBlueprint = true
  ): THREE.Mesh {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);

    if (withBlueprint) {
      const edges = new THREE.EdgesGeometry(geo, 24);
      const line = new THREE.LineSegments(edges, this.blueprintLineMat);
      mesh.add(line);
      this.blueprintLines.push(line);
    }

    this.registerPart(mesh, startT, endT, mode, h);
    return mesh;
  }

  private registerPart(
    object: THREE.Object3D,
    startT: number,
    endT: number,
    mode: AnimMode,
    heightOffset = 1.0,
    fadeMaterials: THREE.Material[] = []
  ): void {
    this.parts.push({
      object,
      startT,
      endT,
      mode,
      basePos: object.position.clone(),
      baseScale: object.scale.clone(),
      heightOffset,
      fadeMaterials
    });
  }

  private buildEnvironment(): void {
    // Sculpted hillside terrain
    const size = 160;
    const segments = 110;
    const terrainGeo = new THREE.PlaneGeometry(size, size, segments, segments);
    terrainGeo.rotateX(-Math.PI / 2);

    const pos = terrainGeo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const grassCol = new THREE.Color('#5f6948');
    const soilCol = new THREE.Color('#776852');
    const ridgeCol = new THREE.Color('#867f73');
    const tmpCol = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = terrainHeight(x, z);
      pos.setY(i, y);

      const slope = Math.abs(y) / 6;
      const inPad = Math.abs(x) < 14.5 && z > -11.5 && z < 9.5;
      if (inPad) {
        tmpCol.copy(soilCol).lerp(grassCol, 0.32);
      } else if (y > 2.8) {
        tmpCol.copy(grassCol).lerp(ridgeCol, clamp01((y - 2.5) / 5.5));
      } else {
        tmpCol.copy(grassCol).lerp(soilCol, clamp01(slope * 0.45));
      }

      colors[i * 3] = tmpCol.r;
      colors[i * 3 + 1] = tmpCol.g;
      colors[i * 3 + 2] = tmpCol.b;
    }

    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      map: this.textures.terrain,
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.02
    });

    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    this.root.add(terrainMesh);

    // Distant mountain horizon ring
    const horizonGeo = new THREE.CylinderGeometry(86, 102, 16, 48, 1, true);
    const hPos = horizonGeo.attributes.position;
    for (let i = 0; i < hPos.count; i++) {
      const y = hPos.getY(i);
      if (y > 0) {
        const angle = Math.atan2(hPos.getZ(i), hPos.getX(i));
        const peak = Math.sin(angle * 5) * 4.5 + Math.cos(angle * 9) * 2.4;
        hPos.setY(i, y + peak);
      }
    }
    horizonGeo.computeVertexNormals();
    const horizonMat = new THREE.MeshStandardMaterial({
      color: '#464549',
      roughness: 0.98,
      side: THREE.BackSide
    });
    const horizonMesh = new THREE.Mesh(horizonGeo, horizonMat);
    horizonMesh.position.y = 1.5;
    this.root.add(horizonMesh);

    // Natural boulders outside main pad
    const rockMat = new THREE.MeshStandardMaterial({
      color: '#736d65',
      roughness: 0.92,
      flatShading: true
    });
    const rockCoords: Array<[number, number, number]> = [
      [-19, -8, 1.3],
      [-23, 5, 1.8],
      [21, -7, 1.5],
      [19, 13, 1.4],
      [-16, 15, 1.1],
      [24, 9, 2.0],
      [-28, -14, 2.2],
      [28, -15, 1.9]
    ];
    for (const [rx, rz, scale] of rockCoords) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(scale, 0), rockMat);
      rock.position.set(rx, terrainHeight(rx, rz) + scale * 0.25, rz);
      rock.scale.set(1.3, 0.72, 1.0);
      rock.rotation.set(rx * 0.3, rz * 0.5, 0.2);
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.root.add(rock);
    }
  }

  private buildSurveyMarkers(): void {
    this.surveyGrid.mesh.position.set(0, 0.05, -1);
    this.surveyGroup.add(this.surveyGrid.mesh);

    const stakeMat = new THREE.MeshStandardMaterial({
      color: '#c89b5b',
      emissive: '#c89b5b',
      emissiveIntensity: 0.6,
      roughness: 0.35
    });

    const corners: Array<[number, number]> = [
      [-13.5, -11.5],
      [13.5, -11.5],
      [-13.5, 9.5],
      [13.5, 9.5]
    ];

    for (const [cx, cz] of corners) {
      const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.3, 8), stakeMat);
      stake.position.set(cx, 0.65, cz);
      this.surveyGroup.add(stake);

      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), stakeMat);
      beacon.position.set(cx, 1.35, cz);
      this.surveyGroup.add(beacon);
    }

    this.root.add(this.surveyGroup);
  }

  private buildEarthworkAndFoundation(): void {
    const gravelMat = new THREE.MeshStandardMaterial({
      map: this.textures.gravel,
      color: '#9c9284',
      roughness: 0.96
    });
    const rawConcreteMat = new THREE.MeshStandardMaterial({
      map: this.textures.concrete,
      color: '#8f8b83',
      roughness: 0.88
    });
    const rebarMat = new THREE.MeshStandardMaterial({
      color: '#4c3e35',
      metalness: 0.75,
      roughness: 0.45
    });

    // Gravel compacted site pad
    this.addBox(this.root, 27.6, 0.16, 21.4, 0, 0.08, -1.0, gravelMat, 0.1, 0.2, 'scaleY', false);

    // Front retaining cliff wall supporting cantilever
    this.addBox(this.root, 26.8, 3.4, 1.1, 0, -1.1, 9.2, rawConcreteMat, 0.13, 0.25, 'rise', true);

    // Sub-grade foundation plinths & pool concrete shell
    this.addBox(this.root, 24.4, 0.38, 17.6, 0, 0.25, -1.4, rawConcreteMat, 0.16, 0.28, 'scaleY', true);

    // Cantilevered Infinity Pool hollow concrete basin shell (front right)
    // Pool floor slab (top at y = -0.32)
    this.addBox(this.root, 16.0, 0.28, 5.8, 3.2, -0.46, 10.6, rawConcreteMat, 0.18, 0.3, 'rise', true);
    // Pool perimeter walls (north, east, west up to y = 0.86; south infinity weir up to y = 0.76)
    this.addBox(this.root, 16.0, 1.18, 0.36, 3.2, 0.27, 7.88, rawConcreteMat, 0.19, 0.31, 'scaleY', true);
    this.addBox(this.root, 16.0, 1.08, 0.26, 3.2, 0.22, 13.37, rawConcreteMat, 0.19, 0.31, 'scaleY', true);
    this.addBox(this.root, 0.36, 1.18, 5.8, -4.62, 0.27, 10.6, rawConcreteMat, 0.19, 0.31, 'scaleY', true);
    this.addBox(this.root, 0.36, 1.18, 5.8, 11.02, 0.27, 10.6, rawConcreteMat, 0.19, 0.31, 'scaleY', true);
    // Pool structural support piers beneath cantilever
    this.addBox(this.root, 1.1, 3.0, 1.4, -2.5, -1.6, 10.2, rawConcreteMat, 0.17, 0.29, 'scaleY', true);
    this.addBox(this.root, 1.1, 3.0, 1.4, 8.8, -1.6, 10.2, rawConcreteMat, 0.17, 0.29, 'scaleY', true);

    // 12 reinforced footing pads + subtle rebar stubs
    const colPositions: Array<[number, number]> = [
      [-10.8, -8.2],
      [-3.6, -8.2],
      [3.6, -8.2],
      [10.8, -8.2],
      [-10.8, -1.6],
      [-3.6, -1.6],
      [3.6, -1.6],
      [10.8, -1.6],
      [-10.8, 4.8],
      [-3.6, 4.8],
      [3.6, 4.8],
      [10.8, 4.8]
    ];

    colPositions.forEach(([px, pz], idx) => {
      const s = 0.18 + idx * 0.008;
      this.addBox(this.root, 1.35, 0.32, 1.35, px, 0.42, pz, rawConcreteMat, s, s + 0.08, 'scaleY', false);
      this.addBox(this.root, 0.12, 0.65, 0.12, px - 0.18, 0.68, pz - 0.18, rebarMat, s + 0.02, s + 0.1, 'scaleY', false);
      this.addBox(this.root, 0.12, 0.65, 0.12, px + 0.18, 0.68, pz + 0.18, rebarMat, s + 0.02, s + 0.1, 'scaleY', false);
    });
  }

  private buildStructuralFrame(): void {
    const concreteMat = new THREE.MeshStandardMaterial({
      map: this.textures.concrete,
      color: '#b7b0a4',
      roughness: 0.78
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: '#252320',
      metalness: 0.8,
      roughness: 0.35
    });

    // Ground floor architectural slab
    this.addBox(this.root, 24.0, 0.36, 17.0, 0, 0.62, -1.2, concreteMat, 0.28, 0.37, 'scaleX', true);

    // 12 primary structural columns
    const colPositions: Array<[number, number]> = [
      [-10.8, -8.2],
      [-3.6, -8.2],
      [3.6, -8.2],
      [10.8, -8.2],
      [-10.8, -1.6],
      [-3.6, -1.6],
      [3.6, -1.6],
      [10.8, -1.6],
      [-10.8, 4.8],
      [-3.6, 4.8],
      [3.6, 4.8],
      [10.8, 4.8]
    ];

    colPositions.forEach(([px, pz], idx) => {
      const start = 0.31 + idx * 0.009;
      const height = pz < 0 || px < 2 ? 7.2 : 3.6;
      this.addBox(
        this.root,
        0.46,
        height,
        0.46,
        px,
        0.8 + height / 2,
        pz,
        darkSteelMat,
        start,
        start + 0.09,
        'scaleY',
        true
      );
    });

    // Cantilevered upper floor slab (dramatic overhang toward pool & west garden)
    this.addBox(this.root, 25.4, 0.48, 15.8, -0.8, 4.35, -1.4, concreteMat, 0.36, 0.47, 'scaleX', true);

    // Steel edge fascia beams around upper floor
    this.addBox(this.root, 25.5, 0.24, 0.22, -0.8, 4.35, 6.52, darkSteelMat, 0.4, 0.49, 'scaleX', false);
    this.addBox(this.root, 0.22, 0.24, 15.9, -13.5, 4.35, -1.4, darkSteelMat, 0.4, 0.49, 'scaleZ', false);

    // Floating roof slab with deep overhangs
    this.addBox(this.root, 22.8, 0.44, 13.6, 0.6, 8.0, -2.0, concreteMat, 0.42, 0.53, 'slideDown', true);

    // Architectural rooftop pergola louvers over west upper terrace
    for (let i = 0; i < 8; i++) {
      const bx = -12.6 + i * 0.85;
      this.addBox(this.root, 0.14, 0.26, 9.2, bx, 7.95, -1.4, darkSteelMat, 0.45, 0.54, 'scaleZ', false);
    }

    // Floating interior concrete staircase spine + treads
    this.addBox(this.root, 0.3, 4.4, 4.8, -1.2, 2.5, -3.2, darkSteelMat, 0.39, 0.48, 'scaleY', true);
    for (let s = 0; s < 10; s++) {
      this.addBox(
        this.root,
        1.9,
        0.12,
        0.42,
        -0.1,
        1.0 + s * 0.34,
        -5.0 + s * 0.44,
        concreteMat,
        0.41 + s * 0.008,
        0.49 + s * 0.008,
        'scaleX',
        false
      );
    }
  }

  private buildConstructionCrane(): void {
    const craneSteel = new THREE.MeshStandardMaterial({
      color: '#c48f38',
      metalness: 0.45,
      roughness: 0.5
    });
    const counterweightMat = new THREE.MeshStandardMaterial({
      color: '#3c3935',
      roughness: 0.8
    });

    this.craneGroup.position.set(-14.6, 0, -4.5);

    const base = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.8, 2.6), counterweightMat);
    base.position.y = 0.4;
    base.castShadow = true;
    this.craneGroup.add(base);

    const mast = new THREE.Mesh(new THREE.BoxGeometry(0.9, 15.5, 0.9), craneSteel);
    mast.position.y = 8.15;
    mast.castShadow = true;
    this.craneGroup.add(mast);

    this.craneJib.position.y = 15.6;
    const jibArm = new THREE.Mesh(new THREE.BoxGeometry(24, 0.65, 0.75), craneSteel);
    jibArm.position.x = 7.0;
    jibArm.castShadow = true;
    this.craneJib.add(jibArm);

    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.2, 1.4), counterweightMat);
    counter.position.set(-4.2, 0.2, 0);
    this.craneJib.add(counter);

    const cable = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 5.2, 6),
      counterweightMat
    );
    cable.position.set(13.5, -2.6, 0);
    this.craneJib.add(cable);

    this.craneGroup.add(this.craneJib);
    this.root.add(this.craneGroup);
  }

  private buildArchitecturalShell(): void {
    const concreteMat = new THREE.MeshStandardMaterial({
      map: this.textures.concrete,
      color: '#b4aca0',
      roughness: 0.76
    });
    const travertineMat = new THREE.MeshStandardMaterial({
      map: this.textures.travertine,
      color: '#e6dccb',
      roughness: 0.62
    });
    const cedarMat = new THREE.MeshStandardMaterial({
      map: this.textures.cedar,
      color: '#9e6b43',
      roughness: 0.72
    });
    const bronzeFrameMat = new THREE.MeshStandardMaterial({
      color: '#2c2620',
      metalness: 0.85,
      roughness: 0.3
    });

    // Architectural board-formed core & fireplace chimney tower
    this.addBox(this.root, 2.6, 9.6, 2.2, 9.6, 5.2, -4.4, concreteMat, 0.48, 0.6, 'scaleY', true);
    // Ground floor rear & side privacy walls
    this.addBox(this.root, 23.6, 3.45, 0.55, 0, 2.52, -9.3, concreteMat, 0.5, 0.62, 'scaleX', true);
    this.addBox(this.root, 0.55, 3.45, 13.8, -11.5, 2.52, -2.4, concreteMat, 0.52, 0.63, 'scaleZ', true);
    this.addBox(this.root, 0.55, 3.45, 11.2, 11.5, 2.52, -3.5, concreteMat, 0.52, 0.63, 'scaleZ', true);

    // Upper floor warm travertine master volume
    this.addBox(this.root, 12.6, 3.3, 0.55, 4.6, 6.2, -8.5, travertineMat, 0.54, 0.66, 'scaleX', true);
    this.addBox(this.root, 0.55, 3.3, 12.4, 11.0, 6.2, -2.3, travertineMat, 0.55, 0.67, 'scaleZ', true);
    this.addBox(this.root, 7.6, 3.3, 0.55, -7.2, 6.2, -8.5, travertineMat, 0.55, 0.67, 'scaleX', true);
    this.addBox(this.root, 0.55, 3.3, 10.6, -10.8, 6.2, -3.2, travertineMat, 0.56, 0.68, 'scaleZ', true);

    // Vertical Cedar Timber Louver Screens (west facade & upper accent screen)
    for (let i = 0; i < 14; i++) {
      this.addBox(
        this.root,
        0.12,
        3.4,
        0.34,
        -11.85 + i * 0.46,
        2.5,
        5.8,
        cedarMat,
        0.58 + i * 0.005,
        0.67 + i * 0.005,
        'scaleY',
        false
      );
    }
    for (let i = 0; i < 10; i++) {
      this.addBox(
        this.root,
        0.12,
        3.25,
        0.34,
        -10.2 + i * 0.46,
        6.18,
        5.6,
        cedarMat,
        0.61 + i * 0.005,
        0.7 + i * 0.005,
        'scaleY',
        false
      );
    }

    // Floor-to-ceiling Glass Curtain Walls (Ground front + side, Upper front)
    this.addBox(this.root, 15.8, 3.35, 0.08, 3.2, 2.5, 5.2, this.glassMat, 0.62, 0.74, 'scaleX', false);
    this.addBox(this.root, 15.6, 3.15, 0.08, 3.0, 6.18, 4.9, this.glassMat, 0.64, 0.76, 'scaleX', false);
    this.addBox(this.root, 0.08, 3.35, 7.2, -4.7, 2.5, 1.6, this.glassMat, 0.63, 0.74, 'scaleZ', false);

    // Slim anodized bronze window mullions
    for (let m = 0; m <= 5; m++) {
      const mx = -4.6 + m * 3.15;
      this.addBox(this.root, 0.08, 3.4, 0.14, mx, 2.5, 5.2, bronzeFrameMat, 0.62, 0.73, 'scaleY', false);
      this.addBox(this.root, 0.08, 3.2, 0.14, mx, 6.18, 4.9, bronzeFrameMat, 0.64, 0.75, 'scaleY', false);
    }

    // Frameless Glass Balcony Balustrade
    this.addBox(this.root, 24.8, 1.05, 0.06, -0.8, 5.1, 6.42, this.glassMat, 0.67, 0.77, 'scaleX', false);
  }

  private buildInteriorsAndPool(): void {
    const sofaFabric = new THREE.MeshStandardMaterial({
      color: '#ece4d6',
      roughness: 0.85
    });
    const darkWalnut = new THREE.MeshStandardMaterial({
      color: '#4e3524',
      roughness: 0.55
    });
    const travertineTable = new THREE.MeshStandardMaterial({
      map: this.textures.travertine,
      color: '#e5dac7',
      roughness: 0.45
    });
    const poolTileMat = new THREE.MeshStandardMaterial({
      color: '#183f49',
      roughness: 0.25,
      metalness: 0.1
    });

    // Architectural LED linear coves under upper cantilever & ceiling soffits
    this.addBox(this.root, 18.0, 0.08, 0.14, 1.6, 4.08, 5.9, this.warmGlowMat, 0.7, 0.8, 'scaleX', false);
    this.addBox(this.root, 17.5, 0.08, 0.14, 2.2, 7.75, 5.3, this.warmGlowMat, 0.72, 0.82, 'scaleX', false);

    // Ground floor minimalist living room vignette
    this.addBox(this.root, 4.6, 0.68, 1.35, 1.8, 1.15, 0.6, sofaFabric, 0.73, 0.83, 'pop', false);
    this.addBox(this.root, 1.35, 0.68, 3.2, -0.1, 1.15, 1.6, sofaFabric, 0.74, 0.84, 'pop', false);
    this.addBox(this.root, 2.1, 0.38, 1.2, 2.0, 1.0, 2.4, travertineTable, 0.75, 0.85, 'pop', false);

    // Dining area + linear bronze pendant
    this.addBox(this.root, 3.6, 0.14, 1.4, 7.6, 1.52, 0.4, darkWalnut, 0.75, 0.85, 'pop', false);
    this.addBox(this.root, 2.8, 0.07, 0.08, 7.6, 3.15, 0.4, this.warmGlowMat, 0.76, 0.86, 'scaleX', false);

    // Upper master bedroom platform + backlit headboard wall
    this.addBox(this.root, 2.8, 0.45, 2.5, 6.2, 4.82, -4.6, sofaFabric, 0.76, 0.87, 'pop', false);
    this.addBox(this.root, 4.4, 1.8, 0.16, 6.2, 5.5, -5.9, darkWalnut, 0.75, 0.86, 'scaleY', false);
    this.addBox(this.root, 4.2, 0.08, 0.08, 6.2, 6.44, -5.85, this.interiorGlowMat, 0.78, 0.88, 'scaleX', false);

    // Interior warm point lights
    const l1 = new THREE.PointLight('#ffbf78', 0, 18, 1.6);
    l1.position.set(2.5, 3.4, 1.5);
    const l2 = new THREE.PointLight('#ffbf78', 0, 16, 1.6);
    l2.position.set(7.6, 3.3, 0.4);
    const l3 = new THREE.PointLight('#ffbf78', 0, 16, 1.6);
    l3.position.set(5.5, 6.8, -1.5);
    this.interiorLights.push(l1, l2, l3);
    this.root.add(l1, l2, l3);

    // Infinity Pool interior liner & animated GLSL water
    this.addBox(this.root, 15.2, 0.08, 5.1, 3.2, -0.28, 10.6, poolTileMat, 0.72, 0.82, 'scaleX', false);
    this.poolWater.mesh.position.set(3.2, 0.78, 10.6);
    this.root.add(this.poolWater.mesh);
    this.registerPart(this.poolWater.mesh, 0.74, 0.88, 'rise', 0.85);

    this.poolLight.position.set(3.2, 0.95, 10.6);
    this.root.add(this.poolLight);
  }

  private buildLandscaping(): void {
    const terraceMat = new THREE.MeshStandardMaterial({
      map: this.textures.terrace,
      color: '#cec3b1',
      roughness: 0.74
    });
    const darkStoneMat = new THREE.MeshStandardMaterial({
      color: '#3b3732',
      roughness: 0.82
    });
    const teakMat = new THREE.MeshStandardMaterial({
      map: this.textures.cedar,
      color: '#8f603c',
      roughness: 0.68
    });
    const cushionMat = new THREE.MeshStandardMaterial({
      color: '#ebe3d5',
      roughness: 0.85
    });

    // Limestone terrace deck & entry promenade (ends cleanly at pool north wall z = 7.7)
    this.addBox(this.root, 27.0, 0.16, 17.4, 0, 0.44, -1.0, terraceMat, 0.8, 0.9, 'scaleX', false);
    this.addBox(this.root, 24.4, 0.14, 2.7, -0.8, 0.56, 6.35, terraceMat, 0.82, 0.91, 'scaleX', false);

    // Entry stepping stones across shallow gravel court
    for (let i = 0; i < 4; i++) {
      this.addBox(
        this.root,
        2.6,
        0.14,
        1.1,
        -8.6,
        0.54,
        9.4 + i * 1.45,
        terraceMat,
        0.84 + i * 0.015,
        0.92 + i * 0.015,
        'pop',
        false
      );
    }

    // Poolside teak loungers
    for (let i = 0; i < 2; i++) {
      const lx = -8.6 + i * 2.1;
      this.addBox(this.root, 0.95, 0.22, 2.2, lx, 0.74, 9.8, teakMat, 0.85, 0.94, 'pop', false);
      this.addBox(this.root, 0.86, 0.14, 1.5, lx, 0.88, 10.0, cushionMat, 0.86, 0.95, 'pop', false);
    }

    // Sunken stone firepit lounge (front-left terrace)
    this.addBox(this.root, 2.1, 0.36, 2.1, -9.2, 0.74, 6.4, darkStoneMat, 0.86, 0.95, 'pop', false);
    this.addBox(this.root, 0.85, 0.25, 0.85, -9.2, 0.92, 6.4, this.fireGlowMat, 0.88, 0.97, 'pop', false);
    this.fireLight.position.set(-9.2, 1.5, 6.4);
    this.root.add(this.fireLight);

    // Architectural Mediterranean Cypress Trees
    const cypressSpots: Array<[number, number, number]> = [
      [-15.2, -10.0, 1.15],
      [-14.6, -5.8, 0.95],
      [14.8, -9.4, 1.2],
      [15.6, -4.6, 1.0],
      [14.2, 4.6, 0.92]
    ];
    cypressSpots.forEach(([tx, tz, scale], idx) => {
      this.createCypressTree(tx, tz, scale, 0.86 + idx * 0.018);
    });

    // Architectural Olive Trees
    this.createOliveTree(-14.2, 6.2, 1.05, 0.89);
    this.createOliveTree(14.8, 9.8, 0.95, 0.91);

    // Warm architectural garden bollards
    const bollardCoords: Array<[number, number]> = [
      [-10.2, 10.8],
      [-7.0, 10.8],
      [-13.0, 5.2],
      [12.4, 6.4]
    ];
    for (const [bx, bz] of bollardCoords) {
      this.addBox(this.root, 0.16, 0.65, 0.16, bx, 0.84, bz, darkStoneMat, 0.9, 0.98, 'scaleY', false);
      this.addBox(this.root, 0.14, 0.1, 0.14, bx, 1.12, bz, this.warmGlowMat, 0.91, 0.99, 'pop', false);
    }
  }

  private createCypressTree(x: number, z: number, scale: number, startT: number): void {
    const group = new THREE.Group();
    const yBase = terrainHeight(x, z);
    group.position.set(x, yBase, z);

    const trunkMat = new THREE.MeshStandardMaterial({ color: '#4a3728', roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({
      color: '#34472c',
      roughness: 0.88,
      flatShading: true
    });

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 1.6, 7), trunkMat);
    trunk.position.y = 0.8;
    trunk.castShadow = true;
    group.add(trunk);

    const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.15 * scale, 6.8 * scale, 9), leafMat);
    canopy.position.y = 4.4 * scale;
    canopy.castShadow = true;
    canopy.receiveShadow = true;
    group.add(canopy);

    this.root.add(group);
    this.foliageGroups.push({ group, phaseOffset: x * 0.4 + z * 0.2 });
    this.registerPart(group, startT, Math.min(1.0, startT + 0.08), 'scaleY', 1.0);
  }

  private createOliveTree(x: number, z: number, scale: number, startT: number): void {
    const group = new THREE.Group();
    const yBase = terrainHeight(x, z);
    group.position.set(x, yBase, z);

    const trunkMat = new THREE.MeshStandardMaterial({ color: '#58493b', roughness: 0.94 });
    const foliageMat = new THREE.MeshStandardMaterial({
      color: '#637357',
      roughness: 0.86,
      flatShading: true
    });

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 2.4 * scale, 7), trunkMat);
    trunk.position.y = 1.2 * scale;
    trunk.rotation.z = 0.08;
    trunk.castShadow = true;
    group.add(trunk);

    const puffs: Array<[number, number, number, number]> = [
      [0, 2.9 * scale, 0, 1.45 * scale],
      [-0.9 * scale, 2.6 * scale, 0.5 * scale, 1.05 * scale],
      [0.95 * scale, 2.7 * scale, -0.4 * scale, 1.1 * scale],
      [0.2 * scale, 3.35 * scale, 0.65 * scale, 0.95 * scale]
    ];

    for (const [px, py, pz, r] of puffs) {
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), foliageMat);
      puff.position.set(px, py, pz);
      puff.scale.y = 0.72;
      puff.castShadow = true;
      puff.receiveShadow = true;
      group.add(puff);
    }

    this.root.add(group);
    this.foliageGroups.push({ group, phaseOffset: x * 0.3 });
    this.registerPart(group, startT, Math.min(1.0, startT + 0.08), 'pop', 1.0);
  }

  public update(
    progressT: number,
    elapsedTime: number,
    interiorGlow: number,
    poolGlow: number,
    blueprintMix: number,
    sunDir: THREE.Vector3,
    skyHorizon: THREE.Color
  ): void {
    // 1. Survey grid visible at Stage 01, fades smoothly into Stage 02
    const surveyOpacity = 1 - phase(progressT, 0.09, 0.22);
    this.surveyGrid.uniforms.uTime.value = elapsedTime;
    this.surveyGrid.uniforms.uOpacity.value = surveyOpacity;
    this.surveyGroup.visible = surveyOpacity > 0.01;

    // 2. Animate every construction piece
    for (const part of this.parts) {
      const p = phase(progressT, part.startT, part.endT);
      if (p <= 0.001) {
        part.object.visible = false;
        continue;
      }
      part.object.visible = true;

      switch (part.mode) {
        case 'scaleY':
          part.object.scale.set(
            part.baseScale.x,
            Math.max(0.001, part.baseScale.y * p),
            part.baseScale.z
          );
          part.object.position.set(
            part.basePos.x,
            part.basePos.y - (part.heightOffset * (1 - p)) * 0.5,
            part.basePos.z
          );
          break;
        case 'scaleX':
          part.object.scale.set(
            Math.max(0.001, part.baseScale.x * p),
            part.baseScale.y,
            part.baseScale.z
          );
          break;
        case 'scaleZ':
          part.object.scale.set(
            part.baseScale.x,
            part.baseScale.y,
            Math.max(0.001, part.baseScale.z * p)
          );
          break;
        case 'rise':
          part.object.scale.copy(part.baseScale);
          part.object.position.set(
            part.basePos.x,
            part.basePos.y - part.heightOffset * (1 - p),
            part.basePos.z
          );
          break;
        case 'slideDown':
          part.object.scale.copy(part.baseScale);
          part.object.position.set(
            part.basePos.x,
            part.basePos.y + 3.2 * (1 - p),
            part.basePos.z
          );
          break;
        case 'pop': {
          const s = 0.05 + 0.95 * p;
          part.object.scale.set(
            part.baseScale.x * s,
            part.baseScale.y * s,
            part.baseScale.z * s
          );
          break;
        }
      }
    }

    // 3. Construction crane lifecycle (rises during foundation, sweeps in structure, retracts at shell)
    const craneIn = phase(progressT, 0.16, 0.28);
    const craneOut = phase(progressT, 0.54, 0.64);
    const craneVisibility = craneIn * (1 - craneOut);
    this.craneGroup.visible = craneVisibility > 0.02;
    if (this.craneGroup.visible) {
      this.craneGroup.scale.setScalar(Math.max(0.05, craneVisibility));
      this.craneJib.rotation.y = Math.sin(elapsedTime * 0.35 + progressT * 6) * 0.55 - 0.3;
    }

    // 4. Water, lighting & firepit pulse
    const waterVis = phase(progressT, 0.74, 0.88);
    this.poolWater.uniforms.uTime.value = elapsedTime;
    this.poolWater.uniforms.uOpacity.value = 0.9 * waterVis;
    this.poolWater.uniforms.uSunDir.value.copy(sunDir);
    this.poolWater.uniforms.uSkyColor.value.copy(skyHorizon).lerp(new THREE.Color('#6db8c4'), 0.55);
    this.poolWater.uniforms.uGlowIntensity.value = poolGlow;

    const interiorFactor = phase(progressT, 0.72, 0.88);
    const fireFactor = phase(progressT, 0.88, 0.97);
    const flicker = 0.88 + 0.12 * Math.sin(elapsedTime * 9.5) * Math.cos(elapsedTime * 5.2);

    this.warmGlowMat.emissiveIntensity = interiorGlow * interiorFactor;
    this.interiorGlowMat.emissiveIntensity = interiorGlow * interiorFactor;
    this.fireGlowMat.emissiveIntensity = (1.5 + interiorGlow * 0.8) * fireFactor * flicker;

    for (const light of this.interiorLights) {
      light.intensity = interiorGlow * 2.4 * interiorFactor;
    }
    this.poolLight.intensity = poolGlow * 2.5 * waterVis;
    this.fireLight.intensity = (1.6 + interiorGlow * 1.1) * fireFactor * flicker;

    // 5. Gentle breeze on Mediterranean trees
    for (const item of this.foliageGroups) {
      item.group.rotation.z = Math.sin(elapsedTime * 1.1 + item.phaseOffset) * 0.015;
    }

    // 6. Blueprint wireframe overlay & physical glass tuning
    this.blueprintLineMat.opacity = blueprintMix * 0.78;
    this.glassMat.opacity = THREE.MathUtils.lerp(0.56, 0.24, blueprintMix);
  }
}
