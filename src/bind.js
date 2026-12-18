// Source-space components in engine axes (X lateral, Y forward, Z up).
export function components(id, gltf, read) {
  const parts = [];
  const scale = {gm:19.15,gouf:.224,gundam:.228,zaku:16.4,saber:16.4,ref_gm79:16.4,ref_rx78:16.4}[id];
  function axes(x,y,z) {
    return (id==='gm' ? [x,-y,z] : (id==='zaku'||id==='saber'||id.startsWith('ref_')) ? [x,z,y] : [z,x,-y]).map(v=>v*scale);
  }
  for (const mesh of gltf.meshes) for (const pr of mesh.primitives) {
    const attr=pr.attributes, pos=read(attr.POSITION), norm=read(attr.NORMAL), uv=read(attr.TEXCOORD_0);
    const joints=attr.JOINTS_0!=null && read(attr.JOINTS_0);
    const idx=read(pr.indices), keys=new Map(), parents=[], vertices=[];
    function root(i) { while (parents[i]!==i) i=parents[i]; return i; }
    for(let i=0;i<pos.length/3;i++){
      const p=axes(...pos.subarray(i*3,i*3+3));
      if(id==='gm') p[2]+=21.14;
      const key=p.map(v=>Math.round(v*10000)).join();
      parents[i]=keys.get(key)??i;
      keys.set(key,i);
      vertices.push({p,n:axes(...norm.subarray(i*3,i*3+3)).map(v=>v/scale),uv:uv.subarray(i*2,i*2+2),j:joints?.[4*i]});
    }
    for(let i=0;i<idx.length;i+=3){
      const a=root(idx[i]);
      parents[root(idx[i+1])]=a;
      parents[root(idx[i+2])]=a;
    }
    const groups=new Map();
    for(const i of idx){
      const key=root(i);
      if(!groups.has(key)){
        const part={id:parts.length,m:pr.material,v:[]};
        groups.set(key,part);
        parts.push(part);
      }
      groups.get(key).v.push(vertices[i]);
    }
  }
  for(const part of parts){
    const coords=[0,1,2].map(i=>part.v.map(v=>v.p[i]));
    part.c=coords.map(a=>(Math.min(...a)+Math.max(...a))/2);
    part.d=coords.map(a=>Math.max(...a)-Math.min(...a));
  }
  return parts;
}

// Explicit island numbers in original primitive / first triangle order.
// Gear never participates in body bounds, centering, or joint assignment.
const layouts = {
  zaku: {
    head:'8-13 33', torso:'34 41-44', pelvis:'35-40 45-47', backpack:'48',
    shoulderL:'14', shoulderR:'6-7', upperArmL:'25-26', upperArmR:'27-28',
    forearmL:'1', forearmR:'0', handL:'29', handR:'30',
    thighL:'15-17', thighR:'18-20', shinL:'2-3', shinR:'4-5', footL:'21-22', footR:'23-24',
    axe:'31-32', gun:'49-57'
  },
  gouf: {
    head:'24-28 69', torso:'2 4-7 10-11 120-121', backpack:'0-1 3 8-9',
    pelvis:'29-44 65-68', shoulderL:'61 63', shoulderR:'62 64',
    upperArmL:'12-14', upperArmR:'17-19', forearmL:'15-16', forearmR:'20-23',
    handL:'114-116', handR:'117-119', thighL:'46', thighR:'54',
    shinL:'45 47-51', shinR:'53 55-59', footL:'52', footR:'60',
    gatling:'70-110', sword:'111-113'
  },
  gm: {
    head:'0-1 34 37 39-41 47 62 114-115', torso:'38 46 49-50 61 70 73 96-97 103-105',
    pelvis:'8 17-18 35-36 59-60 69', backpack:'19 32-33 44-45 48 57-58 98-102 106-107',
    shoulderL:'2 4 9-10 20 55', shoulderR:'3 5 11-12 21 56',
    upperArmL:'53 80', upperArmR:'54 81', forearmL:'15 51', forearmR:'16 52',
    handL:'13 82 84 86-90', handR:'14 83 85 91-95',
    thighL:'67', thighR:'68', shinL:'6 24-25 28 30 76 108-110', shinR:'7 26-27 29 31 77 111-113',
    footL:'22 42 63-64 71 74 78', footR:'23 43 65-66 72 75 79'
  },
  gundam: {
    head:'20-25 77', torso:'0-11', pelvis:'26-29 54-59', backpack:'66-70',
    shoulderL:'50-51', shoulderR:'52-53', upperArmL:'12', upperArmR:'16',
    forearmL:'13-15', forearmR:'17-19', handL:'106-111', handR:'112-117',
    thighL:'31', thighR:'41', shinL:'30 32-35', shinR:'40 42-45',
    footL:'36-39 60-62 71', footR:'46-49 63-65 72',
    shield:'73-76', rifle:'78-89', supplyLauncher:'90-105'
  },
  ref_gm79:{
    torso:'0-2',head:'3 35-36',pelvis:'4 10-15',backpack:'5-8',
    thighL:'16',shinL:'17 20',footL:'18-19 21-22',thighR:'23',shinR:'24 27',footR:'25-26 28-29',
    shoulderL:'37 42',upperArmL:'38',forearmL:'39 41',handL:'40',
    shoulderR:'43 48',upperArmR:'44',forearmR:'45 47',handR:'46',
    spray:'30-32',shield:'33-34',hilt:'9'
  },
  ref_rx78:{
    torso:'28 30-31',head:'20-25 29',pelvis:'10-19 37',backpack:'32 34-36 72',
    thighL:'2-5',thighR:'6-9',shinL:'46-47',shinR:'48-49',footL:'38-41',footR:'42-45',
    shoulderL:'51',upperArmL:'50 52-54',forearmL:'60',handL:'0',
    shoulderR:'56',upperArmR:'55 57-59',forearmR:'61',handR:'1',
    rifle:'62-70',shield:'26-27',hilt:'71',stowed:'33'
  },
  saber:{saber:'62 64'}
};
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const unit=a=>a.map(x=>x/Math.hypot(...a));
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const X=[1,0,0], Y=[0,1,0], Z=[0,0,1], O=[0,0,0];

