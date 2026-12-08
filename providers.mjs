import {config,fault} from './config.mjs';
import {cached} from './storage.mjs';
import {places} from './planner.js';
import {locations} from './location.js';
import {toGcj,toWgs,distance} from './geo.mjs';
export async function jsonFetch(url,options={}){const r=await fetch(url,{...options,signal:AbortSignal.timeout(15000)});if(!r.ok)throw fault('外部数据服务暂不可用，请重试',502);return r.json();}
export const catalogue=places.filter(p=>locations.some(l=>l.id===p.id)).map(p=>({...p,...locations.find(l=>l.id===p.id),name:p.name,source:'内置地点周边参考位置',address:'长春市 · 周边参考坐标，非精确入口',costSource:'用户可修改的规划预留额，非实时报价',openingSource:'演示窗口，请核对官方营业时间',city:'长春',priority:3,required:false,coordinateSystem:'WGS84'}));
function normalize(p,provider){return {id:p.id,name:p.name,lat:p.lat,lng:p.lng,address:p.address||'',city:p.city||'',type:p.type||'地点',tags:p.tags||['轻松'],minutes:60,cost:0,open:480,close:1320,priority:3,required:false,source:provider,openingSource:p.opening?'供应商文本（请人工确认）':'未知，默认宽窗口，请确认',openingText:p.opening||'',costSource:'尚未核验，请填写预算预留额',desc:p.address||'真实地点检索结果，费用与营业时间需要确认。'};}
async function amap(endpoint,params){const data=await jsonFetch(`https://restapi.amap.com/${endpoint}?${new URLSearchParams({...params,key:config.amapKey})}`);if(data.status!=='1')throw fault(`高德服务返回错误：${data.infocode||'未知'}，请检查密钥与配额`,502);return data;}
export async function searchPlaces(q,city){
 q=String(q||'').trim();city=String(city||'长春').trim();if(!q||q.length>120||city.length>40)throw fault('请输入 1～120 字的地点名称');
 return cached(`search:${config.amapKey?'amap':'photon'}:${city}:${q}`,86400,async()=>{
  const local=/长春/.test(city)?catalogue.filter(p=>p.name.includes(q)||q.includes(p.name)):[];
  try{
   if(config.amapKey){const d=await amap('v5/place/text',{keywords:q,region:city,city_limit:'true',page_size:'12',show_fields:'business'});return {places:(d.pois||[]).filter(p=>p.location).map(p=>{const[lng,lat]=p.location.split(',').map(Number);return normalize({id:'amap-'+p.id,name:p.name,...toWgs({lat,lng}),address:p.address,city:p.cityname,type:p.type,opening:p.business?.opentime_today},'高德 POI');}),warning:null};}
   const d=await jsonFetch(`${config.photon}/api/?${new URLSearchParams({q:`${city} ${q}`,limit:'12'})}`);
   const found=(d.features||[]).map(f=>{const p=f.properties;return normalize({id:`osm-${p.osm_type}-${p.osm_id}`,name:p.name||q,lng:f.geometry.coordinates[0],lat:f.geometry.coordinates[1],address:[p.state,p.city,p.district,p.street,p.housenumber].filter(Boolean).join(' '),city:p.city,type:p.osm_value},'Photon / OpenStreetMap');});
   return {places:[...local,...found.filter(p=>!local.some(l=>distance(l,p)<250&&l.name===p.name))],warning:'开源地图可能缺少国内商户或分店；未找到时请地图选点，或配置高德 Key。'};
  }catch(error){return {places:local,warning:local.length?'在线检索失败，以下为内置参考地点。':'在线检索失败，请稍后重试、地图选点或配置高德 Key。'};}
 });
}
export async function recommendations(profile){
 const local=/长春/.test(profile.city)?catalogue:[];const query=profile.scene==='办事'?'服务中心':profile.interests?.includes('美食')?'餐馆':profile.interests?.includes('自然')?'公园':'博物馆';
 // A bounded user-triggered query, not a crawler or background autocomplete.
 const online=await searchPlaces(query,profile.city);
 const byId=new Map([...local,...online.places].map(p=>[p.id,p]));
 return {places:[...byId.values()],warning:online.warning};
}
export async function routeMatrix(points,mode,city){
 if(points.length>12)throw fault('一次最多规划 10 个地点');
 const key='matrix:'+JSON.stringify([points.map(p=>[p.lng,p.lat]),mode,city,Boolean(config.amapKey)]);
 return cached(key,900,async()=>{
  const matrix=points.map((a,i)=>points.map((b,j)=>i===j?{minutes:0,cost:0,distance:0,source:'同一地点'}:null));
  if(config.amapKey){
   // Limited concurrency avoids exhausting cloud API quotas.
   const work=[];points.forEach((a,i)=>points.forEach((b,j)=>{if(i!==j)work.push([i,j,a,b]);}));
   let cursor=0;await Promise.all(Array.from({length:2},async()=>{while(cursor<work.length){const[i,j,a,b]=work[cursor++];matrix[i][j]=await amapLeg(a,b,mode,city);}}));return matrix;
  }
  if(mode==='打车'){
   try{const coords=points.map(p=>`${p.lng},${p.lat}`).join(';');const d=await jsonFetch(`${config.osrm}/table/v1/driving/${coords}?annotations=duration,distance`);
    if(d.code!=='Ok')throw new Error('no route');
    points.forEach((a,i)=>points.forEach((b,j)=>{if(i!==j&&d.durations[i][j]!=null)matrix[i][j]={minutes:Math.max(1,Math.ceil(d.durations[i][j]/60))+5,cost:Math.ceil(8+d.distances[i][j]/1000*2.5),distance:Math.round(d.distances[i][j]),source:'OSRM 道路耗时 + 5 分钟缓冲；车费估算'};}));
   }catch{}
  }
  points.forEach((a,i)=>points.forEach((b,j)=>{if(i!==j&&!matrix[i][j]){const km=distance(a,b)/1000*1.35;matrix[i][j]={minutes:Math.max(2,Math.ceil(km/(mode==='步行'?4:mode==='公交'?15:25)*60))+(mode==='公交'?10:0),cost:mode==='步行'?0:mode==='公交'?4:Math.ceil(8+km*2.5),distance:Math.round(km*1000),source:'直线距离系数估算（未取得该方式道路数据）'};}}));return matrix;
 });
}
async function amapLeg(a,b,mode,city){
 const origin=toGcj(a),dest=toGcj(b),params={origin:`${origin.lng},${origin.lat}`,destination:`${dest.lng},${dest.lat}`,extensions:'all'};
 if(mode==='公交'){
  const d=await amap('v3/direction/transit/integrated',{...params,city,cityd:city,strategy:'0'}),p=d.route?.transits?.[0];
  if(!p)throw fault('没有找到可用公交方案，请更换交通方式',422);
  const line=(p.segments||[]).flatMap(s=>[...(s.walking?.steps||[]),...(s.bus?.buslines||[])]).flatMap(s=>(s.polyline||'').split(';').filter(Boolean).map(v=>{const[lng,lat]=v.split(',').map(Number);const q=toWgs({lat,lng});return [q.lng,q.lat];}));
  return {minutes:Math.ceil(Number(p.duration)/60),cost:Number(p.cost)||0,distance:Number(p.distance)||0,geometry:line,source:'高德公交方案（费用以实际为准）'};
 }
 const d=await amap(mode==='步行'?'v3/direction/walking':'v3/direction/driving',params),p=d.route?.paths?.[0];
 if(!p)throw fault('没有找到可用道路方案',422);
 const geometry=(p.steps||[]).flatMap(s=>(s.polyline||'').split(';').filter(Boolean).map(v=>{const[lng,lat]=v.split(',').map(Number);const q=toWgs({lat,lng});return[q.lng,q.lat];}));
 return {minutes:Math.ceil(Number(p.duration)/60)+(mode==='打车'?5:0),distance:Number(p.distance),cost:mode==='步行'?0:Math.ceil(8+Number(p.distance)/1000*2.5),geometry,source:mode==='步行'?'高德步行道路':'高德驾车道路；车费估算'};
}
export async function routeLine(points,mode,city){
 if(points.length<2)return {coordinates:[],source:'无路段'};
 if(config.amapKey){const lines=[];for(let i=1;i<points.length;i++){const leg=await amapLeg(points[i-1],points[i],mode,city);lines.push(...leg.geometry);}return {coordinates:lines,source:'高德道路路线'};}
 if(mode==='打车')try{const d=await jsonFetch(`${config.osrm}/route/v1/driving/${points.map(p=>`${p.lng},${p.lat}`).join(';')}?overview=full&geometries=geojson`);if(d.routes?.[0])return {coordinates:d.routes[0].geometry.coordinates,source:'OSRM 真实驾车道路（非实时路况）'};}catch{}
 return {coordinates:points.map(p=>[p.lng,p.lat]),source:'地点间示意连线，非真实道路'};
}
