{
const $=i=>document.getElementById(i), MAX=2600, OUT=2200;
let prefer='color'; // 새로 찍는 문서의 보정 방식. 새 문서에서 직접 고를 때만 바뀐다
let pages=[], cur=null, uid=Date.now(), busy=false, timer;

function say(t,act,fn){clearTimeout(timer);$('msg').style.cssText='';hold=null;$('msg').hidden=!t;$('msg').firstChild.textContent=t||'';const b=$('msg').lastChild;b.hidden=!act;b.textContent=act||'';b.onclick=()=>{say('');fn()};if(t)timer=setTimeout(()=>say(''),act?7000:4500)}
// 알림은 손가락으로 밀면 따라오다가 사라진다. 살짝만 밀면 제자리로 돌아온다
let hold=null;{const m=$('msg'),far=e=>[e.clientX-hold.x,e.clientY-hold.y];
  m.onpointerdown=e=>{hold={x:e.clientX,y:e.clientY,t:e.timeStamp,on:false}};
  m.onpointermove=e=>{if(!hold)return;const[x,y]=far(e),d=Math.hypot(x,y);if(!hold.on){if(d<8)return;hold.on=true;hold.side=Math.abs(x)>Math.abs(y);m.setPointerCapture(e.pointerId);clearTimeout(timer)}
    m.style.transition='none';m.style.transform=hold.side?`translateX(${x}px)`:`translateY(${y}px)`;m.style.opacity=Math.max(.2,1-d/160)};
  m.onpointerup=m.onpointercancel=e=>{const h=hold;if(!h?.on){hold=null;return}const[x,y]=far(e),v=h.side?x:y,quick=Math.abs(v)/Math.max(1,e.timeStamp-h.t)>.4;hold=null;m.style.transition='transform .16s ease-out,opacity .16s';
    if(e.type==='pointerup'&&(Math.abs(v)>36||quick)){const w=Math.sign(v)*(h.side?innerWidth:160);m.style.transform=h.side?`translateX(${w}px)`:`translateY(${w}px)`;m.style.opacity=0;timer=setTimeout(()=>say(''),160)}
    else{m.style.transform='';m.style.opacity='';timer=setTimeout(()=>say(''),3000)}}}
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

/* ---- 모서리 찾기 (계산은 detect.js) ---- */
function shrink(src,sw,sh){ // 한 번에 줄이면 잡음이 남으므로 절반씩 줄인다
  const s=480/Math.max(sw,sh),c=mk(sw*s,sh*s),w=c.width,h=c.height,g=c.getContext('2d',{willReadFrequently:true});let t=src,tw=sw;
  while(tw>w*2.2){const u=mk(tw/2,tw/2*sh/sw);u.getContext('2d').drawImage(t,0,0,u.width,u.height);if(t!==src)free(t);t=u;tw=u.width}
  g.drawImage(t,0,0,w,h);if(t!==src)free(t);const data=g.getImageData(0,0,w,h).data;free(c);return{data,w,h}}
const VER='19',jobs=new Map();let brain=null,jobId=0;
// 워커를 미리 띄워 두면 카메라를 켜자마자 찾기 시작한다
function wake(){if(brain)return brain;const b=brain=new Worker('detect.js?v='+VER);
  b.onmessage=e=>{const j=jobs.get(e.data.id);jobs.delete(e.data.id);j?.(e.data)};
  b.onerror=e=>{console.error(e.message);b.terminate();if(brain===b)brain=null;for(const j of jobs.values())j({q:null,err:'worker'});jobs.clear()};return b}
const locate=(img,prev)=>new Promise(ok=>{const id=++jobId;jobs.set(id,ok);wake().postMessage({id,...img,prev},[img.data.buffer])});
async function detect(src,prev){const r=await locate(shrink(src,src.width,src.height),prev);if(r.err)console.warn(r.err);return r.q}

/* ---- 원근 보정 ---- */
function homography(W,H,q){ // 출력 (0..W,0..H) -> 원본 좌표
  const [a,b,c,d]=q,dx1=b[0]-c[0],dx2=d[0]-c[0],sx=a[0]-b[0]+c[0]-d[0],dy1=b[1]-c[1],dy2=d[1]-c[1],sy=a[1]-b[1]+c[1]-d[1],k=dx1*dy2-dx2*dy1,g=(sx*dy2-dx2*sy)/k,h=(dx1*sy-sx*dy1)/k;
  return[(b[0]-a[0]+g*b[0])/W,(d[0]-a[0]+h*d[0])/H,a[0],(b[1]-a[1]+g*b[1])/W,(d[1]-a[1]+h*d[1])/H,a[1],g/W,h/H]}
function convex(q){let s=0;for(let i=0;i<4;i++){const a=q[i],b=q[(i+1)%4],c=q[(i+2)%4],k=(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);if(Math.abs(k)<1e-4)return false;if(s&&Math.sign(k)!==s)return false;s=Math.sign(k)}return s>0}
function outSize(q){ // 펼친 뒤의 크기
  let W=(dist(q[0],q[1])+dist(q[3],q[2]))/2,H=(dist(q[0],q[3])+dist(q[1],q[2]))/2;
  const r=Math.max(W,H)/Math.min(W,H);if(Math.abs(r/Math.SQRT2-1)<.13){if(H>W)H=W*Math.SQRT2;else W=H*Math.SQRT2}
  const k=Math.min(1,OUT/Math.max(W,H));return[Math.max(8,Math.round(W*k)),Math.max(8,Math.round(H*k))]}

/* ---- 가장자리 배경 자르기 ---- */
// 네 변(위, 오른쪽, 아래, 왼쪽)을 따라가며, 바깥 배경색이 안쪽으로 얼마나 들어와 있는지 잰다. 확실하지 않은 곳은 -1
function rims(S,sw,sh,q,W,H,map){
  const m=homography(W,H,q),M=Math.min(W,H),K=160,st=Math.max(1,M/450),lim=Math.round(M*.05/st),from=Math.round(M*.008/st),to=Math.round(M*.034/st),i0=Math.round(M*.055/st),i1=Math.round(M*.095/st);
  const px=(X,Y)=>{let x,y;if(map){[x,y]=map(X,Y);x-=.5;y-=.5}else{const z=m[6]*X+m[7]*Y+1;x=(m[0]*X+m[1]*Y+m[2])/z-.5;y=(m[3]*X+m[4]*Y+m[5])/z-.5}if(!(x>=0&&y>=0&&x<sw-1&&y<sh-1))return null;const p=(Math.round(y)*sw+Math.round(x))*4;return[S[p],S[p+1],S[p+2]]};
  const mid=a=>[0,1,2].map(k=>a.map(c=>c[k]).sort((x,y)=>x-y)[a.length>>1]),far=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
  return[0,1,2,3].map(e=>{const D=[];for(let i=0;i<K;i++){const t=(i+.5)/K;
      const at=o=>{o*=st;return e===0?px(t*W,o):e===1?px(W-o,t*H):e===2?px(t*W,H-o):px(o,t*H)};
      const out=[],inn=[];for(let o=from;o<=to;o++){const c=at(-o);if(c)out.push(c)}for(let o=i0;o<=i1;o++){const c=at(o);if(c)inn.push(c)}
      if(out.length<4||inn.length<4){D.push(-1);continue}
      const A=mid(out),B=mid(inn);if(far(A,B)<34){D.push(-1);continue}
      let d=-1,run=0;for(let o=0;o<=lim+3;o++){const c=at(o+.5);if(c&&far(c,B)<far(c,A)){if(++run===3){d=o-2;break}}else run=0}
      D.push(d<0||d>lim?-1:d*st)}
    // 한두 군데 튀는 값은 주변의 중간값으로
    return D.map((v,i)=>{const a=D.slice(Math.max(0,i-3),i+4).filter(x=>x>=0).sort((x,y)=>x-y);return a.length<3?-1:a[a.length>>1]})})}
function tidy(S,sw,sh,q){ // 배경이 들어온 만큼 네 변을 안쪽으로 옮긴 사각형
  const[W,H]=outSize(q),R=rims(S,sw,sh,q,W,H),M=Math.min(W,H),m=homography(W,H,q);
  const L=R.map(D=>{const P=D.map((v,i)=>[(i+.5)/D.length,v]).filter(p=>p[1]>=0);if(P.length<D.length*.4)return[0,0];
    let a=0,b=0,A=P;for(let k=0;k<3;k++){let n=A.length,x=0,y=0,xx=0,xy=0;for(const[u,v]of A){x+=u;y+=v;xx+=u*u;xy+=u*v}const z=n*xx-x*x;b=z>1e-6?(n*xy-x*y)/z:0;a=(y-b*x)/n;const s=Math.max(1.5,Math.sqrt(A.reduce((s,[u,v])=>s+(v-a-b*u)**2,0)/n)*1.8),B=P.filter(([u,v])=>Math.abs(v-a-b*u)<s);if(B.length<P.length*.5)break;A=B}
    const rest=P.map(([u,v])=>v-a-b*u).sort((x,y)=>x-y),up=Math.min(M*.006,Math.max(0,rest[Math.floor(rest.length*.85)])); // 조금 휜 종이는 살짝 더 안쪽까지
    const c=v=>Math.min(M*.05,Math.max(0,v));let s=c(a+up),e=c(a+b+up);if(Math.max(s,e)<.8)return[0,0];return[s?s+1:0,e?e+1:0]});
  const T=[[0,L[0][0]],[W,L[0][1]]],Rr=[[W-L[1][0],0],[W-L[1][1],H]],Bt=[[0,H-L[2][0]],[W,H-L[2][1]]],Lf=[[L[3][0],0],[L[3][1],H]];
  const X=([a,b],[c,d])=>{const x=b[0]-a[0],y=b[1]-a[1],u=d[0]-c[0],v=d[1]-c[1],t=((c[0]-a[0])*v-(c[1]-a[1])*u)/(x*v-y*u);return[a[0]+x*t,a[1]+y*t]};
  return[X(T,Lf),X(T,Rr),X(Bt,Rr),X(Bt,Lf)].map(([x,y])=>{const z=m[6]*x+m[7]*y+1;return[(m[0]*x+m[1]*y+m[2])/z,(m[3]*x+m[4]*y+m[5])/z]})}
function whiten(c,R){ // 휜 종이 옆에 남은 틈을 하얗게 메운다
  const W=c.width,H=c.height,g=c.getContext('2d');g.fillStyle='#fff';
  R.forEach((D,e)=>{const n=D.length;if(!n)return;const L=e%2?H:W,w=Math.ceil(L/n)+1;D.forEach((v,i)=>{const a=Math.max(v,D[i-1]??-1,D[i+1]??-1);if(a<1)return;const d=a+2,x=i*L/n;if(e===0)g.fillRect(x,0,w,d);else if(e===1)g.fillRect(W-d,x,d,w);else if(e===2)g.fillRect(x,H-d,w,d);else g.fillRect(0,x,d,w)})})}

/* ---- 휜 종이 펴기 ---- */
// 네 변(위, 오른쪽, 아래, 왼쪽)을 따라 실제 종이 테두리 곡선을 읽는다.
// 반환: 변마다 { at(t): 직선에서 안쪽으로 떨어진 거리(px), 바깥쪽이면 음수 }. 확실하지 않은 변은 null
function curves(S,sw,sh,q,W,H){
  const m=homography(W,H,q),M=Math.min(W,H),st=Math.max(1,M/450),R=Math.round(M*.11/st),N=2*R+1,K=110,PAD=8;
  return[0,1,2,3].map(e=>{const G=new Float32Array(K*N),L=N+2*PAD,c=new Float32Array(L*3);let blank=0;
    for(let i=0;i<K;i++){const t=.015+.97*i/(K-1);let bad=false;
      for(let a=0;a<L;a++){const o=(a-PAD-R)*st;let r=0,g=0,b=0,n=0;
        for(let k=-1;k<=1;k++){const s=t+k*.0022,X=e===0||e===2?s*W:e===1?W-o:o,Y=e===0?o:e===2?H-o:s*H,z=m[6]*X+m[7]*Y+1,x=Math.round((m[0]*X+m[1]*Y+m[2])/z-.5),y=Math.round((m[3]*X+m[4]*Y+m[5])/z-.5);
          if(x<0||y<0||x>=sw||y>=sh)continue;const p=(y*sw+x)*4;r+=S[p];g+=S[p+1];b+=S[p+2];n++}
        if(n){c[a*3]=Math.log(r/n+14)*100;c[a*3+1]=Math.log(g/n+14)*100;c[a*3+2]=Math.log(b/n+14)*100}else c[a*3]=NaN}
      // 경계다움: 바로 옆의 뚜렷한 변화 + 안팎 몇 픽셀 평균의 차이 (가는 인쇄선은 두 번째 값이 작다)
      for(let a=0;a<N;a++){const p=a+PAD;let near=0,wide=0;for(let k=0;k<3;k++){near=Math.max(near,Math.abs(c[(p+1)*3+k]-c[(p-1)*3+k]));let A=0,B=0;for(let d=2;d<=PAD-1;d++){A+=c[(p-d)*3+k];B+=c[(p+d)*3+k]}wide=Math.max(wide,Math.abs(A-B)/(PAD-2))}
        const v=Math.min(near,25)+Math.min(wide,30);G[i*N+a]=v>=0?v:0;if(!(v>=0)&&a===R)bad=true}
      if(bad)blank++}
    if(blank>K*.15)return null; // 사진 끝에 걸린 변
    // 끊기지 않고 이어지는 가장 그럴듯한 선을 찾는다 (동적 계획법)
    const C=new Float32Array(K*N),B=new Int8Array(K*N);
    for(let i=0;i<K;i++){const room=(M*.015+M*.11*Math.sin(Math.PI*i/(K-1)))/st;for(let a=0;a<N;a++){const o=Math.abs(a-R);G[i*N+a]-=o>room?(o-room)*4+12:o/room*12}} // 양 끝은 모서리에 묶고 가운데는 휠 여유를 준다
    for(let a=0;a<N;a++)C[a]=G[a];
    for(let i=1;i<K;i++)for(let a=0;a<N;a++){let v=-1e9,w=0;for(let d=-2;d<=2;d++){const p=a+d;if(p<0||p>=N)continue;const z=C[(i-1)*N+p]-Math.abs(d)*4;if(z>v){v=z;w=d}}C[i*N+a]=v+G[i*N+a];B[i*N+a]=w}
    let a=0;for(let k=1;k<N;k++)if(C[(K-1)*N+k]>C[(K-1)*N+a])a=k;
    const P=new Array(K);for(let i=K-1;i>=0;i--){P[i]=[2*i/(K-1)-1,(a-R)*st,G[i*N+a]];a+=B[i*N+a]}
    // 부드러운 곡선(4차식)으로 맞추고, 튀는 점은 뺀다
    let A=P.filter(p=>p[2]>10),f=null;if(A.length<K*.6)return null;
    for(let k=0;k<5;k++){f=fit(A,4);if(!f)return null;const lim=Math.max(1.5*st,M*(k<2?.006:.0035)),B=P.filter(p=>p[2]>10&&Math.abs(p[1]-f(p[0]))<lim);if(B.length<K*.55)return null;A=B}
    let gapMax=0,last=-1;for(const p of A){gapMax=Math.max(gapMax,p[0]-last);last=p[0]}if(Math.max(gapMax,1-last)>.45)return null; // 한쪽이 통째로 안 보이면 믿지 않는다
    return u=>f(Math.max(-1,Math.min(1,2*(u-.015)/.97-1)))})}
function fit(P,n){const N=n+1,A=Array.from({length:N},()=>new Float64Array(N+1));for(const[x,y]of P){const v=[1];for(let k=1;k<N;k++)v.push(v[k-1]*x);for(let i=0;i<N;i++){for(let j=0;j<N;j++)A[i][j]+=v[i]*v[j];A[i][N]+=v[i]*y}}
  for(let i=0;i<N;i++)A[i][i]+=i>2?.3:1e-6; // 끝이 출렁이지 않게
  for(let i=0;i<N;i++){let p=i;for(let k=i+1;k<N;k++)if(Math.abs(A[k][i])>Math.abs(A[p][i]))p=k;[A[i],A[p]]=[A[p],A[i]];if(Math.abs(A[i][i])<1e-9)return null;for(let k=0;k<N;k++)if(k!==i){const z=A[k][i]/A[i][i];for(let j=i;j<=N;j++)A[k][j]-=z*A[i][j]}}
  const c=A.map((r,i)=>r[N]/r[i]);return x=>{let s=0;for(let i=N-1;i>=0;i--)s=s*x+c[i];return s}}

// 네 곡선에 맞는 "3D로 휜 종이"를 구한다. 종이는 늘어나지 않고 한 방향으로만 말린다고 본다
// 값: 회전 3, 이동 2, 거리(log), 말린 방향, 말린 모양 3, 가로세로비(log), 화각(log)
function curl(E,W,H,m,sw,sh){
  const inv=(([a,b,c,d,e,f,g,h])=>{const A=e-f*h,B=c*h-b,C=b*f-c*e,D=f*g-d,F=a-c*g,G=c*d-a*f,I=d*h-e*g,J=b*g-a*h,K=a*e-b*d;return(x,y)=>{const z=I*x+J*y+K;return[(A*x+B*y+C)/z,(D*x+F*y+G)/z]}})(m);
  const diag=Math.hypot(sw,sh),M=Math.min(W,H),cx=sw/2,cy=sh/2,asp0=Math.log(H/W);
  const shape=p=>{const[rx,ry,rz,tx,ty,ld,a,c2,c3,c4,la,lf]=p,f=diag*.75*Math.exp(lf),D=Math.exp(ld),ca=Math.cos(a),sa=Math.sin(a),as=Math.exp(la),cX=Math.cos(rx),sX=Math.sin(rx),cY=Math.cos(ry),sY=Math.sin(ry),cZ=Math.cos(rz),sZ=Math.sin(rz);
    return(u,v)=>{let x=u-.5,y=(v-.5)*as;const s=x*ca+y*sa,s2=s*s,z=s2*(c2+s*(c3+s*c4));
      // 말린 만큼 줄어드는 길이: 기울기 제곱의 적분 / 2
      const d=-.5*s*s2*(4*c2*c2/3+s*(3*c2*c3+s*((9*c3*c3+16*c2*c4)/5+s*(4*c3*c4+s*16*c4*c4/7))));x+=d*ca;y+=d*sa;
      let X=x*cZ-y*sZ,Y=x*sZ+y*cZ,Z=z;const Y2=Y*cX-Z*sX;Z=Y*sX+Z*cX;const X2=X*cY+Z*sY;Z=-X*sY+Z*cY;const w=f/(D-Z);return[cx+(X2+tx)*w,cy+(Y2+ty)*w]}};
  const n=17,pts=[];for(let e=0;e<4;e++)if(E[e])for(let i=0;i<n;i++){const t=(i+.25)/(n-.5);pts.push(e===0?[t,0,0]:e===1?[1,t,1]:e===2?[t,1,2]:[0,t,3])}
  const loose=[];E.forEach((f,e)=>{if(!f)loose.push([[0,0],[1,0],[1,1],[0,1]][e],[[1,0],[1,1],[0,1],[0,0]][e])});
  const res=p=>{const g=shape(p),r=[];for(const[u,v,e]of pts){const P=g(u,v),[X,Y]=inv(P[0],P[1]);r.push((e===0?Y-E[e](X/W):e===1?W-X-E[e](Y/H):e===2?H-Y-E[e](X/W):X-E[e](Y/H))/M*100)}
    for(const[u,v]of loose){const P=g(u,v),[X,Y]=inv(P[0],P[1]);r.push((X-u*W)/M*30,(Y-v*H)/M*30)} // 못 읽은 변은 모서리만 느슨하게 맞춘다
    r.push(p[7]*1.2,p[8]*1.2,p[9]*1.2,(p[10]-asp0)*4,p[11]*3,p[0]*.15,p[1]*.15);return r}; // 뒤쪽은 과한 해를 막는 약한 제약
  const cost=r=>r.reduce((s,v)=>s+v*v,0);
  const solve=(p,free,it)=>{let r=res(p),c=cost(r),l=.01;for(let k=0;k<it;k++){const J=free.map(i=>{const q=p.slice(),h=1e-4;q[i]+=h;const z=res(q);return z.map((v,a)=>(v-r[a])/h)}),N=free.length,A=J.map(a=>{const o=J.map(b=>{let s=0;for(let i=0;i<a.length;i++)s+=a[i]*b[i];return s});let s=0;for(let i=0;i<a.length;i++)s-=a[i]*r[i];o.push(s);return o});let ok=false;
      for(let t=0;t<6&&!ok;t++){const B=A.map((a,i)=>{const b=a.slice();b[i]=b[i]*(1+l)+1e-9;return b});for(let i=0;i<N;i++){const z=B[i][i];for(let k=0;k<N;k++)if(k!==i){const w=B[k][i]/z;for(let j=i;j<=N;j++)B[k][j]-=w*B[i][j]}}
        const q=p.slice();free.forEach((v,i)=>q[v]+=B[i][N]/B[i][i]);const z=res(q),d=cost(z);if(d<c){const gain=(c-d)/c;p=q;r=z;c=d;l=Math.max(1e-6,l*.3);ok=true;if(gain<1e-4)k=it}else l*=6}
      if(!ok)break}return{p,c,r}};
  const C=[[0,0],[W,0],[W,H],[0,H]].map(([x,y])=>{const z=m[6]*x+m[7]*y+1;return[(m[0]*x+m[1]*y+m[2])/z,(m[3]*x+m[4]*y+m[5])/z]}),wid=(dist(C[0],C[1])+dist(C[3],C[2]))/2,f=diag*.75,D=f/wid,ox=(C[0][0]+C[1][0]+C[2][0]+C[3][0])/4,oy=(C[0][1]+C[1][1]+C[2][1]+C[3][1])/4;
  const base=[0,0,Math.atan2(C[1][1]-C[0][1],C[1][0]-C[0][0]),(ox-cx)/f*D,(oy-cy)/f*D,Math.log(D),0,0,0,0,asp0,0],pose=[0,1,2,3,4,5,10,11],all=[0,1,2,3,4,5,6,7,8,9,10,11];
  let flat=null;for(const[a,b]of[[.3,.3],[-.3,.3],[.3,-.3],[-.3,-.3]]){const q=base.slice();q[0]=a;q[1]=b;const s=solve(q,pose,12);if(!flat||s.c<flat.c)flat=s}
  let best=flat;const T=[];for(let k=0;k<4;k++)for(const z of[.25,-.25]){const q=flat.p.slice();q[6]=k*Math.PI/4;q[7]=z;T.push(solve(q,all,6))}
  T.sort((a,b)=>a.c-b.c);for(const t of T.slice(0,3)){const s=solve(t.p,all,30);if(s.c<best.c)best=s}
  const err=Math.sqrt(cost(best.r.slice(0,pts.length))/pts.length);return{map:shape(best.p),err,p:best.p,flat:Math.sqrt(cost(flat.r.slice(0,pts.length))/pts.length)}}

function warp(src,quad,clean){
  const sw=src.width,sh=src.height,S=src.getContext('2d').getImageData(0,0,sw,sh).data;let q=quad.map(p=>[p[0]*sw,p[1]*sh]),rim=null,E=null,fit3=null;
  let[W,H]=outSize(q),m=homography(W,H,q);
  if(clean){E=curves(S,sw,sh,q,W,H);
    if(!E.every(Boolean)){const t=tidy(S,sw,sh,q);if(convex(t.map(p=>[p[0]/sw,p[1]/sh]))){q=t;[W,H]=outSize(q);m=homography(W,H,q);E=curves(S,sw,sh,q,W,H)}} // 못 읽은 변이 있으면 배경부터 잘라 내고 다시 읽는다
    if(!E.some(Boolean))E=null}
  const pt=(X,Y)=>{const z=m[6]*X+m[7]*Y+1;return[(m[0]*X+m[1]*Y+m[2])/z,(m[3]*X+m[4]*Y+m[5])/z]};
  let map=pt;const inset=Math.min(W,H)*.0022;
  if(E){const f=E.map(f=>f?u=>f(u)+inset:()=>0);
    // 기본: 네 곡선 사이를 고르게 채운다. 휜 정도가 반대쪽 변으로 갈수록 줄어든다
    map=(x,y)=>{const u=x/W,v=y/H;return pt(x+(1-u)*f[3](v)-u*f[1](v),y+(1-v)*f[0](u)-v*f[2](u))};
    // 네 변을 모두 읽었고 눈에 띄게 휘었으면 3D 모양으로 편다
    // 한 변이 나머지와 어긋나면(다른 종이의 끝 등) 그 변을 빼고 다시 맞춘다. 세 변만 있어도 모양을 구할 수 있다
    const good=E.filter(Boolean).length;if(good>2){fit3=curl(E,W,H,m,sw,sh);
      if(good===4&&fit3.err>.3){let b=null,k=-1;for(let e=0;e<4;e++){const z=curl(E.map((f,i)=>i===e?null:f),W,H,m,sw,sh);if(!b||z.err<b.err){b=z;k=e}}if(b.err<fit3.err*.35){fit3=b;E[k]=null}}
      if(fit3.err<.3&&fit3.flat>.32&&fit3.err<fit3.flat*.4){const a=inset/W,b=inset/H,g=fit3.map;map=(x,y)=>g(a+x/W*(1-2*a),b+y/H*(1-2*b));fit3.on=true}}}
  // 촘촘한 격자에서만 위치를 계산하고 그 사이는 이어서 채운다
  const out=mk(W,H),g=out.getContext('2d'),im=g.createImageData(W,H),D=im.data,step=16,gx=Math.ceil(W/step)+1,gy=Math.ceil(H/step)+1,P=new Float32Array(gx*gy*2);
  for(let y=0;y<gy;y++)for(let x=0;x<gx;x++){const p=map(x*step,y*step);P[(y*gx+x)*2]=p[0]-.5;P[(y*gx+x)*2+1]=p[1]-.5}
  for(let y=0,o=0;y<H;y++){const v=(y+.5)/step,j0=v|0,b=v-j0;for(let x=0;x<W;x++,o+=4){const u=(x+.5)/step,i0=u|0,a=u-i0,k=(j0*gx+i0)*2,l=k+gx*2;
    const X=(P[k]*(1-a)+P[k+2]*a)*(1-b)+(P[l]*(1-a)+P[l+2]*a)*b,Y=(P[k+1]*(1-a)+P[k+3]*a)*(1-b)+(P[l+1]*(1-a)+P[l+3]*a)*b;
    const fx=Math.min(sw-1.001,Math.max(0,X)),fy=Math.min(sh-1.001,Math.max(0,Y)),ix=fx|0,iy=fy|0,s=fx-ix,t=fy-iy,i=(iy*sw+ix)*4,j=i+sw*4;
    for(let c=0;c<3;c++)D[o+c]=(S[i+c]*(1-s)+S[i+4+c]*s)*(1-t)+(S[j+c]*(1-s)+S[j+4+c]*s)*t;D[o+3]=255}}
  // 편 다음에도 배경이 조금 남은 곳만 메운다
  if(clean)rim=rims(S,sw,sh,q,W,H,map);
  g.putImageData(im,0,0);return{c:out,rim,map,E,fit3}}

/* ---- 그림자 제거: 글자를 지운 "빈 종이의 밝기"를 추정해 나눈다 ---- */
function enhance(c,mode){
  if(mode==='raw')return;
  const W=c.width,H=c.height,g=c.getContext('2d'),im=g.getImageData(0,0,W,H),D=im.data,B=Math.max(2,Math.round(Math.max(W,H)/480)),w=Math.ceil(W/B),h=Math.ceil(H/B),n=w*h;
  // 1) 칸마다 평균 색 (잡음 제거)
  let P=[0,1,2].map(()=>new Float32Array(n));
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){let r=0,q=0,b=0,k=0;for(let j=y*B;j<Math.min(H,y*B+B);j++)for(let i=x*B;i<Math.min(W,x*B+B);i++){const o=(j*W+i)*4;r+=D[o];q+=D[o+1];b+=D[o+2];k++}const p=y*w+x;P[0][p]=r/k;P[1][p]=q/k;P[2][p]=b/k}
  // 가로, 세로로 나눠 계산하는 최대/최소/평균 필터
  const line=(a,r,f)=>{for(const[L,M,s,t]of[[w,h,1,w],[h,w,w,1]]){const o=new Float32Array(n);for(let m=0;m<M;m++)for(let i=0;i<L;i++){let v=a[m*t+i*s];if(f===2){let S=0,k=0;for(let j=Math.max(0,i-r);j<=Math.min(L-1,i+r);j++){S+=a[m*t+j*s];k++}v=S/k}else for(let j=Math.max(0,i-r);j<=Math.min(L-1,i+r);j++){const z=a[m*t+j*s];if(f?z<v:z>v)v=z}o[m*t+i*s]=v}a=o}return a};
  // 2) 닫기 연산(최대 -> 최소): 가는 글자와 선은 사라지고 그림자 경계는 제자리에 남는다
  const R=4;P=P.map(a=>line(line(line(a,1,2),R,0),R,1));
  // 3) 종이 색을 정하고, 종이가 아닌 곳(색 띠, 사진, 검은 면)은 주변 종이 밝기로 메운다
  const lum=new Float32Array(n);for(let i=0;i<n;i++)lum[i]=.3*P[0][i]+.59*P[1][i]+.11*P[2][i];
  const at=(a,f)=>Float32Array.from(a).sort()[Math.floor((a.length-1)*f)],top=at(lum,.95),cut=at(lum,.6),rg=[],bg=[];
  for(let i=0;i<n;i++)if(lum[i]>=cut){rg.push(Math.log((P[0][i]+4)/(P[1][i]+4)));bg.push(Math.log((P[2][i]+4)/(P[1][i]+4)))}
  const mr=at(rg,.5),mb=at(bg,.5);let ok=new Float32Array(n),cnt=0;
  for(let i=0;i<n;i++){const a=Math.log((P[0][i]+4)/(P[1][i]+4))-mr,b=Math.log((P[2][i]+4)/(P[1][i]+4))-mb;ok[i]=lum[i]>top*.16&&Math.abs(a)<.13&&b>-.17&&b<.24?1:0}
  ok=line(ok,2,1);for(let i=0;i<n;i++)cnt+=ok[i];
  if(cnt<n*.08)ok.fill(1); // 종이로 볼 만한 곳이 거의 없으면(색지, 사진) 밝기만 고르게 한다
  // 해상도를 절반씩 줄여 가며 빈 곳을 채운다
  const fill=(a,m,w,h)=>{if(w<2&&h<2)return a;const W2=Math.ceil(w/2),H2=Math.ceil(h/2),b=new Float32Array(W2*H2),k=new Float32Array(W2*H2);let hole=false;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=y*w+x,q=(y>>1)*W2+(x>>1);b[q]+=a[p]*m[p];k[q]+=m[p];if(m[p]<1)hole=true}
    if(!hole)return a;for(let i=0;i<b.length;i++)if(k[i]){b[i]/=k[i];k[i]=1}
    const u=fill(b,k,W2,H2),o=new Float32Array(a);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=y*w+x;if(m[p])continue;const fx=Math.min(W2-1,Math.max(0,x/2-.25)),fy=Math.min(H2-1,Math.max(0,y/2-.25)),i=fx|0,j=fy|0,s=fx-i,t=fy-j,i2=Math.min(W2-1,i+1),j2=Math.min(H2-1,j+1);
      o[p]=(u[j*W2+i]*(1-s)+u[j*W2+i2]*s)*(1-t)+(u[j2*W2+i]*(1-s)+u[j2*W2+i2]*s)*t}return o};
  P=P.map(a=>line(fill(a,ok,w,h),1,2));
  // 4) 나누고, 종이에 가까운 밝기는 흰색으로
  const lut=(lo,hi,e)=>{const t=new Uint8ClampedArray(1025);for(let i=0;i<1025;i++){const v=Math.min(1,Math.max(0,(i/800-lo)/(hi-lo)));t[i]=255*Math.pow(v,e)}return t},paper=mode==='bw'?lut(.3,.86,1.35):lut(.12,.9,1.35),pic=lut(.03,.97,1),n3=[0,0,0];
  for(let y=0,o=0;y<H;y++){const fy=Math.min(h-1,Math.max(0,(y+.5)/B-.5)),j=fy|0,t=fy-j,j2=Math.min(h-1,j+1);
    for(let x=0;x<W;x++,o+=4){const fx=Math.min(w-1,Math.max(0,(x+.5)/B-.5)),i=fx|0,s=fx-i,i2=Math.min(w-1,i+1),a=(1-s)*(1-t),b=s*(1-t),e=(1-s)*t,f=s*t,p=j*w,q=j2*w,T=mode==='bw'||ok[(y/B|0)*w+(x/B|0)]?paper:pic; // 사진과 색 띠는 원래 색에 가깝게

      for(let k=0;k<3;k++){const z=P[k];n3[k]=Math.min(1024,D[o+k]*800/Math.max(6,z[p+i]*a+z[p+i2]*b+z[q+i]*e+z[q+i2]*f))}
      if(mode==='bw')D[o]=D[o+1]=D[o+2]=T[(.3*n3[0]+.59*n3[1]+.11*n3[2])|0];
      else{D[o]=T[n3[0]|0];D[o+1]=T[n3[1]|0];D[o+2]=T[n3[2]|0]}}}
  g.putImageData(im,0,0)}

