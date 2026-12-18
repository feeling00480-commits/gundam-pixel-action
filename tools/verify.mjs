import {loadSkinnedGlb,loadCombatRig} from '../src/rigged_glb.js';
import fs from 'node:fs';
import assert from 'node:assert/strict';
globalThis.fetch=async url=>({ok:true,arrayBuffer:()=>fs.readFileSync(url).buffer});
globalThis.createImageBitmap=async()=>({});
const gl=new Proxy({bufferData(_,v){assert(v.every(Number.isFinite))}},{get:(obj,k)=>obj[k]??(()=>({}))});
const models={};
for(const id of ['zaku','char','gouf','gm','gundam','saber','ref_gm79','ref_rx78']){
 const fn=id==='saber'||id==='ref_gm79'?loadSkinnedGlb:loadCombatRig;
 const file={saber:'ref_rx78_saber',ref_gm79:'ref_gm79',ref_rx78:'ref_rx78_rifle'}[id]||'hero_'+id;
 const model=await fn(gl,'assets/models/'+file+'.glb',{bindId:id});
 models[id==='saber'?'refRx78Saber':id]=model;
 const {bones,limbs,gear}=model.inspection;
 assert.equal(Object.keys(limbs).length,id==='saber'?0:18);
 for(const key of Object.keys(bones)) assert(limbs[key].parts.length);
 console.log(id,Object.keys(limbs).length,Object.keys(gear))
}


import {pose,drawMotion} from '../src/motion.js';
import {skeleton} from '../src/bind.js';
import {transformVec3} from '../src/math.js';
function at({p,r},v){
 const {x,y,z}=transformVec3(r,...v);
 return [x+p[0],y+p[1],z+p[2]];
}
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
let maxGap=0,poses=0,maxHeight=0;
for(const id of ['zaku','gm','gouf','gundam']){
 const bones=skeleton(id);
 for(let i=0;i<240;i++)for(const clip of ['gun','walk','reverse','fly','dash','strike','strike1','strike2','airDash','bazooka','asr','reload']){
   const t=i/240, stride=2*Math.PI*t, heavy=['bazooka','asr'].includes(clip)?clip:null;
   const strike=clip.startsWith("strike");
   const input={combo:Number(clip.slice(6))||0,time:t,stride,legYaw:stride,aimYaw:stride+1.2,
     speed:clip==='walk'||clip==='reverse'?122:0,reverse:clip==='reverse'?-1:1,
     roll:.2*Math.cos(stride),pitch:-.34*Math.sin(stride),
     recoil:clip==='reload'?0:1.4*t,reload:clip==='reload'?1:0,
     air:clip==='fly'||clip==='airDash'?1:0,dash:clip==='dash'||clip==='airDash'?1:0,
     heavy,launcher:heavy==='bazooka',weapon:strike?2:1,swing:strike?t:0};
   const {joints,equipment,muzzle}=pose(id,bones,input);
   if(strike){
     const blade=equipment.axe||equipment.saber||equipment.sword;
     assert.deepEqual(pose(id,bones,input,true),blade);
   }
   poses++;
   for(const [name,{p,r}] of Object.entries(joints)){
     assert([...p,...r].every(Number.isFinite));
     const [parent,pivot]=bones[name];
     if(parent)assert(Math.abs(dist(p,joints[parent].p)-dist(pivot,bones[parent][1]))<1e-5,name);
   }
   if(muzzle)assert(muzzle.every(Number.isFinite));
   if(id==='gm')assert(equipment.shield);
   if(!input.air&&!input.dash){
     const floor=Math.min(...['footL','footR'].map(name=>joints[name].p[2]-bones[name][1][2]));
     maxHeight=Math.max(maxHeight,Math.abs(floor));
   }
   if(id==='zaku'&&!strike){
     const gun=equipment[heavy||'gun'];
     const front=heavy==='bazooka'?[1.65,4.4,0]:heavy?[.4,8.8,.35]:[.5,8.7,-.24];
     const grip=gun.p; // Current heavy meshes already use the grip as their origin.
     maxGap=Math.max(maxGap,dist(grip,at(joints.handR,[-1.55,0,0])),
       dist(at({p:grip,r:gun.r},front),at(joints.handL,[1.55,0,0])));
   }
 }
}
console.log({poses,maxGap,maxHeight});
assert(maxGap<.01);
assert(maxHeight<.01);
for(const id of ['ref_gm79','ref_rx78'])for(const template of [0,1,2,3,undefined]){
 if(template===3&&id==='ref_rx78')continue;
 for(let i=0;i<240;i++){
   const draws=[],t=i/240;
   drawMotion(draws,models,id,{template,time:t*10,spray:id==='ref_gm79'&&i%2,
     weapon:template==null||template===3?2:1,swing:template==null?t:-1,
     combo:i%3,stride:t*10,speed:70,legYaw:t*6,dash:t,air:t});
   assert(draws.length>= (template===3?19:20));
   for(const d of draws){
     assert([d.x,d.y,d.z,...d.rot,...(d.mesh.normOffset||[])].every(Number.isFinite));
     if(d.trail)assert(d.trail.rays.flat(2).every(Number.isFinite));
   }
 }
}
console.log('Classic rigs: 2160 frames verified');
for(const id of ['zaku','char','gm','gundam','ref_gm79','ref_rx78']){
  const zeon=id==='char'||id==='zaku';
  const draws=[];
  drawMotion(draws,models,id,{weapon:1,template:id.startsWith('ref_')?2:undefined,live:true});
  assert.equal(draws.some(d=>d.mesh.ironGun),zeon);
  if(id.startsWith('ref_')) assert(draws.some(d=>d.mesh===models.ref_gm79.inspection.gear.shield));
  for(let combo=0;combo<3;combo++){
    const cuts=[];
    drawMotion(cuts,models,id,{weapon:2,swing:.48,combo});
    const trail=cuts.find(d=>d.trail)?.trail;
    assert.equal(trail.name,zeon?'axe':'saber');
    assert(trail.rays.flat(2).every(Number.isFinite));
    if(!zeon)assert(cuts.find(d=>d.mesh.isSkinned).mesh.jointMats.every(Number.isFinite));
  }
}
console.log('Shared saber and iron gun verified');
