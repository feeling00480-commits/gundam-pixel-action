import fs from 'node:fs';
import {components,bind,skeleton} from '../src/bind.js';
export function get(id){
const b=fs.readFileSync('assets/models/'+(id==='saber'?'ref_rx78_saber':'hero_'+id)+'.glb'),end=20+b.readUInt32LE(12),j=JSON.parse(b.subarray(20,end));
function read(i){let a=j.accessors[i],v=j.bufferViews[a.bufferView],T=({5126:Float32Array,5125:Uint32Array,5123:Uint16Array,5121:Uint8Array})[a.componentType];return new T(b.buffer,b.byteOffset+end+8+(v.byteOffset||0)+(a.byteOffset||0),a.count*({SCALAR:1,VEC2:2,VEC3:3,VEC4:4})[a.type])}

const materials=j.materials.map((m,i)=>{
  const p=m.pbrMetallicRoughness;
  if(id==='saber'&&i===1)return {color:[1,.06,.52,1]};
  if(!p.baseColorTexture)return {color:p.baseColorFactor};
  const img=j.images[j.textures[p.baseColorTexture.index].source],v=j.bufferViews[img.bufferView];
  const start=end+8+(v.byteOffset||0);
  const path='review/'+id+i+'.png';
  fs.writeFileSync(path,b.subarray(start,start+v.byteLength));
  return {path};
});
const bound=bind(id,components(id,j,read));

const parts=bound.map(({id,name,m,v})=>({
  id,name,m,points:v.map(({p,uv})=>[...p,...uv])
}));
return {materials,bones:id==='saber'?{}:skeleton(id),parts};
}
const data={};
for(const id of ['zaku','gouf','gm','gundam','saber'])data[id]=get(id);
fs.writeFileSync('review/source.json',JSON.stringify(data));


import {pose} from '../src/motion.js';
const poses={};
for(const [label,id,params] of [
  ['gm-rifle','gm',{}],['gm-saber','gm',{weapon:2,swing:.28}],
  ['gm-supplyLauncher','gm',{launcher:true}],['zaku-gun','zaku',{}],
  ['zaku-flight','zaku',{air:1,pitch:-.25}],['gouf-slash','gouf',{swing:.34}],
  ['gundam-walk','gundam',{speed:90,stride:.8}]
]) poses[label]={id,...pose(id,data[id].bones,params)};
fs.writeFileSync('review/poses.json',JSON.stringify(poses));
