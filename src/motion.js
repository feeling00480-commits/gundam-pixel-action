import { buildRot3 as rot, transformVec3, clamp } from './math.js';

const half = Math.PI/2;
function move(p, r, v) {
  const q = transformVec3(r,...v);
  return [p[0]+q.x,p[1]+q.y,p[2]+q.z];
}
const minus=(a,b)=>a.map((v,i)=>v-b[i]);
const smooth=t=>t*t*(3-2*t);
const nameForBlade=id=>id==='gouf'?'sword':id==='zaku'?'axe':'saber';
export const strikes=[
  {duration:.41,hit:.43},
  {duration:.38,hit:.41},
  {duration:.59,hit:.5}
];
// Torso yaw, lean, bank, arm yaw, humerus, forearm, blade yaw,
// blade elevation, guard extension, leg drive. Shared endpoints keep the chain continuous.
const rest=[0,0,0,-.10,.06,.20,1.42,-.76,0,0];
const low=[-.62,-.28,-.2,-.92,1.03,1.37,-1.48,-.64,.78,.83];
const high=[.61,-.06,.18,1.13,1.77,2.17,1.48,.77,.55,-.68];
const cuts=[
  [[0,rest],[.22,[.76,.08,.26,1.43,1.31,2.12,1.88,1.1,.58,-.55]],
   [strikes[0].hit,[-.32,-.32,-.1,-.14,1.38,1.78,-.14,-.19,1,1]],[.73,low],[1,low]],
  [[0,low],[.16,[-.72,-.4,-.23,-1.04,.8,1.24,-1.52,-.83,.64,.95]],
   [strikes[1].hit,[.14,-.17,.06,.28,1.28,1.83,.28,.04,.89,-.55]],[.76,high],[1,high]],
  [[0,high],[.28,[.85,.15,.32,.87,2.42,2.92,1.35,1.78,.75,-1]],
   [strikes[2].hit,[-.38,-.49,-.29,-.16,1.32,1.62,-.15,-.34,1.2,1]],
   [.69,[-.7,-.53,-.36,-.69,.7,1.06,-.92,-.92,1.08,.92]],[1,rest]]
];
function sampleCut(step,t){
  const keys=cuts[step];
  const k=keys.findIndex(([end],i)=>i>0&&end>=t);
  if(k<0)return keys.at(-1)[1];
  const [a,from]=keys[k-1], [b,to]=keys[k];
  const u=(t-a)/(b-a);
  // Carry velocity through contact instead of easing to a stop on impact.
  const f=k===2?u*u:k===3?1-(1-u)**2:smooth(u);
  return from.map((v,i)=>v+(to[i]-v)*f);
}

