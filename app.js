{
const $=i=>document.getElementById(i), MAX=2600, OUT=2200;
let pages=[], cur=null, uid=0, busy=false, timer;

function say(t,act,fn){clearTimeout(timer);$('msg').hidden=!t;$('msg').firstChild.textContent=t||'';const b=$('msg').lastChild;b.hidden=!act;b.textContent=act||'';b.onclick=()=>{say('');fn()};if(t)timer=setTimeout(()=>say(''),act?7000:4500)}
const tick=()=>new Promise(r=>setTimeout(r,30));
const mk=(w,h)=>{const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c};
const jpg=(c,q)=>new Promise((r,j)=>c.toBlob(b=>b?r(b):j(Error('encode')),'image/jpeg',q));
const free=c=>{c.width=c.height=0};
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);

async function load(blob){
  const u=URL.createObjectURL(blob),im=new Image();
  try{im.src=u;await im.decode();
    const s=Math.min(1,MAX/Math.max(im.naturalWidth,im.naturalHeight)),c=mk(im.naturalWidth*s,im.naturalHeight*s);
    c.getContext('2d').drawImage(im,0,0,c.width,c.height);return c}
  finally{URL.revokeObjectURL(u)}
}

/* ---- 모서리 찾기: 사진 속 직선을 모아, 네 변이 실제 경계선과 가장 잘 맞는 큰 사각형을 고른다 ---- */
const area=q=>{let s=0;q.forEach((a,i)=>{const b=q[(i+1)%q.length];s+=a[0]*b[1]-b[0]*a[1]});return Math.abs(s)/2};
function plausible(q){const s=q.map((p,i)=>dist(p,q[(i+1)%4]));if(Math.max(s[0]/s[2],s[2]/s[0],s[1]/s[3],s[3]/s[1])>1.8)return false;
  return q.every((b,i)=>{const a=q[(i+3)%4],c=q[(i+1)%4];return Math.abs(((a[0]-b[0])*(c[0]-b[0])+(a[1]-b[1])*(c[1]-b[1]))/dist(a,b)/dist(b,c))<.5})}
function order(q){const cx=q.reduce((s,p)=>s+p[0],0)/4,cy=q.reduce((s,p)=>s+p[1],0)/4;
  q=q.slice().sort((a,b)=>Math.atan2(a[1]-cy,a[0]-cx)-Math.atan2(b[1]-cy,b[0]-cx));
  let k=0;q.forEach((p,i)=>{if(p[0]+p[1]<q[k][0]+q[k][1])k=i});return q.slice(k).concat(q.slice(0,k))}
