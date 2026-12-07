import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chatPlan} from '../src/chat-plan.ts';
test('extracts stated plan',()=>assert.deepEqual(chatPlan('Long SOL at 140, stop loss 135, target 155, size 2'),{side:'long',market:'SOL-PERP',entryMin:'140',entryMax:'140',stop:'135',target:'155',size:'2'}));
test('followup changes only stated field',()=>assert.deepEqual(chatPlan('Move my stop loss to 136'),{stop:'136'}));
test('does not invent numbers or interpret percent as money',()=>{assert.equal(chatPlan('risk 2%'),null);assert.equal(chatPlan('I feel anxious'),null);});