export function pose(id, bones, input, bladeOnly=false) {
  const {x=0,y=0,z=0,legYaw=half,aimYaw=legYaw,time=0,stride=0,speed=0,
    air=0,dash=0,impact=0,landing=0,pitch=0,roll=0,weapon=1,recoil=0,
    swing=-1,combo=0,reload=0,reverse=1,vertical=0,launcher=false,whip=0}=input;
  const joints={}, equipment={};
  const pivot=name=>bones[name][1];
  const joint=(name,r,p)=>{
    const parent=bones[name][0];
    if(!p)p=move(joints[parent].p,joints[parent].r,minus(pivot(name),pivot(parent)));
    joints[name]={p,r};
    return p;
  };
  const base=legYaw-half, aim=aimYaw-half;
  const gouf=id==='gouf', zaku=id==='zaku', blade=weapon===2||gouf;
  const goufWhip=gouf&&whip>0;
  const federation=!zaku&&!gouf&&!blade&&!launcher;
  const efsfBaz=federation&&input.heavy==='bazooka';
  const efsfCan=federation&&input.heavy==='asr';
  const [turn,bow,bank,sweep,arm,elbow,edge,elevation,spread,drive]=
    blade&&swing>=0?sampleCut(combo,swing):rest;
  const walk=clamp(speed/60,0,1)*(1-air)*(1-dash)*(1-Math.min(1,spread));
  const sn=Math.sin(stride), cs=Math.cos(stride)*reverse;
  const breath=.18*(1-walk)*Math.sin(time*2.15);
  const drop=.7+walk*(.4+1.25*sn*sn)+impact*.84+landing*3.15+dash*1.45+Math.abs(drive)*2.45;
  const pelvis=move([x,y,z],rot(base),[-cs*walk*.85,0,pivot('pelvis')[2]-drop+breath]);
  joint('pelvis',rot(base),pelvis);
  if(!bladeOnly)for(const s of [-1,1]){
    const l=s>0?'L':'R';
    const thigh='thigh'+l, shin='shin'+l, foot='foot'+l;
    const a=pivot(thigh)[2]-pivot(shin)[2], b=pivot(shin)[2]-pivot(foot)[2];
    const lift=Math.max(0,s*cs)**1.55*3.6*walk;
    const flight=air*(1-dash), grounded=(1-air)*(1-dash);
    const advance=sn*s*walk*7.7+flight*(s*4-2)+dash*(s>0?5:-12)+grounded*s*drive*7;
    const clearance=lift+flight*(3.6+s*1.35+vertical*.65)+dash*(s>0?9:4);
    // Solve in a tilted plane to separate the boots without stretching either leg (heroic Gunpla A-stance + outward toe-out!).
    const stance=grounded*(.105-walk*.032);
    const cant=-s*(stance+dash*.23+flight*.14+grounded*Math.abs(drive)*.15);
    const down=Math.min((a+b-drop+breath-clearance)/Math.cos(cant),Math.sqrt(Math.max(0,(a+b)**2-advance**2))-.001);
    const d=Math.hypot(advance,down);
    const angle=Math.atan2(advance,down);
    const upper=angle+Math.acos(clamp((a*a+d*d-b*b)/(2*a*d),-1,1));
    const lower=angle-Math.acos(clamp((b*b+d*d-a*a)/(2*b*d),-1,1));
    const plane=rot(base,0,cant);
    const legRotation=angle=>{
      const c=Math.cos(angle), h=Math.sin(angle);
      return [
        ...plane.slice(0,3),
        ...move([0,0,0],plane,[0,c,h]),
        ...move([0,0,0],plane,[0,-h,c])
      ];
    };
    joint(thigh,legRotation(upper));
    joint(shin,legRotation(lower));
    const toeOut=-s*(grounded*(.24-walk*.08));
    joint(foot,rot(base+toeOut+s*.16*dash,-.36*flight-dash*(s<0?.82:.28)));
  }

  const goufMeleeGuard=gouf&&weapon===2&&swing<0&&!goufWhip;
  const meleeReady=(blade&&!gouf&&swing<0)||goufMeleeGuard;
  const twist=(zaku&&!blade)?.62:efsfCan?.48:efsfBaz?.12:goufWhip?-.24:meleeReady?.26:turn;
  const lean=pitch*.65-.47*dash-.1*air-.19*landing+bow+.05*recoil-(goufWhip?.10:0);
  joint('torso',rot(aim+twist+.045*sn*walk,lean,bank+roll*.65-.045*cs*walk));
  joint('head',rot(aim+twist*.18,lean*.2));
  joint('backpack',joints.torso.r);
  let muzzle;
  for(const s of [-1,1]){
    const l=s>0?'L':'R', right=s<0;
    const whipping=goufWhip&&right;
    const cutting=right&&blade&&!whipping;
    const firing=gouf?!right:right&&!blade;
    const guard=!right&&!gouf;
    const meleeGuard=(guard&&blade&&swing<0)||(!right&&goufMeleeGuard);
    const kick=firing&&!goufMeleeGuard&&!goufWhip?recoil:0;
    const balance=right?0:spread;
    const yaw=aim+(whipping?0:goufWhip&&!right?-.38:cutting?sweep:(meleeGuard?.05:guard?-.12:0)-1.48*balance);
    const foreYaw=meleeGuard?aim+.75:yaw;
    const upper=whipping?1.25:goufWhip&&!right?.22:cutting?arm:(meleeGuard?.85+.08*sn*walk:guard?.1+.18*sn*walk:.36-.25*kick)+balance*1.28;
    const lower=whipping?half:goufWhip&&!right?1.22:cutting?elbow:(meleeGuard?1.62+.06*sn*walk:guard?1.12+.15*sn*walk:half+.11*kick-.5*reload)+balance*.79;
    const idleBlade=cutting&&swing<0;
    const flare=whipping?0:s*((idleBlade?.48:.15)+(meleeGuard?.22:guard?.12:0)+.1*dash+.38*balance);
    const lowerFlare=idleBlade?s*.36:0;
    joint('shoulder'+l,rot(aim+twist,lean,zaku?s*1.32:0));
    joint('upperArm'+l,rot(yaw,upper-.28*dash,s*half-flare));
    joint('forearm'+l,rot(foreYaw,lower,s*half-lowerFlare));
    const wrist=joint('hand'+l,rot(foreYaw,lower,s*half-lowerFlare));
    const reach={ref_gm79:1.83,ref_rx78:1.56,gm:1.95,zaku:1.55,gouf:1.85,gundam:2}[id];
    const grip=move(wrist,joints['hand'+l].r,[s*reach,0,id==='gm'?-.72:-.28]);
    if(whipping){
      muzzle=move(wrist,joints.handR.r,[-2.6,0,-.2]);
    }
    if(guard&&!zaku){
      const r=rot(foreYaw,lower-half);
      equipment.shield={p:id.startsWith('ref_')?grip:move(wrist,r,[1.5,-2,0]),r};
    }
    if(cutting){
      const name=nameForBlade(id);
      equipment[name]={p:grip,r:rot(aim+edge,elevation-(zaku?half:0))};
    }
    if(bladeOnly)return equipment[nameForBlade(id)];
    if(firing){
      const name=gouf?'gatling':zaku?'gun':launcher?'supplyLauncher':'rifle';
      const r=goufMeleeGuard?rot(foreYaw,lower-half):rot(yaw,.055*kick-.5*reload+.5*balance);
      equipment[name]={p:grip,r};
      const tip={gun:[0,21.3,1.9],rifle:[.1,13.1,2.5],supplyLauncher:[0,4.3,6.8],gatling:[5.85,25.9,5.15]}[name];
      if(!goufWhip)muzzle=move(grip,r,tip);
    }
  }
  if(zaku&&!blade){
    const name=input.heavy||'gun', shoulder=name==='bazooka';
    const center=joints.shoulderL.p.map((v,i)=>(v+joints.shoulderR.p[i])*.5);
    const r=rot(aim,.052*recoil-.28*reload-.06*walk-.1*dash);
    const p=move(center,rot(aim),[shoulder?-5.6:-3.75,4.35-recoil*.86,shoulder?-.35:-5.1+.4*recoil]);
    const gun={p,r};
    const front=shoulder?[1.65,4.4,0]:name==='asr'?[.4,8.8,.35]:[.5,8.7,-.24];
    // Draw the stock closer during extreme lean so neither arm exceeds its reach.
    const limit=Math.abs(pivot("handL")[0]-pivot("upperArmL")[0])+1.54;
    for(const [jointName,socket] of [["shoulderL",front],["shoulderR",[0,0,0]]]){
      const delta=minus(move(p,r,socket),joints[jointName].p);
      const length=Math.hypot(...delta);
      if(length>limit)for(let i=0;i<3;i++)p[i]-=delta[i]*(1-limit/length);
    }
    holdGun(joints,bones,aim,gun,-1,[0,0,0]);
    holdGun(joints,bones,aim,gun,1,front);
    delete equipment.gun;
    equipment[name]=gun;
    muzzle=move(p,r,shoulder?[0,22.8,3.1]:name==='asr'?[0,41.0,2.65]:[0,21.3,1.9]);
  }else if(efsfBaz){
    // EFSF Rocket Launcher: Single-handed right-shoulder carry (left arm holds shield cleanly!)
    const r=rot(aim,.052*recoil-.06*walk-.1*dash);
    const p=move(joints.shoulderR.p,rot(aim),[-1.6,5.2-recoil*.86,-.6]);
    const gun={p,r};
    const limit=Math.abs(pivot("handR")[0]-pivot("upperArmR")[0])+1.54;
    const delta=minus(p,joints.shoulderR.p);
    const length=Math.hypot(...delta);
    if(length>limit)for(let i=0;i<3;i++)p[i]-=delta[i]*(1-limit/length);
    holdGun(joints,bones,aim,gun,-1,[0,0,0]);
    delete equipment.rifle;
    equipment.efsfBazooka=gun;
    muzzle=move(p,r,[0,19.3,3.8]);
  }else if(efsfCan){
    // EFSF 180mm Ground Cannon: Two-handed hold with shield locked cleanly onto the left forearm!
    const center=joints.shoulderL.p.map((v,i)=>(v+joints.shoulderR.p[i])*.5);
    const r=rot(aim,.052*recoil-.06*walk-.1*dash);
    const p=move(center,rot(aim),[-3.8,4.6-recoil*.86,-4.6+.4*recoil]);
    const gun={p,r};
    const front=[1.4,9.5,1.4];
    const limit=Math.abs(pivot("handL")[0]-pivot("upperArmL")[0])+1.54;
    for(const [jointName,socket] of [["shoulderL",front],["shoulderR",[0,0,0]]]){
      const delta=minus(move(p,r,socket),joints[jointName].p);
      const length=Math.hypot(...delta);
      if(length>limit)for(let i=0;i<3;i++)p[i]-=delta[i]*(1-limit/length);
    }
    holdGun(joints,bones,aim,gun,-1,[0,0,0]);
    holdGun(joints,bones,aim,gun,1,front);
    if(equipment.shield){
      const fr=joints.forearmL.r;
      const sr=[-fr[6],-fr[7],-fr[8],fr[0],fr[1],fr[2],-fr[3],-fr[4],-fr[5]];
      equipment.shield={p:move(joints.handL.p,sr,[1.5,-2,0]),r:sr};
    }
    delete equipment.rifle;
    equipment.cannon=gun;
    muzzle=move(p,r,[0,36.0,2.45]);
  }
  return {joints,equipment,muzzle};
}