function turn(c,r){if(!r)return c;const o=r%2?mk(c.height,c.width):mk(c.width,c.height),g=o.getContext('2d');g.translate(o.width/2,o.height/2);g.rotate(r*Math.PI/2);g.drawImage(c,-c.width/2,-c.height/2);free(c);return o}
async function render(src,p){let{c,rim}=warp(src,p.quad,p.mode!=='raw');enhance(c,p.mode);if(rim)whiten(c,rim);c=turn(c,p.rot);const blob=await jpg(c,.85),r={blob,w:c.width,h:c.height,url:URL.createObjectURL(blob)};free(c);if(p.url)URL.revokeObjectURL(p.url);Object.assign(p,r)}
/* ---- 작업 중인 스캔을 이 기기에 보관 ---- */
const db=new Promise((ok,no)=>{const q=indexedDB.open('scanner',1);q.onupgradeneeded=()=>q.result.createObjectStore('s');q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});db.catch(()=>{});
// 사파리는 저장소에서 꺼낸 Blob의 원본 파일을 덮어쓰기 때 지워 버린다. 그래서 바이트로 저장하고, 꺼낼 때 메모리로 복사한다
// 저장 형식: 'd'+문서id = {id,name,time,ids,thumb[,gone]}, 'p'+쪽id = 쪽 하나, 'cur' = 열어 둔 문서 id
let ready=false,saving=Promise.resolve(),failed=false,doc=null,docs=[];const saved=new Map(); // saved: 쪽 id -> 이미 저장한 결과
const wait=q=>new Promise((ok,no)=>{q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});
const jpeg=b=>new Blob([b],{type:'image/jpeg'});
async function os(){return(await db).transaction('s').objectStore('s')}
async function change(fn){const t=(await db).transaction('s','readwrite');fn(t.objectStore('s'));await new Promise((ok,no)=>{t.oncomplete=ok;t.onabort=t.onerror=()=>no(t.error||Error('abort'))})}
const queue=fn=>saving=saving.then(fn).catch(e=>{console.warn(e);failed=true;say('이 기기에 저장하지 못했습니다. 저장 공간을 확인하고, 중요한 문서는 PDF로 저장해 두세요.')});
function newName(){const n=new Date(),d='스캔 '+[n.getFullYear(),n.getMonth()+1,n.getDate()].map(x=>String(x).padStart(2,'0')).join('-');let k=1,t=d;while(docs.some(x=>x.name===t))t=`${d} (${++k})`;return t}
async function thumbOf(b){const c=await load(b),s=Math.min(1,260/Math.max(c.width,c.height)),t=mk(c.width*s,c.height*s),g=t.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(c,0,0,t.width,t.height);const v=await(await jpg(t,.8)).arrayBuffer();free(c);free(t);return v}
function shelve(d,on){const i=docs.findIndex(x=>x.id===d.id);if(i>=0){URL.revokeObjectURL(docs[i].url);docs.splice(i,1)}
  if(on)docs.push({id:d.id,name:d.name,time:d.time,ids:d.ids,url:URL.createObjectURL(jpeg(d.thumb))});docs.sort((a,b)=>b.time-a.time);shelf()}
