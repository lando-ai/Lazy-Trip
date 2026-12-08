import http from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {config,root,fault} from './config.mjs';
import {weatherFor,weatherAt} from './weather.mjs';
import {initStorage,loadState,storeState,ownerId,storageStatus,saveSession} from './storage.mjs';
import {searchPlaces,recommendations,routeMatrix,routeLine,catalogue} from './providers.mjs';
import {validatePlan,schedule} from './engine.mjs';
import {intentAgent,itineraryAgent} from './agents.mjs';
const allowed=new Set(['index.html','styles.css','app.js','planner.js','location.js','geo.mjs','archive.js','park-hero.jpg','park-lakeside.jpg']);
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.png':'image/png','.jpg':'image/jpeg'};
const vendor=new Map(['leaflet.css','leaflet.js','images/marker-icon.png','images/marker-icon-2x.png','images/marker-shadow.png','images/layers.png','images/layers-2x.png'].map(s=>['vendor/'+s,path.join(root,'node_modules/leaflet/dist',s)]));
async function body(req){let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>400000)throw fault('请求体过大',413);}try{return JSON.parse(raw||'{}');}catch{throw fault('JSON 格式错误');}}
const counts=new Map();
await initStorage();
const server=http.createServer(async(req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
 const reply=(data,status=200)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
 try{
 const url=new URL(req.url,'http://localhost'),name=url.pathname.slice(1)||'index.html';
 if(name.startsWith('api/')){
  const origin=req.headers.origin;if(origin&&new URL(origin).host!==req.headers.host)throw fault('不允许跨站请求',403);
  if(!['GET','POST','PUT'].includes(req.method))throw fault('不支持该方法',405);
  if(name==='api/status'&&req.method==='GET')return reply({version:'0.2.0',map:'Leaflet + OpenStreetMap',poi:config.amapKey?'高德 POI 已配置':'Photon 在线检索 + 内置周边参考地点',routing:config.amapKey?'高德道路接口已配置':'OSRM 驾车道路；步行/公交无 Key 时明确估算',model:config.modelKey&&config.modelUrl&&config.model?'华为云兼容模型接口已配置':'未配置，使用规则问卷与解释',...storageStatus()});
  if(name==='api/weather'&&req.method==='GET'){
   const data=url.searchParams.has('lat')?await weatherAt({id:'point',name:(url.searchParams.get('name')||'所选地点').slice(0,150),lat:Number(url.searchParams.get('lat')),lng:Number(url.searchParams.get('lng'))}):await weatherFor(url.searchParams.get('place'));return reply(data);
  }
  const owner=ownerId(req);
  const counter=counts.get(owner)||{since:Date.now(),count:0};if(Date.now()-counter.since>60000){counter.since=Date.now();counter.count=0;}if(++counter.count>100)throw fault('操作太频繁，请稍后再试',429);if(counts.size>1000)counts.clear();counts.set(owner,counter);
  if(name==='api/state'&&req.method==='GET')return reply(await loadState(owner));
  if(name==='api/state'&&req.method==='PUT'){const data=await body(req);if(data.version!==2)throw fault('存储版本无效');await storeState(owner,data);return reply({ok:true});}
  if(name==='api/search'&&req.method==='GET')return reply(await searchPlaces(url.searchParams.get('q'),url.searchParams.get('city')));
  if(name==='api/catalogue'&&req.method==='GET')return reply({places:catalogue});
  if(name==='api/recommend'&&req.method==='POST'){const data=await body(req);return reply(await recommendations(data.profile||{}));}
  if(name==='api/survey'&&req.method==='POST'){const data=await body(req);if(!data.profile||typeof data.answers!=='object')throw fault('问卷数据无效');await saveSession(owner,{profile:data.profile,answers:data.answers});return reply(await intentAgent(data.profile,data.answers));}
  if(name==='api/plan'&&req.method==='POST'){
   const input=await body(req);validatePlan(input);
   const points=[input.origin,...input.selected,...(input.destination?[input.destination]:[])];
   const matrix=await routeMatrix(points,input.profile.transport,input.profile.city);
   const trip=schedule(input,matrix);
   const routePoints=[input.origin,...trip.route,...(input.destination?[input.destination]:[])];
   trip.line=await routeLine(routePoints,input.profile.transport,input.profile.city);
   trip.agent=await itineraryAgent(input.profile,trip.route);trip.generatedAt=new Date().toISOString();return reply(trip);
  }
  throw fault('接口不存在',404);
 }
 const target=allowed.has(name)?path.join(root,name):vendor.get(name);
 if(!target){res.writeHead(404);res.end('Not found');return;}
 const data=await readFile(target);res.writeHead(200,{'Content-Type':mime[path.extname(target)]||'application/octet-stream','Cache-Control':name.startsWith('vendor/')?'public, max-age=86400':'no-store'});res.end(data);
 }catch(error){if(res.headersSent){res.end();return;}reply({error:error.status?error.message:'服务暂不可用，请检查网络或配置后重试'},error.status||502);}
});
server.listen(config.port,config.host,()=>console.log(`LazyTrip: http://${config.host==='0.0.0.0'?'localhost':config.host}:${config.port}`));
server.requestTimeout=30000;