// 직선은 [각도, 원점과의 거리] = x·cos + y·sin = r
const meet=(l,m)=>{const a=Math.cos(l[0]),b=Math.sin(l[0]),c=Math.cos(m[0]),d=Math.sin(m[0]),k=a*d-b*c;return Math.abs(k)<.3?null:[(l[1]*d-m[1]*b)/k,(a*m[1]-c*l[1])/k]};
function detect(src){
  const s=360/Math.max(src.width,src.height),c=mk(src.width*s,src.height*s),w=c.width,h=c.height,n=w*h,g=c.getContext('2d',{willReadFrequently:true});
  // 한 번에 줄이면 잡음이 남으므로 절반씩 줄인다
  let t=src;while(t.width>w*2.2){const u=mk(t.width/2,t.height/2);u.getContext('2d').drawImage(t,0,0,u.width,u.height);if(t!==src)free(t);t=u}
  g.drawImage(t,0,0,w,h);if(t!==src)free(t);
  const d=g.getImageData(0,0,w,h).data;free(c);
  // 로그 밝기를 쓰면 그늘진 쪽 경계도 같은 세기로 보인다
  const P=[0,1,2].map(k=>{const a=new Float32Array(n),o=new Float32Array(n);for(let i=0;i<n;i++)a[i]=Math.log(d[i*4+k]+12)*100;
    for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){const p=y*w+x;o[p]=(a[p-w-1]+a[p-w+1]+a[p+w-1]+a[p+w+1]+2*(a[p-w]+a[p+w]+a[p-1]+a[p+1])+4*a[p])/16}return o});
  const G=new Float32Array(n),X=new Float32Array(n),Y=new Float32Array(n),hist=[];
  for(let y=2;y<h-2;y++)for(let x=2;x<w-2;x++){const p=y*w+x;let m=0;for(const a of P){const gx=a[p-w+1]-a[p-w-1]+2*(a[p+1]-a[p-1])+a[p+w+1]-a[p+w-1],gy=a[p+w-1]-a[p-w-1]+2*(a[p+w]-a[p-w])+a[p+w+1]-a[p-w+1],e=Math.hypot(gx,gy);if(e>m){m=e;X[p]=gx/e;Y[p]=gy/e}}G[p]=m;hist.push(m)}
  hist.sort((a,b)=>a-b);const thr=Math.max(5,hist[hist.length>>1]*1.8);
  // 경계선에 수직인 방향으로 가장 센 점만 남긴다
  const E=[],on=new Uint8Array(n);for(let y=3;y<h-3;y++)for(let x=3;x<w-3;x++){const p=y*w+x;if(G[p]<thr)continue;const q=Math.round(Y[p])*w+Math.round(X[p]);if(G[p]>=G[p+q]&&G[p]>=G[p-q]){on[p]=1;E.push(p)}}
  // 허프 변환
  const NT=120,D=Math.ceil(Math.hypot(w,h)),NR=2*D+1,acc=new Float32Array(NT*NR),co=[],si=[];for(let i=0;i<NT;i++){co[i]=Math.cos(i*Math.PI/NT);si[i]=Math.sin(i*Math.PI/NT)}
  for(const p of E){const x=p%w,y=(p-x)/w,a=Math.round(Math.atan2(Y[p],X[p])/Math.PI*NT);for(let k=-4;k<=4;k++){const i=((a+k)%NT+NT)%NT;acc[i*NR+Math.round(x*co[i]+y*si[i])+D]++}}
  const pick=(ok,max)=>{const L=[],cand=[];for(let i=0;i<NT;i++)if(ok(i))for(let r=1;r<NR-1;r++){const v=acc[i*NR+r-1]+2*acc[i*NR+r]+acc[i*NR+r+1];if(v>h*.12)cand.push([v,i,r])}
    cand.sort((a,b)=>b[0]-a[0]);for(const[v,i,r]of cand){if(L.length>=max)break;const l=[i*Math.PI/NT,r-D];
      // 화면 안에서 거의 겹치는 직선은 하나만
      if(L.every(m=>{const near=q=>{const a=Math.abs(co[i])>.7,f=(z,q)=>a?(z[1]-q*Math.sin(z[0]))/Math.cos(z[0]):(z[1]-q*Math.cos(z[0]))/Math.sin(z[0]);return Math.abs(f(l,q)-f(m,q))};const S=Math.abs(co[i])>.7?h:w;return near(S*.2)+near(S*.8)>7}))L.push(l)}return L};
  const V=pick(i=>i<=NT*.27||i>=NT*.73,22),H=pick(i=>i>NT*.23&&i<NT*.77,22);
  const rim=2.5;V.push([0,rim],[0,w-1-rim]);H.push([Math.PI/2,rim],[Math.PI/2,h-1-rim]);
  // 한 변이 실제 경계선 위에 놓인 비율. 화면 가장자리에 걸린 변은 중간 점수
  const cacheKey=(a,b)=>a[0].toFixed(1)+a[1].toFixed(1)+b[0].toFixed(1)+b[1].toFixed(1),cache=new Map(),power=new Map(); // power: 그 변의 평균 경계 세기
  // (밝고 어두운 방향이 자꾸 뒤바뀌면 나무결 같은 무늬이므로 감점)
  const side=(a,b)=>{const key=cacheKey(a,b);let v=cache.get(key);if(v!==undefined)return v;const L=dist(a,b),nx=(b[1]-a[1])/L,ny=(a[0]-b[0])/L,N=Math.max(8,Math.round(L/4));let hit=0,sum=0,cnt=0,flip=0,last=0,edge=0;
    for(let i=0;i<N;i++){const u=(i+.5)/N,x=a[0]+(b[0]-a[0])*u,y=a[1]+(b[1]-a[1])*u;if(x<4||y<4||x>w-5||y>h-5){edge++;continue}
      for(const o of[0,1,-1,2,-2]){const p=Math.round(y+ny*o)*w+Math.round(x+nx*o);const k=X[p]*nx+Y[p]*ny;if(on[p]&&Math.abs(k)>.9){const m=o>1||o<-1?.7:1;hit+=m;sum+=G[p];cnt++;if(last*k<0)flip++;last=k;break}}}
    v=(hit-Math.max(0,flip-1)+edge*.45)/N;cache.set(key,v);power.set(key,cnt?sum/cnt:1e9);return v};
  // 모서리 너머로도 경계선이 이어지면 종이 끝이 아니다
  const beyond=(a,b,pw)=>{const L=dist(a,b),dx=(b[0]-a[0])/L,dy=(b[1]-a[1])/L,N=Math.max(6,Math.round(L*.1));let hit=0,m=0;
    for(let i=0;i<N;i++){const x=b[0]+dx*(4+i),y=b[1]+dy*(4+i);if(x<4||y<4||x>w-5||y>h-5)break;m++;for(const o of[0,1,-1]){const p=Math.round(y+dx*o)*w+Math.round(x-dy*o);if(on[p]&&Math.abs(Y[p]*dx-X[p]*dy)>.9&&G[p]>pw*.5){hit++;break}}}
    return m>4?hit/m:0};
  let best=null;
  for(let a=0;a<V.length;a++)for(let b=a+1;b<V.length;b++)for(let e=0;e<H.length;e++){const p1=meet(V[a],H[e]),p2=meet(V[b],H[e]);if(!p1||!p2||dist(p1,p2)<w*.18)continue;
    if([p1,p2].some(p=>p[0]<-w*.08||p[1]<-h*.08||p[0]>w*1.08||p[1]>h*1.08))continue;const s1=side(p1,p2);if(s1<.35)continue;
    for(let f=e+1;f<H.length;f++){const p3=meet(V[b],H[f]),p4=meet(V[a],H[f]);if(!p3||!p4)continue;const q=[p1,p2,p3,p4];
      if([p3,p4].some(p=>p[0]<-w*.08||p[1]<-h*.08||p[0]>w*1.08||p[1]>h*1.08))continue;
      const A=area(q)/n;if(A<.08||A>.985||!plausible(q))continue;
      const z=[s1,side(p2,p3),side(p3,p4),side(p4,p1)],lo=Math.min(...z);if(lo<.35)continue;
      let score=(z[0]+z[1]+z[2]+z[3])/4+.6*lo+.45*Math.sqrt(A);if(best&&score<=best.score)continue;
      for(let i=0;i<4;i++){const u=q[i],v=q[(i+1)%4];pw=power.get(cacheKey(u,v));score-=.05*(beyond(u,v,pw)+beyond(v,u,pw))}
      if(!best||score>best.score)best={score,q,lo,z}}}
  if(!best||best.z.reduce((a,b)=>a+b)/4<.55)return null;
  // 각 변을 가까운 경계점들에 다시 맞춰 정밀도를 높인다
  let q=order(best.q);const fit=q.map((a,i)=>{const b=q[(i+1)%4],L=dist(a,b),nx=(b[1]-a[1])/L,ny=(a[0]-b[0])/L;let r0=a[0]*nx+a[1]*ny,sl=0;
    for(const tol of[3.5,2]){let S=0,U=0,O=0,UU=0,UO=0;for(const p of E){const x=p%w,y=(p-x)/w,u=((x-a[0])*(b[0]-a[0])+(y-a[1])*(b[1]-a[1]))/L-L/2;if(Math.abs(u)>L*.47)continue;const o=x*nx+y*ny-r0;if(Math.abs(o-sl*u)>tol||Math.abs(X[p]*nx+Y[p]*ny)<.9)continue;S++;U+=u;O+=o;UU+=u*u;UO+=u*o}
      if(S>L*.25){const k=S*UU-U*U;if(k>1){sl=(S*UO-U*O)/k;const c0=(O-sl*U)/S;r0+=c0}}}
    // 중심점과 방향으로 되돌림
    const mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2,off=r0-(mx*nx+my*ny),cx=mx+nx*off,cy=my+ny*off,dx=(b[0]-a[0])/L+nx*sl,dy=(b[1]-a[1])/L+ny*sl,th=Math.atan2(-dx,dy);return[th,cx*Math.cos(th)+cy*Math.sin(th)]});
  const q2=[0,1,2,3].map(i=>meet(fit[(i+3)%4],fit[i]));if(q2.every((p,i)=>p&&dist(p,q[i])<9))q=q2;
  const mx=q.reduce((s,p)=>s+p[0],0)/4,my=q.reduce((s,p)=>s+p[1],0)/4; // 배경이 남지 않게 살짝 안쪽으로
  return q.map(p=>[(mx+(p[0]-mx)*.992+.5)/w,(my+(p[1]-my)*.992+.5)/h].map(v=>v<.012?0:v>.988?1:v))}

