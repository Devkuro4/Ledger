import {test} from 'node:test';
import assert from 'node:assert/strict';
import {previewGeometry,previewPrice} from '../src/commit-preview.ts';
import type {Plan} from '../src/engine.ts';
const p:Plan={id:'test',accountId:'preview',market:'SOL-PERP',side:'long',entry:150,stop:0,target:0,size:1,leverage:1,rationale:'test',committedAt:'2026-12-07T00:00:00Z'};
test('partial plan levels respond before plan is complete',()=>{const a=previewGeometry(p,150);const b=previewGeometry({...p,stop:147},150);const c=previewGeometry({...p,stop:145},150);assert.notEqual(a.stopY,b.stopY);assert.notEqual(b.stopY,c.stopY);assert.equal(b.entryY,c.entryY);});
test('drag conversion uses fixed price scale for long and short',()=>{for(const side of ['long','short'] as const){const g=previewGeometry({...p,side,stop:side==='long'?147:153,target:side==='long'?159:141},150);assert.ok(Math.abs(previewPrice(g.entryY,g)-150)<1e-6);assert.ok(side==='long'?g.targetY<g.entryY&&g.entryY<g.stopY:g.stopY<g.entryY&&g.entryY<g.targetY);}});
