import React from 'react';
import * as THREE from 'three';
import { ThreeStage, type StageContext } from './ThreeStage';

export type LanternOrbState = 'idle' | 'processing' | 'responding' | 'reviewing' | 'unavailable';

export function LanternOrb3D({
  state,
  height = 240,
}: {
  state: LanternOrbState;
  height?: number;
}) {
  let core: THREE.Mesh | null = null;
  let ringA: THREE.Mesh | null = null;
  let ringB: THREE.Mesh | null = null;
  let glassShell: THREE.Mesh | null = null;

  const onSetup = (ctx: StageContext) => {
    const { rootGroup, materials } = ctx;

    // Inner kinetic metallic core
    const coreMat =
      state === 'unavailable'
        ? materials.matteBlack.clone()
        : state === 'processing' || state === 'responding'
          ? materials.chrome.clone()
          : materials.brushedMetal.clone();

    core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.58, 3), coreMat);
    core.castShadow = true;
    rootGroup.add(core);

    // Outer optical glass sphere
    glassShell = new THREE.Mesh(new THREE.SphereGeometry(0.86, 40, 40), materials.glass);
    glassShell.renderOrder = 2;
    rootGroup.add(glassShell);

    // Precision caliper rings
    ringA = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.02, 16, 72), materials.chrome);
    ringA.rotation.x = Math.PI / 2.6;
    rootGroup.add(ringA);

    ringB = new THREE.Mesh(new THREE.TorusGeometry(1.28, 0.014, 14, 72), materials.frostedSilver);
    ringB.rotation.y = Math.PI / 3;
    rootGroup.add(ringB);
  };

  const onUpdate = (_ctx: StageContext, elapsed: number, delta: number) => {
    const speed =
      state === 'processing'
        ? 2.2
        : state === 'responding'
          ? 1.35
          : state === 'reviewing'
            ? 0.9
            : state === 'unavailable'
              ? 0.1
              : 0.45;

    if (core) {
      core.rotation.y += delta * speed * 0.65;
      core.rotation.x += delta * speed * 0.25;
      const pulse =
        state === 'processing'
          ? 1 + Math.sin(elapsed * 5.2) * 0.06
          : state === 'responding'
            ? 1 + Math.sin(elapsed * 3.1) * 0.04
            : 1 + Math.sin(elapsed * 1.4) * 0.015;
      core.scale.setScalar(pulse);
    }
    if (ringA) ringA.rotation.z += delta * speed * 0.5;
    if (ringB) ringB.rotation.x -= delta * speed * 0.35;
  };

  return (
    <ThreeStage
      height={height}
      ariaLabel={`Lantern AI orb in ${state} state`}
      cameraPosition={[0, 0.45, 3.6]}
      onSetup={onSetup}
      onUpdate={onUpdate}
      deps={[state]}
      fallback={
        <div className="flex flex-col items-center justify-center gap-2">
          <div className="w-24 h-24 rounded-full border border-[var(--border-strong)] flex items-center justify-center bg-[var(--bg-muted)]">
            <div className="w-10 h-10 rounded-full border border-[var(--fg)]" />
          </div>
          <span className="text-xs font-mono uppercase tracking-wider text-[var(--muted)]">{state}</span>
        </div>
      }
    />
  );
}