export function combatPose(models,id,input) {
  const rig=models[id].inspection;
  const state=pose(id==='char'?'zaku':id,rig.bones,input);
  if(id==='ref_gm79'||id==='ref_rx78')applyClassicRig(state,models,id,input);
  return state;
}

export function drawMotion(draws,models,id,input,outMuzzle) {
  const rig=models[id].inspection;
  const {joints,equipment,muzzle}=combatPose(models,id,input);
  const draw=(mesh,{p,r},shin)=>{
    if(mesh)draws.push({mesh,shin,x:p[0],y:p[1],z:p[2],rot:r,hitFlash:input.hitFlash||0});
  };
  for(const [name,j] of Object.entries(joints)){
    const child='shin'+name.at(-1);
    const shin=(id==='zaku'||id==='char')&&name.startsWith('thigh')
      ? {r:joints[child].r,offset:minus(rig.bones[child][1],rig.bones[name][1])}
      : null;
    draw(rig.limbs[name],j,shin);
  }
  if(id==='zaku'){
    if(models.heavy?.zakuPodL&&joints.shinL)draw(models.heavy.zakuPodL,joints.shinL);
    if(models.heavy?.zakuPodR&&joints.shinR)draw(models.heavy.zakuPodR,joints.shinR);
  }else if(id==='char'&&models.heavy?.charShieldPod&&joints.shoulderR){
    draw(models.heavy.charShieldPod,joints.shoulderR);
  }
  for(const [name,j] of Object.entries(equipment)){
    const source=name==='shield'&&id==='ref_rx78'?'ref_gm79':id==='char'?'zaku':name==='rifle'&&id==='ref_gm79'?'ref_rx78':name==='saber'?'refRx78Saber':id==='gm'||name==='supplyLauncher'?'gundam':id;
    const gear=models[source]?.inspection?.gear;
    const mesh=models.heavy?.[name]??(name==='efsfBazooka'?models.heavy?.bazooka:null)??gear?.[id==='gm'&&name==='shield'?'gmShield':name];
    if(name==='saber' && input.swing>=0 && models.ref_gm79 && mesh){
      draw({...mesh,parts:mesh.parts.filter(part=>!part.forceEmissive)},j);
      const beam=flexBlade(models.ref_gm79,j,input.swing,input.combo||0);
      draw(beam.mesh,beam);
    }else draw(j.mesh??mesh,j);
  }
  if(input.swing>.16 && input.swing<.96 && (equipment.saber||equipment.sword||equipment.axe)){
    const name=nameForBlade(id==='char'?'zaku':id);
    const t=input.swing, step=input.combo||0;
    const start=Math.max(cuts[step][1][0],t-.36), end=Math.min(t,cuts[step][3][0]);
    if(end>start){
      const rays=[];
      const extension=(step===2?1.38:1.19)*(input.range||1)-1;
      for(let i=0;i<=24;i++){
        const swing=start+(end-start)*i/24;
        const {p,r}=pose(id==='char'?'zaku':id,rig.bones,{...input,swing},true);
        const size=1+extension*(1-smooth(i/24))*clamp((end-start)*5,0,1);
        const tip=name==='saber'&&models.ref_gm79?scale(flexBlade(models.ref_gm79,{p,r},swing,step).tip,size):name==='axe'?[0,4,17*size]:[0,(name==='sword'?36:25)*size,0];
        rays.push([p,move(p,r,tip)]);
      }
      draws.at(-1).trail={name,rays,alpha:clamp((.96-t)*4,0,1)*clamp((end-start)*9,0,1)};
    }
  }
  if(outMuzzle&&muzzle)[outMuzzle.x,outMuzzle.y,outMuzzle.z]=muzzle;
}