function store(){if(!ready)return;
  if(!doc){if(!pages.length)return;doc={id:++uid,name:newName(),ids:[]};$('name').value=doc.name;try{navigator.storage?.persist?.().catch(()=>{})}catch{}}
  const d=doc,now=pages.slice();queue(async()=>{const put=[],ids=now.map(p=>p.id),name=d.name;
    for(const p of now)if(saved.get(p.id)!==p.blob){const{url,blob,photo,...rest}=p;put.push([p.id,blob,{...rest,blob:await blob.arrayBuffer(),photo:await photo.arrayBuffer()}])}
    if(!put.length&&d.kept===name&&ids.join()===d.ids.join()){failed=false;return}
    const gone=d.ids.filter(k=>!ids.includes(k)),face=now[0]?.blob;if(face&&d.face!==face){d.thumb=await thumbOf(face);d.face=face}
    const time=Date.now();
    await change(o=>{for(const[id,,v]of put)o.put(v,'p'+id);for(const k of gone)o.delete('p'+k);
      if(ids.length){o.put({id:d.id,name,time,ids,thumb:d.thumb},'d'+d.id);if(doc===d)o.put(d.id,'cur')}else{o.delete('d'+d.id);o.delete('cur')}
      o.delete('ids');o.delete('pages')});
    for(const[id,b]of put)saved.set(id,b);for(const k of gone)saved.delete(k);Object.assign(d,{ids,time,kept:name});failed=false;shelve(d,ids.length)})}
