const W=990, H=1600;
function makeImage(){
  const px=new Uint8ClampedArray(W*H); px.fill(250);
  for(let i=0;i<67;i++){const y=Math.round(i*1600/67);for(let x=0;x<W;x++)px[y*W+x]=120;}
  const tenues=[8,24,52,95,143,200,360];
  for(const y of tenues){for(let x=0;x<W;x++)px[y*W+x]=240;}   // grises que OSCURO pierde
  for(let i=0;i<12;i++){const x=Math.round(i*990/12);for(let y=0;y<H;y++)px[y*W+x]=120;}
  return px;
}
const img=makeImage();
let sum=0; for(let i=0;i<W*H;i++)sum+=img[i];
const meanGray=sum/(W*H);
const OSCURO=meanGray-5;
console.log('meanGray='+meanGray.toFixed(1)+'  umbralOscuro='+OSCURO.toFixed(1)+' (tenues 240 NO las ve)');

function binLuz(mode,low,high,thr){
  const b=new Uint8Array(W*H);
  for(let i=0;i<W*H;i++){const v=img[i]; b[i]= mode==='banda'?(v>low&&v<high?1:0):(v>thr?1:0);}
  return b;
}
function covRun(b,y){let h=0,r=0,best=0;for(let x=0;x<W;x++){if(b[y*W+x]){h++;r++;if(r>best)best=r;}else r=0;}return{cov:h/W,run:best/W};}
function groupH(b,seed,rc,rr){
  const out=[];
  for(let y=0;y<H;y++){
    const m=covRun(b,y);
    if(m.cov<seed||m.cov<rc||m.run<rr)continue;
    if(out.length&&y-out[out.length-1]<=3){continue;}
    out.push(y);
  }
  return out;
}
// DIAGNOSTICO: config base banda 235-248
const b0=binLuz('banda',235,248,0);
let marked=0; for(let i=0;i<W*H;i++)if(b0[i])marked++;
console.log('DIAG banda235-248: pixeles marcados='+marked+'  cov fila8='+covRun(b0,8).cov.toFixed(2)+' cov fila24='+covRun(b0,24).cov.toFixed(2));

function evalCfg(cfg){
  const b=binLuz(cfg.mode,cfg.low,cfg.high,cfg.thr);
  const lines=groupH(b,cfg.seed,cfg.rc,cfg.rr);
  const T=[8,24,52,95,143,200,360]; let tp=0,fp=0,desf=0;
  for(const y of lines){let hit=false;for(const t of T)if(Math.abs(y-t)<=4){hit=true;tp++;desf+=Math.abs(y-t);break;}if(!hit)fp++;}
  const recall=tp/7, prec=tp/Math.max(1,tp+fp), score=recall*0.6+prec*0.4;
  return{...cfg,n:lines.length,tp,fp,recall:+recall.toFixed(2),prec:+prec.toFixed(2),desf:+(desf/Math.max(1,tp)).toFixed(1),score:+score.toFixed(3)};
}
const C=[];
for(const thr of [232,236,240,244,248]) C.push({mode:'umbral',thr,low:0,high:0,seed:0.25,rc:0.2,rr:0.15});
for(const [lo,hi] of [[225,248],[230,248],[233,248],[235,248],[237,248],[238,245],[239,244]]) C.push({mode:'banda',low:lo,high:hi,thr:0,seed:0.25,rc:0.2,rr:0.15});
for(const s of [0.1,0.25,0.4,0.6]) C.push({mode:'banda',low:235,high:248,thr:0,seed:s,rc:0.2,rr:0.15});
for(const rc of [0.3,0.5,0.7,0.85]) C.push({mode:'banda',low:235,high:248,thr:0,seed:0.25,rc,rr:0.15});
for(const rr of [0.3,0.5,0.7,0.85]) C.push({mode:'banda',low:235,high:248,thr:0,seed:0.25,rc:0.2,rr});
const R=C.map(evalCfg).sort((a,b)=>b.score-a.score);
console.log('rank | modo   | rango    | seed | rc   rr  | n | TP FP | rec prec | desf | SCORE');
R.forEach((r,i)=>{const rg=r.mode==='banda'?r.low+'-'+r.high:'>'+r.thr;
console.log(String(i+1).padStart(4)+' | '+r.mode.padEnd(6)+' | '+rg.padEnd(8)+' | '+String(r.seed).padEnd(4)+' | '+r.rc+' '+r.rr+' | '+String(r.n).padStart(3)+' | '+r.tp+' '+r.fp+' | '+r.recall+' '+r.prec+' | '+r.desf+' | '+r.score);});
const t=R[0];
console.log('\nTOP: '+t.mode+' low='+t.low+' high='+t.high+' thr='+t.thr+' seed='+t.seed+' rc='+t.rc+' rr='+t.rr+' -> score '+t.score+' (desfase '+t.desf+'px)');
