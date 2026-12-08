import test from 'node:test';
import assert from 'node:assert/strict';
import {places,planTrip} from '../planner.js';
const base={selected:places,budget:300,start:600,end:1200,transport:'公交'};
test('预算、结束时间及营业时间约束',()=>{const p=planTrip(base);assert.ok(p.route.length>0);assert.ok(p.total<=300);for(const s of p.route){assert.ok(s.arrive>=s.open);assert.ok(s.finish<=s.close);assert.ok(s.finish<=1200);}for(let i=1;i<p.route.length;i++)assert.ok(p.route[i].arrive>=p.route[i-1].finish+p.route[i].journey);});
test('零预算步行仅安排免费地点',()=>{const p=planTrip({...base,budget:0,transport:'步行'});assert.ok(p.route.length);assert.equal(p.total,0);assert.ok(p.route.every(s=>s.cost===0));});
test('必去地点不可行时明确返回冲突',()=>{const p=planTrip({...base,budget:0,anchor:'palace'});assert.equal(p.anchorConflict,true);assert.ok(p.rejected.some(s=>s.id==='palace'));});
test('排除地点不会被重新插入且输入不被修改',()=>{const before=JSON.stringify(places);const p=planTrip({...base,excluded:['hill']});assert.ok(!p.route.some(s=>s.id==='hill'));assert.equal(JSON.stringify(places),before);});
test('没有可用时间不返回不可行路线',()=>assert.equal(planTrip({...base,end:600}).route.length,0));
