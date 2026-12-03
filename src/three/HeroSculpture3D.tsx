import React from 'react';
import * as THREE from 'three';
import { ThreeStage, type StageContext } from './ThreeStage';

export function HeroSculpture3D({ height = 380 }: { height?: number }) {
  let outerRing: THREE.Mesh | null = null;
  let midRing: THREE.Mesh | null = null;
  let innerCore: THREE.Mesh | null = null;
  let balanceBar: THREE.Group | null = null;

  const onSetup = (ctx: StageContext) => {
    const { rootGroup, materials } = ctx;

    // 1. Primary silhouette: precision beveled obsidian & chrome core monolith
    const coreGeo = new THREE.OctahedronGeometry(0.72, 1);
    innerCore = new THREE.Mesh(coreGeo, materials.matteBlack);
    innerCore.castShadow = true;
    rootGroup.add(innerCore);

    const coreWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(coreGeo, 10),
      materials.wireframe
    );
    innerCore.add(coreWire);

    // 2. Outer calibrated brushed metal ring
    const outerGeo = new THREE.TorusGeometry(1.48, 0.045, 20, 96);
    outerRing = new THREE.Mesh(outerGeo, materials.brushedMetal);
    outerRing.rotation.x = Math.PI / 3;
    outerRing.castShadow = true;
    rootGroup.add(outerRing);

    // 3. Secondary chrome gimbal ring
    const midGeo = new THREE.TorusGeometry(1.12, 0.035, 18, 84);
    midRing = new THREE.Mesh(midGeo, materials.chrome);
    midRing.rotation.y = Math.PI / 4;
    midRing.castShadow = true;
    rootGroup.add(midRing);

    // 4. Frosted silver horizontal equilibrium bar ("YOU VS. YOU")
    balanceBar = new THREE.Group();
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.032, 0.06), materials.chrome);
    const leftWeight = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.18, 24), materials.brushedMetal);
    leftWeight.position.set(-1.22, 0, 0);
    const rightWeight = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.18, 24), materials.matteBlack);
    rightWeight.position.set(1.22, 0, 0);
    balanceBar.add(beam, leftWeight, rightWeight);
    rootGroup.add(balanceBar);

    // 5. Calibration tick marks (InstancedMesh)
    const tickGeo = new THREE.BoxGeometry(0.02, 0.09, 0.02);
    const ticks = new THREE.InstancedMesh(tickGeo, materials.accentWhite, 24);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * 1.66, 0, Math.sin(a) * 1.66);
      dummy.rotation.set(0, -a, 0);
      dummy.updateMatrix();
      ticks.setMatrixAt(i, dummy.matrix);
    }
    ticks.instanceMatrix.needsUpdate = true;
    ticks.computeBoundingSphere();
    rootGroup.add(ticks);

    // 6. Base pedestal ring
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.05, 0.08, 48),
      materials.matteBlack
    );
    plinth.position.y = -1.35;
    plinth.receiveShadow = true;
    rootGroup.add(plinth);
  };

  const onUpdate = (_ctx: StageContext, elapsed: number, delta: number) => {
    if (outerRing) outerRing.rotation.z += delta * 0.22;
    if (midRing) midRing.rotation.x += delta * 0.31;
    if (innerCore) innerCore.rotation.y += delta * 0.18;
    if (balanceBar) balanceBar.rotation.z = Math.sin(elapsed * 0.65) * 0.06;
  };

  return (
    <ThreeStage
      height={height}
      ariaLabel="Monochrome 3D equilibrium sculpture representing trading discipline and balance"
      cameraPosition={[0, 1.35, 4.7]}
      onSetup={onSetup}
      onUpdate={onUpdate}
      fallback={
        <svg viewBox="0 0 360 220" className="w-full h-full max-w-md text-[var(--fg)]">
          <circle cx="180" cy="110" r="76" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="1.5" />
          <ellipse cx="180" cy="110" rx="92" ry="34" fill="none" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1.5" transform="rotate(-18 180 110)" />
          <polygon points="180,58 214,110 180,162 146,110" fill="none" stroke="currentColor" strokeWidth="1.75" />
          <line x1="78" y1="110" x2="282" y2="110" stroke="currentColor" strokeOpacity="0.7" strokeWidth="1.5" />
          <circle cx="78" cy="110" r="5" fill="currentColor" />
          <circle cx="282" cy="110" r="5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      }
    />
  );
}