// 열어 둔 문서를 저장하고 덮는다. 저장에 실패했으면 잃지 않도록 덮지 않는다
async function shutDoc(){if(!doc)return true;store();await saving;if(failed)return false;
  try{await change(o=>o.delete('cur'))}catch(e){console.warn(e)}
  for(const p of pages){URL.revokeObjectURL(p.url);saved.delete(p.id)}pages=[];doc=null;return true}
async function openDoc(id){if(busy||wip())return;busy=true;say('');let lost=0;
  try{if(!await shutDoc())return;const o=await os(),v=await wait(o.get('d'+id));if(!v){docs=docs.filter(d=>d.id!==id);say('이 문서를 찾지 못했습니다.');return}
    lost=await fill(v);await change(o=>o.put(id,'cur'));scrollTo(0,0)}
  catch(e){console.error(e);say('이 문서를 열지 못했습니다. 다시 눌러 보세요.')}finally{busy=false;draw()}
  if(lost)say(`${lost}쪽을 불러오지 못했습니다.`)}
async function fill(v){const o=await os(),L=[];for(const p of await Promise.all(v.ids.map(k=>wait(o.get('p'+k)))))if(p)L.push({...p,blob:jpeg(p.blob),photo:jpeg(p.photo)});
  for(const p of L){p.url=URL.createObjectURL(p.blob);saved.set(p.id,p.blob)}
  doc={id:v.id,name:v.name,time:v.time,ids:v.ids,thumb:v.thumb,face:L[0]?.id===v.ids[0]?L[0]?.blob:null,kept:v.name};$('name').value=v.name;pages=L;return v.ids.length-L.length}
