import {locations} from './location.js';
const cache=new Map();const inflight=new Map();
export async function weatherFor(id){
 const point=locations.find(p=>p.id===id);
 if(!point)throw Object.assign(new Error('请选择支持的地点'),{status:400});
 return weatherAt(point);
}
export async function weatherAt(point){
 if(!Number.isFinite(point.lat)||!Number.isFinite(point.lng)||Math.abs(point.lat)>90||Math.abs(point.lng)>180)throw Object.assign(new Error('天气坐标无效'),{status:400});
 const id=`${point.lat.toFixed(4)},${point.lng.toFixed(4)}`;
 const hit=cache.get(id);if(hit&&Date.now()-hit.saved<600000)return {...hit.data,cached:true};
 if(inflight.has(id))return inflight.get(id);
 const request=(async()=>{
 const query=new URLSearchParams({latitude:point.lat,longitude:point.lng,current:'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m',daily:'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',forecast_days:'7',timezone:'Asia/Shanghai',wind_speed_unit:'kmh'});
 const response=await fetch(`https://api.open-meteo.com/v1/forecast?${query}`,{signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw new Error(`天气服务暂不可用（${response.status}）`);
 const data=await response.json();const c=data.current;
 if(!c||!Number.isFinite(c.temperature_2m)||!c.time)throw new Error('天气服务返回数据不完整');
 const result={point,source:'Open-Meteo',fetchedAt:new Date().toISOString(),timezone:data.timezone,current:c,units:data.current_units,daily:data.daily,cached:false};
 cache.set(id,{saved:Date.now(),data:result});return result;
 })();inflight.set(id,request);
 try{return await request;}finally{inflight.delete(id);}
}