/* ---- 원근 보정 ---- */
function homography(W,H,q){ // 출력 (0..W,0..H) -> 원본 좌표
  const [a,b,c,d]=q,dx1=b[0]-c[0],dx2=d[0]-c[0],sx=a[0]-b[0]+c[0]-d[0],dy1=b[1]-c[1],dy2=d[1]-c[1],sy=a[1]-b[1]+c[1]-d[1],k=dx1*dy2-dx2*dy1,g=(sx*dy2-dx2*sy)/k,h=(dx1*sy-sx*dy1)/k;
  return[(b[0]-a[0]+g*b[0])/W,(d[0]-a[0]+h*d[0])/H,a[0],(b[1]-a[1]+g*b[1])/W,(d[1]-a[1]+h*d[1])/H,a[1],g/W,h/H]}
function convex(q){let s=0;for(let i=0;i<4;i++){const a=q[i],b=q[(i+1)%4],c=q[(i+2)%4],k=(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);if(Math.abs(k)<1e-4)return false;if(s&&Math.sign(k)!==s)return false;s=Math.sign(k)}return s>0}
function warp(src,quad){
  const sw=src.width,sh=src.height,q=quad.map(p=>[p[0]*sw,p[1]*sh]);
  let W=(dist(q[0],q[1])+dist(q[3],q[2]))/2,H=(dist(q[0],q[3])+dist(q[1],q[2]))/2;
  const r=Math.max(W,H)/Math.min(W,H);if(Math.abs(r/Math.SQRT2-1)<.13){if(H>W)H=W*Math.SQRT2;else W=H*Math.SQRT2}
  const k=Math.min(1,OUT/Math.max(W,H));W=Math.max(8,Math.round(W*k));H=Math.max(8,Math.round(H*k));
  const m=homography(W,H,q),S=src.getContext('2d').getImageData(0,0,sw,sh).data,out=mk(W,H),g=out.getContext('2d'),im=g.createImageData(W,H),D=im.data;
  for(let y=0,o=0;y<H;y++)for(let x=0;x<W;x++,o+=4){const X=x+.5,Y=y+.5,z=m[6]*X+m[7]*Y+1;
    const fx=Math.min(sw-1.001,Math.max(0,(m[0]*X+m[1]*Y+m[2])/z-.5)),fy=Math.min(sh-1.001,Math.max(0,(m[3]*X+m[4]*Y+m[5])/z-.5)),ix=fx|0,iy=fy|0,u=fx-ix,t=fy-iy,i=(iy*sw+ix)*4,j=i+sw*4;
    for(let c=0;c<3;c++)D[o+c]=(S[i+c]*(1-u)+S[i+4+c]*u)*(1-t)+(S[j+c]*(1-u)+S[j+4+c]*u)*t;D[o+3]=255}
  g.putImageData(im,0,0);return out}

