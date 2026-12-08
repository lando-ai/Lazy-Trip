import test from 'node:test';
import assert from 'node:assert/strict';
import {locations,mapUrls,weatherName} from '../location.js';
import {weatherFor} from '../weather.mjs';
test('地图使用经纬度生成合法 OSM 地址，不使用示意坐标',()=>{for(const p of locations){assert.ok(p.lat>43&&p.lat<45);assert.ok(p.lng>124&&p.lng<126);const u=new URL(mapUrls(p).embed);assert.equal(u.hostname,'www.openstreetmap.org');assert.equal(u.searchParams.get('marker'),`${p.lat},${p.lng}`);}});
test('天气码分类包括晴雨雪和未知值',()=>{assert.equal(weatherName(0),'晴');assert.equal(weatherName(63),'雨');assert.equal(weatherName(75),'雪');assert.equal(weatherName(999),'天气状态未知');});
test('天气接口拒绝任意地址和未知地点',async()=>{await assert.rejects(weatherFor('http://localhost/private'),{status:400});});
test('真实天气请求缓存并合并并发请求',async()=>{const previous=globalThis.fetch;let calls=0;globalThis.fetch=async()=>{calls++;return {ok:true,json:async()=>({timezone:'Asia/Shanghai',current:{time:'2026-11-02T12:00',temperature_2m:5},current_units:{temperature_2m:'°C'}})};};try{const [a,b]=await Promise.all([weatherFor('hill'),weatherFor('hill')]);assert.equal(a.current.temperature_2m,5);assert.equal(b.source,'Open-Meteo');assert.equal((await weatherFor('hill')).cached,true);assert.equal(calls,1);}finally{globalThis.fetch=previous;}});