// Rows of the inverse source frame, measured from hinge axes and armor edges.
function frame(z,x=X){
  const y=unit(cross(z,x));
  return [unit(cross(y,z)),y,unit(z)];
}
function arm(s,down,side){
  const [x,y,z]=frame(down.map(v=>-v),side);
  return [z.map(v=>-s*v),y,x.map(v=>s*v)];
}
const config={
  // hip width (one side), hip, knee, ankle, shoulder width, height, elbow, wrist
  ref_gm79:[1.9,17.8,11.45,3.15,4.46,24.4,8.2,12.65],
  ref_rx78:[1.9,17.8,11.95,3.14,4.4,24.1,7.7,11.93],
  zaku:[2.48,17.6,11.3,3,4.8,24.7,9,13.5],
  gm:[3.65,25,16.5,3.8,6.25,35,12,18.2],
  gouf:[5.3,24,16.9,4,7.5,35,14.1,18.2],
  gundam:[3.65,23.6,15.5,4,7,32.8,12.5,18.3],
  dom:[9.19,24.26,16.5,6.2,10.46,36.14,19.79,26.24],
  kampfer:[5.31,24.16,18.60,7.82,8.03,33.01,10.81,17.12],
  guncannon:[4.45,25.33,16.79,6.17,7.63,33.27,13.35,19.77]
};
export function skeleton(id){
  const [h,z,k,a,w,t,e,r]=config[id];
  const bones={pelvis:[null,[0,0,z]],torso:['pelvis',[0,0,z+2]],head:['torso',[0,0,t+1.6]],backpack:['torso',[0,-3,t-2]]};
  for(const s of [1,-1]){
    const l=s>0?'L':'R';
    for(const [part,parent,x,height] of [
      ['thigh','pelvis',h,z],['shin','thigh'+l,h,k],['foot','shin'+l,h,a],
      ['shoulder','torso',w,t],['upperArm','shoulder'+l,w,t],['forearm','upperArm'+l,e,t],['hand','forearm'+l,r,t]
    ]) bones[part+l]=[parent,[s*x,0,height]];
  }
  if(id.startsWith('ref_'))for(const b of Object.values(bones))b[1]=b[1].map(v=>v*1.46);
  if(id==='zaku')for(const b of Object.values(bones))b[1]=b[1].map(v=>v*1.465);
  return bones;
}