/* ---- 그림자 제거: 주변 종이 밝기를 추정해 나눔 ---- */
function enhance(c,mode){
  if(mode==='raw')return;
  const W=c.width,H=c.height,g=c.getContext('2d'),im=g.getImageData(0,0,W,H),D=im.data,B=Math.max(12,Math.round(Math.max(W,H)/50)),gw=Math.ceil(W/B),gh=Math.ceil(H/B),bg=[];
  for(let ch=0;ch<3;ch++){let a=new Float32Array(gw*gh);
    for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){const v=[];for(let j=y*B;j<Math.min(H,y*B+B);j+=3)for(let i=x*B;i<Math.min(W,x*B+B);i+=3)v.push(D[(j*W+i)*4+ch]);v.sort((p,q)=>p-q);a[y*gw+x]=v[Math.floor(v.length*.8)]}
    const pass=(r,f)=>{const o=new Float32Array(gw*gh);for(let y=0;y<gh;y++)for(let x=0;x<gw;x++){const v=[];for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){const X=x+i,Y=y+j;if(X>=0&&Y>=0&&X<gw&&Y<gh)v.push(a[Y*gw+X])}o[y*gw+x]=f(v)}a=o};
    pass(2,v=>Math.max(...v));pass(2,v=>v.reduce((p,q)=>p+q)/v.length);bg.push(a)}
  const curve=(v,lo,hi)=>{const t=Math.min(1,Math.max(0,(v-lo)/(hi-lo)));return 255*t};
  for(let y=0,o=0;y<H;y++){const fy=Math.min(gh-1,Math.max(0,(y+.5)/B-.5)),iy=fy|0,ty=fy-iy,y2=Math.min(gh-1,iy+1);
    for(let x=0;x<W;x++,o+=4){const fx=Math.min(gw-1,Math.max(0,(x+.5)/B-.5)),ix=fx|0,tx=fx-ix,x2=Math.min(gw-1,ix+1),n=[0,0,0];
      for(let k=0;k<3;k++){const a=bg[k],b=(a[iy*gw+ix]*(1-tx)+a[iy*gw+x2]*tx)*(1-ty)+(a[y2*gw+ix]*(1-tx)+a[y2*gw+x2]*tx)*ty;n[k]=D[o+k]/Math.max(50,b)}
      if(mode==='bw'){const v=curve(.3*n[0]+.59*n[1]+.11*n[2],.42,.86);D[o]=D[o+1]=D[o+2]=v}
      else for(let k=0;k<3;k++)D[o+k]=curve(n[k],.12,.93)}}
  g.putImageData(im,0,0)}

