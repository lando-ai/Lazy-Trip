import dotenv from 'dotenv';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
export const root=path.dirname(fileURLToPath(import.meta.url));
dotenv.config({path:path.join(root,'.env'),quiet:true});
export const config={
 port:Number(process.env.PORT)||5173,host:process.env.HOST||'127.0.0.1',
 dataDir:process.env.DATA_DIR||path.join(root,'data'),
 amapKey:process.env.AMAP_WEB_KEY||'',
 photon:process.env.PHOTON_URL||'https://photon.komoot.io',
 osrm:process.env.OSRM_URL||'https://router.project-osrm.org',
 modelUrl:process.env.MAAS_CHAT_URL||'',modelKey:process.env.MAAS_API_KEY||'',model:process.env.MAAS_MODEL||'',
 mysql:process.env.MYSQL_URL||'',redis:process.env.REDIS_URL||'',
};
export const fault=(message,status=400)=>Object.assign(new Error(message),{status});