const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
const scale=(v,s)=>v.map(x=>x*s);
const unit=v=>scale(v,1/Math.hypot(...v));
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];

// Solve an elbow in the plane of the shoulder, weapon socket and an outward pole.
// Both fists share the weapon's recoil and reload transform, even when airborne.
function holdGun(joints,bones,aim,gun,side,socket){
  const l=side<0?'R':'L';
  const upper='upperArm'+l, lower='forearm'+l, hand='hand'+l;
  const shoulder=joints['shoulder'+l].p;
  const target=move(gun.p,gun.r,socket);
  const a=Math.abs(bones[lower][1][0]-bones[upper][1][0]);
  const b=Math.abs(bones[hand][1][0]-bones[lower][1][0])+1.55;
  const direction=minus(target,shoulder), axis=unit(direction);
  const d=clamp(Math.hypot(...direction),Math.abs(a-b)+.001,a+b-.001);
  const along=(a*a-b*b+d*d)/(2*d);
  const pole=move([0,0,0],rot(aim),[side*.85,-.46,-1]);
  const bend=unit(minus(pole,scale(axis,dot(axis,pole))));
  const elbow=shoulder.map((x,i)=>x+along*axis[i]+Math.sqrt(Math.max(0,a*a-along*along))*bend[i]);
  const normal=unit(cross(axis,bend));
  function orientation(v){
    const x=scale(unit(v),side), y=unit(cross(normal,x));
    return [...x,...y,...cross(x,y)];
  }
  const arm=orientation(minus(elbow,shoulder));
  const forearm=orientation(minus(target,elbow));
  joints[upper]={p:shoulder,r:arm};
  joints[lower]={p:elbow,r:forearm};
  joints[hand]={p:move(elbow,forearm,minus(bones[hand][1],bones[lower][1])),r:forearm};
}