function turn(c,r){if(!r)return c;const o=r%2?mk(c.height,c.width):mk(c.width,c.height),g=o.getContext('2d');g.translate(o.width/2,o.height/2);g.rotate(r*Math.PI/2);g.drawImage(c,-c.width/2,-c.height/2);free(c);return o}
async function render(src,p){let c=warp(src,p.quad);enhance(c,p.mode);c=turn(c,p.rot);const blob=await jpg(c,.85),r={blob,w:c.width,h:c.height,url:URL.createObjectURL(blob)};free(c);if(p.url)URL.revokeObjectURL(p.url);Object.assign(p,r)}
/* ---- 작업 중인 스캔을 이 기기에 보관 ---- */
const db=new Promise((ok,no)=>{const q=indexedDB.open('scanner',1);q.onupgradeneeded=()=>q.result.createObjectStore('s');q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});db.catch(()=>{});
let ready=false;
async function store(){if(!ready)return;const v=pages.map(({url,...p})=>p);try{(await db).transaction('s','readwrite').objectStore('s').put(v,'pages')}catch(e){console.warn(e)}}
async function restore(){try{const d=await db,v=await new Promise((ok,no)=>{const q=d.transaction('s').objectStore('s').get('pages');q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});
  if(v?.length){const old=v.map(p=>({...p,url:URL.createObjectURL(p.blob)}));pages=old.concat(pages);uid=Math.max(uid,...old.map(p=>p.id))}}catch(e){console.warn(e)}
  ready=true;draw()}
