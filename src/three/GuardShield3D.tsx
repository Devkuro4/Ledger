import React from 'react';
import * as THREE from 'three';
import type { GuardState } from '../guard-model';
import { ThreeStage, type StageContext } from './ThreeStage';

export type ShieldSegmentKey =
  | 'maxRiskPct'
  | 'maxLeverage'
  | 'maxDailyLossPct'
  | 'maxTrades'
  | 'cooldownMinutes'
  | 'restDays'
  | 'commitment';

export interface ShieldSegmentInfo {
  key: ShieldSegmentKey;
  label: string;
  value: string;
  status: 'ok' | 'warn' | 'violation';
}

export function GuardShield3D({
  state,
  segments,
  selectedKey,
  onSelect,
  height = 330,
}: {
  state: GuardState;
  segments: ShieldSegmentInfo[];
  selectedKey: ShieldSegmentKey;
  onSelect: (key: ShieldSegmentKey) => void;
  height?: number;
}) {
  let shieldGroup: THREE.Group | null = null;

  const onSetup = (ctx: StageContext) => {
    const { rootGroup, materials, setPickables } = ctx;
    const pickables: THREE.Object3D[] = [];
    shieldGroup = new THREE.Group();
    rootGroup.add(shieldGroup);

    // Core central emblem (Accountability Mode)
    const coreMat =
      state.rules.mode === 'strict'
        ? materials.chrome.clone()
        : state.rules.mode === 'coach'
          ? materials.brushedMetal.clone()
          : materials.matteBlack.clone();
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.14, 6), coreMat);
    core.rotation.x = Math.PI / 2;
    core.castShadow = true;
    shieldGroup.add(core);

    const n = segments.length;
    const arc = (Math.PI * 2) / n;

    segments.forEach((seg, idx) => {
      const startAngle = idx * arc + 0.05;
      const endAngle = (idx + 1) * arc - 0.05;
      const innerR = 0.62;
      const outerR = selectedKey === seg.key ? 1.46 : 1.32;

      const shape = new THREE.Shape();
      shape.absarc(0, 0, outerR, startAngle, endAngle, false);
      shape.absarc(0, 0, innerR, endAngle, startAngle, true);
      shape.closePath();

      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: selectedKey === seg.key ? 0.16 : 0.09,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.02,
        bevelSegments: 2,
      });
      geo.center();

      // Re-offset center to radial midpoint so extrusion stays centered on Z while orbiting origin
      const midA = (startAngle + endAngle) / 2;
      const midR = (innerR + outerR) / 2;
      geo.dispose();

      // Build properly anchored wedge without centering away from origin
      const wedgeGeo = new THREE.ExtrudeGeometry(shape, {
        depth: selectedKey === seg.key ? 0.16 : 0.09,
        bevelEnabled: true,
        bevelThickness: 0.018,
        bevelSize: 0.018,
        bevelSegments: 2,
      });

      const mat =
        seg.status === 'violation'
          ? materials.riskViolation.clone()
          : seg.status === 'warn'
            ? materials.riskWarn.clone()
            : selectedKey === seg.key
              ? materials.chrome.clone()
              : idx % 2 === 0
                ? materials.brushedMetal.clone()
                : materials.matteBlack.clone();

      const mesh = new THREE.Mesh(wedgeGeo, mat);
      mesh.position.z = selectedKey === seg.key ? 0.09 : 0;
      mesh.castShadow = true;
      mesh.userData = { segmentKey: seg.key, midA, midR };

      const edge = new THREE.LineSegments(new THREE.EdgesGeometry(wedgeGeo, 15), materials.wireframe);
      mesh.add(edge);

      shieldGroup!.add(mesh);
      pickables.push(mesh);
    });

    // Outer calibrated perimeter ring
    const perimeter = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.024, 16, 72), materials.frostedSilver);
    shieldGroup.add(perimeter);

    setPickables(pickables);
  };

  const onUpdate = (_ctx: StageContext, elapsed: number) => {
    if (shieldGroup) {
      shieldGroup.rotation.y = Math.sin(elapsed * 0.45) * 0.18;
      shieldGroup.rotation.x = Math.cos(elapsed * 0.35) * 0.05;
    }
  };

  return (
    <ThreeStage
      height={height}
      ariaLabel="Interactive 3D layered metallic Guard protection shield"
      cameraPosition={[0, 0.3, 4.4]}
      onSetup={onSetup}
      onUpdate={onUpdate}
      onPick={(obj) => {
        const key = obj?.userData?.segmentKey as ShieldSegmentKey | undefined;
        if (key) onSelect(key);
      }}
      deps={[state.version, state.lockedUntil, selectedKey, JSON.stringify(segments)]}
      fallback={
        <div className="grid grid-cols-2 gap-2 w-full h-full p-2 overflow-y-auto">
          {segments.map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => onSelect(s.key)}
              className={`text-left p-2.5 border transition-colors ${
                selectedKey === s.key ? 'border-[var(--fg)] bg-[var(--bg-muted)]' : 'border-[var(--border)]'
              }`}
            >
              <div className="text-[11px] text-[var(--muted)]">{s.label}</div>
              <div className="font-mono text-xs font-semibold mt-0.5">{s.value}</div>
            </button>
          ))}
        </div>
      }
    />
  );
}
