import React, { useMemo } from 'react';
import * as THREE from 'three';
import { ThreeStage, type StageContext } from './ThreeStage';

export interface AllocationNode {
  id: string;
  label: string;
  value: number;
  sharePct: number;
  detail: string;
}

export function PortfolioSpheres3D({
  nodes,
  selectedId,
  onSelect,
  height = 290,
}: {
  nodes: AllocationNode[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  height?: number;
}) {
  const safeNodes = useMemo(() => {
    const positive = nodes.filter((n) => n.value > 0);
    return positive.length ? positive : [{ id: 'cash', label: 'Available Equity', value: 1, sharePct: 100, detail: 'No active margin allocation' }];
  }, [nodes]);

  const meshById = new Map<string, THREE.Mesh>();

  const onSetup = (ctx: StageContext) => {
    const { rootGroup, materials, setPickables } = ctx;
    const pickables: THREE.Object3D[] = [];

    const total = safeNodes.reduce((s, n) => s + n.value, 0) || 1;
    const count = safeNodes.length;

    // Ground orbital ring
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.55, 1.58, 64), materials.frostedSilver);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.75;
    rootGroup.add(ring);

    safeNodes.forEach((node, idx) => {
      const share = node.value / total;
      const radius = 0.24 + Math.sqrt(share) * 0.56;
      const angle = count === 1 ? 0 : (idx / count) * Math.PI * 2 - Math.PI / 2;
      const orbitR = count === 1 ? 0 : 1.18;

      const mat =
        idx % 3 === 0
          ? materials.chrome.clone()
          : idx % 3 === 1
            ? materials.brushedMetal.clone()
            : materials.matteBlack.clone();

      const sphere = new THREE.Mesh(new THREE.SphereGeometry(radius, 36, 36), mat);
      sphere.position.set(Math.cos(angle) * orbitR, radius - 0.55, Math.sin(angle) * orbitR);
      sphere.castShadow = true;
      sphere.userData = { nodeId: node.id, baseY: sphere.position.y };

      if (selectedId === node.id) {
        const halo = new THREE.Mesh(
          new THREE.TorusGeometry(radius + 0.08, 0.014, 12, 48),
          materials.accentWhite
        );
        halo.rotation.x = Math.PI / 2;
        sphere.add(halo);
      }

      rootGroup.add(sphere);
      meshById.set(node.id, sphere);
      pickables.push(sphere);
    });

    setPickables(pickables);
  };

  const onUpdate = (_ctx: StageContext, elapsed: number) => {
    let idx = 0;
    meshById.forEach((mesh, id) => {
      const base = Number(mesh.userData.baseY ?? 0);
      const bump = id === selectedId ? 0.12 : 0;
      mesh.position.y = base + bump + Math.sin(elapsed * 1.1 + idx * 1.4) * 0.035;
      idx++;
    });
  };

  const onPick = (obj: THREE.Object3D | null) => {
    if (!obj) return;
    const id = obj.userData?.nodeId ?? obj.parent?.userData?.nodeId;
    if (typeof id === 'string') onSelect(id);
  };

  return (
    <ThreeStage
      height={height}
      ariaLabel="Interactive 3D portfolio allocation spheres"
      cameraPosition={[0, 1.5, 4.3]}
      onSetup={onSetup}
      onUpdate={onUpdate}
      onPick={onPick}
      deps={[JSON.stringify(safeNodes), selectedId]}
      fallback={
        <div className="w-full h-full flex items-center justify-around gap-3 px-4">
          {safeNodes.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => onSelect(n.id)}
              className={`flex flex-col items-center justify-center border p-3 transition-colors ${
                selectedId === n.id
                  ? 'border-[var(--fg)] bg-[var(--bg-muted)]'
                  : 'border-[var(--border)] bg-[var(--bg)]'
              }`}
            >
              <span className="text-xs font-medium">{n.label}</span>
              <span className="font-mono text-sm font-semibold mt-1">{n.sharePct.toFixed(1)}%</span>
            </button>
          ))}
        </div>
      }
    />
  );
}