const FULL=()=>[[0,0],[1,0],[1,1],[0,1]], INSET=()=>[[.06,.06],[.94,.06],[.94,.94],[.06,.94]];

/* ---- 사진 받기 ---- */
async function take(files){
  files=[...files];if(!files.length||busy)return;busy=true;let bad=0,miss=0;
  try{for(let i=0;i<files.length;i++){
    say(files.length>1?`${files.length}장 중 ${i+1}번째 처리 중…`:'문서 모서리를 찾는 중…');await tick();
    try{const src=await load(files[i]),q=detect(src),p={id:++uid,photo:await jpg(src,.92),quad:q||INSET(),found:!!q,mode:$('mode').value,rot:0};
      if(files.length===1){say('');open(p,src,true)}
      else{if(!q){p.quad=FULL();miss++}await render(src,p);free(src);pages.push(p);draw()}
    }catch(e){console.error(e);bad++}}
  }finally{busy=false}
  if(bad)say(`사진 ${bad}장을 열지 못했습니다. JPG나 PNG 사진으로 다시 시도하세요.`);
  else if(miss)say(`${miss}장은 모서리를 찾지 못해 사진 전체를 넣었습니다. 눌러서 직접 맞추세요.`);
  else if(files.length>1)say('')}
for(const i of['cam','pick'])$(i).onchange=e=>{const f=[...e.target.files];e.target.value='';take(f)};

/* ---- 모서리 편집 ---- */
const hs=['왼쪽 위','오른쪽 위','오른쪽 아래','왼쪽 아래'].map((t,i)=>{const b=document.createElement('button');b.className='h';b.setAttribute('aria-label',t+' 모서리, 방향키로 이동');$('stage').append(b);
  const move=(x,y)=>{cur.quad[i]=[Math.min(1,Math.max(0,x)),Math.min(1,Math.max(0,y))];place()};
  let off=null;
  b.onpointerdown=e=>{e.preventDefault();b.focus();b.setPointerCapture(e.pointerId);const r=$('cv').getBoundingClientRect(),p=cur.quad[i];off=[r.left+p[0]*r.width-e.clientX,r.top+p[1]*r.height-e.clientY];lens(i)};
  b.onpointermove=e=>{if(!off)return;const r=$('cv').getBoundingClientRect();move((e.clientX+off[0]-r.left)/r.width,(e.clientY+off[1]-r.top)/r.height);lens(i)};
  b.onpointerup=b.onpointercancel=()=>{off=null;$('lens').hidden=true};
  b.onkeydown=e=>{const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(d){e.preventDefault();const s=e.shiftKey?.02:.003;move(cur.quad[i][0]+d[0]*s,cur.quad[i][1]+d[1]*s)}};
  return b});
function open(p,src,isNew){cur={p,src,isNew,quad:p.quad.map(a=>a.slice()),rot:p.rot};$('mode').value=p.mode;$('edit').hidden=false;
  $('hint').textContent=p.found?'모서리를 확인하고, 어긋났으면 점을 끌어 맞추세요.':'모서리를 자동으로 찾지 못했습니다. 점 네 개를 문서 모서리에 맞추세요.';layout();$('ok').focus({preventScroll:true})}
