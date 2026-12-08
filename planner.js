// All locations, prices, opening windows and journey times below are demo fixtures.
export const places = [
 {id:'palace',name:'伪满皇宫博物院',type:'人文',desc:'慢慢看建筑与历史，把一段下午留给城市的记忆。',minutes:120,cost:70,open:540,close:990,x:74,y:20,tags:['人文','拍照'],color:'#d8c4ad'},
 {id:'hill',name:'这有山',type:'闲逛',desc:'在室内山城走走停停，找一家小店坐下来。',minutes:90,cost:30,open:600,close:1290,x:34,y:68,tags:['轻松','美食','拍照'],color:'#b8c8a6'},
 {id:'park',name:'南湖公园',type:'自然',desc:'沿着湖边散步，给今天留一点不赶路的时间。',minutes:75,cost:0,open:480,close:1200,x:50,y:84,tags:['自然','轻松'],color:'#afc9c2'},
 {id:'street',name:'新民大街',type:'街区',desc:'看街边建筑、散步拍照，感受长春的日常。',minutes:60,cost:0,open:480,close:1200,x:55,y:56,tags:['人文','拍照','轻松'],color:'#d9bba7'},
 {id:'food',name:'东北风味餐馆（示例）',type:'餐饮',desc:'给正餐留出时间，具体店铺与菜单待接入真实数据。',minutes:60,cost:65,open:660,close:1260,x:40,y:49,tags:['美食'],color:'#e0c48b'},
 {id:'cafe',name:'街角咖啡馆（示例）',type:'休息',desc:'喝杯咖啡，休息一下；店铺名称仅作交互演示。',minutes:45,cost:35,open:600,close:1260,x:63,y:37,tags:['轻松','美食'],color:'#c8b9a9'},
 {id:'sculpture',name:'长春世界雕塑园',type:'艺术',desc:'把户外散步和艺术欣赏安排在同一站。',minutes:100,cost:40,open:540,close:1020,x:62,y:94,tags:['自然','人文','拍照'],color:'#b9bfcf'}
];
export const clock = n => `${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`;
export function travel(a,b,mode){if(!a)return mode==='步行'?20:15;const d=Math.hypot(a.x-b.x,a.y-b.y);return Math.max(8,Math.round(d*(mode==='步行'?1.9:mode==='公交'?0.9:0.48)));}
export function planTrip({selected,budget,start,end,transport,anchor=null,excluded=[]}){
 let time=start,total=0,prev=null;const route=[],rejected=[];
 const queue=selected.filter(p=>!excluded.includes(p.id)).slice();
 queue.sort((a,b)=>Number(b.id===anchor)-Number(a.id===anchor));
 while(queue.length){
  if(route.length || !anchor)queue.sort((a,b)=>travel(prev,a,transport)-travel(prev,b,transport));
  const p=queue.shift();const journey=travel(prev,p,transport);
  const fare=transport==='步行'?0:transport==='公交'?4:Math.max(10,Math.round(journey*1.5));
  const arrive=Math.max(time+journey,p.open),finish=arrive+p.minutes;
  if(finish>Math.min(end,p.close)){rejected.push({id:p.id,name:p.name,reason:'可用时间或示例营业时间不足'});continue;}
  if(total+p.cost+fare>budget){rejected.push({id:p.id,name:p.name,reason:'超出剩余预算'});continue;}
  route.push({...p,arrive,finish,journey,fare,status:'pending'});total+=p.cost+fare;time=finish;prev=p;
 }
 return {route,total,rejected,anchorConflict:Boolean(anchor&&!route.some(p=>p.id===anchor))};
}
