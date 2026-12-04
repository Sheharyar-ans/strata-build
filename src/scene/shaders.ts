import * as THREE from 'three';

export interface SkyDomeHandle {
  mesh: THREE.Mesh;
  uniforms: {
    uZenithColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uGroundColor: { value: THREE.Color };
    uSunColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
  };
}

export function createSkyDome(): SkyDomeHandle {
  const uniforms = {
    uZenithColor: { value: new THREE.Color('#20304d') },
    uHorizonColor: { value: new THREE.Color('#e59d65') },
    uGroundColor: { value: new THREE.Color('#382b23') },
    uSunColor: { value: new THREE.Color('#ffd18b') },
    uSunDir: { value: new THREE.Vector3(-0.7, 0.25, 0.45).normalize() }
  };

  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenithColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uGroundColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      varying vec3 vWorldDir;

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = dir.y;
        vec3 col;
        if (h >= 0.0) {
          float t = pow(clamp(h, 0.0, 1.0), 0.52);
          col = mix(uHorizonColor, uZenithColor, t);
        } else {
          float t = pow(clamp(-h * 2.2, 0.0, 1.0), 0.7);
          col = mix(uHorizonColor, uGroundColor, t);
        }

        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float halo = pow(sunDot, 12.0) * 0.42;
        float core = pow(sunDot, 220.0) * 1.15;
        col += uSunColor * (halo + core);

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(210, 48, 32), material);
  mesh.frustumCulled = false;
  return { mesh, uniforms };
}

export interface WaterShaderHandle {
  mesh: THREE.Mesh;
  uniforms: {
    uTime: { value: number };
    uOpacity: { value: number };
    uSunDir: { value: THREE.Vector3 };
    uSkyColor: { value: THREE.Color };
    uDeepColor: { value: THREE.Color };
    uGlowIntensity: { value: number };
  };
}

export function createPoolWater(width: number, depth: number): WaterShaderHandle {
  const uniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0.9 },
    uSunDir: { value: new THREE.Vector3(-0.7, 0.3, 0.4).normalize() },
    uSkyColor: { value: new THREE.Color('#74b5be') },
    uDeepColor: { value: new THREE.Color('#134652') },
    uGlowIntensity: { value: 0.8 }
  };

  const material = new THREE.ShaderMaterial({
    transparent: true,
    uniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vWave;

      void main() {
        vUv = uv;
        vec3 pos = position;
        float w1 = sin(pos.x * 2.1 + uTime * 1.45) * 0.018;
        float w2 = cos(pos.y * 2.7 - uTime * 1.15) * 0.014;
        float w3 = sin((pos.x + pos.y) * 4.2 + uTime * 1.9) * 0.008;
        pos.z += w1 + w2 + w3;
        vWave = w1 + w2 + w3;
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uSunDir;
      uniform vec3 uSkyColor;
      uniform vec3 uDeepColor;
      uniform float uGlowIntensity;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vWave;

      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 normal = normalize(vec3(
          sin(vWorldPos.x * 3.4 + uTime * 1.8) * 0.07,
          1.0,
          cos(vWorldPos.z * 3.8 - uTime * 1.5) * 0.07
        ));

        float fresnel = pow(1.0 - max(dot(viewDir, normal), 0.0), 3.0);
        vec3 base = mix(uDeepColor, uSkyColor, clamp(fresnel * 0.78 + 0.18, 0.0, 1.0));

        vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
        float spec = pow(max(dot(normal, halfVec), 0.0), 96.0);

        float caustic = sin(vUv.x * 24.0 + uTime * 1.6) * cos(vUv.y * 18.0 - uTime * 1.2);
        vec3 poolLight = vec3(0.24, 0.76, 0.82) * (0.14 + 0.08 * caustic) * uGlowIntensity;

        vec3 col = base + poolLight + vec3(1.0, 0.92, 0.78) * spec * 0.75 + vWave * 1.5;
        gl_FragColor = vec4(col, uOpacity);
      }
    `
  });

  const geo = new THREE.PlaneGeometry(width, depth, 48, 28);
  const mesh = new THREE.Mesh(geo, material);
  mesh.rotation.x = -Math.PI / 2;
  return { mesh, uniforms };
}

export interface SurveyGridHandle {
  mesh: THREE.Mesh;
  uniforms: {
    uTime: { value: number };
    uOpacity: { value: number };
    uColor: { value: THREE.Color };
  };
}

export function createSurveyGrid(width: number, depth: number): SurveyGridHandle {
  const uniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 1 },
    uColor: { value: new THREE.Color('#c89b5b') }
  };

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColor;
      varying vec2 vUv;

      void main() {
        vec2 gridUv = vUv * 16.0;
        vec2 cell = abs(fract(gridUv - 0.5) - 0.5) / fwidth(gridUv);
        float line = 1.0 - min(min(cell.x, cell.y), 1.0);

        float borderX = smoothstep(0.02, 0.0, vUv.x) + smoothstep(0.98, 1.0, vUv.x);
        float borderY = smoothstep(0.02, 0.0, vUv.y) + smoothstep(0.98, 1.0, vUv.y);
        float border = clamp(borderX + borderY, 0.0, 1.0);

        float sweep = 0.7 + 0.3 * sin(vUv.x * 6.283 - uTime * 1.8);
        float alpha = clamp(line * 0.32 + border * 0.85, 0.0, 1.0) * sweep * uOpacity;

        if (alpha < 0.01) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `
  });

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), material);
  mesh.rotation.x = -Math.PI / 2;
  return { mesh, uniforms };
}