// Retarget only rotations. Bind-space translations, root motion and IK legs
// always belong to the receiving chassis, including during the original GM draw.
function applyClassicRig(state,models,id,input){
  const {joints:j,equipment:e}=state;
  const {bones}=models[id].inspection;
  const gm=models.ref_gm79, rx=id==='ref_rx78';
  const {template,time=0,aimYaw=input.legYaw??half,recoil=0}=input;
  const mount=(point)=>move(j.backpack.p,j.backpack.r,minus(point,bones.backpack[1]));
  const atRack=(side)=>mount([side*(rx?3:2.9)*1.46,-(rx?2.9:2.7)*1.46,(rx?27.5:27.3)*1.46]);
  if(template!=null && gm){
    const draw=template===3;
    // Compress the prolonged middle hold of 03, retaining its draw and return.
    const u=time%4;
    const clock=draw?(u<1.6?u:u<2.4?1.6+(u-1.6)*8.5:8.4+(u-2.4)):time;
    gm.evalPose(template,template===2&&input.live?3.5:clock);
    const mats=gm.jointMats;
    const axis=(k,c)=>[0,2,1].map(i=>mats[k*16+c*4+i]);
    const kick=draw?0:recoil;
    const root=rot(aimYaw-half,(input.pitch||0)*.45-(input.dash||0)*.27+.04*kick);
    const orient=(k,r=root)=>[0,2,1].flatMap(c=>move([0,0,0],r,unit(axis(k,c))));
    const place=(name,r)=>{
      const [parent,p]=bones[name];
      j[name]={r,p:move(j[parent].p,j[parent].r,minus(p,bones[parent][1]))};
    };
    place('torso',orient(4));
    place('backpack',j.torso.r);
    place('head',orient(6));
    for(const [side,shoulder,upper,lower,hand] of [['L',15,8,9,10],['R',22,17,18,19]]){
      const aim=side==='R'&&kick?rot(aimYaw-half,.1*kick):root;
      place('shoulder'+side,orient(shoulder));
      place('upperArm'+side,orient(upper));
      place('forearm'+side,orient(lower,aim));
      place('hand'+side,orient(hand,aim));
    }
    const grip=(side)=>move(j['hand'+side].p,j['hand'+side].r,[(side==='L'?1:-1)*(rx?1.56:1.83),0,-.14]);
    if(draw){
      delete e.saber;
      delete e.shield;
      // Keep the six beam joints and their original skin weights. Rebase the
      // deformed mesh from the moving hilt onto the retargeted left fist.
      const scale=16.4*1.46;
      const center=[2.9,27.3,-2.7].map(x=>x/16.4);
      const offset=[0,1,2].map(i=>-center.reduce((t,v,c)=>t+v*mats[23*16+c*4+i],mats[23*16+12+i]));
      const r=orient(23);
      const p=move(grip('L'),r,[.12,0,.56]);
      const held=smooth(clamp(Math.min((clock-.45)/.24,(9.5-clock)/.35),0,1));
      const rack=atRack(1);
      const hilt=rack.map((x,i)=>x+(p[i]-x)*held);
      e.hilt={p:hilt,r:held>0?r:j.backpack.r};
      if(held>0){
        e.beam={p:hilt,r:root,mesh:{isTexMesh:true,isSkinned:true,detailLevel:0,
          parts:[{...gm.parts.at(-1),baseColor:[1,.18,.62,1],forceEmissive:1}],
          jointMats:mats,normOffset:offset,normScale:scale}};
      }
      state.muzzle=null;
      return;
    }
    const gun=orient(19,rot(aimYaw-half,.1*kick+(input.pitch||0)*.45-(input.dash||0)*.27));
    const r=[...gun.slice(6).map(x=>-x),...gun.slice(0,3).map(x=>-x),...gun.slice(3,6)];
    const p=grip('R');
    delete e.rifle;
    e[input.spray?'spray':'rifle']={p,r};
    state.muzzle=move(p,r,input.spray?[0,8.4,2.65]:[0,17.8,3.8]);
    const shield=orient(14);
    e.shield={p:grip('L'),r:[...shield.slice(6),...shield.slice(0,6)]};
  }
  if(rx){
    e.stowed={p:mount([0,0,0]),r:j.backpack.r};
    if(!e.saber)e.hilt={p:atRack(-1),r:[...j.backpack.r.slice(0,3),...j.backpack.r.slice(6),...j.backpack.r.slice(3,6).map(x=>-x)]};
  }else if(!e.saber)e.hilt={p:atRack(1),r:j.backpack.r};
}


