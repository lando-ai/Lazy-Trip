import test from 'node:test';
import assert from 'node:assert/strict';
import {makeArchive,restoreArchive} from '../archive.js';
const sample=()=>({profile:{date:'2026-11-03',city:'长春'},origin:{id:'origin',lat:43.8,lng:125.3},pool:[{id:'a',name:'地点'}],chosen:['a'],anchors:[],answers:{energy:'轻松'},cursor:600,returnHome:true,trip:{route:[{id:'a',status:'done'}]},expenses:[{amount:35}],history:[{status:'done'}],archives:[]});
test('归档完整保存规划上下文，且与当前对象独立',()=>{const state=sample(),archive=makeArchive(state);state.profile.city='北京';state.trip.route[0].status='pending';assert.equal(archive.profile.city,'长春');assert.equal(archive.trip.route[0].status,'done');assert.equal(archive.expenses[0].amount,35);});
test('恢复保留全局历史，恢复原日期与消费而不修改归档',()=>{const original=sample(),archive=makeArchive(original);const state={...sample(),history:[{status:'liked'}],profile:{city:'北京'}};const restored=restoreArchive(state,archive);assert.equal(restored.profile.date,'2026-11-03');assert.equal(restored.screen,'trip');assert.deepEqual(restored.history,state.history);restored.expenses[0].amount=100;assert.equal(archive.expenses[0].amount,35);});
test('旧版缺少起点或规划上下文的归档不可静默恢复',()=>assert.throws(()=>restoreArchive(sample(),{date:'2026-11-02',trip:{route:[]}}),/只能查看或导出/));
