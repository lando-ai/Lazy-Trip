export function makeArchive(state){
 return structuredClone({id:crypto.randomUUID(),savedAt:new Date().toISOString(),date:state.profile.date,profile:state.profile,origin:state.origin,destination:state.destination,returnHome:state.returnHome,pool:state.pool,chosen:state.chosen,anchors:state.anchors,answers:state.answers,cursor:state.cursor,trip:state.trip,expenses:state.expenses});
}
export function restoreArchive(state,archive){
 if(!archive?.profile||!archive.origin||!archive.trip)throw new Error('旧版归档缺少出发位置，只能查看或导出。');
 const keys=['profile','origin','destination','returnHome','pool','chosen','anchors','answers','cursor','trip','expenses'];
 const restored={...state};for(const key of keys)if(archive[key]!==undefined)restored[key]=structuredClone(archive[key]);
 return {...restored,screen:'trip',hidden:[]};
}