// Use only GM 03's six weighted blade joints. Cancel its left-hand motion by
// constructing a local frame at the emitter, then mount onto the common hilt.
const bladeFrames=new WeakMap();
function bladeFrame(gm,index){
  if(!bladeFrames.has(gm))bladeFrames.set(gm,[]);
  const frames=bladeFrames.get(gm);
  if(frames[index])return frames[index];
  gm.evalPose(3,8.5-7.3*index/48);
  const m=gm.jointMats;
  const point=(j,x,y,z)=>[0,1,2].map(i=>m[16*j+i]*x+m[16*j+i+4]*y+m[16*j+i+8]*z+m[16*j+i+12]);
  const origin=point(23,2.9/16.4,27.3/16.4,-2.7/16.4);
  const axis=unit(minus(point(24,.15398,1.57017,-.16601),origin));
  const tip=minus(point(29,.151384,1.56049,-.16604),origin);
  const normal=unit(cross(axis,tip));
  const side=cross(normal,axis);
  // Shader converts Y-up to Z-up after skinning. Only copy blade transforms.
  const jointMats=new Float32Array(m.length);
  for(let j=24;j<=29;j++){
    for(let c=0;c<4;c++){
      const k=16*j+4*c;
      const v=c===3?minus(m.slice(k,k+3),origin):m.subarray(k,k+3);
      jointMats.set([dot(side,v),dot(normal,v),dot(axis,v),c===3?1:0],k);
    }
  }
  const normScale=20.6;
  const mesh={isTexMesh:true,isSkinned:true,detailLevel:0,jointMats,normScale,normOffset:[0,0,0],
    parts:[{...gm.parts.at(-1),baseColor:[1,.18,.62,1],forceEmissive:1}]};
  return frames[index]={mesh,tip:scale([dot(side,tip),dot(axis,tip),0],normScale)};
}
function flexBlade(gm,hilt,t,step){
  const hit=strikes[step].hit;
  const bend=smooth(clamp(1-Math.abs(t-hit)/.31,0,1));
  const {mesh,tip}=bladeFrame(gm,Math.round(48*bend));
  const theta=[.56,Math.PI+.52,1.19][step];
  const roll=rot(0,0,theta);
  const r=[0,3,6].flatMap(i=>move([0,0,0],hilt.r,roll.slice(i,i+3)));
  return {mesh,r,p:hilt.p,tip:move([0,0,0],roll,tip)};
}