function layout(){if(!cur)return;const s=$('stage'),c=$('cv'),src=cur.src,k=Math.min(s.clientWidth/src.width,s.clientHeight/src.height),w=src.width*k,h=src.height*k,r=Math.min(2,devicePixelRatio||1);
  c.width=w*r;c.height=h*r;c.style.cssText=`width:${w}px;height:${h}px;left:${(s.clientWidth-w)/2}px;top:${(s.clientHeight-h)/2}px`;c.getContext('2d').drawImage(src,0,0,c.width,c.height);place()}
function pos(p){const c=$('cv');return[c.offsetLeft+p[0]*c.offsetWidth,c.offsetTop+p[1]*c.offsetHeight]}
function place(){const a=cur.quad.map(pos),ok=convex(cur.quad);$('poly').setAttribute('points',a.join(' '));hs.forEach((b,i)=>{b.style.left=a[i][0]+'px';b.style.top=a[i][1]+'px'});$('ok').disabled=!ok;$('rot').textContent=cur.rot?`회전 ${cur.rot*90}°`:'90° 회전'}
function lens(i){const l=$('lens'),g=l.getContext('2d'),p=cur.quad[i],[x]=pos(p),src=cur.src,z=Math.max(src.width,src.height)/11,sw=$('stage').clientWidth;l.hidden=false;
  l.style.top='0px';l.style.left=(x<sw/2?sw-120:0)+'px';
  g.fillStyle='#0b0f26';g.fillRect(0,0,240,240);g.drawImage(src,p[0]*src.width-z/2,p[1]*src.height-z/2,z,z,0,0,240,240);g.strokeStyle='#ff6b35';g.lineWidth=3;g.beginPath();g.moveTo(120,85);g.lineTo(120,155);g.moveTo(85,120);g.lineTo(155,120);g.stroke()}
function close(){if(cur)free(cur.src);cur=null;$('edit').hidden=true;$('lens').hidden=true}
$('rot').onclick=()=>{cur.rot=(cur.rot+1)%4;place()};
$('full').onclick=()=>{cur.quad=FULL();place()};
$('cancel').onclick=()=>{if(!busy)close()};
$('ok').onclick=async()=>{if(busy||!cur)return;busy=true;$('ok').disabled=true;$('ok').textContent='처리 중…';await tick();
  try{const{p,src,isNew}=cur;Object.assign(p,{quad:cur.quad,rot:cur.rot,mode:$('mode').value,found:true});await render(src,p);if(isNew)pages.push(p);close();draw()}
  catch(e){console.error(e);say('처리하지 못했습니다. 다시 눌러 보세요.')}
  finally{busy=false;$('ok').disabled=false;$('ok').textContent='완료'}};
addEventListener('resize',layout);
addEventListener('keydown',e=>{if(e.key==='Escape'&&cur&&!busy)close()});

/* ---- 목록 ---- */
function draw(){store();$('doc').hidden=!pages.length;$('hero').classList.toggle('mini',!!pages.length);$('count').textContent=`${pages.length}쪽`;document.querySelector('[for=cam]').textContent=pages.length?'다음 장 찍기':'문서 찍기';
  $('list').innerHTML=pages.map((p,i)=>`<li><button class="pic" data-a="edit" data-i="${i}" aria-label="${i+1}쪽 편집"><img src="${p.url}" alt=""></button><div class="row"><button data-a="up" data-i="${i}" aria-label="${i+1}쪽을 앞으로"${i?'':' disabled'}>앞</button><button data-a="down" data-i="${i}" aria-label="${i+1}쪽을 뒤로"${i<pages.length-1?'':' disabled'}>뒤</button><button data-a="del" data-i="${i}" aria-label="${i+1}쪽 삭제">삭제</button></div></li>`).join('')}