const purge=id=>queue(async()=>{const v=await wait((await os()).get('d'+id));if(v?.gone)await change(o=>{for(const k of v.ids)o.delete('p'+k);o.delete('d'+id)})});
const mark=(id,on)=>queue(async()=>{const v=await wait((await os()).get('d'+id));if(!v)return;if(on)v.gone=Date.now();else delete v.gone;await change(o=>o.put(v,'d'+id));shelve(v,!on)});
function trash(id){if(busy)return;const d=docs.find(d=>d.id===id);if(!d)return;mark(id,true);const t=setTimeout(()=>purge(id),12000);say(`‘${d.name}’ 문서를 삭제했습니다.`,'되돌리기',()=>{clearTimeout(t);mark(id,false)})}
async function restore(){let lost=0,old=[];
  try{const o=await os(),[ids,v1,cur,all]=await Promise.all([wait(o.get('ids')),wait(o.get('pages')),wait(o.get('cur')),wait(o.getAll(IDBKeyRange.bound('d','e',false,true)))]);
    for(const v of all)if(!v.gone)shelve(v,true);else if(Date.now()-v.gone>15000)purge(v.id);
    if(ids?.length){const o=await os();for(const v of await Promise.all(ids.map(id=>wait(o.get('p'+id)))))if(v){const p={...v,blob:jpeg(v.blob),photo:jpeg(v.photo)};saved.set(p.id,p.blob);old.push(p)}else lost++}
    else if(v1)for(const v of v1){ // 예전 방식으로 저장된 쪽
      let blob,photo;try{blob=jpeg(await v.blob.arrayBuffer())}catch{}try{photo=jpeg(await v.photo.arrayBuffer())}catch{}
      if(photo&&!blob){const p={...v,photo};try{const c=await load(photo);await render(c,p);free(c);old.push(p)}catch{lost++}}
      else if(blob)old.push(photo?{...v,blob,photo}:{...v,blob,photo:blob,quad:FULL(),rot:0,mode:'raw'}); // 원본을 잃었으면 보정된 그림을 원본으로 쓴다
      else lost++}
    else{const v=all.find(v=>v.id===cur&&!v.gone);if(v&&!pages.length){const mine=await fill(v);lost+=mine}}
    if(old.length){for(const p of old)p.url=URL.createObjectURL(p.blob);pages=old.concat(pages)}}catch(e){console.warn(e)}
  ready=true;draw();if(lost)say(`예전에 찍은 ${lost}장은 원본이 지워져 불러오지 못했습니다. 다시 찍어 주세요.`)}
const FULL=()=>[[0,0],[1,0],[1,1],[0,1]], INSET=()=>[[.06,.06],[.94,.06],[.94,.94],[.06,.94]];

/* ---- 사진 받기 ---- */
async function take(files,old){
  files=[...files];if(!files.length||busy)return;busy=true;let bad=0,miss=0;
  try{for(let i=0;i<files.length;i++){
    say(files.length>1?`${files.length}장 중 ${i+1}번째 처리 중…`:'문서 모서리를 찾는 중…');await tick();
    try{const src=await load(files[i]),q=await detect(src),p={id:++uid,photo:await jpg(src,.92),quad:q||INSET(),found:!!q,mode:prefer,rot:0};
      if(files.length===1&&!q&&!old){say('');open(p,src,true)}
      else{if(!q){p.quad=FULL();miss++}await render(src,p);free(src);if(old)swap(old,p);else{pages.push(p);draw();if(files.length===1){say('');view(pages.length-1)}}}
    }catch(e){console.error(e);bad++}}
  }finally{busy=false}
  if(bad)say(`사진 ${bad}장을 열지 못했습니다. JPG나 PNG 사진으로 다시 시도하세요.`);
  else if(miss)say(`${miss}장은 모서리를 찾지 못해 사진 전체를 넣었습니다. 눌러서 직접 맞추세요.`);
  else if(files.length>1)say('')}
for(const i of['cam','pick'])$(i).onchange=e=>{const f=[...e.target.files];e.target.value='';const old=i==='cam'?cam?.redo:null;if(!f.length)return;closeCam();take(f,old)};

/* ---- 카메라: 비추는 동안 문서 테두리를 따라가며 보여 준다 ---- */
let cam=null; // {stream, goal: 찾은 위치, view: 화면에 그린 위치, seen: 마지막으로 찾은 시각}
const vid=$('vid'),calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
const gap=(a,b)=>Math.max(...a.map((p,i)=>dist(p,b[i])));
const align=(q,ref)=>[0,1,2,3].map(k=>q.slice(k).concat(q.slice(0,k))).sort((a,b)=>gap(a,ref)-gap(b,ref))[0]; // 꼭짓점 순서가 바뀌어 테두리가 빙글 도는 것을 막는다
const order=q=>{let k=0;q.forEach((p,i)=>{if(p[0]+p[1]<q[k][0]+q[k][1])k=i});return q.slice(k).concat(q.slice(0,k))};
const canShoot=typeof ImageCapture==='function'&&'takePhoto'in ImageCapture.prototype; // 있으면 고화질 사진을 따로 찍는다
// 카메라를 새로 켤 때마다 허용 창이 뜰 수 있어, 닫은 뒤에도 10분 동안 영상만 끈 채 연결을 남겨 둔다
let spare=null,spareT;
function drop(){clearTimeout(spareT);spare?.getTracks().forEach(t=>t.stop());spare=null}
function park(st){drop();if(!st||st.getVideoTracks()[0]?.readyState!=='live')return;st.getVideoTracks()[0].enabled=false;spare=st;spareT=setTimeout(drop,600000)}
function reuse(){const st=spare,t=st?.getVideoTracks()[0];clearTimeout(spareT);spare=null;if(t?.readyState!=='live')return null;t.enabled=true;return st}
async function openCam(redo=null,past=null){
  if(busy||cam)return;const me=cam={redo,shots:0,goal:null,view:null,seen:0,cost:0,n:0,past:[],ring:[],lag:50,shown:null,...past};$('camera').hidden=false;camUI(me);$('trace').style.opacity=0;$('snap').disabled=true;$('camhint').textContent='카메라를 켜는 중…';$('snap').focus({preventScroll:true});wake();
  try{
    if(!navigator.mediaDevices?.getUserMedia)throw Error('no camera api');
    const kept=reuse(),st=kept||await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:canShoot?1920:3840},height:{ideal:canShoot?1440:2160},frameRate:{ideal:30}}});
    if(cam!==me){st.getTracks().forEach(t=>t.stop());return}
    me.stream=st;vid.srcObject=st;if(kept)setTimeout(()=>{if(cam!==me||busy||me.alive&&!st.getVideoTracks()[0].muted)return;closeCam();openCam(me.redo,{shots:me.shots,last:me.last,done:me.done})},2500); // 남겨 둔 연결이 멈췄으면 새로 켠다
    await vid.play();if(cam!==me)return;
    $('snap').disabled=false;next(me);frame(me);
  }catch(e){if(cam!==me)return;console.warn(e);stop(me);$('camhint').textContent=e.name==='NotAllowedError'?'카메라 사용이 허용되지 않았습니다. 브라우저 설정에서 허용하거나 아래 기본 카메라를 쓰세요.':'이 화면에서는 카메라를 켤 수 없습니다. 아래 기본 카메라를 쓰세요.'}}
