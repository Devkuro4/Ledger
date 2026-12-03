import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createMonochromeMaterials, createRadialShadowTexture, type MonochromeMaterials } from './materials';

let cachedSoftwareGl: boolean | null = null;
export function detectSoftwareGl(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  if (typeof document === 'undefined') {
    cachedSoftwareGl = true;
    return true;
  }
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return cachedSoftwareGl;
  } catch {
    cachedSoftwareGl = true;
    return true;
  }
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function useThemeDark(): boolean {
  const [dark, setDark] = useState(() =>
    typeof document !== 'undefined' ? document.documentElement.dataset.theme !== 'light' : true
  );
  useEffect(() => {
    const observer = new MutationObserver(() => {
      setDark(document.documentElement.dataset.theme !== 'light');
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
    return () => observer.disconnect();
  }, []);
  return dark;
}

export interface StageContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  controls: OrbitControls;
  materials: MonochromeMaterials;
  isDark: boolean;
  isSoftwareGl: boolean;
  rootGroup: THREE.Group;
  requestRender: () => void;
  setPickables: (meshes: THREE.Object3D[]) => void;
}

interface ThreeStageProps {
  height?: number;
  className?: string;
  ariaLabel: string;
  cameraPosition?: [number, number, number];
  fov?: number;
  interactive?: boolean;
  continuous?: boolean;
  groundShadow?: boolean;
  fallback: React.ReactNode;
  onSetup: (ctx: StageContext) => (() => void) | void;
  onUpdate?: (ctx: StageContext, elapsed: number, delta: number) => void;
  onPick?: (object: THREE.Object3D | null) => void;
  onHover?: (object: THREE.Object3D | null) => void;
  deps?: unknown[];
}

const _pointer = new THREE.Vector2();

export function ThreeStage({
  height = 320,
  className = '',
  ariaLabel,
  cameraPosition = [0, 1.8, 5.2],
  fov = 40,
  interactive = true,
  continuous = true,
  groundShadow = true,
  fallback,
  onSetup,
  onUpdate,
  onPick,
  onHover,
  deps = [],
}: ThreeStageProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const isDark = useThemeDark();
  const [lowPower, setLowPower] = useState(() => prefersReducedMotion());
  const [contextLost, setContextLost] = useState(false);

  const onSetupRef = useRef(onSetup);
  const onUpdateRef = useRef(onUpdate);
  const onPickRef = useRef(onPick);
  const onHoverRef = useRef(onHover);
  onSetupRef.current = onSetup;
  onUpdateRef.current = onUpdate;
  onPickRef.current = onPick;
  onHoverRef.current = onHover;

  useEffect(() => {
    if (lowPower || contextLost) return;
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = Math.max(container.clientWidth || 480, 200);
    const h = Math.max(container.clientHeight || height, 180);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setContextLost(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = isDark ? 1.15 : 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, h);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const bgHex = isDark ? 0x0c0c0e : 0xf4f4f6;
    scene.fog = new THREE.FogExp2(bgHex, 0.032);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(fov, width / h, 0.1, 100);
    camera.position.set(cameraPosition[0], cameraPosition[1], cameraPosition[2]);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enabled = interactive;
    controls.enablePan = false;
    controls.enableZoom = interactive;
    controls.enableRotate = interactive;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.4;
    controls.maxDistance = 12;

    // 3-point monochrome studio lighting rig
    const hemi = new THREE.HemisphereLight(isDark ? 0xe4e4e7 : 0xffffff, isDark ? 0x18181b : 0xd4d4d8, isDark ? 0.65 : 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffbf2, isDark ? 2.1 : 1.9);
    keyLight.position.set(4.5, 6.5, 5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 20;
    const d = 4.5;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xe4e8f0, isDark ? 1.35 : 0.9);
    rimLight.position.set(-4.5, 3.2, -5.0);
    scene.add(rimLight);

    const materials = createMonochromeMaterials(isSoftwareGl, isDark);
    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    let shadowTex: THREE.CanvasTexture | null = null;
    let shadowMesh: THREE.Mesh | null = null;
    if (groundShadow) {
      shadowTex = createRadialShadowTexture();
      const shadowGeo = new THREE.PlaneGeometry(5.2, 5.2);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: isDark ? 0.55 : 0.35,
      });
      shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
      shadowMesh.rotation.x = -Math.PI / 2;
      shadowMesh.position.y = -1.42;
      scene.add(shadowMesh);
    }

    let pickables: THREE.Object3D[] = [];
    const raycaster = new THREE.Raycaster();
    let frameId = 0;
    let disposed = false;
    let inView = true;
    let renderBusy = false;
    let renderDirty = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      if (disposed) return;
      try {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (gl && typeof gl.fenceSync === 'function') {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            if (disposed) return;
            const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (state === gl.UNSIGNALED) {
              frameId = window.setTimeout(poll, 5);
            } else {
              if (sync) gl.deleteSync(sync);
              frameId = window.setTimeout(cb, 80);
            }
          };
          frameId = window.setTimeout(poll, 5);
          return;
        }
      } catch {
        // Fallback pacing if sync API unavailable
      }
      frameId = window.setTimeout(cb, 80);
    }

    function requestRender() {
      if (disposed || !inView) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        controls.update();
        renderer.render(scene, camera);
        const done = () => {
          renderBusy = false;
          if (renderDirty && !disposed) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    const stageCtx: StageContext = {
      scene,
      camera,
      renderer,
      controls,
      materials,
      isDark,
      isSoftwareGl,
      rootGroup,
      requestRender,
      setPickables: (meshes) => {
        pickables = meshes;
      },
    };

    const customCleanup = onSetupRef.current(stageCtx);

    if (!isSoftwareGl) {
      try {
        renderer.compile(scene, camera);
      } catch {
        // Non-fatal
      }
    }

    const handleControlChange = () => {
      if (!continuous) requestRender();
    };
    controls.addEventListener('change', handleControlChange);

    // Raycasting (click & throttled hover)
    let pointerDownPos = { x: 0, y: 0 };
    let lastHover = 0;

    const getHit = (ev: PointerEvent) => {
      if (!pickables.length) return null;
      const rect = renderer.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      _pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_pointer, camera);
      const hits = raycaster.intersectObjects(pickables, true);
      return hits.length > 0 ? hits[0].object : null;
    };

    const onPointerDown = (ev: PointerEvent) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (!onPickRef.current) return;
      const dx = ev.clientX - pointerDownPos.x;
      const dy = ev.clientY - pointerDownPos.y;
      if (dx * dx + dy * dy > 36) return; // Dragged camera, not clicked
      const hit = getHit(ev);
      onPickRef.current(hit);
      requestRender();
    };

    const onPointerMove = (ev: PointerEvent) => {
      if (!onHoverRef.current || !pickables.length) return;
      const now = Date.now();
      if (now - lastHover < 60) return;
      lastHover = now;
      const hit = getHit(ev);
      renderer.domElement.style.cursor = hit ? 'pointer' : interactive ? 'grab' : 'default';
      onHoverRef.current(hit);
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const resizeObserver = new ResizeObserver((entries) => {
      if (disposed) return;
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(Math.floor(entry.contentRect.width), 160);
      const nh = Math.max(Math.floor(entry.contentRect.height), 140);
      camera.aspect = w / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(w, nh);
      requestRender();
    });
    resizeObserver.observe(container);

    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries[0]?.isIntersecting ?? true;
        inView = visible;
        if (visible) {
          clock.getDelta();
          if (continuous) tick();
          else requestRender();
        } else {
          cancelAnimationFrame(frameId);
          window.clearTimeout(frameId);
        }
      },
      { threshold: 0.05 }
    );
    io.observe(container);

    function tick() {
      if (disposed || !inView) return;
      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.elapsedTime;
      if (onUpdateRef.current) onUpdateRef.current(stageCtx, elapsed, delta);
      controls.update();
      renderer.render(scene, camera);
      if (!continuous) return;
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    if (continuous) {
      tick();
    } else {
      requestRender();
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      io.disconnect();
      controls.removeEventListener('change', handleControlChange);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      if (typeof customCleanup === 'function') customCleanup();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh || (obj as THREE.Line).isLine) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else if (m.material) {
            m.material.dispose();
          }
        }
      });
      if (shadowTex) shadowTex.dispose();
      if (shadowMesh) shadowMesh.geometry.dispose();
      envTarget.dispose();
      materials.dispose();
      renderer.dispose();
      container.innerHTML = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDark, lowPower, contextLost, continuous, interactive, ...deps]);

  return (
    <div className={`relative w-full overflow-hidden border border-[var(--border)] bg-[var(--bg-elevated)] ${className}`} style={{ height }}>
      {lowPower || contextLost ? (
        <div className="w-full h-full flex items-center justify-center p-4" role="img" aria-label={ariaLabel}>
          {fallback}
        </div>
      ) : (
        <div ref={mountRef} className="w-full h-full" role="img" aria-label={ariaLabel} />
      )}
      <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setLowPower((v) => !v)}
          className="px-2 py-1 text-[11px] font-medium border border-[var(--border)] bg-[var(--bg-elevated)] text-[var(--muted)] hover:text-[var(--fg)] transition-colors whitespace-nowrap shrink-0"
          title={lowPower ? 'Enable 3D studio view' : 'Switch to lightweight 2D schematic'}
        >
          {lowPower ? '3D View' : '2D View'}
        </button>
      </div>
    </div>
  );
}
