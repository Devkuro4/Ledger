import {test} from 'node:test';import assert from 'node:assert/strict';
import {bootstrapDecision,refreshDecision,writeDecision,transientCloudError} from '../src/cloud-policy.ts';
test('new device automatically loads cloud positions',()=>assert.equal(bootstrapDecision('empty','positions','empty',null),'load'));
test('identical state resumes sync without replacing it',()=>assert.equal(bootstrapDecision('positions','positions','empty',null),'keep'));
test('clean cached account receives updated positions on reload',()=>assert.equal(bootstrapDecision('old','new','empty','old'),'load'));
test('unsaved local records are protected from cloud replacement',()=>assert.equal(bootstrapDecision('local','remote','empty','old'),'conflict'));
test('initial local-only records may upload, but known deleted records cannot silently resurrect',()=>{assert.equal(bootstrapDecision('local',null,'empty',null),'upload');assert.equal(bootstrapDecision('old',null,'empty','old'),'conflict');assert.equal(bootstrapDecision('empty',null,'empty',null),'keep')});
test('polling applies remote updates only to clean local state',()=>{assert.equal(refreshDecision('old','old',true),'load');assert.equal(refreshDecision('dirty','old',true),'conflict');assert.equal(refreshDecision('dirty','old',false),'none')});

test('lost write acknowledgement accepts identical server state',()=>assert.equal(writeDecision('new','old','new','a','b'),'ack'));
test('dirty local state cannot overwrite another device revision',()=>assert.equal(writeDecision('phone','old','pc','a','b'),'conflict'));
test('new account writes first position and subsequent changes with expected revision',()=>{assert.equal(writeDecision('position','empty',null,null,null),'insert');assert.equal(writeDecision('closed','position','position','a','a'),'update')});
test('connection errors retry while permission or conflict errors do not',()=>{assert.equal(transientCloudError(new TypeError('Failed to fetch')),true);assert.equal(transientCloudError({code:'PGRST001'}),true);assert.equal(transientCloudError({code:'42501',message:'permission denied'}),false);assert.equal(transientCloudError(new Error('Cloud journal changed')),false)});