function stop(me){clearTimeout(me.timer);cancelAnimationFrame(me.raf);me.stream?.getTracks().forEach(t=>t.stop());vid.srcObject=null;me.ring.forEach(f=>free(f.c));me.ring=[];$('live').style.visibility='hidden'}
function closeCam(keep){if(!cam)return;if(keep===true){park(cam.stream);cam.stream=null}stop(cam);cam=null;$('camera').hidden=true}
// 새 화면이 들어올 때마다 잠깐 보관하고, 앞의 분석이 끝났으면 그 화면을 분석한다
function next(me){if(cam!==me)return;if(vid.requestVideoFrameCallback)vid.requestVideoFrameCallback(()=>grab(me));else me.timer=setTimeout(grab,33,me)}
function grab(me){if(cam!==me)return;next(me);if(!vid.videoWidth||vid.readyState<2||vid.paused||document.hidden)return;me.alive=true;
  const W=vid.videoWidth,H=vid.videoHeight,s=Math.min(1,1280/Math.max(W,H)),w=Math.round(W*s),h=Math.round(H*s),now=performance.now();
  if(me.ring[0]&&me.ring[0].c.width!==w){me.ring.forEach(f=>free(f.c));me.ring=[];me.shown=null} // 휴대폰을 돌렸을 때
  let f;if(me.ring.length>8){f=me.ring.reduce((a,b)=>b!==me.shown&&(a===me.shown||b.t<a.t)?b:a)}else{f={c:mk(w,h)};me.ring.push(f)}
  f.c.getContext('2d').drawImage(vid,0,0,w,h);f.t=now;if(!me.busy)look(me,f)}
const mid=mk(1,1),small=mk(1,1),mg=mid.getContext('2d'),sg=small.getContext('2d',{willReadFrequently:true});
function sample(c){ // 캔버스를 재사용해 매 프레임 부담을 줄인다
  const s=384/Math.max(c.width,c.height),w=Math.round(c.width*s),h=Math.round(c.height*s);
  if(small.width!==w||small.height!==h){small.width=w;small.height=h;mid.width=w*2;mid.height=h*2}
  mg.drawImage(c,0,0,w*2,h*2);sg.drawImage(mid,0,0,w,h);return{data:sg.getImageData(0,0,w,h).data,w,h}}
async function look(me,f){me.busy=true;const shot=f.t;try{
  const t=performance.now(),img=sample(f.c);me.cost+=performance.now()-t;
  // 화면을 읽는 데만 오래 걸리는 기기에서는 영상 해상도를 낮춘다
  if(++me.n===40&&me.cost/40>18)me.stream.getVideoTracks()[0].applyConstraints({width:{ideal:1920},height:{ideal:1080}}).catch(()=>{});
  const r=await locate(img,me.track);if(cam!==me)return;
  if(r.err==='worker'&&(me.fail=(me.fail||0)+1)>3){me.off=true;me.goal=me.view=null;$('trace').style.opacity=0;$('camhint').textContent='자동 인식을 불러오지 못했습니다. 찍은 뒤 모서리를 직접 맞춰 주세요.';return}
  show(me,r.q,shot);me.busy=false}catch(e){console.error(e);me.busy=false}}
/* 추적 */
// 네 점이 함께 움직이면 손떨림이나 이동이니 바로 따라가고, 점마다 따로 떨리면 측정 오차이니 눌러 준다
function found(me,q,now,shot=now){
  if(q){const old=me.track;if(old)q=align(q,old);const far=old?gap(q,old):0;
    if(!old||far<.15||(me.maybe&&gap(align(q,me.maybe),me.maybe)<.06)){
      me.maybe=null;me.seen=now;me.track=q;
      const dt=me.goal?(shot-me.at)/1000:0;
      if(!me.goal||far>=.15||dt>.3){me.goal=q.map(p=>p.slice());me.vel=[0,0];me.lean=q.map(()=>[0,0]);if(!me.view||far>=.15)me.view=q.map(p=>p.slice())}
      else if(dt>0){const D=q.map((p,i)=>[p[0]-me.goal[i][0]-me.vel[0]*dt,p[1]-me.goal[i][1]-me.vel[1]*dt]),mean=[0,1].map(a=>D.reduce((s,p)=>s+p[a],0)/4),m=Math.hypot(...mean);
        const a=Math.min(.95,.7+m*200),b=.5*a*a/(2-a)/dt;
        me.goal.forEach((p,i)=>{const e=[D[i][0]-mean[0],D[i][1]-mean[1]],l=me.lean[i];l[0]+=(e[0]-l[0])*.35;l[1]+=(e[1]-l[1])*.35; // 한쪽으로 계속 치우칠 때만 모양을 바꾼다
          const c=Math.min(.8,.1+Math.hypot(...l)*110);for(const k of[0,1])p[k]+=me.vel[k]*dt+a*mean[k]+c*e[k]});
        for(const k of[0,1])me.vel[k]=(me.vel[k]+b*mean[k])*.96}
      me.at=shot}else me.maybe=q}
  if(now-me.seen>=450)me.goal=me.view=me.track=null;
  me.past.push({t:shot,q:me.goal&&me.goal.map(p=>p.slice())});if(me.past.length>8)me.past.shift();
  const z=me.past.at(-2),L=Math.min(200,now-shot+Math.max(0,z?shot-z.t-34:0));me.lag+=(L-me.lag)*(L>me.lag?.3:.03)}
// 분석이 끝난 화면을 그 화면의 테두리와 짝지어 보여 준다. 지금 보여 줄 화면을 고르고, 그 시각의 테두리를 돌려준다
function pick(me,now){const end=me.past.at(-1)?.t??-1,T=Math.min(end,now-me.lag-8);let f=null;for(const r of me.ring)if(r.t<=T&&(!f||r.t>f.t))f=r;if(f&&(!me.shown||f.t>me.shown.t))me.shown=f;return me.shown}
function quadAt(me,t){let a=null,b=null;for(const p of me.past){if(p.t<=t)a=p;else if(!b)b=p}a=a||b;if(!a?.q)return null;if(!b?.q||b===a||gap(a.q,b.q)>.15)return a.q;const u=(t-a.t)/(b.t-a.t);return a.q.map((p,i)=>[p[0]+(b.q[i][0]-p[0])*u,p[1]+(b.q[i][1]-p[1])*u])}
function step(me,now,dt){if(!me.goal)return;
  const v=Math.hypot(...me.vel),lead=Math.min(90,now-me.at)/1000*Math.max(0,Math.min(1,(v-.01)/.03)),T=me.goal.map(p=>[p[0]+me.vel[0]*lead,p[1]+me.vel[1]*lead]); // 분석하는 동안 움직였을 만큼 앞서 그린다
  const k=calm?1:1-Math.exp(-dt/(gap(me.view,T)>.03?22:30));me.view.forEach((p,i)=>{p[0]+=(T[i][0]-p[0])*k;p[1]+=(T[i][1]-p[1])*k})}
/* 추적 끝 */
function show(me,q,shot){found(me,q,performance.now(),shot);const on=!!me.goal;$('trace').style.opacity=on?1:0;
  const t=performance.now()<me.until?me.note:on?'문서를 찾았습니다. 버튼을 눌러 찍으세요.':'문서 전체가 보이게 비춰 주세요.';if($('camhint').textContent!==t)$('camhint').textContent=t}
const live=$('live'),lg=live.getContext('2d',{alpha:false});
function frame(me,last=performance.now()){if(cam!==me)return;const now=performance.now();me.raf=requestAnimationFrame(()=>frame(me,now));
  // 분석이 너무 느린 기기에서는 화면이 늦어지지 않게 카메라 영상을 그대로 보여 준다
  if(me.lag>190)me.direct=true;const paired=!me.off&&!me.direct,f=paired?pick(me,now):null;
  if(f&&f.t!==me.drawn){me.drawn=f.t;if(live.width!==f.c.width||live.height!==f.c.height){live.width=f.c.width;live.height=f.c.height}lg.drawImage(f.c,0,0)}
  live.style.visibility=f?'visible':'hidden';
  let v=null;if(f)v=quadAt(me,f.t);else if(!paired&&me.goal){step(me,now,now-last);v=me.view}
  if(!v)return;const w=vid.videoWidth,h=vid.videoHeight;if(me.w!==w||me.h!==h){me.w=w;me.h=h;$('trace').setAttribute('viewBox',`0 0 ${w} ${h}`)}
  $('line').setAttribute('d','M'+v.map(p=>(p[0]*w).toFixed(1)+' '+(p[1]*h).toFixed(1)).join('L')+'Z')}
