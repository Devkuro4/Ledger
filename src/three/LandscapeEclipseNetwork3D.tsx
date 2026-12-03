import React from 'react';
import * as THREE from 'three';
import { ThreeStage, type StageContext } from './ThreeStage';

export interface DailyLandscapePoint {
  at: string;
  count: number;
  guardViolations: number;
  riskFailed: number;
  unmatched: number;
  rest: boolean;
}

export function ProgressLandscape3D({
  days,
  selectedDate,
  onSelectDate,
  height = 290,
}: {
  days: DailyLandscapePoint[];
  selectedDate: string | null;
  onSelectDate: (at: string) => void;
  height?: number;
}) {
  const onSetup = (ctx: StageContext) => {
    const { rootGroup, materials, setPickables } = ctx;
    const pickables: THREE.Object3D[] = [];

    const grid = new THREE.GridHelper(5.0, 14, ctx.isDark ? 0x3f3f46 : 0xa1a1aa, ctx.isDark ? 0x202025 : 0xe4e4e7);
    grid.position.y = -0.85;
    rootGroup.add(grid);

    const n = Math.max(days.length, 1);
    const pts: THREE.Vector3[] = [];

    days.forEach((d, idx) => {
      const x = -2.1 + (idx / Math.max(1, n - 1)) * 4.2;
      const cleanCount = Math.max(0, d.count - d.guardViolations - d.riskFailed - d.unmatched);
      // Height rewards disciplined adherence, NOT raw trading volume
      const elevation = d.count === 0 ? 0.1 : 0.35 + Math.min(1.35, cleanCount * 0.28);
      const y = -0.85 + elevation / 2;

      const isSelected = selectedDate === d.at;
      const hasIssue = d.guardViolations > 0 || d.riskFailed > 0;

      const mat = hasIssue
        ? materials.riskWarn.clone()
        : isSelected
          ? materials.chrome.clone()
          : d.rest
            ? materials.frostedSilver.clone()
            : d.count > 0
              ? materials.brushedMetal.clone()
              : materials.matteBlack.clone();

      const col = new THREE.Mesh(new THREE.BoxGeometry(0.22, elevation, 0.42), mat);
      col.position.set(x, y, 0);
      col.castShadow = true;
      col.userData = { at: d.at };
      rootGroup.add(col);
      pickables.push(col);

      pts.push(new THREE.Vector3(x, -0.85 + elevation + 0.08, 0));
    });

    if (pts.length >= 2) {
      const ridgeGeo = new THREE.BufferGeometry().setFromPoints(pts);
      rootGroup.add(new THREE.Line(ridgeGeo, materials.wireframe));
    }

    setPickables(pickables);
  };

  return (
    <ThreeStage
      height={height}
      ariaLabel="Interactive 3D monochrome discipline and performance landscape"
      cameraPosition={[0, 1.85, 4.4]}
      continuous={false}
      groundShadow={false}
      onSetup={onSetup}
      onPick={(obj) => {
        const at = obj?.userData?.at as string | undefined;
        if (at) onSelectDate(at);
      }}
      deps={[JSON.stringify(days), selectedDate]}
      fallback={
        <div className="flex items-end gap-1.5 w-full h-full px-3 py-4">
          {days.map((d) => {
            const clean = Math.max(0, d.count - d.guardViolations - d.riskFailed);
            const hPct = d.count === 0 ? 12 : Math.min(95, 25 + clean * 18);
            return (
              <button
                key={d.at}
                type="button"
                onClick={() => onSelectDate(d.at)}
                title={d.at}
                className={`flex-1 border transition-colors ${
                  selectedDate === d.at ? 'border-[var(--fg)] bg-[var(--fg)]' : 'border-[var(--border)] bg-[var(--bg-muted)]'
                }`}
                style={{ height: `${hPct}%` }}
              />
            );
          })}
        </div>
      }
    />
  );
}

