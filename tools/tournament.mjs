// Measures the playing strength of the computers: node tools/tournament.mjs (45 seconds, short games with three players)
import * as R from "../src/rules/game.js"; import { think, observe } from "../src/ai/opponent.js";
const sum={easy:[],medium:[],hard:[]}, P=[["easy","medium","hard"],["easy","hard","medium"],["medium","easy","hard"],["medium","hard","easy"],["hard","easy","medium"],["hard","medium","easy"]];
const t=Date.now(); let hits={easy:[0,0],medium:[0,0],hard:[0,0]};
for(let i=0;Date.now()-t<45000;i++){const S=R.newGame({gameLength:"medium",players:P[i%6].map(s=>({name:s,type:"computer",level:s}))});
 while(S.phase!=="ended"){ if(S.phase==="scoring"){R.newRound(S);continue} if(S.phase==="trick"){R.collectTrick(S);continue} const a=think(observe(S)); (S.phase==="trump"?R.chooseTrump:S.phase==="bid"?R.placeBid:R.playCard)(S,a);}
 S.players.forEach((s,j)=>{sum[s.level].push(s.score);S.history.forEach(r=>{hits[s.level][0]+=r[j].delta>0;hits[s.level][1]++})});}
for(const k in sum){const a=sum[k],m=a.reduce((x,y)=>x+y)/a.length,sd=Math.sqrt(a.reduce((x,y)=>x+(y-m)**2,0)/a.length);console.log(k,"games",a.length,"average",m.toFixed(1),"±",(1.96*sd/Math.sqrt(a.length)).toFixed(1),"bids hit",(100*hits[k][0]/hits[k][1]).toFixed(0)+"%")}
