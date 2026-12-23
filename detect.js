const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
/* ---- 모서리 찾기: 사진 속 직선을 모아, 네 변이 실제 경계선과 가장 잘 맞는 큰 사각형을 고른다 ---- */
const area=q=>{let s=0;q.forEach((a,i)=>{const b=q[(i+1)%q.length];s+=a[0]*b[1]-b[0]*a[1]});return Math.abs(s)/2};
function plausible(q){const s=q.map((p,i)=>dist(p,q[(i+1)%4]));if(Math.max(s[0]/s[2],s[2]/s[0],s[1]/s[3],s[3]/s[1])>1.8)return false;
  return q.every((b,i)=>{const a=q[(i+3)%4],c=q[(i+1)%4];return Math.abs(((a[0]-b[0])*(c[0]-b[0])+(a[1]-b[1])*(c[1]-b[1]))/dist(a,b)/dist(b,c))<.5})}
function order(q){const cx=q.reduce((s,p)=>s+p[0],0)/4,cy=q.reduce((s,p)=>s+p[1],0)/4;
  q=q.slice().sort((a,b)=>Math.atan2(a[1]-cy,a[0]-cx)-Math.atan2(b[1]-cy,b[0]-cx));
  let k=0;q.forEach((p,i)=>{if(p[0]+p[1]<q[k][0]+q[k][1])k=i});return q.slice(k).concat(q.slice(0,k))}
// 직선은 [각도, 원점과의 거리] = x·cos + y·sin = r
const meet=(l,m)=>{const a=Math.cos(l[0]),b=Math.sin(l[0]),c=Math.cos(m[0]),d=Math.sin(m[0]),k=a*d-b*c;return Math.abs(k)<.3?null:[(l[1]*d-m[1]*b)/k,(a*m[1]-c*l[1])/k]};
// d: RGBA 픽셀(긴 변 360 정도), 반환값: 0~1 좌표의 네 모서리(왼쪽 위부터 시계 방향) 또는 null
function findQuad(d,w,h){
  const n=w*h;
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

// 워커로 실행될 때: 카메라 화면을 끊김 없이 분석한다
if(typeof document==='undefined')onmessage=e=>{const{data,w,h}=e.data;let q=null;try{q=findQuad(data,w,h)}catch(x){console.error(x)}postMessage(q)};
