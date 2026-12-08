import {makeArchive,restoreArchive} from './archive.js';
import {weatherName} from './location.js';
import {distance,toGcj} from './geo.mjs';
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>Number(n||0).toFixed(0),clock=n=>`${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`;
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai'}).format(new Date());
const parseTime=s=>Number(s.split(':')[0])*60+Number(s.split(':')[1]);
let user=localStorage.getItem('lazytrip-user');if(!user){user=crypto.randomUUID();localStorage.setItem('lazytrip-user',user);}
const fresh=()=>({version:2,screen:'setup',profile:{scene:'旅行',entry:'random',city:'长春',fromCity:'长春',date:today(),start:'10:00',end:'20:00',budget:400,transport:'打车',tickets:0,hotel:0,gifts:0,people:1,interests:[]},origin:null,destination:null,returnHome:true,anchors:[],answers:{},pool:[],chosen:[],hidden:[],history:[],expenses:[],trip:null,question:null,cursor:0});
let state=fresh();try{const s=JSON.parse(localStorage.getItem('lazytrip-v2'));if(s?.version===2)state={...state,...s};}catch{}
let map=null,pickMap=null,search=null,pointForMap=null,status=null,busy=false,saveTimer,watchId=null,weatherController=null,autoPrompted=new Set(),weatherCache=new Map();
let syncError=false,searchGeneration=0;
function toast(text){$('#notice').textContent=text;$('#notice').style.display='block';clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#notice').style.display='none',4500);}
async function api(path,options={}){const response=await fetch('/api/'+path,{...options,headers:{'Content-Type':'application/json','X-Lazytrip-User':user,...options.headers}});const d=await response.json();if(!response.ok)throw new Error(d.error||'请求失败');return d;}
const post=(path,data)=>api(path,{method:'POST',body:JSON.stringify(data)});
function persist(){try{localStorage.setItem('lazytrip-v2',JSON.stringify(state));}catch{toast('本机存储已满，请导出历史记录');}clearTimeout(saveTimer);saveTimer=setTimeout(async()=>{try{await api('state',{method:'PUT',body:JSON.stringify({...state,savedAt:Date.now()})});if(syncError){syncError=false;toast('行程已恢复保存到服务端');}}catch{if(!syncError){syncError=true;toast('服务端保存失败；本机副本仍保留');}}},400);}
const disabledBefore=new Map();
function applyBusy(){
 $('#app').setAttribute('aria-busy',String(busy));
 if(busy)$$('#app button').forEach(b=>{if(!disabledBefore.has(b))disabledBefore.set(b,b.disabled);b.disabled=true;});
 $('#work-status').hidden=!busy;
}
async function action(fn){if(busy)return;const originalScreen=state.screen,originalFocus=focusKey();busy=true;applyBusy();try{await fn();}catch(e){toast(e.message);}finally{busy=false;for(const[b,disabled]of disabledBefore)if(b.isConnected)b.disabled=disabled;disabledBefore.clear();applyBusy();if(state.screen===originalScreen)restoreFocus(originalFocus);}}
function focusKey(){const e=document.activeElement;if(!e||!$('#app').contains(e))return null;return {id:e.id,name:e.getAttribute('name'),data:Object.entries(e.dataset),tag:e.tagName,text:e.tagName==='BUTTON'?e.textContent.trim():null,form:e.closest('form')?.id};}
function restoreFocus(key){if(!key)return;const e=$$('#app button,#app input,#app select,#app summary').find(e=>key.id?e.id===key.id:key.name?e.getAttribute('name')===key.name:key.data.length?e.tagName===key.tag&&key.data.every(([k,v])=>e.dataset[k]===v):key.text&&e.tagName===key.tag&&e.textContent.trim()===key.text&&e.closest('form')?.id===key.form);if(e&&!e.disabled)e.focus({preventScroll:true});}
let renderedScreen=null,mapSignature='';
function navigate(screen){if(watchId!==null&&screen!=='trip'){navigator.geolocation.clearWatch(watchId);watchId=null;}state.screen=screen;search=null;render();window.scrollTo(0,0);}
function render(){
 const same=renderedScreen===state.screen,key=same?focusKey():null;
 const optionsOpen=same&&$('#plan-options')?.open;
 const signature=state.screen==='trip'?JSON.stringify([mapPoints().map(p=>[p.id,p.lat,p.lng]),state.trip?.line]):'';
 const retain=state.screen==='trip'&&same&&map&&signature===mapSignature;
 const panel=retain?$('.location-panel'):null;
 if(panel)panel.remove();else{map?.remove();map=null;weatherController?.abort();}
 pickMap?.remove();pickMap=null;
 const screens={setup:setupView,survey:surveyView,select:selectView,details:detailsView,trip:tripView,history:historyView,settings:settingsView};
 $('#app').innerHTML=(screens[state.screen]||setupView)();
 if(optionsOpen&&$('#plan-options'))$('#plan-options').open=true;
 if(panel)$('.location-panel').replaceWith(panel);
 $('.edition').textContent=`v0.2 · ${state.profile.city}`;
 $$('.steps span').forEach((e,i)=>{const active=i===({setup:0,survey:0,select:1,details:1,trip:2}[state.screen]);e.classList.toggle('active',active);if(active)e.setAttribute('aria-current','step');else e.removeAttribute('aria-current');});
 $$('[data-scene]').forEach(e=>e.setAttribute('aria-pressed',String(e.dataset.scene===state.profile.scene)));
 $$('[data-entry]').forEach(e=>e.setAttribute('aria-pressed',String(e.dataset.entry===state.profile.entry)));
 bind();if(search)bindSearch();if(state.screen==='trip'&&!retain)mountMap();
 mapSignature=signature;renderedScreen=state.screen;applyBusy();restoreFocus(key);persist();
}
function input(label,name,value,type='text',extra=''){return `<label class="field">${label}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;}
function select(label,name,values,value){return `<label class="field">${label}<select name="${name}">${values.map(v=>`<option value="${esc(v)}" ${v===value?'selected':''}>${esc(v)}</option>`).join('')}</select></label>`;}
function syncSetup(){const form=$('#setup-form');if(!form)return;const d=new FormData(form);for(const k of ['city','fromCity','date','start','end','transport'])state.profile[k]=d.get(k);for(const k of ['budget','tickets','hotel','gifts','people'])state.profile[k]=Number(d.get(k));state.returnHome=d.get('returnHome')==='on';}
function setupView(){
 const p=state.profile;
 return `<div class="intro-grid">
  <aside class="intro-rail"><section class="intro"><div class="intro-brand" aria-hidden="true"><span class="brandmark">L.</span><span>LazyTrip</span></div><div class="intro-copy"><h1>按你的心情，<br>安排今天。</h1><p>想去的地方，或还没想好的今天，都可以从这里开始。</p></div><span class="intro-caption">城市公园 · 场景示意</span></section><img class="intro-secondary" src="/park-lakeside.jpg" alt="" decoding="async"></aside>
  <form id="setup-form" class="form">
   <h2 class="setup-title">计划一次出门</h2>
   <div class="setup-modes"><p class="mode-label">这次出门，做点什么？</p><div class="switch">${['旅行','办事'].map(s=>`<button type="button" data-scene="${s}" class="${p.scene===s?'on':''}">${s==='旅行'?'休闲旅行':'日常办事'}</button>`).join('')}</div><p class="mode-label">想怎么安排目的地？</p><div class="switch">${[['random','随缘，帮我选'],['anchor','有想去的地方']].map(([s,label])=>`<button type="button" data-entry="${s}" class="${p.entry===s?'on':''}">${label}</button>`).join('')}</div></div>
   <div class="fields basic-fields">${input('出发城市','fromCity',p.fromCity,'text','required maxlength="40"')}${input('目的城市','city',p.city,'text','required maxlength="40"')}${input('日期','date',p.date,'date','required')}</div>
   <div class="place-field"><span>出发位置</span><b>${esc(state.origin?.name||'请确认出发位置')}</b><button class="secondary" type="button" data-search="origin">搜索 / 地图选点</button>${!state.origin&&p.city==='长春'?'<button type="button" class="quiet" id="station">使用长春站周边参考点</button>':''}</div>
   ${p.entry==='anchor'||p.scene==='办事'?`<div class="place-field"><span>必去地点（支持多个）</span>${state.anchors.map(a=>`<div class="anchor-item">${esc(a.name)}<button type="button" class="quiet" data-remove-anchor="${esc(a.id)}">移除</button></div>`).join('')}<button class="secondary" type="button" data-search="anchor">输入店名、地址或地图选点</button></div>`:''}<div id="search-slot">${search?searchView():''}</div>
   <details class="plan-options" id="plan-options"><summary>时间、交通与预算</summary>
    <div class="fields">${input('同行人数（预算按全体填写）','people',p.people,'number','min="1" max="20" required')}${input('出发时间','start',p.start,'time','required')}${input('最晚结束 / 返程到达','end',p.end,'time','required')}${input('总预算 / 元','budget',p.budget,'number','min="0" max="1000000" required')}${select('市内交通方式','transport',['打车','公交','步行'],p.transport)}</div>
    <label class="check"><input type="checkbox" name="returnHome" ${state.returnHome?'checked':''}> 预留回到出发位置的时间和交通费</label>
    <details class="extras" ${p.fromCity!==p.city?'open':''}><summary>往返票、酒店与伴手礼预算</summary><div class="fields">${input('往返飞机 / 高铁预留额','tickets',p.tickets,'number','min="0" max="1000000"')}${input('酒店预留额','hotel',p.hotel,'number','min="0" max="1000000"')}${input('纪念品 / 伴手礼预留额','gifts',p.gifts,'number','min="0" max="1000000"')}</div><p class="hint">以上为整趟行程预留费用，不是实时票价或支付。跨城请把市内出发位置设为到达车站 / 酒店，并填写到达后可用时间；票务与酒店库存未接入。</p><a href="https://www.12306.cn/" target="_blank" rel="noopener noreferrer">查看铁路官方票务</a></details>
   </details>
   <button class="primary full setup-submit" type="submit">开始规划</button>
  </form>
 </div>`;
}
function searchView(){return `<section class="search-box"><h3>${{origin:'确认出发位置',anchor:'添加必去地点',candidate:'寻找一个新地点',replacement:'找活动填补空闲'}[search.target]||'查找地点'}</h3><div class="search-row"><input id="search-query" aria-label="地点名称或地址" placeholder="如：酒馆名称、店名或地址" maxlength="120" value="${esc(search.query||'')}"><button type="button" class="secondary" id="search-submit">搜索</button><button type="button" class="quiet" id="close-search">收起</button></div><p class="hint">点击搜索才会查询在线服务，不读取大众点评页面。请核对分店与地址。</p><div id="search-results">${search.loading?'<p>正在检索真实地点…</p>':search.results?searchResults():''}</div><details id="manual-picker"><summary>找不到？在真实地图上选点</summary><label class="field">地点名称<input id="manual-name" aria-label="地图选点名称" maxlength="100" placeholder="为所选位置起个名字"></label><div class="picker-frame"><div id="pick-map" class="picker-map"></div><div class="picker-feedback"><span id="picker-status" role="status">正在加载地图…</span><button type="button" class="secondary" id="retry-map" hidden>重试地图</button></div></div><button type="button" class="quiet" id="switch-map">切换备用底图</button><p class="hint" id="pick-description">点击地图放置地点；此位置由你确认，营业时间和费用需手动填写。</p><button type="button" class="secondary" id="accept-point" disabled>确认地图位置</button></details></section>`;}
function searchResults(){return `${search.warning?`<p class="notice-box">${esc(search.warning)}</p>`:''}${search.results.length?search.results.map((p,i)=>`<button type="button" class="search-result" data-search-index="${i}"><b>${esc(p.name)}</b><span>${esc(p.address)}</span><small>${esc(p.source)}</small></button>`).join(''):'<p>没有找到匹配地点。可以地图选点，或换一个更完整的名称。</p>'}`;}
function openSearch(target){syncSetup();pickMap?.remove();pickMap=null;search={target,results:null,query:''};const slot=$('#search-slot');if(slot){slot.innerHTML=searchView();bindSearch();slot.scrollIntoView({block:'nearest'});}}
async function doSearch(){const query=$('#search-query').value.trim();if(!query){toast('请输入地点名称或地址');return;}const generation=++searchGeneration;search.query=query;search.loading=true;$('#search-results').textContent='正在检索真实地点…';try{const d=await api(`search?q=${encodeURIComponent(query)}&city=${encodeURIComponent(state.profile.city)}`);if(!search||generation!==searchGeneration)return;search.results=d.places;search.warning=d.warning;search.loading=false;$('#search-results').innerHTML=searchResults();bindSearchResults();}catch(e){if(search){search.loading=false;$('#search-results').textContent=e.message;}}}
function choosePoint(point){
 const replacement=search.target==='replacement';
 if(search.target==='origin'){state.origin=point;if(state.returnHome)state.destination=point;}
 else{const p={...point,minutes:point.minutes||60,cost:point.cost||0,open:point.open??480,close:point.close??1320,priority:3,required:search.target==='anchor',tags:point.tags||[],desc:point.desc||point.address||'用户确认的地点。',costSource:point.costSource||'待填写预留额'};if(!state.pool.some(x=>x.id===p.id))state.pool.push(p);if(!state.chosen.includes(p.id))state.chosen.push(p.id);if(p.required&&!state.anchors.some(x=>x.id===p.id))state.anchors.push(p);}
 search=null;if(replacement)state.screen='details';render();toast('已确认地点');
}
function bindSearchResults(){$$('[data-search-index]').forEach(b=>b.onclick=()=>choosePoint(search.results[Number(b.dataset.searchIndex)]));}
function bindSearch(){
 $('#search-submit').onclick=()=>action(doSearch);$('#search-query').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();action(doSearch);}};$('#close-search').onclick=()=>{search=null;render();};bindSearchResults();
 const picker=$('#manual-picker');
 const canvas=$('#pick-map');
 const status=$('#picker-status');
 const retry=$('#retry-map');
 const confirm=$('#accept-point');
 let ready=false, failed=false, deadline, marker;
 pointForMap=null;

 function update(message, canPick, canRetry=false){
  status.textContent=message;
  ready=canPick;
  retry.hidden=!canRetry;
  confirm.disabled=!ready||!pointForMap;
 }

 const switcher=$('#switch-map');
 const sources=[
  {url:'https://tile.openstreetmap.org/{z}/{x}/{y}.png',name:'标准底图',credit:''},
  {url:'https://tile.openstreetmap.de/{z}/{x}/{y}.png',name:'备用底图',credit:' · <a href="https://openstreetmap.de/germanstyle/">OSM Germany</a>'},
 ];

 function mountPicker(){
  const current=L.map(canvas,{scrollWheelZoom:false}).setView([state.origin?.lat??43.87,state.origin?.lng??125.32],13);
  pickMap=current;
  let tiles, sourceIndex=0;

  function startLayer(index){
   clearTimeout(deadline);
   const source=sources[index];
   const previous=tiles;
   const layer=L.tileLayer(source.url,{attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'+source.credit,maxZoom:19});
   tiles=layer;
   sourceIndex=index;
   previous?.remove();
   switcher.textContent='切换'+sources[1-index].name;

   function unavailable(){
    if(tiles!==layer)return;
    clearTimeout(deadline);
    if(index===0){startLayer(1);return;}
    update('备用底图也未加载完整。可以重试，或使用上方的地点搜索。',false,true);
   }
   layer.on('loading',()=>{
    if(tiles!==layer)return;
    clearTimeout(deadline);
    failed=false;
    update('正在加载'+source.name+'…',false);
    deadline=setTimeout(unavailable,index===0?4500:7000);
   });
   layer.on('tileerror',()=>{if(tiles===layer)failed=true;});
   layer.on('load',()=>{
    if(tiles!==layer)return;
    clearTimeout(deadline);
    if(failed){unavailable();return;}
    update('',true);
   });
   update('正在加载'+source.name+'…',false);
   layer.addTo(current);
  }

  switcher.onclick=()=>startLayer(1-sourceIndex);
  retry.onclick=()=>startLayer(0);
  current.on('click',e=>{
   if(!ready)return;
   pointForMap=e.latlng;
   if(marker){marker.setLatLng(e.latlng);}else{marker=L.marker(e.latlng).addTo(current);}
   $('#pick-description').textContent=`已选择 ${e.latlng.lat.toFixed(5)}, ${e.latlng.lng.toFixed(5)}，请确认地点名称。`;
   confirm.disabled=false;
  });
  const observer=new ResizeObserver(()=>{
   if(canvas.clientWidth&&canvas.clientHeight)current.invalidateSize({debounceMoveend:true});
  });
  observer.observe(canvas);
  current.on('unload',()=>{observer.disconnect();clearTimeout(deadline);});
  startLayer(0);
 }

 picker.ontoggle=()=>{
  if(!picker.open)return;
  requestAnimationFrame(()=>{
   if(!picker.isConnected||!picker.open)return;
   if(!pickMap)mountPicker();
   else pickMap.invalidateSize({debounceMoveend:true});
  });
 };
 confirm.onclick=()=>{
  const name=$('#manual-name').value.trim();
  if(!ready||!pointForMap)return;
  if(!name){toast('请为选中的位置填写名称');return;}
  choosePoint({id:'manual-'+crypto.randomUUID(),name,lat:pointForMap.lat,lng:pointForMap.lng,source:'用户地图确认',address:state.profile.city,city:state.profile.city,type:'自选地点'});
 };
}
function surveyView(){const q=state.question;return `<section class="question-screen"><button class="quiet" data-page="setup">返回基本条件</button><p class="muted">已了解 ${Object.keys(state.answers).length} 项偏好 · ${esc(state.profile.city)}</p><h1>${esc(q?.question||'正在整理下一个问题…')}</h1><div class="answer-options">${(q?.options||[]).map((o,i)=>`<button class="secondary" data-answer="${i}">${esc(o)}</button>`).join('')}</div><p class="hint">${esc(q?.source||'根据已有回答继续补问')}</p><details><summary>我已经告诉你的</summary>${Object.entries(state.answers).map(([k,v])=>`<p>${esc(v)}</p>`).join('')||'<p>还没有回答。</p>'}</details></section>`;}
async function nextQuestion(){const q=await post('survey',{profile:state.profile,answers:state.answers});if(q.done){applyAnswers();await getCandidates();return;}state.question=q;navigate('survey');}
function applyAnswers(){const mapping={'自然散步':'自然','历史人文':'人文','美食闲逛':'美食','拍照打卡':'拍照'};state.profile.interests=[mapping[state.answers.interest],state.answers.energy?.startsWith('轻松')?'轻松':null].filter(Boolean);state.profile.food=state.answers.food||'';state.profile.quiet=state.answers.quiet||'';state.profile.taskOrder=state.answers.tasks||'';state.profile.gift=state.answers.gift||'';}
function record(p,status){state.history.push({id:crypto.randomUUID(),placeId:p.id,name:p.name,lat:p.lat,lng:p.lng,status,date:state.profile.date,at:new Date().toISOString()});}
function past(p,type){return state.history.some(h=>(h.placeId===p.id||(h.name===p.name&&Math.abs(h.lat-p.lat)<.003&&Math.abs(h.lng-p.lng)<.003))&&h.status===type);}
async function getCandidates(){
 toast('正在结合偏好检索候选地点…');const d=await post('recommend',{profile:state.profile});state.warning=d.warning;
 const all=[...d.places,...state.pool.filter(p=>state.chosen.includes(p.id)),...state.anchors];state.pool=[...new Map(all.map(p=>[p.id,p])).values()];
 state.chosen=[...new Set([...state.anchors.map(p=>p.id),...state.chosen])];for(const p of d.places)record(p,'suggested');navigate('select');
}
function candidateList(){return state.pool.filter(p=>!state.hidden.includes(p.id)&&(state.showHistory||(!past(p,'done')&&!past(p,'disliked'))||state.anchors.some(a=>a.id===p.id))).sort((a,b)=>score(b)-score(a));}
function score(p){return(p.tags||[]).filter(t=>state.profile.interests.includes(t)).length*10+(p.required?100:0)+(state.answers.energy?.startsWith('轻松')?(130-p.minutes)/30:0);}
function selectView(){const list=candidateList();return `<div class="heading-row"><div><h1>喜欢的，留给今天。</h1><p class="muted">左滑略过，右滑喜欢；也可以用按钮选择。最多安排 10 个地点。</p></div><button class="quiet" data-page="setup">修改条件</button></div>${state.warning?`<p class="notice-box">${esc(state.warning)}</p>`:''}<div class="selection-layout"><section><div id="search-slot">${search?searchView():''}</div><div class="place-grid">${list.map(cardView).join('')||'<div class="empty">没有未去过的候选点。请搜索添加，或显示历史地点。</div>'}</div></section><aside class="summary"><h3>已经选好 ${state.chosen.length} 个地点</h3><p>${state.pool.filter(p=>state.chosen.includes(p.id)).map(p=>esc(p.name)).join('、')||'选择你真正感兴趣的。'}</p><button class="primary full" id="to-details" ${state.chosen.length?'':'disabled'}>下一步，细化安排</button><button class="secondary full" data-search="candidate">搜索添加地点</button><button class="quiet full" id="toggle-history">${state.showHistory?'隐藏已去过 / 不喜欢':'显示已去过 / 不喜欢的地点'}</button><button class="quiet full" id="restore-hidden">恢复本轮略过地点</button><p class="hint">推荐过但没有实际去过的地点仍可出现。只有“已完成”或明确“不喜欢”会影响之后推荐。</p><p class="hint">${esc(state.answers.quiet||'')}${state.profile.gift?.startsWith('要')?' · 已记住伴手礼偏好，请添加购物地点并保留预算。':''}</p></aside></div>`;}
function cardView(p){return `<article class="place ${state.chosen.includes(p.id)?'picked':''}" data-card="${esc(p.id)}"><div class="place-art" style="background:${/^#[0-9a-f]{6}$/i.test(p.color||'')?p.color:'#c5d4c6'}"><span>${esc(p.type)}${p.required?' · 必去':''}</span><strong>${esc(p.name.slice(0,1))}</strong></div><div class="place-body"><h3>${esc(p.name)}</h3><p>${esc(p.desc||p.address)}</p><div class="meta">${esc(p.source)}<br>停留预设 ${p.minutes} 分钟 · 费用预留 ¥${fmt(p.cost)}${past(p,'done')?' · 曾去过':''}</div><div class="place-actions"><button class="secondary" data-dislike="${esc(p.id)}" ${p.required?'disabled':''}>不喜欢</button><button class="${state.chosen.includes(p.id)?'primary':'secondary'}" data-pick="${esc(p.id)}" ${p.required?'disabled':''}>${state.chosen.includes(p.id)?'已加入':'喜欢，加入'}</button></div></div></article>`;}
function detailsView(){const chosen=chosenPlaces();return `<div class="heading-row"><div><h1>再细一点，玩得舒服一点。</h1><p class="muted">第二轮：确认停留、消费与预约。未知价格不当作已核验报价。</p></div><button class="quiet" data-page="select">返回挑选</button></div><form id="detail-form"><div class="detail-list">${chosen.map((p,i)=>`<section class="form detail-stop" data-detail="${i}"><h3>${esc(p.name)}</h3><p class="hint">${esc(p.address)} · ${esc(p.source)}<br>${esc(p.openingSource||'营业时间未知，请确认')}${p.openingText?'：'+esc(p.openingText):''}</p><div class="fields">${input('停留 / 办事时长（分钟）',`minutes-${i}`,p.minutes,'number','min="5" max="600" required')}${input('全体消费预留 / 元',`cost-${i}`,p.cost,'number','min="0" max="1000000" required')}${input('最早可进入时间',`open-${i}`,clock(p.open),'time','required')}${input('最晚需离开时间',`close-${i}`,clock(p.close),'time','required')}${input('预约到达时间（可不填）',`appointment-${i}`,p.appointment||'','time')}${select('想去程度',`priority-${i}`,['1','2','3','4','5'],String(p.priority||3))}${select(p.type?.includes('餐')?'餐饮体验偏好':'地点内体验重点',`detail-${i}`,p.type?.includes('餐')?['随意','特色菜优先','清淡 / 少油','有忌口，请在备注填写']:['随意','重点展区 / 核心景观','拍照打卡','轻松逛逛'],p.detail||'随意')}${input('忌口 / 内部游览备注',`note-${i}`,p.note||'','text','maxlength="300"')}</div><label class="check"><input type="checkbox" name="required-${i}" ${p.required?'checked':''}> 必须保留这个地点，冲突时明确提示</label><p class="hint">特色菜、内部路线尚无可信资料时，只记录你的偏好，不生成虚假店内事实。</p></section>`).join('')}</div><div class="actions"><button class="primary" type="submit">结合路线、预算和预约生成行程</button></div><p class="hint">将预留返程时间。不开通云服务也可运行；模型与道路数据的实际来源会显示在结果中。</p></form>`;}
const spent=()=>state.expenses.reduce((s,e)=>s+Number(e.amount),0);
const chosenPlaces=()=>state.chosen.map(id=>state.pool.find(p=>p.id===id)).filter(Boolean);
function tripView(){const t=state.trip;if(!t)return '<div class="empty">还没有行程。<button class="primary" data-page="setup">开始规划</button></div>';const pending=t.route.filter(p=>p.status==='pending');const remaining=pending.reduce((s,p)=>s+p.cost+p.fare,0)+(t.returnLeg?.cost||0);return `<div class="heading-row"><div><h1>${t.feasible?'今天，按自己的节奏走。':'先解决这几个冲突。'}</h1><p class="muted">${esc(state.profile.date)} · ${esc(state.profile.city)} · ${esc(state.profile.transport)} · ${t.route.length} 站</p></div><div class="actions"><button class="secondary" data-page="details">修改地点与预约</button><button class="primary" id="export">导出行程</button></div></div>${!t.feasible?'<p class="notice-box">尚未满足全部必去 / 预约或预算要求。请调整条件后重排，不要把此方案当作完整可执行计划。</p>':''}${t.rejected.length?`<details open class="notice-box"><summary>未安排的地点与原因</summary>${t.rejected.map(p=>`<p>${esc(p.name)}：${esc(p.reason)}</p>`).join('')}</details>`:''}<p class="hint">${esc(t.agent?.source)} · ${esc(t.line?.source)}。费用为预留估算，门票与营业时间仍需核对。</p><div class="trip-layout"><section><div id="live-alert" role="status"></div><div class="timeline">${t.route.map(stopView).join('')||'<div class="empty">当前约束下没有可安排地点。请增加时间、预算或减少必去项目。</div>'}${t.returnLeg?`<article class="stop"><div class="time">${clock(t.returnLeg.arrive)}</div><div><h3>返回 ${esc(t.returnLeg.name)}</h3><p>交通 ${t.returnLeg.minutes} 分钟 · 预留 ¥${fmt(t.returnLeg.cost)}</p><p class="hint">${esc(t.returnLeg.source)}</p></div></article>`:''}</div><div id="skip-options"></div><div class="actions"><button class="secondary" data-search="replacement">找一个活动填补空闲</button><button class="quiet" id="archive">归档并开始新行程</button></div><div id="search-slot">${search?searchView():''}</div></section><aside><div class="location-panel"><h3>真实地图与地点天气</h3><label class="field">查看地点<select id="map-place">${mapPoints().map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</select></label><div id="route-map" class="real-map"></div><p class="map-note">© OpenStreetMap contributors · ${esc(t.line?.source)}<br>内置地点为周边参考位置；检索 / 地图选点需确认入口。</p><div id="weather-panel" class="weather-panel" aria-live="polite">请选择地点查看天气。</div><button class="quiet" id="refresh-weather">刷新天气</button></div><div class="actions"><button class="secondary" id="locate">${watchId!==null?'停止定位':'开启定位与到达提醒'}</button><button class="quiet" id="check-time">检查当前进度</button></div><p class="hint">定位仅在你开启后使用，不自动取消活动；靠近地点提示确认到达。结束游玩需要手动确认。</p><div class="stats"><div><small>剩余预计</small><b>¥${fmt(remaining)}</b></div><div><small>实际已支出</small><b>¥${fmt(spent())}</b></div><div><small>扣除预留后余额</small><b>¥${fmt(state.profile.budget-reserved()-spent())}</b></div></div><p class="hint">固定预留 ¥${fmt(reserved())}（往返票 / 酒店 / 伴手礼），避免在消费账本重复记同一笔；全体同行预算。</p>${spent()+reserved()+remaining>state.profile.budget?'<p class="notice-box">已超出总预算，请降低后续消费预留或重排。</p>':''}<form id="expense" class="fields">${input('实际消费金额 / 元','amount','','number','min="0.01" max="1000000" step="0.01" required')}${select('分类','category',['餐饮','市内交通','门票','其他'],'餐饮')}${input('备注 / 对应地点','note','','text','maxlength="100"')}<button class="secondary" type="submit">记录实际消费</button></form><details><summary>消费明细（${state.expenses.length} 笔）</summary>${state.expenses.map(e=>`<p>${esc(e.category)} · ¥${e.amount} · ${esc(e.note)} <button class="quiet" data-delete-expense="${esc(e.id)}">撤销</button></p>`).join('')||'<p>还没有实际消费。</p>'}</details><div class="actions"><button class="primary" id="replan">重排后续</button><button class="secondary" id="delay">后续推迟 30 分钟</button></div><p class="hint">只调整未执行活动，保留到达 / 完成 / 跳过记录。后续预算使用扣除固定预留与实际支出后的余额。</p></aside></div>`;}
function reserved(){return ['tickets','hotel','gifts'].reduce((s,k)=>s+Number(state.profile[k]||0),0);}
function stopView(p,i){const reason=state.trip.agent?.reasons?.find(r=>r.id===p.id)?.reason;return `<article class="stop ${p.status}"><div class="time">${clock(p.arrive)}<small>${clock(p.finish)} 结束</small></div><div><span class="status">第 ${i+1} 站 · ${{pending:'待出发',arrived:'游玩中 / 办事中',done:'已完成',skipped:'已跳过'}[p.status]}${p.required?' · 必去':''}</span><h3><button class="stop-title" data-focus="${esc(p.id)}">${esc(p.name)}</button></h3><p class="muted">${esc(p.note||p.detail||p.desc||'')}</p><p>交通 ${p.journey} 分钟 / ¥${fmt(p.fare)}<br>停留 ${p.minutes} 分钟 / 预留 ¥${fmt(p.cost)}${p.appointment?'<br>预约 '+esc(p.appointment):''}</p><details><summary>为什么这样安排？</summary><p>${esc(reason||p.legSource)}</p><p class="hint">${esc(p.costSource||'用户填写的预算预留')} · ${esc(p.openingSource||'用户确认时间窗口')}</p></details><div class="actions">${p.status==='pending'?`<button class="secondary" data-arrive="${esc(p.id)}">我已到达</button>`:''}${p.status==='arrived'?`<button class="primary" data-finish="${esc(p.id)}">结束游玩 / 办事</button>`:''}${['pending','arrived'].includes(p.status)?`<button class="quiet" data-skip="${esc(p.id)}">跳过此站</button>`:''}<button class="quiet" data-navigation="${esc(p.id)}">打开导航 / 出行入口</button></div></div></article>`;}
function mapPoints(){return [state.origin,...(state.trip?.route||[]).filter(p=>p.status!=='skipped')].filter(Boolean).filter((p,i,a)=>a.findIndex(x=>x.id===p.id)===i);}
function mountMap(){const points=mapPoints();if(!points.length)return;map=L.map('route-map').setView([points[0].lat,points[0].lng],13);L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',maxZoom:19}).addTo(map);points.forEach(p=>{const text=document.createElement('span');text.textContent=p.name;L.marker([p.lat,p.lng]).addTo(map).bindPopup(text).on('click',()=>focusPoint(p));});if(state.trip.line?.coordinates?.length){L.polyline(state.trip.line.coordinates.map(([lng,lat])=>[lat,lng]),{color:'#214e40',weight:4,dashArray:state.trip.line.source.includes('示意')?'7 6':null}).addTo(map);}map.fitBounds(L.latLngBounds(points.map(p=>[p.lat,p.lng])),{padding:[28,28],maxZoom:15});$('#map-place').onchange=()=>focusPoint(points.find(p=>p.id===$('#map-place').value));$('#refresh-weather').onclick=()=>{const p=points.find(p=>p.id===$('#map-place').value);weatherCache.delete(p.id);loadWeather(p);};loadWeather(points[0]);}
function focusPoint(p){if(!p)return;if(map)map.setView([p.lat,p.lng],15);if($('#map-place'))$('#map-place').value=p.id;loadWeather(p);$('#route-map')?.scrollIntoView({behavior:'smooth',block:'center'});}
async function loadWeather(p){const panel=$('#weather-panel');if(!panel)return;weatherController?.abort();const controller=new AbortController();weatherController=controller;panel.textContent='正在获取该地点的天气…';try{let d=weatherCache.get(p.id);if(!d||Date.now()-Date.parse(d.fetchedAt)>600000){d=await api(`weather?lat=${p.lat}&lng=${p.lng}&name=${encodeURIComponent(p.name)}`,{signal:controller.signal});weatherCache.set(p.id,d);}if(!panel.isConnected||controller.signal.aborted)return;const c=d.current,idx=d.daily?.time?.indexOf(state.profile.date)??-1;panel.innerHTML=`<small>${esc(p.name)}周边 · 当前</small><h3>${c.temperature_2m} °C · ${weatherName(c.weather_code)}</h3><div class="weather-details"><span>体感 ${c.apparent_temperature} °C</span><span>湿度 ${c.relative_humidity_2m}%</span><span>风速 ${c.wind_speed_10m} km/h</span><span>降水 ${c.precipitation} mm</span></div><p class="hint">数据时间 ${esc(c.time.replace('T',' '))}（北京时间）</p>${idx>=0?`<p>出行日 ${esc(state.profile.date)} 预报：${weatherName(d.daily.weather_code[idx])}<br>${d.daily.temperature_2m_min[idx]}～${d.daily.temperature_2m_max[idx]} °C · 降水概率 ${d.daily.precipitation_probability_max[idx]}%</p>`:'<p class="hint">所选出行日不在未来 7 天预报范围内。</p>'}<p class="hint">来源 <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a> · 附近网格模型数据，不是景点内实测。最多缓存 10 分钟。</p>`;}catch(e){if(e.name!=='AbortError'&&panel.isConnected)panel.textContent='天气暂不可用，请检查网络后重试；未使用模拟数据。';}}
async function generateTrip(replanning=false,delay=0){
 let fixed=[],origin=state.origin,selected=chosenPlaces();let cursor=parseTime(state.profile.start);
 if(replanning&&state.trip){fixed=state.trip.route.filter(p=>p.status!=='pending');const fixedIds=fixed.map(p=>p.id);selected=selected.filter(p=>!fixedIds.includes(p.id));const last=fixed.filter(p=>p.status!=='skipped').at(-1);if(last){origin=last;cursor=Math.max(cursor,last.actualFinish||last.finish);}cursor=Math.max(cursor,state.cursor||0)+delay;}
 if(!selected.length){toast('没有待安排的地点，可以搜索添加新活动。');return;}
 state.destination=state.returnHome?state.origin:null;
 const result=await post('plan',{profile:state.profile,selected,origin,destination:state.destination,spent:spent(),cursor});
 if(fixed.length){result.route=[...fixed,...result.route].sort((a,b)=>a.arrive-b.arrive);}state.trip=result;state.cursor=cursor;navigate('trip');toast(result.feasible?'行程已按时间、预算和返程约束更新':'有必去安排冲突，请查看原因');
}
function nowMinutes(){return Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date()).slice(0,2))*60+Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Shanghai',minute:'2-digit'}).format(new Date()));}
function checkProgress(){if(state.screen!=='trip')return;const overdue=state.trip.route.find(p=>p.status==='arrived'&&state.profile.date===today()&&nowMinutes()>p.finish);if(overdue){$('#live-alert').innerHTML=`<p class="notice-box">${esc(overdue.name)}已经超过预计结束时间。保留必去 / 预约约束，按现在时间重新安排？<button class="secondary" id="use-now">按现在时间重排</button></p>`;$('#use-now').onclick=()=>action(async()=>{state.cursor=nowMinutes();await generateTrip(true);});}}
function startLocation(){if(watchId!==null){navigator.geolocation.clearWatch(watchId);watchId=null;render();return;}if(!navigator.geolocation){toast('浏览器不支持定位，可以手动标记到达');return;}watchId=navigator.geolocation.watchPosition(pos=>{if(state.screen!=='trip')return;const current={lat:pos.coords.latitude,lng:pos.coords.longitude};if(pos.coords.accuracy>150){toast('定位精度不足，暂不判断到达，请手动确认');return;}const nearby=state.trip.route.find(p=>p.status==='pending'&&distance(p,current)<180);if(nearby&&!autoPrompted.has(nearby.id)){autoPrompted.add(nearby.id);$('#live-alert').innerHTML=`<p class="notice-box">检测到你接近 ${esc(nearby.name)}，是否已经到达？<button class="secondary" id="confirm-nearby">确认到达</button></p>`;$('#confirm-nearby').onclick=()=>mark(nearby.id,'arrived');}checkProgress();},()=>{toast('无法获取定位，请在浏览器允许定位，或继续手动标记');if(watchId!==null)navigator.geolocation.clearWatch(watchId);watchId=null;},{enableHighAccuracy:true,maximumAge:15000,timeout:15000});if($('#locate'))$('#locate').textContent='停止定位';toast('已请求浏览器定位；只有你允许后才会开启。');}
function mark(id,status){const p=state.trip.route.find(p=>p.id===id);if(!p)return;if(status==='skipped'&&p.required&&!confirm('这是必去地点，仍然跳过吗？'))return;p.status=status;if(status==='skipped'){state.trip.line={coordinates:[state.origin,...state.trip.route.filter(s=>s.status!=='skipped'),...(state.destination?[state.destination]:[])].filter(Boolean).map(s=>[s.lng,s.lat]),source:'地点已变更，请重排刷新道路；当前仅示意连线'};if(state.trip.returnLeg)state.trip.returnLeg.source='跳过后待重排：此处仍为旧返程预留';}if(status==='done'){p.actualFinish=state.profile.date===today()?nowMinutes():p.finish;record(p,'done');}else record(p,status);render();if(status==='skipped'){$('#skip-options').innerHTML='<div class="notice-box"><h3>空出来的时间怎么用？</h3><div class="actions"><button class="secondary" id="leave-free">保留空闲</button><button class="secondary" id="skip-replan">立即重排后续</button><button class="secondary" data-search="replacement">找一个新活动</button></div></div>';$('#leave-free').onclick=()=>{$('#skip-options').innerHTML='';toast('保留这段空闲，不添加活动');};$('#skip-replan').onclick=()=>action(()=>generateTrip(true));$$('[data-search]').forEach(b=>b.onclick=()=>openSearch(b.dataset.search));}else toast(status==='arrived'?'已到达，结束后再确认完成。':'已记录实际完成，之后推荐会参考这条记录。');}
function archiveList(){return `<section class="archive-section"><h2>归档行程</h2><p class="muted">查看过去的时间轴，或恢复一份完整归档继续安排。</p>${(state.archives||[]).map((a,i)=>`<details class="archive-item"><summary>${esc(a.date)} · ${esc(a.profile?.city||'历史行程')} · ${a.trip?.route?.length||0} 站</summary><ol>${(a.trip?.route||[]).map(p=>`<li><b>${esc(p.name)}</b><span>${clock(p.arrive)}—${clock(p.finish)} · ${esc({done:'已完成',arrived:'已到达',skipped:'已跳过',pending:'待出发'}[p.status]||p.status)}</span></li>`).join('')}</ol><p>实际支出 ¥${fmt((a.expenses||[]).reduce((sum,e)=>sum+Number(e.amount),0))}</p><button class="secondary" data-restore-archive="${i}" ${a.profile&&a.origin?'':'disabled'}>恢复这份行程</button><button class="quiet" data-export-archive="${i}">导出归档</button>${!a.profile||!a.origin?'<p class="hint">旧版记录缺少出发信息，可查看和导出。</p>':''}</details>`).join('')||'<p>还没有归档行程。行程页可归档并开始新一天。</p>'}</section>`;}
function historyView(){return `<div class="heading-row"><div><h1>走过的路，记得清楚。</h1><p class="muted">推荐过不等于去过，跳过也不等于不喜欢。</p></div><button class="secondary" data-page="setup">回到规划</button></div><button class="secondary" id="export-history">导出全部本机记录</button>${archiveList()}<h2 class="history-heading">地点偏好与到访记录</h2><div class="history-list">${state.history.slice().reverse().slice(0,100).map(h=>`<article><div><b>${esc(h.name)}</b><p>${esc(h.date)} · ${{suggested:'曾推荐',arrived:'已到达',done:'实际完成',skipped:'本次跳过',disliked:'明确不喜欢',liked:'喜欢',archived:'已归档'}[h.status]||esc(h.status)}</p></div>${['done','disliked'].includes(h.status)?`<button class="quiet" data-undo-history="${esc(h.id)}">撤销此条</button>`:''}</article>`).join('')||'<p>还没有记录。</p>'}</div>`;}
function settingsView(){return `<section class="form"><h1>服务与数据状态</h1><p>以下是当前服务器实际配置状态，不代表已经通过云端联调。</p>${status?Object.entries(status).map(([k,v])=>`<p><b>${esc({version:'版本',map:'地图',poi:'地点检索',routing:'路径',model:'智能体模型',database:'持久化',cache:'会话与缓存'}[k]||k)}</b>：${esc(v)}</p>`).join(''):'<p>正在读取状态…</p>'}<p class="hint">高德、华为云模型、RDS、DCS 均通过服务端 .env 配置，密钥不发送至浏览器。具体配置见 README 和 docs/CODEARTS.md。</p><p>当前没有票务库存、酒店实时报价、打车下单或支付。导航按钮打开外部出行页面，需由用户继续操作。</p><button class="secondary" data-page="setup">返回规划</button></section>`;}
function exportFile(name,text,type='text/plain;charset=utf-8'){const url=URL.createObjectURL(new Blob([text],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function bind(){
 $$('[data-restore-archive]').forEach(b=>b.onclick=()=>{const a=state.archives[Number(b.dataset.restoreArchive)];if(state.trip&&!confirm('恢复归档前，会先保存当前行程。继续吗？'))return;const archives=[...(state.archives||[])];if(state.trip)archives.push(makeArchive(state));try{state=restoreArchive(state,a);state.archives=archives.slice(-30);navigate('trip');toast('已恢复归档；原日期、费用和状态均保留。');}catch(e){toast(e.message);}});
 $$('[data-export-archive]').forEach(b=>b.onclick=()=>{const a=state.archives[Number(b.dataset.exportArchive)];exportFile('LazyTrip-archive-'+a.date+'.json',JSON.stringify(a,null,2),'application/json');});
 $$('[data-page]').forEach(b=>b.onclick=()=>navigate(b.dataset.page));
 $$('[data-scene]').forEach(b=>b.onclick=()=>{syncSetup();state.profile.scene=b.dataset.scene;render();});
 $$('[data-entry]').forEach(b=>b.onclick=()=>{syncSetup();state.profile.entry=b.dataset.entry;render();});
 $$('[data-search]').forEach(b=>b.onclick=()=>openSearch(b.dataset.search));
 $$('[data-remove-anchor]').forEach(b=>b.onclick=()=>{syncSetup();state.anchors=state.anchors.filter(p=>p.id!==b.dataset.removeAnchor);state.chosen=state.chosen.filter(id=>id!==b.dataset.removeAnchor);const p=state.pool.find(p=>p.id===b.dataset.removeAnchor);if(p)p.required=false;render();});
 if($('#station'))$('#station').onclick=()=>{syncSetup();state.origin={id:'station',name:'长春站周边（请核对入口）',lat:43.902,lng:125.322,source:'参考坐标'};render();};
 $('#setup-form')?.addEventListener('invalid',e=>{const options=e.target.closest('#plan-options');if(options){options.open=true;const details=e.target.closest('.extras');if(details)details.open=true;}},true);
 if($('#setup-form'))$('#setup-form').onsubmit=e=>{e.preventDefault();action(async()=>{syncSetup();if(!state.origin)throw new Error('请先确认出发位置');if(parseTime(state.profile.end)<=parseTime(state.profile.start))throw new Error('结束时间应晚于开始时间');if(state.profile.entry==='anchor'&&!state.anchors.length)throw new Error('请先添加想去的地点');if(reserved()>state.profile.budget)throw new Error('固定预留已经超过总预算，请调整');state.answers={};await nextQuestion();});};
 $$('[data-answer]').forEach(b=>b.onclick=()=>action(async()=>{state.answers[state.question.key]=state.question.options[Number(b.dataset.answer)];await nextQuestion();}));
 $$('[data-pick]').forEach(b=>b.onclick=()=>pick(b.dataset.pick));
 $$('[data-dislike]').forEach(b=>b.onclick=()=>dislike(b.dataset.dislike));
 $$('[data-card]').forEach(card=>{let down=null;card.onpointerdown=e=>{if(e.target.closest('button'))return;down={x:e.clientX,y:e.clientY};};card.onpointerup=e=>{if(!down)return;const dx=e.clientX-down.x,dy=e.clientY-down.y;down=null;if(Math.abs(dx)>65&&Math.abs(dy)<50){const p=state.pool.find(p=>p.id===card.dataset.card);if(p.required)return;dx>0?pick(p.id,true):dislike(p.id);}};card.onpointercancel=()=>down=null;});
 if($('#toggle-history'))$('#toggle-history').onclick=()=>{state.showHistory=!state.showHistory;render();};if($('#restore-hidden'))$('#restore-hidden').onclick=()=>{state.hidden=[];render();};
 if($('#to-details'))$('#to-details').onclick=()=>{if(!state.chosen.length){toast('请至少选择一个地点');return;}navigate('details');};
 if($('#detail-form'))$('#detail-form').onsubmit=e=>{e.preventDefault();action(async()=>{const d=new FormData(e.target);chosenPlaces().forEach((p,i)=>{p.minutes=Number(d.get(`minutes-${i}`));p.cost=Number(d.get(`cost-${i}`));p.open=parseTime(d.get(`open-${i}`));p.close=parseTime(d.get(`close-${i}`));p.priority=Number(d.get(`priority-${i}`));p.required=d.get(`required-${i}`)==='on';p.appointment=d.get(`appointment-${i}`);p.detail=d.get(`detail-${i}`);p.note=d.get(`note-${i}`);p.openingSource='用户确认窗口';p.costSource='用户填写预留额';});await generateTrip(Boolean(state.trip));});};
 $$('[data-arrive]').forEach(b=>b.onclick=()=>mark(b.dataset.arrive,'arrived'));$$('[data-finish]').forEach(b=>b.onclick=()=>mark(b.dataset.finish,'done'));$$('[data-skip]').forEach(b=>b.onclick=()=>mark(b.dataset.skip,'skipped'));
 $$('[data-focus]').forEach(b=>b.onclick=()=>focusPoint(state.pool.find(p=>p.id===b.dataset.focus)));
 $$('[data-navigation]').forEach(b=>b.onclick=()=>{const p=state.pool.find(p=>p.id===b.dataset.navigation);const origin=toGcj(state.origin),dest=toGcj(p);const params=new URLSearchParams({from:origin.lng+','+origin.lat+','+state.origin.name,to:dest.lng+','+dest.lat+','+p.name,mode:state.profile.transport==='步行'?'walk':state.profile.transport==='公交'?'bus':'car',src:'lazytrip',coordinate:'gaode',callnative:'1'});window.open('https://uri.amap.com/navigation?'+params,'_blank','noopener,noreferrer');});
 if($('#expense'))$('#expense').onsubmit=e=>{e.preventDefault();const d=new FormData(e.target);state.expenses.push({id:crypto.randomUUID(),amount:Number(d.get('amount')),category:d.get('category'),note:d.get('note'),at:new Date().toISOString()});render();toast('实际消费已记入。可重排后续，按剩余预算调整。');};
 $$('[data-delete-expense]').forEach(b=>b.onclick=()=>{state.expenses=state.expenses.filter(e=>e.id!==b.dataset.deleteExpense);render();});
 if($('#replan'))$('#replan').onclick=()=>action(()=>generateTrip(true));if($('#delay'))$('#delay').onclick=()=>action(()=>generateTrip(true,30));
 if($('#locate'))$('#locate').onclick=startLocation;if($('#check-time'))$('#check-time').onclick=()=>{checkProgress();toast('已检查当前行程；只有当天正在进行的活动才提示超时。');};
 if($('#archive'))$('#archive').onclick=()=>{state.archives=[...(state.archives||[]),makeArchive(state)].slice(-30);const history=state.history,archives=state.archives;state=fresh();state.history=history;state.archives=archives;navigate('setup');toast('已保存历史记录，开始新行程');};
 if($('#export'))$('#export').onclick=()=>exportFile(`LazyTrip-${state.profile.date}.txt`,`${state.profile.date} ${state.profile.city}\n路线：${state.trip.line?.source}\n${state.trip.route.map(p=>`${clock(p.arrive)}—${clock(p.finish)} ${p.name} [${p.status}]\n交通 ${p.journey} 分钟，来源 ${p.legSource}；地点预留 ¥${p.cost}`).join('\n\n')}\n固定预留 ¥${reserved()}；实际支出 ¥${spent()}；后续预计 ¥${state.trip.remainingEstimate}\n费用为预留估算，未支付 / 下单。`);
 if($('#export-history'))$('#export-history').onclick=()=>exportFile('LazyTrip-records.json',JSON.stringify(state,null,2),'application/json');
 $$('[data-undo-history]').forEach(b=>b.onclick=()=>{state.history=state.history.filter(h=>h.id!==b.dataset.undoHistory);render();});
}
function pick(id,force=false){if(state.chosen.includes(id)){if(!force)state.chosen=state.chosen.filter(x=>x!==id);}else{if(state.chosen.length>=10){toast('一次最多选择 10 个地点');return;}state.chosen.push(id);record(state.pool.find(p=>p.id===id),'liked');}render();}
function dislike(id){const p=state.pool.find(p=>p.id===id);state.chosen=state.chosen.filter(x=>x!==id);state.hidden.push(id);record(p,'disliked');render();}
$('#reset').onclick=()=>{if(confirm('开始新的规划？历史记录将保留，当前行程会归档。')){if(state.trip)state.archives=[...(state.archives||[]),makeArchive(state)].slice(-30);const history=state.history,archives=state.archives;state=fresh();state.history=history;state.archives=archives;navigate('setup');}};
const work=document.createElement('div');work.id='work-status';work.setAttribute('role','status');work.setAttribute('aria-live','polite');work.hidden=true;work.textContent='正在查询或安排，请稍候…';document.querySelector('main').prepend(work);
const header=document.querySelector('.topbar');const nav=document.createElement('div');nav.className='header-actions';nav.innerHTML='<button class="quiet" id="history-nav">历史记录</button><button class="quiet" id="settings-nav">服务状态</button>';header.insertBefore(nav,$('#reset'));$('#history-nav').onclick=()=>navigate('history');$('#settings-nav').onclick=()=>navigate('settings');
setInterval(checkProgress,60000);
async function boot(){try{const remote=await api('state');if(remote.version===2&&!localStorage.getItem('lazytrip-v2'))state=remote;status=await api('status');}catch{toast('本地服务暂不可用，已保留本机数据；请在 CodeArts 终端运行 npm start');}render();}
boot();









