import * as THREE from 'three';

export interface MonochromeMaterials {
  chrome: THREE.MeshPhysicalMaterial;
  brushedMetal: THREE.MeshPhysicalMaterial;
  matteBlack: THREE.MeshStandardMaterial;
  frostedSilver: THREE.MeshPhysicalMaterial;
  glass: THREE.MeshPhysicalMaterial;
  wireframe: THREE.LineBasicMaterial;
  hairline: THREE.LineBasicMaterial;
  accentWhite: THREE.MeshStandardMaterial;
  riskWarn: THREE.MeshStandardMaterial;
  riskViolation: THREE.MeshStandardMaterial;
  riskReward: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export function createBrushedNormalTexture(): THREE.DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const streak = Math.sin(y * 1.37) * 18 + Math.cos(y * 3.91) * 10;
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const micro = ((x * 13 + y * 7) % 11) - 5;
      const v = Math.max(0, Math.min(255, Math.round(128 + streak + micro)));
      data[idx] = 128;
      data[idx + 1] = v;
      data[idx + 2] = 255;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.needsUpdate = true;
  return tex;
}

export function createRadialShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 124);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.42)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.16)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMonochromeMaterials(isSoftwareGl: boolean, isDark: boolean): MonochromeMaterials {
  const brushedNormal = createBrushedNormalTexture();

  const chrome = new THREE.MeshPhysicalMaterial({
    color: isDark ? 0xe4e4e7 : 0xd4d4d8,
    metalness: 0.96,
    roughness: 0.1,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.35,
  });

  const brushedMetal = new THREE.MeshPhysicalMaterial({
    color: isDark ? 0xa1a1aa : 0x71717a,
    metalness: 0.88,
    roughness: 0.28,
    anisotropy: 0.8,
    normalMap: brushedNormal,
    normalScale: new THREE.Vector2(0.18, 0.18),
    envMapIntensity: 1.1,
  });

  const matteBlack = new THREE.MeshStandardMaterial({
    color: isDark ? 0x18181b : 0x27272a,
    metalness: 0.28,
    roughness: 0.72,
    envMapIntensity: 0.75,
  });

  const frostedSilver = new THREE.MeshPhysicalMaterial({
    color: isDark ? 0xd4d4d8 : 0xe4e4e7,
    metalness: 0.35,
    roughness: 0.32,
    clearcoat: 0.4,
    transparent: true,
    opacity: 0.84,
  });

  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0.04,
    roughness: 0.08,
    transmission: isSoftwareGl ? 0 : 0.86,
    transparent: true,
    opacity: isSoftwareGl ? 0.32 : 1,
    ior: 1.52,
    thickness: 1.1,
    clearcoat: 1.0,
    depthWrite: false,
  });

  const wireframe = new THREE.LineBasicMaterial({
    color: isDark ? 0xd4d4d8 : 0x3f3f46,
    transparent: true,
    opacity: 0.65,
  });

  const hairline = new THREE.LineBasicMaterial({
    color: isDark ? 0x52525b : 0xa1a1aa,
    transparent: true,
    opacity: 0.55,
  });

  const accentWhite = new THREE.MeshStandardMaterial({
    color: isDark ? 0xfafafa : 0x18181b,
    metalness: 0.3,
    roughness: 0.25,
    emissive: isDark ? 0x3f3f46 : 0x000000,
    emissiveIntensity: 0.3,
  });

  const riskWarn = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    metalness: 0.35,
    roughness: 0.35,
    emissive: 0x78350f,
    emissiveIntensity: 0.25,
    transparent: true,
    opacity: 0.9,
  });

  const riskViolation = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    metalness: 0.3,
    roughness: 0.38,
    emissive: 0x7f1d1d,
    emissiveIntensity: 0.3,
    transparent: true,
    opacity: 0.88,
  });

  const riskReward = new THREE.MeshStandardMaterial({
    color: 0x16a34a,
    metalness: 0.3,
    roughness: 0.38,
    emissive: 0x14532d,
    emissiveIntensity: 0.22,
    transparent: true,
    opacity: 0.82,
  });

  return {
    chrome,
    brushedMetal,
    matteBlack,
    frostedSilver,
    glass,
    wireframe,
    hairline,
    accentWhite,
    riskWarn,
    riskViolation,
    riskReward,
    dispose() {
      brushedNormal.dispose();
      chrome.dispose();
      brushedMetal.dispose();
      matteBlack.dispose();
      frostedSilver.dispose();
      glass.dispose();
      wireframe.dispose();
      hairline.dispose();
      accentWhite.dispose();
      riskWarn.dispose();
      riskViolation.dispose();
      riskReward.dispose();
    },
  };
}
