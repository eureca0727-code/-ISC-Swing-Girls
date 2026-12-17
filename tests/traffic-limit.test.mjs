import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
test('both lanes stay within six cars during sustained blowing and return to four',()=>{
 const drawing={canvas:{width:1536,height:1024},clearRect(){},setTransform(){}};
 const ctx=vm.createContext({document:{getElementById:()=>({getContext:()=>drawing})},TrafficCars:{draw(){}},DIST_NEAR:2,DIST_FAR:5});
 vm.runInContext(readFileSync(new URL('../trio/traffic.js',import.meta.url),'utf8')+';this.traffic=Traffic;',ctx);
 const traffic=ctx.traffic;traffic.start();let peak=0;
 for(let now=0;now<120000;now+=33){traffic.tick(now,true,5);const count=traffic.cars.filter(c=>c.active).length;peak=Math.max(peak,count);assert.ok(count<=6);}
 assert.equal(peak,6);
 for(let now=120000;now<240000;now+=33)traffic.tick(now,false,2);
 assert.equal(traffic.cars.filter(c=>c.active).length,4);
});
