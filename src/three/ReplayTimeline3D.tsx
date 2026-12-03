import React from 'react';
import * as THREE from 'three';
import type { VisualEvent } from '../visual-model';
import { ThreeStage, type StageContext } from './ThreeStage';

export function ReplayTimeline3D({
  events,
  activeIndex,
  onSelectIndex,
  stopPrice,
  targetPrice,
  height = 260,
}: {
  events: VisualEvent[];
  activeIndex: number;
  onSelectIndex: (index: number) => void;
  stopPrice?: number;
  targetPrice?: number;
  height?: number;
}) {
  const onSetup = (ctx: StageContext) => {
    const { rootGroup, materials, setPickables } = ctx;
    const pickables: THREE.Object3D[] = [];

    const prices = events
      .map((e) => e.price)
      .filter((p): p is number => typeof p === 'number' && Number.isFinite(p) && p > 0);
    if (stopPrice && stopPrice > 0) prices.push(stopPrice);
    if (targetPrice && targetPrice > 0) prices.push(targetPrice);

    const lo = prices.length ? Math.min(...prices) : 0;
    const hi = prices.length ? Math.max(...prices) : 1;
    const span = Math.max(hi - lo, 1e-6);

    const mapY = (p?: number) => (p && prices.length ? ((p - lo) / span) * 1.6 - 0.8 : 0);

    // Reference stop & target glass planes
    if (stopPrice && prices.length) {
      const stopPlane = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.015, 0.8), materials.riskViolation);
      stopPlane.position.y = mapY(stopPrice);
      rootGroup.add(stopPlane);
    }
    if (targetPrice && prices.length) {
      const targetPlane = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.015, 0.8), materials.riskReward);
      targetPlane.position.y = mapY(targetPrice);
      rootGroup.add(targetPlane);
    }

    const n = Math.max(events.length, 1);
    const points: THREE.Vector3[] = [];

    events.forEach((ev, idx) => {
      const x = n === 1 ? 0 : -1.5 + (idx / (n - 1)) * 3.0;
      const y = mapY(ev.price);
      const z = Math.sin(idx * 0.9) * 0.28;
      const pt = new THREE.Vector3(x, y, z);
      points.push(pt);

      const isActive = idx === activeIndex;
      const node = new THREE.Mesh(
        new THREE.SphereGeometry(isActive ? 0.14 : 0.09, 24, 24),
        (isActive ? materials.chrome : materials.brushedMetal).clone()
      );
      node.position.copy(pt);
      node.userData = { eventIdx: idx };

      if (isActive) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.014, 10, 32), materials.accentWhite);
        ring.rotation.x = Math.PI / 2;
        node.add(ring);
      }

      rootGroup.add(node);
      pickables.push(node);
    });

    if (points.length >= 2) {
      const curve = new THREE.CatmullRomCurve3(points);
      const tubeGeo = new THREE.TubeGeometry(curve, Math.max(24, points.length * 10), 0.018, 8, false);
      const tube = new THREE.Mesh(tubeGeo, materials.frostedSilver);
      rootGroup.add(tube);
    }

    setPickables(pickables);
  };

  return (
    <ThreeStage
      height={height}
      ariaLabel="Interactive 3D spatial execution timeline"
      cameraPosition={[0, 0.9, 3.9]}
      continuous={false}
      groundShadow={false}
      onSetup={onSetup}
      onPick={(obj) => {
        const idx = obj?.userData?.eventIdx;
        if (typeof idx === 'number') onSelectIndex(idx);
      }}
      deps={[JSON.stringify(events), activeIndex, stopPrice, targetPrice]}
      fallback={
        <div className="flex items-center gap-2 overflow-x-auto w-full px-2">
          {events.map((ev, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => onSelectIndex(idx)}
              className={`px-3 py-2 border text-left shrink-0 ${
                idx === activeIndex ? 'border-[var(--fg)] bg-[var(--bg-muted)]' : 'border-[var(--border)]'
              }`}
            >
              <div className="text-[11px] font-medium">{ev.label}</div>
              <div className="font-mono text-xs text-[var(--muted)]">
                {ev.price !== undefined ? ev.price : '—'}
              </div>
            </button>
          ))}
        </div>
      }
    />
  );
}
