import React from 'react';
import * as THREE from 'three';
import type { Plan } from '../engine';
import { planLevels } from '../visual-model';
import { plannedMetrics } from '../commit-model';
import { ThreeStage, type StageContext } from './ThreeStage';

export type BlueprintZone = 'entry' | 'stop' | 'target' | 'leverage';

export function Blueprint3D({
  plan,
  selectedZone,
  onSelectZone,
  height = 310,
}: {
  plan: Plan;
  selectedZone: BlueprintZone | null;
  onSelectZone: (zone: BlueprintZone) => void;
  height?: number;
}) {
  const levels = planLevels(plan);
  const metrics = plannedMetrics(plan);

  const onSetup = (ctx: StageContext) => {
    const { rootGroup, materials, setPickables } = ctx;
    const pickables: THREE.Object3D[] = [];

    // Architectural grid base
    const grid = new THREE.GridHelper(4.2, 14, ctx.isDark ? 0x3f3f46 : 0xa1a1aa, ctx.isDark ? 0x202025 : 0xd4d4d8);
    grid.position.y = -1.2;
    rootGroup.add(grid);

    if (!levels) {
      const placeholder = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.25, 1.6), materials.wireframe as unknown as THREE.Material);
      const wire = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.6, 0.4, 1.6)), materials.wireframe);
      rootGroup.add(wire);
      void placeholder;
      return;
    }

    const { lo, hi, stop, target, scale } = levels;
    const span = Math.max(scale.hi - scale.lo, 1e-6);
    const mapY = (p: number) => ((p - scale.lo) / span) * 2.2 - 1.1;

    const yLo = mapY(lo);
    const yHi = mapY(hi);
    const yStop = mapY(stop);
    const yTarget = mapY(target);
    const entryMid = (yLo + yHi) / 2;
    const entryH = Math.max(0.08, Math.abs(yHi - yLo));

    // 1. Entry Range Metallic Slab
    const entryMat = (selectedZone === 'entry' ? materials.chrome : materials.brushedMetal).clone();
    const entrySlab = new THREE.Mesh(new THREE.BoxGeometry(2.0, entryH, 1.2), entryMat);
    entrySlab.position.set(0, entryMid, 0);
    entrySlab.userData = { zone: 'entry' };
    entrySlab.add(new THREE.LineSegments(new THREE.EdgesGeometry(entrySlab.geometry), materials.wireframe));
    rootGroup.add(entrySlab);
    pickables.push(entrySlab);

    // 2. Potential Reward Volume (Entry -> Target)
    const rewardH = Math.max(0.08, Math.abs(yTarget - entryMid));
    const rewardMat = materials.riskReward.clone();
    rewardMat.opacity = selectedZone === 'target' ? 0.55 : 0.24;
    const rewardBox = new THREE.Mesh(new THREE.BoxGeometry(1.75, rewardH, 0.95), rewardMat);
    rewardBox.position.set(0, (yTarget + entryMid) / 2, 0);
    rewardBox.userData = { zone: 'target' };
    rewardBox.add(new THREE.LineSegments(new THREE.EdgesGeometry(rewardBox.geometry), materials.hairline));
    rootGroup.add(rewardBox);
    pickables.push(rewardBox);

    // Target ceiling plane
    const targetPlate = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.035, 1.35), materials.chrome);
    targetPlate.position.set(0, yTarget, 0);
    targetPlate.userData = { zone: 'target' };
    rootGroup.add(targetPlate);
    pickables.push(targetPlate);

    // 3. Planned Risk Volume (Entry -> Stop)
    const riskH = Math.max(0.08, Math.abs(entryMid - yStop));
    const riskMat = materials.riskViolation.clone();
    riskMat.opacity = selectedZone === 'stop' ? 0.55 : 0.24;
    const riskBox = new THREE.Mesh(new THREE.BoxGeometry(1.75, riskH, 0.95), riskMat);
    riskBox.position.set(0, (yStop + entryMid) / 2, 0);
    riskBox.userData = { zone: 'stop' };
    riskBox.add(new THREE.LineSegments(new THREE.EdgesGeometry(riskBox.geometry), materials.hairline));
    rootGroup.add(riskBox);
    pickables.push(riskBox);

    // Stop floor plane
    const stopPlate = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.035, 1.35), materials.matteBlack);
    stopPlate.position.set(0, yStop, 0);
    stopPlate.userData = { zone: 'stop' };
    rootGroup.add(stopPlate);
    pickables.push(stopPlate);

    // 4. Leverage Vertical Calibration Column
    const levScale = Math.min(2.1, Math.max(0.25, (plan.leverage || 1) / 10));
    const levPillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.14, levScale, 20),
      (selectedZone === 'leverage' ? materials.chrome : materials.frostedSilver).clone()
    );
    levPillar.position.set(1.38, -1.1 + levScale / 2, 0);
    levPillar.userData = { zone: 'leverage' };
    rootGroup.add(levPillar);
    pickables.push(levPillar);

    setPickables(pickables);
  };

  return (
    <ThreeStage
      height={height}
      ariaLabel="Interactive 3D architectural trading setup blueprint"
      cameraPosition={[2.8, 1.45, 3.6]}
      continuous={false}
      groundShadow={false}
      onSetup={onSetup}
      onPick={(obj) => {
        const z = obj?.userData?.zone as BlueprintZone | undefined;
        if (z) onSelectZone(z);
      }}
      deps={[plan.entry, plan.entryMin, plan.entryMax, plan.stop, plan.target, plan.size, plan.leverage, plan.side, selectedZone]}
      fallback={
        <div className="w-full h-full flex flex-col justify-between p-4 font-mono text-xs">
          <div className="flex justify-between border-b border-[var(--border)] pb-2">
            <span>Target</span>
            <span>{plan.target}</span>
          </div>
          <div className="flex justify-between border-y border-[var(--border-strong)] py-2 bg-[var(--bg-muted)] px-2">
            <span>Entry range</span>
            <span>{plan.entryMin ?? plan.entry} – {plan.entryMax ?? plan.entry}</span>
          </div>
          <div className="flex justify-between border-t border-[var(--border)] pt-2">
            <span>Stop</span>
            <span>{plan.stop}</span>
          </div>
          <div className="text-[var(--muted)] pt-2">
            R/R: {metrics.ratio ? `${metrics.ratio.toFixed(2)}:1` : '—'} · Leverage: {plan.leverage}x
          </div>
        </div>
      }
    />
  );
}