$('list').onclick=async e=>{const b=e.target.closest('button');if(!b||busy)return;const i=+b.dataset.i,a=b.dataset.a,p=pages[i];
  if(a==='edit'){busy=true;try{open(p,await load(p.photo),false)}finally{busy=false}return}
  if(a==='del'){pages.splice(i,1);say(`${i+1}쪽을 삭제했습니다.`,'되돌리기',()=>{pages.splice(Math.min(i,pages.length),0,p);draw()})}
  else{const j=i+(a==='up'?-1:1);[pages[i],pages[j]]=[pages[j],pages[i]]}draw()};

/* ---- PDF 만들기 ---- */
function pdf(list,paper){
  const enc=new TextEncoder(),parts=[],off=[];let len=0;const put=x=>{const b=typeof x==='string'?enc.encode(x):x;parts.push(b);len+=b.size??b.length},obj=(n,f)=>{off[n]=len;put(`${n} 0 obj\n`);f();put('\nendobj\n')},f=x=>x.toFixed(2);
  put('%PDF-1.4\n');put(new Uint8Array([37,226,227,207,211,10]));
  obj(1,()=>put('<</Type/Catalog/Pages 2 0 R>>'));
  obj(2,()=>put(`<</Type/Pages/Count ${list.length}/Kids[${list.map((_,i)=>`${3+i*3} 0 R`).join(' ')}]>>`));
  list.forEach((p,i)=>{const n=3+i*3,land=p.w>p.h;let W=land?841.89:595.28,H=land?595.28:841.89,k=Math.min(W/p.w,H/p.h),w=p.w*k,h=p.h*k;if(paper==='fit'){W=w;H=h}
    const s=`q ${f(w)} 0 0 ${f(h)} ${f((W-w)/2)} ${f((H-h)/2)} cm /I Do Q`;
    obj(n,()=>put(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${f(W)} ${f(H)}]/Resources<</XObject<</I ${n+2} 0 R>>>>/Contents ${n+1} 0 R>>`));
    obj(n+1,()=>put(`<</Length ${s.length}>>\nstream\n${s}\nendstream`));
    obj(n+2,()=>{put(`<</Type/XObject/Subtype/Image/Width ${p.w}/Height ${p.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${p.blob.size}>>\nstream\n`);put(p.blob);put('\nendstream')})});
  const x=len,n=off.length;put(`xref\n0 ${n}\n0000000000 65535 f \n`+off.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<</Size ${n}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);
  return new Blob(parts,{type:'application/pdf'})}
const now=new Date(),day=[now.getFullYear(),now.getMonth()+1,now.getDate()].map(x=>String(x).padStart(2,'0')).join('-');$('name').value='스캔 '+day;
const make=()=>new File([pdf(pages,$('paper').value)],($('name').value.replace(/\.pdf$/i,'').replace(/[\\/:*?"<>|]/g,' ').trim()||'스캔')+'.pdf',{type:'application/pdf'});
$('save').onclick=()=>{if(busy||!pages.length)return;const f=make(),a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);say('PDF를 내려받습니다.')};
try{$('share').hidden=!navigator.canShare?.({files:[new File(['x'],'a.pdf',{type:'application/pdf'})]})}catch{}
$('share').onclick=async()=>{if(busy||!pages.length)return;busy=true;try{await navigator.share({files:[make()]})}catch(e){if(e.name!=='AbortError'){console.error(e);say('공유하지 못했습니다. PDF 저장을 눌러 주세요.')}}finally{busy=false}};
$('clear').onclick=()=>{if(busy)return;const old=pages;pages=[];draw();say('스캔한 내용을 지웠습니다.','되돌리기',()=>{pages=old.concat(pages);draw()})};

/* ---- 설치, 오프라인 ---- */
const app=matchMedia('(display-mode: standalone)').matches||navigator.standalone;
if(!app&&/iPhone|iPad/.test(navigator.userAgent))$('inst').hidden=$('ios').hidden=false;
let ask;addEventListener('beforeinstallprompt',e=>{e.preventDefault();ask=e;$('inst').hidden=$('install').hidden=false});
$('install').onclick=()=>{ask?.prompt();$('inst').hidden=true};
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(e=>console.warn(e));
restore();
}
