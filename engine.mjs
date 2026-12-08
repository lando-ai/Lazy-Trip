import {fault} from './config.mjs';
import {validPoint} from './geo.mjs';
export const minutes=s=>{if(!/^\d{2}:\d{2}$/.test(s||''))throw fault('时间格式错误');const[h,m]=s.split(':').map(Number);if(h>23||m>59)throw fault('时间超出范围');return h*60+m;};
export function validatePlan(input){
 const p=input.profile;if(!p||!/^\d{4}-\d{2}-\d{2}$/.test(p.date||''))throw fault('请填写出行日期');
 if(!['旅行','办事'].includes(p.scene)||!['步行','公交','打车'].includes(p.transport))throw fault('场景或交通方式无效');
 if(!p.city||String(p.city).length>40)throw fault('城市无效');
 const start=minutes(p.start),end=minutes(p.end);if(end<=start)throw fault('最晚结束必须晚于出发时间');
 const budget=Number(p.budget),reserved=['tickets','hotel','gifts'].reduce((s,k)=>s+Number(p[k]||0),0),spent=Number(input.spent||0);
 for(const n of [budget,reserved,spent,...['tickets','hotel','gifts'].map(k=>Number(p[k]||0))])if(!Number.isFinite(n)||n<0||n>1000000)throw fault('费用必须为非负有效数字');
 if(!validPoint(input.origin))throw fault('请先确认出发位置');if(input.destination&&!validPoint(input.destination))throw fault('返程目的地无效');
 const selected=input.selected;if(!Array.isArray(selected)||selected.length>10||selected.length===0)throw fault('请选择 1～10 个地点');
 if(input.cursor!==undefined&&(!Number.isFinite(input.cursor)||input.cursor<0||input.cursor>1440))throw fault('重排时间无效');
 if(new Set(selected.map(p=>p.id)).size!==selected.length)throw fault('行程中存在重复地点');
 for(const x of selected){if(!validPoint(x)||!Number.isFinite(x.minutes)||x.minutes<5||x.minutes>600||!Number.isFinite(x.cost)||x.cost<0||x.cost>1000000||!Number.isFinite(x.open)||!Number.isFinite(x.close)||x.open<0||x.close>1440||x.open>=x.close||!Number.isFinite(Number(x.priority??3))||Number(x.priority??3)<1||Number(x.priority??3)>5)throw fault('地点时长、费用、营业窗口、优先级或坐标无效');if(x.appointment)minutes(x.appointment);}
 return {start,end,budget,reserved,spent,available:budget-reserved-spent};
}
// Beam search selects and orders optional activities, while hard appointment,
// opening, budget and return-leg constraints stay deterministic.
export function schedule(input,matrix){
 const {start,end,budget,reserved,spent,available}=validatePlan(input),nodes=input.selected;
 const n=nodes.length,destIndex=n+1;
 let beam=[{mask:0,last:0,time:Math.max(start,Number(input.cursor)||start),cost:0,route:[],score:0}];
 const candidates=[...beam];
 for(let depth=0;depth<n;depth++){
  const next=[];
  for(const s of beam)for(let i=0;i<n;i++){
   if(s.mask&(1<<i))continue;
   if(input.profile.scene==='办事'&&input.profile.taskOrder?.startsWith('按我')&&nodes.slice(0,i).some((p,j)=>!(s.mask&(1<<j))))continue;
   const p=nodes[i],leg=matrix[s.last][i+1];if(!leg)continue;
   const arrive=Math.max(s.time+leg.minutes,p.open,p.appointment?minutes(p.appointment):0);
   if(p.appointment&&s.time+leg.minutes>minutes(p.appointment))continue;
   const finish=arrive+p.minutes,back=input.destination?matrix[i+1][destIndex]:{minutes:0,cost:0};
   if(!back||finish>p.close||finish+back.minutes>end||s.cost+leg.cost+p.cost+back.cost>available)continue;
   const reward=100+Number(p.priority||3)*12+(p.required?10000:0);
   next.push({mask:s.mask|(1<<i),last:i+1,time:finish,cost:s.cost+leg.cost+p.cost,score:s.score+reward-leg.minutes*.2-(arrive-s.time-leg.minutes)*.1,route:[...s.route,{...p,arrive,finish,journey:leg.minutes,fare:leg.cost,distance:leg.distance,legSource:leg.source,status:'pending'}]});
  }
  next.sort((a,b)=>b.score-a.score||a.time-b.time);beam=next.slice(0,160);candidates.push(...beam);if(!beam.length)break;
 }
 const required=nodes.filter(p=>p.required).map(p=>p.id);
 const full=candidates.filter(s=>required.every(id=>s.route.some(p=>p.id===id)));
 const best=(full.length?full:candidates).sort((a,b)=>b.score-a.score||a.cost-b.cost)[0];
 const back=input.destination?(matrix[best.last][destIndex]||{minutes:0,cost:0}):null;
 const missing=required.filter(id=>!best.route.some(p=>p.id===id));
 return {route:best.route,total:reserved+spent+best.cost+(back?.cost||0),remainingEstimate:best.cost+(back?.cost||0),reserved,spent,budget,feasible:missing.length===0&&available>=best.cost+(back?.cost||0)&&best.time+(back?.minutes||0)<=end,missingRequired:missing,
  returnLeg:back?{...back,name:input.destination.name,arrive:best.time+back.minutes}:null,
  rejected:nodes.filter(p=>!best.route.some(s=>s.id===p.id)).map(p=>({id:p.id,name:p.name,reason:p.required?'必去 / 预约与时间、营业或预算约束冲突':'在当前时间、预算与优先级下未安排，可修改条件再试'})),
  sources:[...new Set(best.route.map(p=>p.legSource))],cursor:input.cursor||start};
}
