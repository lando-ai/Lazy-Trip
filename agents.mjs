import {config} from './config.mjs';
const bank={
 energy:{key:'energy',question:'今天想按什么节奏出门？',options:['轻松，少走路','充实，多体验']},
 interest:{key:'interest',question:'今天最想把时间留给什么？',options:['自然散步','历史人文','美食闲逛','拍照打卡']},
 quiet:{key:'quiet',question:'你更喜欢哪种氛围？',options:['安静人少','热闹有烟火气','都可以']},
 food:{key:'food',question:'吃饭更偏向哪种口味？',options:['东北家常','清淡简单','特色小吃','不安排正餐']},
 gift:{key:'gift',question:'要留出伴手礼或纪念品的时间吗？',options:['不用，轻装出行','要，留半小时']},
 tasks:{key:'tasks',question:'办事地点的顺序有什么要求？',options:['按我选择的顺序','时间最省优先']},
 break:{key:'break',question:'办完事后，需要顺路安排休息吗？',options:['不用，只完成办事','想找地方吃饭或休息']}
};
async function modelJson(system,user){
 if(!config.modelUrl||!config.modelKey||!config.model)throw new Error('model not configured');
 const r=await fetch(config.modelUrl,{method:'POST',headers:{'Content-Type':'application/json','Authorization':`Bearer ${config.modelKey}`},body:JSON.stringify({model:config.model,messages:[{role:'system',content:system},{role:'user',content:JSON.stringify(user)}],temperature:.3,max_tokens:900}),signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw new Error('model failed');const d=await r.json();let raw=d.choices?.[0]?.message?.content;if(typeof raw!=='string')throw new Error('invalid model output');raw=raw.replace(/^```(?:json)?\s*/,'').replace(/\s*```$/,'');return JSON.parse(raw);
}
export async function intentAgent(profile,answers){
 const keys=profile.scene==='办事'?['tasks','break']:['energy','interest','quiet',...(answers.interest==='美食闲逛'?['food']:[]),'gift'];
 const key=keys.find(k=>!answers[k]);if(!key)return {done:true,source:'规则状态机',summary:Object.values(answers).join(' · ')};
 const question={...bank[key]};
 try{const d=await modelJson('你是出行偏好理解智能体。根据已有回答，仅改写下一个问题的问法。禁止改动 key 与 options，禁止捏造天气。输出 JSON {question:"简短选择题"}。',{profile,answers,next:question});if(typeof d.question==='string'&&d.question.length<=100)question.question=d.question;return {done:false,...question,source:'华为云模型 + 约束问卷状态机'};}catch{return {done:false,...question,source:config.modelKey?'模型不可用，规则补问':'规则动态补问（模型未配置）'};}
}
export async function itineraryAgent(profile,route){
 const fallback=route.map(p=>({id:p.id,reason:`已考虑停留 ${p.minutes} 分钟、预算预留 ¥${p.cost}${p.appointment?'及预约 '+p.appointment:''}；交通依据：${p.legSource}。`}));
 try{const d=await modelJson('你是行程规划解释智能体。规划器已完成硬约束检查。只能解释给出的已核验字段，不能新增地点、价格、特色菜、营业事实或改动时间。输出 JSON {reasons:[{id,reason}]}。',{profile,route:route.map(p=>({id:p.id,name:p.name,minutes:p.minutes,cost:p.cost,arrive:p.arrive,finish:p.finish,legSource:p.legSource}))});if(!Array.isArray(d.reasons))throw new Error('schema');return {source:'华为云模型解释 + 确定性规划器',reasons:fallback.map(p=>{const d1=d.reasons.find(d=>d.id===p.id);return typeof d1?.reason==='string'&&d1.reason.length<300?{id:p.id,reason:d1.reason}:p;})};}catch{return {source:config.modelKey?'模型不可用，规则解释':'规则解释（模型未配置）',reasons:fallback};}
}
