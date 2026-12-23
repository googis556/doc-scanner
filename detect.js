// 문서 모서리 찾기 (워커 전용)
// 1) 학습된 모델로 종이 위치를 찾고  2) 그 근처의 실제 경계선에 맞춰 정밀하게 다듬는다.
// 모델과 엔진: scanic / scanic-ml (MIT), model/LICENSE.txt 참고. 모두 이 기기 안에서만 실행된다.
const V=new URL(self.location.href).search;
const ready=(async()=>{
  const get=async u=>{const r=await fetch(u+V);if(!r.ok)throw Error(u+' '+r.status);return r.arrayBuffer()};
  const [code,bin]=await Promise.all([get('model/engine.wasm'),get('model/corners.bin')]);
  const x=(await WebAssembly.instantiate(code,{})).instance.exports,at=x.init();
  if(bin.byteLength!==4*x.weights_len())throw Error('모델 파일 크기가 맞지 않습니다');
  new Uint8Array(x.memory.buffer,at,bin.byteLength).set(new Uint8Array(bin));return x})();

const N=224,PASS=[.2];
const area=q=>{let s=0;q.forEach((a,i)=>{const b=q[(i+1)%4];s+=a[0]*b[1]-b[0]*a[1]});return s/2};
const convex=q=>q.every((b,i)=>{const a=q[(i+3)%4],c=q[(i+1)%4];return(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0])>0});

// 모델이 찾은 각 변을 바로 옆의 경계선으로 옮긴다. 멀리 있는 표 선으로는 가지 않도록 범위를 좁게 둔다
function refine(d,w,h,q){
  const L=new Float32Array(256);for(let i=0;i<256;i++)L[i]=Math.log(i+12)*100;
  const at=(x,y,k)=>{x=x<0?0:x>w-1.01?w-1.01:x;y=y<0?0:y>h-1.01?h-1.01:y;const i=x|0,j=y|0,u=x-i,v=y-j,p=(j*w+i)*4+k;return(L[d[p]]*(1-u)+L[d[p+4]]*u)*(1-v)+(L[d[p+w*4]]*(1-u)+L[d[p+w*4+4]]*u)*v};
  const S=Math.sqrt(area(q)),R=Math.max(3,Math.min(10,Math.round(S*.035))),M=2*R+1,K=36,lines=[];
  for(let e=0;e<4;e++){const a=q[e],b=q[(e+1)%4],len=Math.hypot(b[0]-a[0],b[1]-a[1]),nx=(b[1]-a[1])/len,ny=(a[0]-b[0])/len,G=new Float32Array(K*M); // 법선은 바깥쪽
    for(let i=0;i<K;i++){const t=.04+.92*i/(K-1),x=a[0]+(b[0]-a[0])*t,y=a[1]+(b[1]-a[1])*t;
      for(let m=0;m<M;m++){const o=m-R;let g=0;for(let k=0;k<3;k++)g=Math.max(g,Math.abs(at(x+nx*(o+1.2),y+ny*(o+1.2),k)-at(x+nx*(o-1.2),y+ny*(o-1.2),k)));
        G[i*M+m]=Math.min(g,10)}} // 상한을 둬서 진한 글자나 표 선이 결과를 좌우하지 않게 한다
    let best=-1,bs=0,be=0;for(let s=0;s<M;s++)for(let f=0;f<M;f++){let v=0;for(let i=0;i<K;i++)v+=G[i*M+Math.round(s+(f-s)*i/(K-1))];
      v=v/K-(Math.abs(s-R)+Math.abs(f-R))/R*1.2;if(v>best){best=v;bs=s-R;be=f-R}}
    if(best<2.5)bs=be=0;
    else{ // 1픽셀보다 세밀하게: 줄 근처에서 경계의 무게중심을 재고, 튀는 점을 빼며 직선을 다시 맞춘다
      const P=[];for(let i=0;i<K;i++){const t=.04+.92*i/(K-1),u=i/(K-1),c=bs+(be-bs)*u,x=a[0]+(b[0]-a[0])*t,y=a[1]+(b[1]-a[1])*t;let S=0,O=0;
        for(let o=-2.5;o<=2.5;o+=.5){let g=0;const z=c+o;for(let k=0;k<3;k++)g+=Math.abs(at(x+nx*(z+.8),y+ny*(z+.8),k)-at(x+nx*(z-.8),y+ny*(z-.8),k));g=Math.max(0,g-8)*(1-Math.abs(o)/3);S+=g;O+=g*o}
        if(S>12)P.push([u,c+O/S,Math.min(S,150)])}
      let A=P;for(let k=0;k<4&&A.length>=K*.35;k++){let n=0,X=0,Y=0,XX=0,XY=0;for(const[u,v,w]of A){n+=w;X+=w*u;Y+=w*v;XX+=w*u*u;XY+=w*u*v}const D=n*XX-X*X;if(D<1e-6)break;const m=(n*XY-X*Y)/D,c=(Y-m*X)/n;
        if(Math.abs(c-bs)<2.5&&Math.abs(c+m-be)<2.5){bs=c;be=c+m}const lim=Math.max(k<1?1.5:.8,1.6*Math.sqrt(A.reduce((s,[u,v])=>s+(v-c-m*u)**2,0)/A.length));A=P.filter(([u,v])=>Math.abs(v-c-m*u)<lim)}}
    const P=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],c=P(.04),z=P(.96);lines.push([[c[0]+nx*bs,c[1]+ny*bs],[z[0]+nx*be,z[1]+ny*be]])}
  const out=q.map((p,i)=>{const [a,b]=lines[(i+3)%4],[c,e]=lines[i],x=b[0]-a[0],y=b[1]-a[1],u=e[0]-c[0],v=e[1]-c[1],k=x*v-y*u;if(Math.abs(k)<1e-6)return p;const t=((c[0]-a[0])*v-(c[1]-a[1])*u)/k,r=[a[0]+x*t,a[1]+y*t];return Math.hypot(r[0]-p[0],r[1]-p[1])<R*2.5?r:p});
  return convex(out)?out:q}

