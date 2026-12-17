import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const source=readFileSync(new URL('../trio/trumpet.js',import.meta.url),'utf8');
test('hand detection pauses without closing the camera, resumes once, and ignores late results',()=>{
 const ctx=vm.createContext({});vm.runInContext(source+';this.hand=Hand;',ctx);
 const hand=ctx.hand;let starts=0,stops=0,updates=0,callback;
 hand.el={};hand.model={detectStart(el,cb){starts++;callback=cb},detectStop(){stops++}};
 hand.onResults=()=>updates++;
 hand.setDetectionActive(true);hand.setDetectionActive(true);callback([]);
 assert.equal(starts,1);assert.equal(updates,1);
 hand.setDetectionActive(false);hand.setDetectionActive(false);callback([]);
 assert.equal(stops,1);assert.equal(updates,1);assert.ok(hand.el);
 hand.setDetectionActive(true);callback([]);
 assert.equal(starts,2);assert.equal(updates,2);
 hand.generation++;callback([]);assert.equal(updates,2);
});
