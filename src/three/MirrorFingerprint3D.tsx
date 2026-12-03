import React from 'react';
import * as THREE from 'three';
import { ThreeStage, type StageContext } from './ThreeStage';

export interface FingerprintAxis {
  key: string;
  label: string;
  score: number | null;
  previousScore?: number | null;
  count: number;
}

export function MirrorFingerprint3D({
  axes,
  showComparison,
  selectedAxis,
  onSelectAxis,
  height = 310,
}: {
  axes: FingerprintAxis[];
  showComparison: boolean;
  selectedAxis: string | null;
  onSelectAxis: (key: string) => void;
  height?: number;
}) {
  let structureGroup: THREE.Group | null = null;

  const onSetup = (ctx: StageContext) => {
    const { rootGroup, materials, setPickables } = ctx;
    const pickables: THREE.Object3D[] = [];
    structureGroup = new THREE.Group();
    rootGroup.add(structureGroup);

    // Outer geodesic reference wireframe
    const cageGeo = new THREE.IcosahedronGeometry(1.55, 1);
    const cage = new THREE.LineSegments(new THREE.EdgesGeometry(cageGeo), materials.hairline);
    structureGroup.add(cage);
    cageGeo.dispose();

    const n = Math.max(axes.length, 3);
    const currentPts: THREE.Vector3[] = [];
    const prevPts: THREE.Vector3[] = [];

    axes.forEach((ax, i) => {
      const theta = (i / n) * Math.PI * 2;
      const phi = (i % 2 === 0 ? 0.35 : -0.35) + Math.PI / 2;
      const dir = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta),
        Math.cos(phi) * 0.7,
        Math.sin(phi) * Math.sin(theta)
      ).normalize();

      // Axis spine
      const spineGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        dir.clone().multiplyScalar(1.45),
      ]);
      structureGroup!.add(new THREE.Line(spineGeo, materials.hairline));

      const rCur = ax.score === null ? 0.32 : 0.35 + (ax.score / 100) * 1.08;
      const curPos = dir.clone().multiplyScalar(rCur);
      currentPts.push(curPos);

      const rPrev = ax.previousScore == null ? rCur : 0.35 + (ax.previousScore / 100) * 1.08;
      prevPts.push(dir.clone().multiplyScalar(rPrev));

      // Interactive node sphere
      const isSelected = selectedAxis === ax.key;
      const nodeMat =
        ax.score === null
          ? materials.matteBlack.clone()
          : isSelected
            ? materials.chrome.clone()
            : materials.brushedMetal.clone();

      const node = new THREE.Mesh(new THREE.SphereGeometry(isSelected ? 0.13 : 0.095, 24, 24), nodeMat);
      node.position.copy(curPos);
      node.userData = { axisKey: ax.key };
      structureGroup!.add(node);
      pickables.push(node);
    });

    // Interconnected current perimeter loop
    if (currentPts.length >= 3) {
      const loopGeo = new THREE.BufferGeometry().setFromPoints([...currentPts, currentPts[0]]);
      structureGroup.add(new THREE.Line(loopGeo, materials.wireframe));

      // Webbing to center
      currentPts.forEach((pt) => {
        const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), pt]);
        structureGroup!.add(new THREE.Line(g, materials.wireframe));
      });
    }

    // Optional comparison loop
    if (showComparison && prevPts.length >= 3) {
      const prevMat = new THREE.LineDashedMaterial({
        color: ctx.isDark ? 0x71717a : 0x52525b,
        dashSize: 0.08,
        gapSize: 0.05,
      });
      const prevGeo = new THREE.BufferGeometry().setFromPoints([...prevPts, prevPts[0]]);
      const prevLine = new THREE.Line(prevGeo, prevMat);
      prevLine.computeLineDistances();
      structureGroup.add(prevLine);
    }

    setPickables(pickables);
  };

  const onUpdate = (_ctx: StageContext, _elapsed: number, delta: number) => {
    if (structureGroup) {
      structureGroup.rotation.y += delta * 0.16;
    }
  };

  return (
    <ThreeStage
      height={height}
      ariaLabel="Interactive 3D behavioral fingerprint wireframe and nodes"
      cameraPosition={[0, 0.85, 4.1]}
      onSetup={onSetup}
      onUpdate={onUpdate}
      onPick={(obj) => {
        const key = obj?.userData?.axisKey as string | undefined;
        if (key) onSelectAxis(key);
      }}
      deps={[JSON.stringify(axes), showComparison, selectedAxis]}
      fallback={
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 w-full">
          {axes.map((a) => (
            <button
              key={a.key}
              type="button"
              onClick={() => onSelectAxis(a.key)}
              className={`p-2.5 text-left border transition-colors ${
                selectedAxis === a.key ? 'border-[var(--fg)] bg-[var(--bg-muted)]' : 'border-[var(--border)]'
              }`}
            >
              <div className="text-[11px] text-[var(--muted)]">{a.label}</div>
              <div className="font-mono text-sm font-semibold mt-0.5">
                {a.score === null ? '—' : `${a.score}%`}
              </div>
              <div className="text-[10px] text-[var(--muted)]">{a.count} obs.</div>
            </button>
          ))}
        </div>
      }
    />
  );
}
