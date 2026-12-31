// Misst die Spielstärke der Computer: node werkzeug/turnier.mjs (45 Sekunden, kurze Partien zu dritt)
import * as R from "../src/regeln/spiel.js"; import { denke, sicht } from "../src/ki/gegner.js";
const sum={leicht:[],mittel:[],schwer:[]}, P=[["leicht","mittel","schwer"],["leicht","schwer","mittel"],["mittel","leicht","schwer"],["mittel","schwer","leicht"],["schwer","leicht","mittel"],["schwer","mittel","leicht"]];
const t=Date.now(); let treffer={leicht:[0,0],mittel:[0,0],schwer:[0,0]};
for(let i=0;Date.now()-t<45000;i++){const S=R.neuesSpiel({laenge:"mittel",spieler:P[i%6].map(s=>({name:s,typ:"computer",staerke:s}))});
 while(S.phase!=="ende"){ if(S.phase==="abrechnung"){R.neueRunde(S);continue} if(S.phase==="stich"){R.raeumeAb(S);continue} const a=denke(sicht(S)); (S.phase==="trumpf"?R.waehleTrumpf:S.phase==="prognose"?R.sagePrognose:R.spieleKarte)(S,a);}
 S.spieler.forEach((s,j)=>{sum[s.staerke].push(s.punkte);S.verlauf.forEach(r=>{treffer[s.staerke][0]+=r[j].plus>0;treffer[s.staerke][1]++})});}
for(const k in sum){const a=sum[k],m=a.reduce((x,y)=>x+y)/a.length,sd=Math.sqrt(a.reduce((x,y)=>x+(y-m)**2,0)/a.length);console.log(k,"Partien",a.length,"Schnitt",m.toFixed(1),"±",(1.96*sd/Math.sqrt(a.length)).toFixed(1),"Prognose getroffen",(100*treffer[k][0]/treffer[k][1]).toFixed(0)+"%")}