// 사진의 일부(상자)만 224로 줄여 모델에 넣는다. 상자가 사진 밖이면 가장자리 색을 늘려 채운다
function look(x,d,w,h,[x0,y0,bw,bh]){
  const out=new Uint8Array(x.memory.buffer,x.rgba_ptr(),N*N*4),nx=Math.max(1,Math.min(4,Math.round(bw/N))),ny=Math.max(1,Math.min(4,Math.round(bh/N)));
  for(let y=0,o=0;y<N;y++)for(let k=0;k<N;k++,o+=4){let r=0,g=0,b=0;
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){let X=Math.round(x0+(k+(i+.5)/nx)*bw/N-.5),Y=Math.round(y0+(y+(j+.5)/ny)*bh/N-.5);X=X<0?0:X>=w?w-1:X;Y=Y<0?0:Y>=h?h-1:Y;const p=(Y*w+X)*4;r+=d[p];g+=d[p+1];b+=d[p+2]}
    const n=nx*ny;out[o]=r/n;out[o+1]=g/n;out[o+2]=b/n;out[o+3]=255}
  x.run_rgba();const o=Float32Array.from(new Float32Array(x.memory.buffer,x.output_ptr(),9));
  const q=[0,1,2,3].map(i=>[x0+o[2*i]*bw,y0+o[2*i+1]*bh]);
  return{q,score:1/(1+Math.exp(-o[8])),ok:q.every(p=>isFinite(p[0]+p[1]))&&convex(q)&&area(q)>w*h*.012}}
const box=(q,m,w,h)=>{const X=q.map(p=>p[0]),Y=q.map(p=>p[1]),a=Math.min(...X),b=Math.max(...X),c=Math.min(...Y),e=Math.max(...Y),u=(b-a)*m,v=(e-c)*m;return[a-u,c-v,b-a+2*u,e-c+2*v]};

