// Approximate WGS84 area centres, not entrance or navigation coordinates.
// Demo restaurants deliberately have no physical coordinates.
export const locations = [
 {id:'palace',name:'伪满皇宫博物院周边',lat:43.910,lng:125.350},
 {id:'hill',name:'这有山周边',lat:43.858,lng:125.287},
 {id:'park',name:'南湖公园周边',lat:43.846,lng:125.312},
 {id:'street',name:'新民大街周边',lat:43.862,lng:125.307},
 {id:'sculpture',name:'长春世界雕塑园周边',lat:43.817,lng:125.326}
];
export function mapUrls(point){
 const {lat,lng}=point;
 const params=new URLSearchParams({bbox:[lng-.022,lat-.014,lng+.022,lat+.014].join(','),layer:'mapnik',marker:`${lat},${lng}`});
 return {embed:`https://www.openstreetmap.org/export/embed.html?${params}`,full:`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=15/${lat}/${lng}`};
}
export function weatherName(code){
 if(code===0)return '晴';if([1,2,3].includes(code))return '少云至阴';if([45,48].includes(code))return '雾';
 if([51,53,55,56,57].includes(code))return '毛毛雨';if([61,63,65,66,67,80,81,82].includes(code))return '雨';
 if([71,73,75,77,85,86].includes(code))return '雪';if([95,96,99].includes(code))return '雷暴';return '天气状态未知';
}