// 고화질 사진을 지원하는 기기는 사진으로, 아니면 영상의 현재 화면으로 찍는다
async function still(me){if(!canShoot||me.plain)return null;try{const b=await Promise.race([new ImageCapture(me.stream.getVideoTracks()[0]).takePhoto(),new Promise((_,no)=>setTimeout(no,3500,Error('timeout')))]);return await load(b)}catch(e){console.warn(e);me.plain=true;return null}}
function camUI(me){const n=me.shots;$('camclose').textContent=n?`완료 ${n}장`:me.redo?'취소':'닫기';$('camclose').classList.toggle('go',!!n);if(me.last)$('last').firstChild.src=me.last.url;$('camfile').hidden=!!n;$('last').hidden=!me.last;$('snap').disabled=busy||!me.stream||pending>1}
function note(me,t){me.note=t;me.until=performance.now()+2200;$('camhint').textContent=t}
$('shoot').onclick=()=>openCam();
$('camclose').onclick=()=>{const me=cam;if(!me)return;if(busy){me.closing=true;return} // 찍는 중이면 그 장까지 받고 닫는다
  closeCam(true);if(me.redo&&!me.done)view(pages.indexOf(me.redo));if(pending)say('마지막 장을 처리하는 중…')};
$('last').onclick=()=>{const p=cam?.last;if(!p||busy)return;closeCam(true);view(pages.indexOf(p))};
// 찍은 사진은 뒤에서 차례로 처리하고, 카메라는 켜 둔 채 바로 다음 장을 찍게 한다
let pending=0,work=Promise.resolve();
$('snap').onclick=async()=>{const me=cam;if(busy||!me||!vid.videoWidth||pending>1)return;busy=true;$('snap').disabled=true;let src;
  try{const seen=me.goal&&order(me.goal),shot=await still(me);src=shot;
    if(!src){if(cam!==me)return;const s=Math.min(1,3400/Math.max(vid.videoWidth,vid.videoHeight));src=mk(vid.videoWidth*s,vid.videoHeight*s);src.getContext('2d').drawImage(vid,0,0,src.width,src.height)}
    const same=Math.abs(src.width/src.height/(vid.videoWidth/vid.videoHeight)-1)<.02;
    if(!calm)$('view').animate([{opacity:.15},{opacity:1}],{duration:260});
    me.shots++;pending++;if(me.redo){me.done=true;closeCam(true);say('처리 중…')}else{camUI(me);note(me,`${me.shots}장 찍었습니다. 다음 장을 비추세요.`)}
    work=work.then(()=>develop(src,seen,same,!!shot,me))}
  catch(e){console.error(e);if(src)free(src);closeCam();say('찍지 못했습니다. 다시 시도해 주세요.')}finally{busy=false;if(cam===me){camUI(me);if(me.closing)$('camclose').click()}}};
async function develop(src,seen,same,shot,me){
  try{await tick();let q=await detect(src,same?seen:null);if(!shot&&seen&&(!q||gap(align(q,seen),seen)>.08))q=seen; // 화면에 보이던 테두리를 우선한다
    const p={id:++uid,photo:await jpg(src,.92),quad:q||FULL(),found:!!q,mode:prefer,rot:0};await tick();await render(src,p);
    me.last=p;pending--;if(me.redo)swap(me.redo,p);else{pages.push(p);draw();if(cam===me){$('last').firstChild.src=p.url;if(!q)note(me,'모서리를 못 찾아 사진 전체를 넣었습니다.')}else if(!cam&&!pending)say('')}}
  catch(e){console.error(e);pending--;me.shots=Math.max(0,me.shots-1);draw();say('한 장을 처리하지 못했습니다. 그 장만 다시 찍어 주세요.')}
  finally{free(src);if(cam===me)camUI(me)}}
function swap(old,p){const at=pages.indexOf(old);if(at>=0)pages[at]=p;else pages.push(p);draw();view(pages.indexOf(p));
  say('새로 찍은 것으로 바꿨습니다.','되돌리기',()=>{const k=pages.indexOf(p);if(k<0)return;pages[k]=old;draw();if(seenAt>=0)view(k)})}
const wip=()=>pending>0&&(say('아직 처리 중입니다. 잠시 뒤에 눌러 주세요.'),true);
// 다른 앱으로 나가면 영상을 끄고, 돌아오면 이어서 쓴다. 아이폰은 나가 있는 동안 카메라를 알아서 멈추고, 다른 기기는 바로 끊는다
const apple=/iPhone|iPad/.test(navigator.userAgent)||/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1;
let resume=null;document.addEventListener('visibilitychange',()=>{if(document.hidden){if(cam&&!busy){resume={redo:cam.redo,shots:cam.shots,last:cam.last};closeCam(true)}if(!apple)drop()}else if(resume){const k=resume;resume=null;openCam(k.redo,k)}});

/* ---- 결과 보기 ---- */
let seenAt=-1;
function view(i){if(i<0||i>=pages.length)return shut();const p=pages[i];seenAt=i;$('sheet').classList.remove('zoom');$('pageimg').src=p.url;$('pageimg').alt=`${i+1}쪽 스캔 결과`;
  $('where').textContent=`${i+1} / ${pages.length}쪽`;$('prev').disabled=!i;$('next').disabled=i===pages.length-1;$('warn').hidden=p.found!==false;if($('viewer').hidden){$('viewer').hidden=false;$('shut').focus({preventScroll:true})}}
function shut(){seenAt=-1;$('viewer').hidden=true;$('pageimg').removeAttribute('src')}
$('shut').onclick=shut;$('prev').onclick=()=>view(seenAt-1);$('next').onclick=()=>view(seenAt+1);
// 눌러서 확대, 옆으로 밀어서 넘기기
$('pageimg').onclick=e=>{const s=$('sheet'),b=e.target.getBoundingClientRect(),x=(e.clientX-b.left)/b.width,y=(e.clientY-b.top)/b.height;if(s.classList.toggle('zoom')){const m=e.target;s.scrollLeft=x*m.offsetWidth-s.clientWidth/2;s.scrollTop=y*m.offsetHeight-s.clientHeight/2}};
let from=null;$('sheet').addEventListener('touchstart',e=>{from=e.touches.length===1&&!$('sheet').classList.contains('zoom')&&(visualViewport?.scale||1)<1.05?[e.touches[0].clientX,e.touches[0].clientY]:null},{passive:true});
$('sheet').addEventListener('touchend',e=>{if(!from)return;const t=e.changedTouches[0],x=t.clientX-from[0],y=t.clientY-from[1];from=null;if(Math.abs(x)<60||Math.abs(x)<Math.abs(y)*1.5)return;const k=seenAt+(x<0?1:-1);if(k>=0&&k<pages.length)view(k)},{passive:true});
$('fix').onclick=()=>edit(pages[seenAt]);
$('again').onclick=()=>{if(busy||wip())return;const p=pages[seenAt];say('');shut();openCam(p)};
$('drop').onclick=()=>{if(busy)return;const i=seenAt;remove(i);if(pages.length)view(Math.min(i,pages.length-1));else shut()};
function remove(i){const p=pages[i];pages.splice(i,1);draw();say(`${i+1}쪽을 삭제했습니다.`,'되돌리기',()=>{const k=Math.min(i,pages.length);pages.splice(k,0,p);draw();if(seenAt>=0)view(k)})}
async function edit(p){if(busy||!p)return;busy=true;try{open(p,await load(p.photo),false)}catch(e){console.error(e);say('이 쪽을 열지 못했습니다. 다시 눌러 보고, 계속 안 되면 다시 찍어 주세요.')}finally{busy=false}}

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
  try{const{p,src,isNew}=cur;Object.assign(p,{quad:cur.quad,rot:cur.rot,mode:$('mode').value,found:true});await render(src,p);if(isNew){pages.push(p);prefer=p.mode==='raw'?'color':p.mode}close();draw();view(pages.indexOf(p))}
  catch(e){console.error(e);say('처리하지 못했습니다. 다시 눌러 보세요.')}
  finally{busy=false;$('ok').disabled=false;$('ok').textContent='완료'}};
addEventListener('resize',layout);
addEventListener('keydown',e=>{if(busy)return;if(e.key==='Escape'){if(cam)$('camclose').click();else if(cur)close();else if(seenAt>=0)shut()}else if(seenAt>=0&&!cur&&!cam){const k=seenAt+({ArrowLeft:-1,ArrowRight:1}[e.key]||0);if(k!==seenAt&&k>=0&&k<pages.length)view(k)}});

/* ---- 보관함 ---- */
const BIN=$('drop').innerHTML; // 휴지통 그림
const when=t=>{const d=new Date(t),y=d.getFullYear();return(y===new Date().getFullYear()?'':y+'년 ')+`${d.getMonth()+1}월 ${d.getDate()}일`};
function shelf(){const in_=pages.length>0;$('doc').hidden=!in_;$('box').hidden=in_||!docs.length;$('hero').classList.toggle('mini',in_||docs.length>0);if(in_)return;
  $('boxcount').textContent=`보관함 ${docs.length}개`;$('docs').replaceChildren(...docs.map(d=>{const li=document.createElement('li'),b=document.createElement('button'),im=new Image(),t=document.createElement('span'),n=document.createElement('b'),m=document.createElement('small'),x=document.createElement('button');
    b.className='open';im.src=d.url;im.alt='';n.textContent=d.name.trim()||'이름 없음';m.textContent=`${d.ids.length}쪽 · ${when(d.time)}`;t.append(n,m);b.append(im,t);b.onclick=()=>openDoc(d.id);
    x.className='del';x.innerHTML=BIN;x.setAttribute('aria-label',n.textContent+' 삭제');x.onclick=()=>trash(d.id);li.append(b,x);return li}))}