// 반환값: 0~1 좌표의 네 모서리(왼쪽 위부터 시계 방향) 또는 null
// prev: 직전 프레임에서 찾은 위치. 그 주변만 확대해 보면 더 빠르고 정확하다. 가끔은 전체를 다시 봐서 엉뚱한 곳에 묶이지 않게 한다
let turn=0,rival=null; // rival: 지금 위치와 다른 곳을 가리키는 후보와 그 득표
const gap=(a,b)=>Math.max(...a.map((p,i)=>Math.hypot(p[0]-b[i][0],p[1]-b[i][1])));
const align=(q,r)=>[0,1,2,3].map(k=>q.slice(k).concat(q.slice(0,k))).sort((a,b)=>gap(a,r)-gap(b,r))[0];
// 네 변 가운데 경계가 가장 희미한 변에서, 실제로 경계가 보이는 비율 (0~1). 화면 끝에 걸린 변은 제외한다
function support(d,w,h,q){let low=1;for(let e=0;e<4;e++){const a=q[e],b=q[(e+1)%4],len=Math.hypot(b[0]-a[0],b[1]-a[1]),nx=(b[1]-a[1])/len,ny=(a[0]-b[0])/len;let n=0,hit=0;
    for(let i=0;i<32;i++){const t=.04+.92*i/31,x=a[0]+(b[0]-a[0])*t,y=a[1]+(b[1]-a[1])*t;if(x<4||y<4||x>w-5||y>h-5)continue;n++;let g=0;
      for(let o=-1;o<=1;o++){const p=(Math.round(y+ny*(o+1.5))*w+Math.round(x+nx*(o+1.5)))*4,m=(Math.round(y+ny*(o-1.5))*w+Math.round(x+nx*(o-1.5)))*4;for(let k=0;k<3;k++)g=Math.max(g,Math.abs(Math.log((d[p+k]+12)/(d[m+k]+12))))}
      if(g>.03)hit++}
    if(n>8)low=Math.min(low,hit/n)}return low}
async function findQuad(d,w,h,prev){
  const x=await ready;let r=null;const all=[0,0,w,h],size=Math.max(w,h),p=prev&&prev.map(p=>[p[0]*w,p[1]*h]);
  if(p){r=look(x,d,w,h,box(p,.25,w,h));if(!r.ok||r.score<.6)r=null;
    // 가끔 전체를 다시 보지만, 정말 다른 곳을 가리킬 때만 후보로 삼는다
    else if(++turn%10===0){const f=look(x,d,w,h,all);if(f.ok&&f.score>.7&&gap(f.q,r.q)>size*.07&&area(f.q)>area(r.q)*1.15)r=null}}
  else rival=null;
  const fresh=()=>{let r=look(x,d,w,h,all);if(!r.ok||r.score<.5)return null;for(const m of PASS){const n=look(x,d,w,h,box(r.q,m,w,h));if(n.ok&&n.score>.5)r=n}return r};
  if(!r&&!(r=fresh()))return null;
  let q;
  if(p){r.q=align(r.q,p);const hold=refine(d,w,h,p),off=gap(r.q,hold)/size;
    if(off<.02){q=hold;if(rival&&(rival.n-=1)<=0)rival=null} // 직전 위치에서 경계를 이어 간다
    else{const s=support(d,w,h,hold);q=refine(d,w,h,r.q);const z=support(d,w,h,q);
      // 겹친 종이처럼 후보가 둘이면 지금 것을 유지하고, 다른 쪽이 꾸준히 나올 때만 옮긴다
      if(s>.2&&s>z-.25&&off<.3){const v=q.map((a,i)=>[a[0]-hold[i][0],a[1]-hold[i][1]]);
        if(rival&&gap(rival.v,v)<size*.03){rival.n+=1;rival.v=v}else if(!rival||(rival.n-=1)<=0)rival={v,n:1};
        if(rival.n<(z>s+.1?6:12))q=hold;
        else{ // 옮기기 전에 처음부터 다시 찾아 확인한다. 지금 위치가 맞으면 그대로 둔다
          rival=null;const f=fresh();if(f){const z=refine(d,w,h,align(f.q,p));q=gap(z,hold)<size*.03?hold:z}else q=hold}}
      else rival=null}}
  else q=refine(d,w,h,r.q);
  return q.map(p=>[p[0]/w,p[1]/h].map(v=>v<.008?0:v>.992?1:v))}
onmessage=async e=>{const{id,data,w,h,prev}=e.data;let q=null,err;const t=performance.now();try{q=await findQuad(data,w,h,prev)}catch(x){err=String(x);console.error(x)}postMessage({id,q,err,ms:performance.now()-t})};