export function bind(id,parts){
  const result=[], seen=new Set();
  const put=(name,origin=O,target=O,rows=[X,Y,Z])=>{
    if(!layouts[id][name]) throw Error(name);
    const rotate=v=>rows.map(row=>dot(row,v));
    for(const range of layouts[id][name].split(' ')){
      const [lo,hi=lo]=range.split('-').map(Number);
      for(let i=lo;i<=hi;i++){
        if(seen.has(i)||!parts[i]) throw Error(id+' component '+i);
        seen.add(i);
        const part=parts[i];
        result.push({...part,name,v:part.v.map(({p,n,uv})=>({
          p:rotate(sub(p,origin)).map((v,j)=>v+target[j]),n:rotate(n),uv
        }))});
      }
    }
  };
  if(id==='saber'){put('saber',[-16.4,.5,32.8]);return result;}
  const bones=skeleton(id);
  if(id==='ref_gm79'||id==='ref_rx78'){
    for(const name of Object.keys(bones)){
      const armPart=/^(shoulder|upperArm|forearm|hand)/.test(name);
      put(name,O,armPart?[0,.8,0]:O);
    }
    if(id==='ref_gm79'){
      put('spray',[-13.9,-.8,24.3],O,[[0,0,-1],[-1,0,0],Y]);
      put('shield',[13.9,-.8,24.3],O,[Z,X,Y]);
      put('hilt',[2.9,-2.7,27.3]);
    }else{
      put('rifle',[-16.4,.5,16.4]);
      put('shield',[16.4,0,16.4],O,[[0,-1,0],X,Z]);
      put('hilt',[-16.4,.5,32.8]);
      put('stowed');
    }
    // GM part 49 is the deforming blade, rendered separately with its six original joints.
    if(seen.size!==parts.length-Number(id==='ref_gm79'))throw Error('Unexpected component count: '+id);
    for(const part of result)for(const v of part.v)v.p=v.p.map(x=>1.46*x);
    return result;
  }
  if(id==='zaku'){
    put('gun',[-16.4,0,17]); put('axe',[-16.4,0,31]);
    for(const name in bones){
      const s=name.endsWith('L')?1:-1;
      if(/^(thigh|shin|foot)/.test(name)) put(name,O,[s*.1,0,0]);
      else if(/^(forearm|upperArm|hand)/.test(name)) put(name,O,[0,.4,name.startsWith('hand')?.3:0]);
      else put(name);
    }
  }
  if(id==='gm'){
    for(const name of ['head','torso','backpack','pelvis']) put(name);
    for(const s of [1,-1]){
      const l=s>0?'L':'R';
      put('shoulder'+l,[s*7,-.7,35],[s*7,0,35],frame([-s*.07,0,1]));
      put('upperArm'+l,[s*6.25,-.7,35],bones['upperArm'+l][1],arm(s,[s*.28,0,-.96]));
      put('forearm'+l,[s*7.9,-.6,29.7],bones['forearm'+l][1],arm(s,[s*.24,0,-.97]));
      put('hand'+l,[s*9.3,-.55,23.45],bones['hand'+l][1],arm(s,[0,0,-1]));
      for(const n of ['thigh','shin']) put(n+l,[s*4.1,-.4,16.5],bones['shin'+l][1],frame([-s*.16,0,.99]));
      put('foot'+l,[s*6.2,-.4,0],[s*3.65,0,0]);
    }
  }
  if(id==='gouf'){
    put('sword',[-12.5,-6.7,23.6],O,frame([-.42,.37,.83],[.62,.78,0]));
    put('gatling',[10.5,3.7,23],O,frame([0,.87,.49],[1,-.03,0]));
    put('head',[-.1,0,0]);
    for(const name of ['torso','backpack'])put(name,O,O,frame(Z,[1,.16,0]));
    put('pelvis',O,O,frame(Z,[1,-.1,0]));
    for(const s of [1,-1]){
      const l=s>0?'L':'R',left=s>0;
      const place=(name,origin,rows)=>put(name+l,origin,bones[name+l][1],rows);
      place('shoulder',left?[7.4,.5,35.4]:[-7.1,-2.7,35.6],frame(Z,left?[1,.16,0]:[1,.26,0]));
      const side=left?[74,58,34]:[84,24,-49];
      place('upperArm',left?[7.5,.5,35]:[-7,-2.7,35.5],arm(s,left?[34,-12,-93]:[-34,-68,-65],side));
      const f=arm(s,left?[-2,49,-87]:[-50,-2,-87],side);
      place('forearm',left?[10.7,-.4,28.5]:[-9.4,-6.5,29.4],f);
      place('hand',left?[10.7,2.6,24.8]:[-11.9,-6.4,25.5],f);
      const knee=left?[4.9,-.3,16.9]:[-5.2,2.4,17.5],axis=left?[95,-23,23]:[96,24,-16];
      put('thigh'+l,knee,bones['shin'+l][1],frame(left?[-23,8,96]:[22,-24,95],axis));
      place('shin',knee,frame(left?[-20,25,95]:[16,7,98],axis));
      put('foot'+l,left?[7,-3.9,-.22]:[-7.5,2.8,-.22],[s*5.3,0,0],frame(Z,left?[97,-26,0]:[99,11,0]));
    }
  }
  if(id==='gundam'){
    put('shield',[11.4,5.5,27.5],O,frame([-.12,-.16,.98],[.97,-.25,.08]));
    put('rifle',[-9.6,5.1,24.7],O,frame([-.03,.42,.91],[.95,.29,-.11]));
    put('supplyLauncher',[10.3,8.6,27.1],O,frame([.03,.58,.82],[.98,-.18,.09]));
    put('head',[.5,0,0]);
    for(const name of ['torso','backpack'])put(name,[.5,0,32.8],[0,0,32.8],frame([0,.24,.97],[1,.13,-.03]));
    put('pelvis',[.6,-1.4,24],[0,0,24],frame([-.08,.1,1],[.94,.34,.04]));
    for(const s of [1,-1]){
      const l=s>0?'L':'R',left=s>0;
      const place=(name,origin,rows)=>put(name+l,origin,bones[name+l][1],rows);
      const sh=left?[7.2,.8,32.8]:[-6.4,-.8,33.3];
      place('shoulder',sh,frame(left?[8,-5,100]:[0,23,97],left?[96,26,-7]:X));
      const side=left?[88,-24,41]:[93,16,-34];
      place('upperArm',sh,arm(s,left?[41,-7,-91]:[-29,-29,-91],side));
      const f=arm(s,left?[19,97,15]:[-29,88,-37],side);
      place('forearm',left?[9.1,.4,27.6]:[-7.5,-2.3,28],f);
      place('hand',left?[10.3,6.5,28.3]:[-9.3,3.1,25.7],f);
      const knee=left?[6.1,3.5,16.1]:[-5.7,-2.8,15.2],axis=left?[94,-22,27]:[70,61,-38];
      put('thigh'+l,knee,bones['shin'+l][1],frame(left?[-35,-55,76]:[50,4,86],axis));
      place('shin',knee,frame(left?[-27,-8,96]:[16,39,91],axis));
      put('foot'+l,left?[9.7,4.4,.05]:[-7.5,-7.3,-.11],[s*3.65,0,0],frame(Z,left?[98,-17,0]:[77,64,0]));
    }
  }
  if(seen.size!==parts.length)throw Error('Unexpected '+id+' topology');

  if(id==='zaku')for(const part of result)for(const v of part.v){
    if(part.name.startsWith('hand'))v.p[0]*=.987;
    v.p=v.p.map(x=>x*1.465);
  }
  // Mirror matching armor shells after removing the baked combat pose.
  const pairs=id==='gouf'?['shoulderL','thighR','shinR','footR','upperArmL','handR']:
              id==='gundam'?['shoulderR','thighL','shinL','footL','upperArmR','forearmR','handR']:[];
  for(const source of pairs){
    const dest=source.slice(0,-1)+(source.endsWith('L')?'R':'L');
    const src=result.filter(a=>a.name===source),dst=result.filter(a=>a.name===dest);
    if(src.length!==dst.length)throw Error(source);
    dst.forEach((part,i)=>{
      part.v=src[i].v.slice().reverse().map(({p,n,uv})=>({
        p:[-p[0],p[1],p[2]],n:[-n[0],n[1],n[2]],uv
      }));
    });
  }
  for(const name of ['footR','footL']){
    const verts=result.filter(a=>a.name===name).flatMap(a=>a.v);
    const min=Math.min(...verts.map(v=>v.p[2]));
    for(const v of verts)v.p[2]-=min;
  }
  if(id==='gm'){
    // Mirror the same closed knuckle angle on both hands, including unarmed inspection.
    for(const part of result){
      if(![86,87,88,89,91,92,93,94].includes(part.id))continue;
      const s=part.id<90?1:-1;
      const knuckle=[s*20.47,0,35.25];
      const rows=frame([-s*.85,0,.527]);
      for(const v of part.v){
        v.p=rows.map((row,i)=>dot(row,sub(v.p,knuckle))+knuckle[i]);
        v.n=rows.map(row=>dot(row,v.n));
      }
    }
  }
  return result;
}



