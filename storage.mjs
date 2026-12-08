import {mkdir,readFile,writeFile,rename} from 'node:fs/promises';
import path from 'node:path';
import {config,fault} from './config.mjs';
let pool,redis;const memory=new Map();let writes=Promise.resolve();
export async function initStorage(){
 await mkdir(config.dataDir,{recursive:true});
 if(config.mysql){const mysql=await import('mysql2/promise');pool=mysql.createPool(config.mysql);await pool.query('CREATE TABLE IF NOT EXISTS lazytrip_state (owner VARCHAR(64) PRIMARY KEY, payload LONGTEXT NOT NULL, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)');}
 if(config.redis){const {createClient}=await import('redis');redis=createClient({url:config.redis,socket:{connectTimeout:5000,reconnectStrategy:false}});redis.on('error',()=>{});await redis.connect();}
}
export function ownerId(req){const id=req.headers['x-lazytrip-user'];if(typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id))throw fault('本机用户标识无效，请刷新页面');return id;}
export async function loadState(owner){
 if(pool){const [rows]=await pool.execute('SELECT payload FROM lazytrip_state WHERE owner=?',[owner]);return rows[0]?JSON.parse(rows[0].payload):{};}
 try{return JSON.parse(await readFile(path.join(config.dataDir,`${owner}.json`),'utf8'));}catch(e){if(e.code==='ENOENT')return {};throw e;}
}
export async function storeState(owner,data){
 const payload=JSON.stringify(data);
 if(payload.length>1200000)throw fault('行程记录过大，请先导出历史记录');
 if(pool){await pool.execute('INSERT INTO lazytrip_state(owner,payload) VALUES(?,?) ON DUPLICATE KEY UPDATE payload=VALUES(payload)',[owner,payload]);return;}
 const op=async()=>{const file=path.join(config.dataDir,`${owner}.json`);await writeFile(file+'.tmp',payload);await rename(file+'.tmp',file);};
 const current=writes.then(op,op);writes=current.catch(()=>{});return current;
}
export async function cached(key,seconds,fn){
 if(redis){try{const value=await redis.get(key);if(value)return JSON.parse(value);}catch{}}
 const hit=memory.get(key);if(hit&&hit.until>Date.now())return structuredClone(hit.value);
 const value=await fn();if(memory.size>300)memory.delete(memory.keys().next().value);memory.set(key,{until:Date.now()+seconds*1000,value});
 if(redis)try{await redis.set(key,JSON.stringify(value),{EX:seconds});}catch{}
 return structuredClone(value);
}
export function storageStatus(){return {database:pool?'RDS/MySQL 已连接':'本地 JSON 文件',cache:redis?.isReady?'DCS/Redis 已连接':'进程内缓存'};}
export async function saveSession(owner,data){if(redis)await redis.set(`lazytrip:session:${owner}`,JSON.stringify(data),{EX:3600});else memory.set(`session:${owner}`,{until:Date.now()+3600000,value:data});}