export function EclipseCorona3D({ height = 270 }: { height?: number }) {
  let coronaRing: THREE.Mesh | null = null;
  let outerHalo: THREE.Mesh | null = null;

  const onSetup = (ctx: StageContext) => {
    const { rootGroup, materials } = ctx;

    // Matte obsidian occulting disc
    const disc = new THREE.Mesh(new THREE.SphereGeometry(0.92, 48, 48), materials.matteBlack);
    disc.position.z = 0.08;
    rootGroup.add(disc);

    // Silver luminous corona ring
    const coronaMat = new THREE.MeshStandardMaterial({
      color: 0xf4f4f5,
      emissive: 0xd4d4d8,
      emissiveIntensity: ctx.isDark ? 0.85 : 0.4,
      roughness: 0.25,
      metalness: 0.6,
    });
    coronaRing = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.026, 20, 96), coronaMat);
    rootGroup.add(coronaRing);

    outerHalo = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.008, 12, 96), materials.frostedSilver);
    rootGroup.add(outerHalo);
  };

  const onUpdate = (_ctx: StageContext, elapsed: number) => {
    if (coronaRing) {
      const s = 1 + Math.sin(elapsed * 0.7) * 0.015;
      coronaRing.scale.set(s, s, 1);
    }
    if (outerHalo) {
      outerHalo.rotation.z = elapsed * 0.06;
    }
  };

  return (
    <ThreeStage
      height={height}
      ariaLabel="Monochrome solar eclipse with subtle silver corona"
      cameraPosition={[0, 0, 3.6]}
      interactive={false}
      groundShadow={false}
      onSetup={onSetup}
      onUpdate={onUpdate}
      fallback={
        <div className="flex items-center justify-center w-full h-full">
          <div className="w-36 h-36 rounded-full bg-[#080809] border-2 border-[var(--border-strong)] shadow-[0_0_40px_rgba(255,255,255,0.18)]" />
        </div>
      }
    />
  );
}

export interface ConnectionNodeInfo {
  id: string;
  label: string;
  status: string;
  active: boolean;
}

export function ConnectionsNetwork3D({
  nodes,
  selectedId,
  onSelect,
  height = 280,
}: {
  nodes: ConnectionNodeInfo[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  height?: number;
}) {
  let netGroup: THREE.Group | null = null;

  const onSetup = (ctx: StageContext) => {
    const { rootGroup, materials, setPickables } = ctx;
    const pickables: THREE.Object3D[] = [];
    netGroup = new THREE.Group();
    rootGroup.add(netGroup);

    // Central LEDGER hub
    const hub = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 1), materials.chrome);
    hub.castShadow = true;
    netGroup.add(hub);

    const n = Math.max(nodes.length, 1);
    nodes.forEach((node, idx) => {
      const angle = (idx / n) * Math.PI * 2 - Math.PI / 2;
      const pos = new THREE.Vector3(Math.cos(angle) * 1.65, Math.sin(idx * 1.2) * 0.25, Math.sin(angle) * 1.65);

      const mat =
        selectedId === node.id
          ? materials.chrome.clone()
          : node.active
            ? materials.brushedMetal.clone()
            : materials.matteBlack.clone();

      const sat = new THREE.Mesh(new THREE.SphereGeometry(selectedId === node.id ? 0.24 : 0.19, 28, 28), mat);
      sat.position.copy(pos);
      sat.userData = { nodeId: node.id };

      if (node.active) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.012, 10, 32), materials.frostedSilver);
        ring.rotation.x = Math.PI / 2;
        sat.add(ring);
      }

      netGroup!.add(sat);
      pickables.push(sat);

      const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), pos]);
      netGroup!.add(new THREE.Line(lineGeo, node.active ? materials.wireframe : materials.hairline));
    });

    setPickables(pickables);
  };

  const onUpdate = (_ctx: StageContext, _elapsed: number, delta: number) => {
    if (netGroup) netGroup.rotation.y += delta * 0.12;
  };

  return (
    <ThreeStage
      height={height}
      ariaLabel="Interactive 3D ecosystem network of connected trading accounts and data sources"
      cameraPosition={[0, 1.45, 4.1]}
      onSetup={onSetup}
      onUpdate={onUpdate}
      onPick={(obj) => {
        const id = obj?.userData?.nodeId as string | undefined;
        if (id) onSelect(id);
      }}
      deps={[JSON.stringify(nodes), selectedId]}
      fallback={
        <div className="grid grid-cols-2 gap-2 w-full">
          {nodes.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => onSelect(n.id)}
              className={`p-3 border text-left ${
                selectedId === n.id ? 'border-[var(--fg)] bg-[var(--bg-muted)]' : 'border-[var(--border)]'
              }`}
            >
              <div className="text-xs font-medium">{n.label}</div>
              <div className="text-[11px] text-[var(--muted)] mt-0.5">{n.status}</div>
            </button>
          ))}
        </div>
      }
    />
  );
}
