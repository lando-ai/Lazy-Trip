import {spawn} from 'node:child_process';
import {once} from 'node:events';
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import path from 'node:path';
const port=5198;
let child;
async function start(){child=spawn(process.execPath,['server.mjs'],{cwd:process.cwd(),env:{...process.env,PORT:String(port),HOST:'127.0.0.1',MYSQL_URL:'',REDIS_URL:'',MAAS_API_KEY:'',DATA_DIR:path.join(process.cwd(),'data-test')},stdio:['ignore','pipe','pipe']});await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw new Error('test server failed');}),new Promise((_,reject)=>{const t=setTimeout(()=>reject(new Error('startup timeout')),8000);t.unref();})]);}
test('HTTP 服务保存隔离的用户记录并拒绝非法用户、跨站和无效规划',async()=>{await start();try{const base=`http://127.0.0.1:${port}`;const owner=randomUUID(),other=randomUUID();const headers={'Content-Type':'application/json','X-Lazytrip-User':owner};const data={version:2,history:[{status:'done',name:'测试地点'}]};let r=await fetch(base+'/api/state',{method:'PUT',headers,body:JSON.stringify(data)});assert.equal(r.status,200);r=await fetch(base+'/api/state',{headers});assert.deepEqual(await r.json(),data);r=await fetch(base+'/api/state',{headers:{'X-Lazytrip-User':other}});assert.deepEqual(await r.json(),{});r=await fetch(base+'/api/state');assert.equal(r.status,400);r=await fetch(base+'/api/state',{headers:{...headers,Origin:'https://unrelated.example'}});assert.equal(r.status,403);r=await fetch(base+'/api/plan',{method:'POST',headers,body:'{}'});assert.equal(r.status,400);r=await fetch(base+'/vendor/leaflet.js');assert.equal(r.status,200);r=await fetch(base+'/.env');assert.equal(r.status,404);r=await fetch(base+'/api/status');const status=await r.json();assert.equal(status.database,'本地 JSON 文件');}finally{child.kill();await once(child,'exit');}});