async function leave(){if(busy||wip())return false;busy=true;say('');let ok=false;try{ok=await shutDoc()}finally{busy=false}if(ok){draw();scrollTo(0,0)}return ok}
$('home').onclick=leave;$('clear').onclick=async()=>{if(await leave())openCam()};
let typing;$('name').oninput=()=>{if(!doc)return;doc.name=$('name').value;clearTimeout(typing);typing=setTimeout(store,400)};$('name').onchange=()=>{clearTimeout(typing);store()};

/* ---- 끌어서 순서 바꾸기: 손가락은 꾹 눌러서, 마우스는 바로 끈다 ---- */
let drag=null,dropped=-1e9;{const L=$('list');
  const lift=()=>{const d=drag;if(!d||d.on||busy||pages.length<2||!d.li.isConnected){if(d&&!d.on)drag=null;return}d.on=true;const b=d.li.getBoundingClientRect();d.dx=d.x-b.left;d.dy=d.y-b.top;d.els=[...L.children];d.was=pages.slice();d.li.classList.add('lift');try{L.setPointerCapture(d.id)}catch{}navigator.vibrate?.(12);d.raf=requestAnimationFrame(slide);put()};
  // 화면 위아래 끝에 대고 있으면 목록을 굴린다
  const slide=()=>{const d=drag;if(!d?.on)return;const v=d.y<80?-9:d.y>innerHeight-80?9:0;if(v){scrollBy(0,v);put()}d.raf=requestAnimationFrame(slide)};
  const put=()=>{const d=drag,li=d.li;if(!li.isConnected)return done(false);const q=L.getBoundingClientRect(),X=d.x-q.left+L.offsetLeft,Y=d.y-q.top+L.offsetTop; // 움직이는 중인 모습이 아니라 놓일 자리로 판단한다
    const over=[...L.children].find(o=>o!==li&&X>o.offsetLeft&&X<o.offsetLeft+o.offsetWidth&&Y>o.offsetTop&&Y<o.offsetTop+o.offsetHeight);
    if(over){const all=[...L.children],old=new Map(all.map(o=>[o,o.getBoundingClientRect()]));if(all.indexOf(over)>all.indexOf(li))over.after(li);else over.before(li);all.forEach(o=>o.getAnimations().forEach(a=>a.cancel()));
      [...L.children].forEach((o,i)=>{o.querySelector('i').textContent=i+1;if(o===li||calm)return;const a=old.get(o),b=o.getBoundingClientRect();if(a.left!==b.left||a.top!==b.top)o.animate([{transform:`translate(${a.left-b.left}px,${a.top-b.top}px)`},{transform:'none'}],{duration:160,easing:'ease-out'})})}
    li.style.transform='none';const b=li.getBoundingClientRect();li.style.transform=`translate(${d.x-d.dx-b.left}px,${d.y-d.dy-b.top}px) scale(1.04)`};
  const done=ok=>{const d=drag;if(!d)return;drag=null;clearTimeout(d.wait);if(!d.on)return;cancelAnimationFrame(d.raf);d.li.classList.remove('lift');d.li.style.transform='';if(d.moved)dropped=performance.now();
    if(!d.li.isConnected)return;const now=[...L.children].map(o=>d.was[d.els.indexOf(o)]);if(ok&&pages.length===d.was.length&&pages.every((p,i)=>p===d.was[i]))pages=now;draw()};
  L.onpointerdown=e=>{const li=e.target.closest('.pic')?.parentNode;if(!li||!e.isPrimary||e.button){if(drag)done(false);return}done(false);drag={li,id:e.pointerId,x:e.clientX,y:e.clientY,x0:e.clientX,y0:e.clientY,mouse:e.pointerType==='mouse'};if(!drag.mouse)drag.wait=setTimeout(lift,320)};
  L.onpointermove=e=>{const d=drag;if(!d||e.pointerId!==d.id)return;d.x=e.clientX;d.y=e.clientY;const far=Math.hypot(d.x-d.x0,d.y-d.y0);if(d.on){if(far>6)d.moved=true;put()}else if(far>8){if(d.mouse){d.moved=true;lift()}else{clearTimeout(d.wait);drag=null}}};
  L.onpointerup=()=>done(true);L.onpointercancel=()=>done(false);L.oncontextmenu=e=>{if(e.target.closest('.pic'))e.preventDefault()};
  L.addEventListener('touchmove',e=>{if(drag?.on&&e.cancelable)e.preventDefault()},{passive:false})}

/* ---- 목록 ---- */
function draw(){store();shelf();$('order').hidden=pages.length<2;$('count').textContent=`${pages.length}쪽${pending?' (처리 중…)':''}`;$('shoot').textContent=pages.length?'다음 장 찍기':'문서 찍기';
  $('list').innerHTML=pages.map((p,i)=>`<li><button class="pic" data-a="view" data-i="${i}" aria-label="${i+1}쪽 크게 보기"><img src="${p.url}" alt="" draggable="false"><i>${i+1}</i>${p.found===false?'<span class="chk">모서리 확인</span>':''}</button><div class="row">${pages.length<2?'':`<button data-a="up" data-i="${i}" aria-label="${i+1}쪽을 앞으로"${i?'':' disabled'}>←</button><button data-a="down" data-i="${i}" aria-label="${i+1}쪽을 뒤로"${i<pages.length-1?'':' disabled'}>→</button>`}<button data-a="del" data-i="${i}" aria-label="${i+1}쪽 삭제">${BIN}</button></div></li>`).join('')}
$('list').onclick=async e=>{if(performance.now()-dropped<400)return;const b=e.target.closest('button');if(!b||busy)return;const i=+b.dataset.i,a=b.dataset.a,p=pages[i];
  if(a==='view')return view(i);if(a==='del')return remove(i);
  {const j=i+(a==='up'?-1:1);[pages[i],pages[j]]=[pages[j],pages[i]]}draw()};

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
/* ---- 저장과 공유 (PDF 한 개 또는 쪽마다 JPG 한 장) ---- */
const isJpg=()=>$('fjpg').checked,kind=()=>isJpg()?'JPG':'PDF';
function make(){const n=$('name').value.replace(/\.(pdf|jpe?g)$/i,'').replace(/[\\/:*?"<>|]/g,' ').trim()||'스캔';
  if(!isJpg())return[new File([pdf(pages,$('paper').value)],n+'.pdf',{type:'application/pdf'})];
  const w=String(pages.length).length;return pages.map((p,i)=>new File([p.blob],n+(pages.length>1?'-'+String(i+1).padStart(w,'0'):'')+'.jpg',{type:'image/jpeg'}))}
const canShare=jpg=>{try{return!!navigator.canShare?.({files:[jpg?new File(['x'],'a.jpg',{type:'image/jpeg'}):new File(['x'],'a.pdf',{type:'application/pdf'})]})}catch{return false}};
const touch=matchMedia('(pointer: coarse)').matches;
function format(){const j=isJpg(),s=canShare(j);$('share').hidden=!s;// 아이폰은 내려받기를 누르면 파일 화면이 한 번 더 끼어든다. 공유 창에서 저장까지 되므로 버튼을 하나로 합친다
  const one=apple&&s;$('save').hidden=one;$('share').textContent=kind()+(one?' 저장·공유':' 공유하기');$('save').textContent=kind()+' 저장';$('paperbox').hidden=j;$('jpgnote').hidden=!(s&&touch&&(j||one));$('jpgnote').textContent=j?'열리는 창에서 ‘이미지 저장’을 누르면 사진 앱에 들어갑니다.':'열리는 창에서 ‘파일에 저장’을 누르면 파일 앱에 들어갑니다.';try{localStorage.format=kind()}catch{}}
try{if(localStorage.format==='JPG')$('fjpg').checked=true}catch{}
$('fpdf').onchange=$('fjpg').onchange=format;format();
async function send(){if(busy||!pages.length||wip())return;busy=true;try{await navigator.share({files:make()})}catch(e){if(e.name!=='AbortError'){console.error(e);say(`공유하지 못했습니다. ${isJpg()&&pages.length>1?'PDF로 바꿔서 공유해 보세요.':$('save').hidden?'다시 눌러 보세요.':kind()+' 저장을 눌러 주세요.'}`)}}finally{busy=false}}
$('share').onclick=send;
$('save').onclick=async()=>{if(busy||!pages.length||wip())return;
  // 휴대폰은 여러 파일을 잇달아 내려받지 못하는 경우가 많아, 공유 창에서 한꺼번에 저장하게 한다
  if(isJpg()&&pages.length>1&&touch&&canShare(true))return send();
  busy=true;try{const F=make();for(const[i,f]of F.entries()){if(i)await new Promise(k=>setTimeout(k,350));const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}
    say(F.length>1?`JPG ${F.length}장을 내려받습니다.`:kind()+'를 내려받습니다.')}finally{busy=false}};

/* ---- 설치, 오프라인 ---- */
const app=matchMedia('(display-mode: standalone)').matches||navigator.standalone;
if(!app&&/iPhone|iPad/.test(navigator.userAgent))$('inst').hidden=$('ios').hidden=false;
let ask;addEventListener('beforeinstallprompt',e=>{e.preventDefault();ask=e;$('inst').hidden=$('install').hidden=false});
$('install').onclick=()=>{ask?.prompt();$('inst').hidden=true};
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(e=>console.warn(e));
restore();
setTimeout(wake,600);
}
