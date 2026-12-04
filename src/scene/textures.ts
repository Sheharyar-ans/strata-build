import * as THREE from 'three';

export interface ProceduralTextures {
  concrete: THREE.CanvasTexture;
  travertine: THREE.CanvasTexture;
  cedar: THREE.CanvasTexture;
  terrace: THREE.CanvasTexture;
  gravel: THREE.CanvasTexture;
  terrain: THREE.CanvasTexture;
}

function makeCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context for textures');
  }
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  srgb = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function addNoise(ctx: CanvasRenderingContext2D, size: number, alpha: number, spread: number): void {
  const img = ctx.getImageData(0, 0, size, size);
  const data = img.data;
  for (let i = 0; i < data.length; i += 4) {
    const delta = (Math.random() - 0.5) * spread;
    data[i] = Math.min(255, Math.max(0, data[i] + delta * alpha));
    data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + delta * alpha));
    data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + delta * alpha));
  }
  ctx.putImageData(img, 0, 0);
}

export function createProceduralTextures(): ProceduralTextures {
  // 1. Board-formed architectural concrete
  const [cCanvas, cCtx] = makeCanvas(512);
  cCtx.fillStyle = '#9b968d';
  cCtx.fillRect(0, 0, 512, 512);
  const planks = 12;
  const plankH = 512 / planks;
  for (let i = 0; i < planks; i++) {
    const shade = 148 + Math.floor((Math.random() - 0.5) * 14);
    cCtx.fillStyle = `rgb(${shade}, ${shade - 4}, ${shade - 9})`;
    cCtx.fillRect(0, i * plankH, 512, plankH - 1);
    cCtx.fillStyle = 'rgba(40, 38, 34, 0.25)';
    cCtx.fillRect(0, i * plankH + plankH - 1.5, 512, 1.5);
  }
  // Tie-rod holes
  cCtx.fillStyle = 'rgba(42, 39, 34, 0.5)';
  for (let y = plankH * 1.5; y < 512; y += plankH * 3) {
    for (let x = 64; x < 512; x += 128) {
      cCtx.beginPath();
      cCtx.arc(x, y, 3, 0, Math.PI * 2);
      cCtx.fill();
    }
  }
  addNoise(cCtx, 512, 1, 22);
  const concrete = finalizeTexture(cCanvas, 2, 2);

  // 2. Warm travertine limestone ashlar
  const [tCanvas, tCtx] = makeCanvas(512);
  tCtx.fillStyle = '#d8cbb5';
  tCtx.fillRect(0, 0, 512, 512);
  const rows = 8;
  const rowH = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 4;
    const colW = 512 / cols;
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const tone = 205 + Math.floor((Math.random() - 0.5) * 18);
      tCtx.fillStyle = `rgb(${tone + 10}, ${tone - 2}, ${tone - 20})`;
      tCtx.fillRect(c * colW + offset + 1, r * rowH + 1, colW - 2, rowH - 2);
      // Subtle horizontal travertine pores
      tCtx.fillStyle = 'rgba(130, 112, 88, 0.16)';
      for (let s = 0; s < 5; s++) {
        const sx = c * colW + offset + Math.random() * colW;
        const sy = r * rowH + Math.random() * rowH;
        tCtx.fillRect(sx, sy, 14 + Math.random() * 24, 1.2);
      }
    }
  }
  addNoise(tCtx, 512, 1, 14);
  const travertine = finalizeTexture(tCanvas, 2, 2);

  // 3. Cedar wood slats
  const [wCanvas, wCtx] = makeCanvas(512);
  wCtx.fillStyle = '#8b5d3b';
  wCtx.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 32) {
    const v = (Math.random() - 0.5) * 20;
    wCtx.fillStyle = `rgb(${140 + v}, ${92 + v * 0.7}, ${58 + v * 0.45})`;
    wCtx.fillRect(x, 0, 30, 512);
    wCtx.fillStyle = 'rgba(35, 20, 10, 0.45)';
    wCtx.fillRect(x + 30, 0, 2, 512);
  }
  addNoise(wCtx, 512, 1, 16);
  const cedar = finalizeTexture(wCanvas, 2, 1);

  // 4. Limestone terrace pavers
  const [pCanvas, pCtx] = makeCanvas(512);
  pCtx.fillStyle = '#878177';
  pCtx.fillRect(0, 0, 512, 512);
  const grid = 4;
  const tile = 512 / grid;
  for (let r = 0; r < grid; r++) {
    for (let c = 0; c < grid; c++) {
      const l = 162 + Math.floor((Math.random() - 0.5) * 14);
      pCtx.fillStyle = `rgb(${l + 4}, ${l - 1}, ${l - 8})`;
      pCtx.fillRect(c * tile + 2, r * tile + 2, tile - 4, tile - 4);
    }
  }
  addNoise(pCtx, 512, 1, 15);
  const terrace = finalizeTexture(pCanvas, 5, 5);

  // 5. Compacted excavation gravel
  const [gCanvas, gCtx] = makeCanvas(512);
  gCtx.fillStyle = '#7b7265';
  gCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4500; i++) {
    const shade = 95 + Math.floor(Math.random() * 65);
    gCtx.fillStyle = `rgb(${shade + 8}, ${shade + 2}, ${shade - 8})`;
    const size = 1 + Math.random() * 3.5;
    gCtx.fillRect(Math.random() * 512, Math.random() * 512, size, size);
  }
  addNoise(gCtx, 512, 1, 18);
  const gravel = finalizeTexture(gCanvas, 6, 6);

  // 6. Natural hillside soil & grass
  const [trCanvas, trCtx] = makeCanvas(512);
  trCtx.fillStyle = '#5f6348';
  trCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 3200; i++) {
    const pick = Math.random();
    trCtx.fillStyle =
      pick > 0.55
        ? 'rgba(116, 114, 72, 0.22)'
        : pick > 0.25
        ? 'rgba(72, 79, 51, 0.26)'
        : 'rgba(128, 107, 79, 0.2)';
    const r = 3 + Math.random() * 14;
    trCtx.beginPath();
    trCtx.arc(Math.random() * 512, Math.random() * 512, r, 0, Math.PI * 2);
    trCtx.fill();
  }
  addNoise(trCtx, 512, 1, 20);
  const terrain = finalizeTexture(trCanvas, 12, 12);

  return { concrete, travertine, cedar, terrace, gravel, terrain };
}
