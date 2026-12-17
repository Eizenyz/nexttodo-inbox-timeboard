// Decorative landscape from the approved offline preview. No remote assets or task input.
import "./garden.css";
let sid=0

function art(){
let seed=45,r=()=>((seed=48271*seed%2147483647)/2147483647),id='m'+(++sid)
let s='<svg aria-hidden="true" class="gardenArt" viewBox="0 0 440 200" preserveAspectRatio="xMidYMax slice"><defs><linearGradient id="'+id+'" x2="0" y2="1"><stop stop-color="#ebead8" stop-opacity="0"/><stop offset="1" stop-color="#d6dfd0"/></linearGradient><filter id="paper'+id+'"><feTurbulence type="fractalNoise" baseFrequency=".67" numOctaves="3" stitchTiles="stitch"/></filter></defs><rect width="440" height="200" fill="url(#'+id+')"/>'
for(let i=1;i<18;i++)s+='<ellipse cx="356" cy="65" rx="'+(15+6*i)+'" ry="'+(15+6*i)+'" stroke="#b1a784" stroke-opacity="'+(.21-i*.011)+'" fill="none"/>'
s+='<circle cx="356" cy="65" r="17" fill="#da835b"/>'
function pine(x:number,y:number,h:number,col:string){
let p='M'+x+' '+y+'l1 -'+h
for(let i=0;i<9;i++){let a=h*(i+1)*.027,b=y-h+i*h*.087;p+=' M'+(x+1)+' '+b+'l-'+a+' '+h*.19+'l'+a*1.95+' -'+h*.022+'Z'}
s+='<path d="'+p+'" fill="'+col+'" stroke="'+col+'" stroke-width=".7"/>'
}
function hill(pts:number[][],c:string,trees=0){
let p='M'+pts[0][0]+',205',points:[number,number,number,string][]=[]
for(let k=1;k<pts.length;k++){
let [x,y]=pts[k-1],[X,Y]=pts[k]
for(let j=x;j<X;j+=2){let t=(j-x)/(X-x),v=y+(Y-y)*t+1.2*Math.sin(j*.28)+r()*2
p+='L'+j+' '+v.toFixed(1)
if(trees&&r()<.24)points.push([j,v+3,5+r()*trees,c])}
}
s+='<path d="'+p+'L'+pts[pts.length-1][0]+' 205Z" fill="'+c+'"/>';points.forEach(v=>pine(...v))
}
hill([[0,42],[38,56],[67,43],[123,82],[168,68],[211,91],[247,81],[282,95],[328,76],[352,89],[394,64],[440,83]],'#d1d9ca')
hill([[0,77],[31,55],[77,83],[104,74],[174,113],[256,121],[326,93],[349,102],[405,74],[440,58]],'#a9bcab')
hill([[0,87],[48,99],[82,90],[163,122],[233,131],[298,122],[377,116],[440,80]],'#819e8e',7)
s+='<path d="M0 138 Q160 119 260 129L440 124V200H0Z" fill="#e5e7d9"/>'
for(let j=0;j<55;j++)s+='<path d="M'+r()*430+' '+(130+r()*70)+'h'+(4+r()*51)+'" stroke="#91a99b" opacity=".28"/>'
s+='<path d="M0 200V101L75 120 155 142 205 147 163 153 71 166 154 177 243 186 286 200Z" fill="#5a806f"/><path d="M440 200V94L320 133 269 145 338 151 383 163 301 174 231 198Z" fill="#476e5d"/>'
for(let i=0;i<55;i++){let x=r()*163;pine(x,112+x*.23,7+r()*24,'#5a806f');pine(440-x,103+x*.29,7+r()*18,'#476e5d')}
hill([[0,133],[71,166],[108,182],[207,202]],'#2f594d',30)
hill([[324,203],[413,166],[440,156]],'#274d40',32)
pine(32,155,75,'#284d42');pine(400,177,61,'#274d40')
return s+'<path d="M88 49q6 -1 10 4q3 -6 10 -7M116 39q4 0 6 3q2 -4 6 -4M75 33q4 -1 6 2q2 -4 6 -4" stroke="#577365" fill="none" stroke-width="1.4"/><rect y="52" width="440" height="148" filter="url(#paper'+id+')" opacity=".105" style="mix-blend-mode:multiply"/></svg>'
}

export function garden(id:string){
 const root=document.getElementById(id);
 if(!root||root.querySelector(".gardenArt"))return;
 const landscape=art();
 // Leave the top-right rail action clear of the sun.
 root.insertAdjacentHTML("afterbegin",id==="boardFocusRail"?landscape.replaceAll('cx="356"','cx="285"'):landscape);
}
export function ink(id:string){
 let h=0;
 for(const c of id)h=(h*31+c.charCodeAt(0))%17;
 return h%3;
}
// Theme tokens are scoped to the plugin document and recomputed on a host theme change.
const palette:Record<string,[string,string]>={
  paper:["#fffefa","#1d2b27"],
  sand:["#f5f6ef","#14201d"],
  text:["#233a32","#ebeee3"],
  secondary:["#617269","#abbab1"],
  moss:["#39644e","#add3ae"],
  edge:["#e2e6dc","#35463e"],
  soft:["#eaf0e6","#30483a"],
  clay:["#bb5936","#ed956c"],
  leaf:["#477957","#9ecea5"],
  ochre:["#b97343","#efaf79"],
  river:["#5e7e9e","#9abbde"],
  contrast:["white","white"]
};
let chosen:"light"|"dark"|undefined;
export function gardenTone(){
 const root=document.documentElement;
 const tone=chosen??(nt.context.theme.dark?"dark":"light");
 root.dataset.tone=tone;
 for(const [key,colors] of Object.entries(palette)){
   root.style.setProperty("--nt-garden-"+key,colors[tone==="dark"?1:0]);
 }
 const button=document.getElementById("gardenTheme");
 if(!button)return;
 const action=nt.context.language!=="en"?(tone==="dark"?"切换浅色":"切换深色"):(tone==="dark"?"Light mode":"Dark mode");
 button.title=action;button.setAttribute("aria-label",action);
 button.innerHTML='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="'+(tone==="light"?"M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z":"M12 7a5 5 0 1 0 .01 0 M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1")+'"/></svg>';
 button.onclick=()=>{chosen=tone==="dark"?"light":"dark";gardenTone()};
}
