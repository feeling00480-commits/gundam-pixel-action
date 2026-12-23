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
  const gouf=id==='gouf', hoverMs=id==='dom'||id==='kampfer';
  const zaku=id==='zaku'||hoverMs, blade=weapon===2||gouf;
  const twinBaz=id==='kampfer'&&!blade&&input.heavy==='bazooka';
  const twinFaust=id==='kampfer'&&!blade&&input.heavy==='asr';
  const domBaz=id==='dom'&&!blade;
  const guncannon=id==='guncannon';
  const gcCannon=guncannon&&!blade&&input.heavy==='bazooka';
  const goufWhip=gouf&&whip>0;
  const federation=!zaku&&!gouf&&!blade&&!launcher&&!guncannon;
  const efsfBaz=federation&&input.heavy==='bazooka';
  const efsfCan=federation&&input.heavy==='asr';
  const [turn,bow,bank,sweep,arm,elbow,edge,elevation,spread,drive]=
    blade&&swing>=0?sampleCut(combo,swing):rest;
  const moveBlend=clamp(speed/60,0,1)*(1-air)*(1-dash)*(1-Math.min(1,spread));
  const walk=hoverMs?0:moveBlend;
  const glide=hoverMs?moveBlend:0;
  const sn=Math.sin(stride), cs=Math.cos(stride)*reverse;
  const breath=hoverMs?(.55*Math.sin(time*3.6)+1.6*glide):(.18*(1-walk)*Math.sin(time*2.15));
  const drop=id==='dom'
    ?(0.45+glide*0.55+impact*.35+landing*1.2+dash*0.65+Math.abs(drive)*0.8)
    :hoverMs
    ?(2.1+glide*1.35+impact*.6+landing*2.2+dash*1.4+Math.abs(drive)*1.8)
    :(.7+walk*(.4+1.25*sn*sn)+impact*.84+landing*3.15+dash*1.45+Math.abs(drive)*2.45);
  const pelvis=move([x,y,z],rot(base),[-cs*walk*.85,0,pivot('pelvis')[2]-drop+breath]);
  joint('pelvis',rot(base),pelvis);
  if(!bladeOnly)for(const s of [-1,1]){
    const l=s>0?'L':'R';
    const thigh='thigh'+l, shin='shin'+l, foot='foot'+l;
    const flight=air*(1-dash), grounded=(1-air)*(1-dash);
    if(id==='dom'){
      // MS-09 Dom's legs are already sculpted in its iconic hover-glide crouch!
      // Keep thigh & shin at the exact same rotation (0 knee split!), tilted gently inward (+s*0.13) for a tighter stance.
      const tilt = -0.16*flight - 0.12*dash;
      const tuck = s * 0.13;
      joint(thigh, rot(base, tilt, tuck));
      joint(shin,  rot(base, tilt - 0.10*flight, tuck));
      joint(foot,  rot(base - s*0.04, -0.22*flight - dash*(s<0?.45:.18) - glide*.06, tuck * 0.5));
      continue;
    }
    const a=pivot(thigh)[2]-pivot(shin)[2], b=pivot(shin)[2]-pivot(foot)[2];
    const lift=hoverMs?(glide*1.2):Math.max(0,s*cs)**1.55*3.6*walk;
    const advance=hoverMs
      ?(glide*(s>0?2.8:-3.6)+flight*(s*3.2-2)+dash*(s>0?4:-9)+grounded*s*drive*5.5)
      :(sn*s*walk*7.7+flight*(s*4-2)+dash*(s>0?5:-12)+grounded*s*drive*7);
    const clearance=lift+flight*(3.6+s*1.35+vertical*.65)+dash*(s>0?9:4);
    // Solve in a tilted plane to separate the boots without stretching either leg (heroic Gunpla A-stance + outward toe-out!).
    const stance=grounded*(id==='dom'?.022:hoverMs?.075:gouf?(.22-walk*.04):(.105-walk*.032));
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
    const toeOut=-s*(grounded*(hoverMs?.16:(.24-walk*.08)));
    joint(foot,rot(base+toeOut+s*.16*dash,-.36*flight-dash*(s<0?.82:.28)-glide*.12));
  }
  if(gouf && walk < 0.05 && !air && !dash && swing < 0){
    // User-tuned Blender 5.3 exact Gouf Custom wide non-clipping leg stance (lifted +1.445 Z so soles rest flush at Z=0.0!)
    const mul3=(a,b)=>[
      a[0]*b[0]+a[3]*b[1]+a[6]*b[2], a[1]*b[0]+a[4]*b[1]+a[7]*b[2], a[2]*b[0]+a[5]*b[1]+a[8]*b[2],
      a[0]*b[3]+a[3]*b[4]+a[6]*b[5], a[1]*b[3]+a[4]*b[4]+a[7]*b[5], a[2]*b[3]+a[5]*b[4]+a[8]*b[5],
      a[0]*b[6]+a[3]*b[7]+a[6]*b[8], a[1]*b[6]+a[4]*b[7]+a[7]*b[8], a[2]*b[6]+a[5]*b[7]+a[8]*b[8],
    ];
    joints.pelvis.p[2] += 1.445;
    const baseR=rot(base);
    const pp=joints.pelvis.p;
    const setLeg=(k, dp, lr)=>{ joints[k]={p:move(pp, baseR, dp), r:mul3(baseR, lr)}; };
    setLeg('thighR', [-3.4153, 0.0,     0.0    ], [ 0.95075, 0.16418,-0.26291,-0.07676, 0.94649, 0.31347, 0.30031,-0.27785, 0.91248]);
    setLeg('shinR',  [-6.0038, 2.3068, -6.6778 ], [ 0.95252, 0.18509,-0.24174,-0.22725, 0.96062,-0.15991, 0.20262, 0.20726, 0.95707]);
    setLeg('footR',  [-8.7419, 1.7164,-20.7446 ], [ 0.93561, 0.35304, 0.0,    -0.35304, 0.93561, 0.0,     0.0,     0.0,     1.0    ]);
    setLeg('thighL', [ 4.0714, 0.0,     0.0    ], [ 0.94646,-0.17261, 0.27279, 0.08249, 0.94630, 0.31258,-0.31210,-0.27334, 0.90988]);
    setLeg('shinL',  [ 6.0038, 2.3068, -6.6778 ], [ 0.94688,-0.25936, 0.19013, 0.28874, 0.94597,-0.14755,-0.14159, 0.19461, 0.97061]);
    setLeg('footL',  [ 8.4060, 1.9703,-20.7446 ], [ 0.97134,-0.23770, 0.0,     0.23770, 0.97134, 0.0,     0.0,     0.0,     1.0    ]);
  }

  const goufMeleeGuard=gouf&&weapon===2&&swing<0&&!goufWhip;
  const meleeReady=(blade&&!gouf&&swing<0)||goufMeleeGuard;
  const twist=(twinBaz||twinFaust||gcCannon)?0:domBaz?.14:(zaku&&!blade)?.62:efsfCan?.48:efsfBaz?.12:goufWhip?-.24:meleeReady?.26:turn;
  const lean=pitch*.65-.47*dash-.1*air-.19*landing+bow+.05*recoil-(goufWhip?.10:0)-(hoverMs?glide*.18:0);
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
    joint('shoulder'+l,rot(aim+twist,lean,id==='zaku'?s*1.32:0));
    joint('upperArm'+l,rot(yaw,upper-.28*dash,s*half-flare));
    joint('forearm'+l,rot(foreYaw,lower,s*half-lowerFlare));
    const wrist=joint('hand'+l,rot(foreYaw,lower,s*half-lowerFlare));
    const reach={ref_gm79:1.83,ref_rx78:1.56,gm:1.95,zaku:1.55,gouf:1.85,gundam:2,dom:0.9,kampfer:0.92,guncannon:1.6}[id]??1.8;
    const grip=id==='kampfer'
      ? move(wrist,joints['hand'+l].r,[s*0.92,-3.22,1.24])
      : id==='dom'
      ? move(wrist,joints['hand'+l].r,[s*0.89,-0.19,0.30])
      : move(wrist,joints['hand'+l].r,[s*reach,0,id==='gm'?-.72:-.28]);
    if(whipping){
      muzzle=move(wrist,joints.handR.r,[-2.6,0,-.2]);
    }
    if(guard&&!zaku&&!guncannon){
      const r=rot(foreYaw,lower-half);
      equipment.shield={p:id.startsWith('ref_')?grip:move(wrist,r,[1.5,-2,0]),r};
    }
    if(cutting&&!guncannon){
      const name=nameForBlade(id);
      const zBlade=id==='zaku'||id==='dom';
      equipment[name]={p:grip,r:rot(aim+edge,elevation-(zBlade?half:0))};
    }
    if(bladeOnly)return equipment[nameForBlade(id)];
    if(firing&&!gcCannon){
      const name=gouf?'gatling':zaku?'gun':launcher?'supplyLauncher':'rifle';
      const r=goufMeleeGuard?rot(foreYaw,lower-half):rot(yaw,.055*kick-.5*reload+.5*balance);
      equipment[name]={p:grip,r};
      const tip={gun:[0,21.3,1.9],rifle:[.1,13.1,2.5],supplyLauncher:[0,4.3,6.8],gatling:[5.85,25.9,5.15]}[name];
      if(!goufWhip)muzzle=move(grip,r,tip);
    }
  }
  if(gouf && swing < 0 && !goufWhip){
    // User-tuned Blender 5.3 exact Gouf Custom right sword-arm & Heat Sword pose (relative to torso.p & aimYaw!)
    const mul3=(a,b)=>[
      a[0]*b[0]+a[3]*b[1]+a[6]*b[2], a[1]*b[0]+a[4]*b[1]+a[7]*b[2], a[2]*b[0]+a[5]*b[1]+a[8]*b[2],
      a[0]*b[3]+a[3]*b[4]+a[6]*b[5], a[1]*b[3]+a[4]*b[4]+a[7]*b[5], a[2]*b[3]+a[5]*b[4]+a[8]*b[5],
      a[0]*b[6]+a[3]*b[7]+a[6]*b[8], a[1]*b[6]+a[4]*b[7]+a[7]*b[8], a[2]*b[6]+a[5]*b[7]+a[8]*b[8],
    ];
    const aimR=rot(aim+twist, lean, bank+roll*.65);
    const tp=joints.torso.p;
    const setArm=(k, dp, lr)=>{ joints[k]={p:move(tp, aimR, dp), r:mul3(aimR, lr)}; };
    setArm('upperArmR', [-8.4532, 0.0,    9.2395], [ 0.43079,-0.22424, 0.87415,-0.85246, 0.21682, 0.47572,-0.29621,-0.95011,-0.09775]);
    setArm('forearmR',  [-12.1743,0.2969, 1.9411], [ 0.48719,-0.28515, 0.82543, 0.86911, 0.06592,-0.49020, 0.08537, 0.95621, 0.27995]);
    setArm('handR',     [-14.2076,1.5563,-1.7905], [ 0.20692, 0.13457, 0.96906,-0.74712, 0.66124, 0.06771,-0.63167,-0.73801, 0.23736]);
    equipment.sword={p:move(tp, aimR, [-14.1165, 1.3331, -3.3962]), r:mul3(aimR, [0.13301,0.98865,-0.06983, -0.95471,0.10889,-0.27689, -0.26614,0.10349,0.95836])};
  }
  if(guncannon&&blade){
    // RX-77-2 Guncannon: Bare-handed 3-hit Boxing / Power-Punch Melee (never overwrite torso after shoulders so joints stay 100% locked!)
    if(swing>=0){
      const punch = Math.sin(Math.PI * clamp(swing * 1.15, 0, 1));
      const isLeft = combo === 1;
      const isUpper = combo === 2;
      const pSide = isLeft ? 'L' : 'R';
      const oSide = isLeft ? 'R' : 'L';
      const ps = isLeft ? 1 : -1;
      const os = -ps;
      joint('upperArm'+pSide, rot(aim - ps*0.18*punch, (isUpper ? 0.25 + 1.45*punch : 0.35 + 1.15*punch), ps*half - ps*0.18));
      joint('forearm'+pSide,  rot(aim - ps*0.12*punch, (isUpper ? 1.65 + 0.45*punch : 1.72 - 0.18*punch), ps*half - ps*0.08));
      joint('hand'+pSide,     rot(aim - ps*0.12*punch, (isUpper ? 1.65 + 0.45*punch : 1.72 - 0.18*punch), ps*half - ps*0.08));
      joint('upperArm'+oSide, rot(aim + os*0.15, 0.45 - 0.30*punch, os*half - os*0.24));
      joint('forearm'+oSide,  rot(aim + os*0.30, 1.70 - 0.15*punch, os*half - os*0.14));
      joint('hand'+oSide,     rot(aim + os*0.30, 1.70 - 0.15*punch, os*half - os*0.14));
    }else{
      // Bare-handed boxing guard stance
      for(const s of [-1, 1]){
        const l = s>0?'L':'R';
        joint('upperArm'+l, rot(aim + s*0.15, 0.55, s*half - s*0.22));
        joint('forearm'+l,  rot(aim + s*0.35, 1.75, s*half - s*0.12));
        joint('hand'+l,     rot(aim + s*0.35, 1.75, s*half - s*0.12));
      }
    }
  }else if(gcCannon){
    // RX-77-2 Guncannon: Twin 240mm Shoulder Cannons braced firing stance (keep shoulders locked to torso!)
    for(const s of [-1, 1]){
      const l = s>0?'L':'R';
      joint('upperArm'+l, rot(aim, 0.12 - 0.14*recoil, s*half - s*0.28));
      joint('forearm'+l,  rot(aim, 1.25 - 0.10*recoil, s*half - s*0.18));
      joint('hand'+l,     rot(aim, 1.25 - 0.10*recoil, s*half - s*0.18));
    }
    delete equipment.rifle;
    muzzle = move(joints.torso.p, joints.torso.r, [0, 9.5, 14.5]);
  }else if(twinBaz){
    // MS-18E Kampfer: Both forearms bent HIGH UP to shoulder level; bazookas tucked cleanly back over shoulders with hands on grips!
    const bazPitch = -0.10 + 0.14*recoil - 0.05*walk - 0.08*dash;
    const r = rot(aim, bazPitch);
    for(const s of [-1, 1]){
      const l = s>0?'L':'R';
      joint('upperArm'+l, rot(aim, 0.48 - 0.12*recoil, s*half - s*0.14));
      joint('forearm'+l,  rot(aim, 2.24 - 0.10*recoil, s*half - s*0.08));
      joint('hand'+l,     rot(aim, 2.24 - 0.10*recoil, s*half - s*0.08));
    }
    const palmR = move(joints.handR.p, joints.handR.r, [-0.92, -3.22, 1.24]);
    const palmL = move(joints.handL.p, joints.handL.r, [ 0.92, -3.22, 1.24]);
    const pR = move(palmR, r, [ 0.6, 0.2, 3.15]);
    const pL = move(palmL, r, [-0.6, 0.2, 3.15]);
    delete equipment.gun;
    equipment.bazooka  = {p:pR, r};
    equipment.bazookaL = {p:pL, r};
    const mid = pR.map((v,i)=>(v+pL[i])*.5);
    muzzle = move(mid, r, [0, 18.0, 0]);
  }else if(twinFaust){
    // MS-18E Kampfer: Dual Sturm Fausts — one in EACH hand (round warheads pointing straight forward)!
    const r = rot(aim, 0.04*recoil - 0.05*walk - 0.08*dash);
    for(const s of [-1, 1]){
      const l = s>0?'L':'R';
      joint('upperArm'+l, rot(aim, 0.42 - 0.16*recoil, s*half - s*0.18));
      joint('forearm'+l,  rot(aim, 1.56 - 0.10*recoil, s*half - s*0.10));
      joint('hand'+l,     rot(aim, 1.56 - 0.10*recoil, s*half - s*0.10));
    }
    const palmR = move(joints.handR.p, joints.handR.r, [-0.92, -3.22, 1.24]);
    const palmL = move(joints.handL.p, joints.handL.r, [ 0.92, -3.22, 1.24]);
    delete equipment.gun;
    equipment.asr    = {p:move(palmR, r, [0, 2.8, 0.8]), r};
    equipment.faustL = {p:move(palmL, r, [0, 2.8, 0.8]), r};
    const mid = palmR.map((v,i)=>(v+palmL[i])*.5);
    muzzle = move(mid, r, [0, 12.0, 0.8]);
  }else if(guncannon&&!blade&&!gcCannon){
    // User-tuned Blender 5.3 exact RX-77-2 Guncannon Beam Rifle pose (1:1 relative to torso.p & aimYaw!)
    const mul3=(a,b)=>[
      a[0]*b[0]+a[3]*b[1]+a[6]*b[2], a[1]*b[0]+a[4]*b[1]+a[7]*b[2], a[2]*b[0]+a[5]*b[1]+a[8]*b[2],
      a[0]*b[3]+a[3]*b[4]+a[6]*b[5], a[1]*b[3]+a[4]*b[4]+a[7]*b[5], a[2]*b[3]+a[5]*b[4]+a[8]*b[5],
      a[0]*b[6]+a[3]*b[7]+a[6]*b[8], a[1]*b[6]+a[4]*b[7]+a[7]*b[8], a[2]*b[6]+a[5]*b[7]+a[8]*b[8],
    ];
    const baseR=rot(aim, .052*recoil-.28*reload-.06*walk-.1*dash);
    const aimR=rot(aim);
    const tp=joints.torso.p;
    const applyRel=(k, dp, lr, recScale=0.55)=>{
      joints[k]={p:move(tp, aimR, [dp[0], dp[1]-recoil*recScale, dp[2]]), r:mul3(baseR, lr)};
    };
    applyRel('upperArmR', [-7.6300, 0.0,    5.9400], [ 0.14944,-0.34832, 0.92539, 0.0,     0.93590, 0.35227,-0.98877,-0.05264, 0.13986]);
    applyRel('forearmR',  [-8.4848, 1.9924, 0.6468], [ 0.0,    -1.0,     0.0,     0.0,     0.0,     1.0,    -1.0,     0.0,     0.0    ]);
    applyRel('handR',     [-8.4848, 8.4124, 0.6468], [ 0.0,    -1.0,     0.0,     0.50087, 0.0,     0.86552,-0.86552, 0.0,     0.50087]);
    applyRel('upperArmL', [ 7.6300, 0.0,    5.9400], [ 0.27633, 0.06359,-0.95896, 0.11911, 0.98785, 0.09983, 0.95365,-0.14181, 0.26540], 0.12);
    applyRel('forearmL',  [ 9.2106, 0.3638, 0.4548], [ 0.10775, 0.89363,-0.43568, 0.05216, 0.43255, 0.90010, 0.99281,-0.11971, 0.0    ], 0.12);
    applyRel('handL',     [ 9.9024, 6.1008,-2.3423], [ 0.10775, 0.89363,-0.43568, 0.05216, 0.43255, 0.90010, 0.99281,-0.11971, 0.0    ], 0.12);
    const gR=mul3(baseR, [0.94712,0.08397,0.30971, 0.0,0.96516,-0.26167, -0.32089,0.24783,0.91412]);
    const gP=move(tp, aimR, [-8.0008, 6.6329-recoil*.86, 4.5506]);
    delete equipment.gun;
    equipment.rifle={p:gP, r:gR};
    muzzle=move(gP, gR, [0, 18.5, 0.8]);
  }else if(domBaz){
    // User-tuned Blender 5.3 exact MS-09 Dom Giant Bazooka pose (1:1 relative to torso.p & aimYaw!)
    const mul3=(a,b)=>[
      a[0]*b[0]+a[3]*b[1]+a[6]*b[2], a[1]*b[0]+a[4]*b[1]+a[7]*b[2], a[2]*b[0]+a[5]*b[1]+a[8]*b[2],
      a[0]*b[3]+a[3]*b[4]+a[6]*b[5], a[1]*b[3]+a[4]*b[4]+a[7]*b[5], a[2]*b[3]+a[5]*b[4]+a[8]*b[5],
      a[0]*b[6]+a[3]*b[7]+a[6]*b[8], a[1]*b[6]+a[4]*b[7]+a[7]*b[8], a[2]*b[6]+a[5]*b[7]+a[8]*b[8],
    ];
    const baseR=rot(aim, 0.10*recoil - 0.06*walk - 0.1*dash);
    const aimR=rot(aim);
    const tp=joints.torso.p;
    const applyRel=(k, dp, lr, recScale=0.55)=>{
      joints[k]={p:move(tp, aimR, [dp[0], dp[1]-recoil*recScale, dp[2]]), r:mul3(baseR, lr)};
    };
    applyRel('upperArmR', [-10.3577,-2.6388, 8.9538], [ 0.09983,-0.37003, 0.92364, 0.0,     0.92828, 0.37189,-0.99500,-0.03713, 0.09267]);
    applyRel('forearmR',  [-13.2584, 0.6282, 4.3563], [ 0.14966,-0.89477,-0.42070, 0.98334, 0.17908,-0.03108, 0.10315,-0.40904, 0.90667]);
    applyRel('handR',     [-12.6473, 8.1876,11.5044], [-0.84325, 0.12592,-0.52256, 0.53689, 0.15012,-0.83019,-0.02609,-0.98062,-0.19419]);
    applyRel('shoulderL', [ 10.3577, 1.4596, 8.5506], [ 0.99022, 0.12510, 0.06183,-0.13954, 0.88769, 0.43878, 0.0,    -0.44312, 0.89646], 0.15);
    applyRel('upperArmL', [ 10.3577,-0.5178, 9.9247], [ 0.27633, 0.06359,-0.95896, 0.11911, 0.98785, 0.09983, 0.95365,-0.14181, 0.26540], 0.15);
    applyRel('forearmL',  [ 12.9358, 0.5495, 0.9776], [ 0.32961, 0.89363,-0.30461,-0.45147, 0.43255, 0.78043, 0.82918,-0.11971, 0.54602], 0.15);
    applyRel('handL',     [ 14.7343, 7.6637,-1.6376], [ 0.49880, 0.74925,-0.43568, 0.24144, 0.36267, 0.90010, 0.83241,-0.55416, 0.0    ], 0.15);
    const gR=mul3(baseR, [1.0,0.0,0.0, 0.0,0.99820,-0.05996, 0.0,0.05996,0.99820]);
    const gP=move(tp, aimR, [-8.6824, 12.6330-recoil*1.05, 13.9174]);
    delete equipment.gun;
    equipment.gun={p:gP, r:gR};
    muzzle=move(gP, gR, [0, 20.0, 0.4]);
  }else if(id==='kampfer'&&!blade){
    // User-tuned Blender 5.3 exact Kampfer shotgun pose (1:1 relative to torso.p & aimYaw!)
    const mul3=(a,b)=>[
      a[0]*b[0]+a[3]*b[1]+a[6]*b[2], a[1]*b[0]+a[4]*b[1]+a[7]*b[2], a[2]*b[0]+a[5]*b[1]+a[8]*b[2],
      a[0]*b[3]+a[3]*b[4]+a[6]*b[5], a[1]*b[3]+a[4]*b[4]+a[7]*b[5], a[2]*b[3]+a[5]*b[4]+a[8]*b[5],
      a[0]*b[6]+a[3]*b[7]+a[6]*b[8], a[1]*b[6]+a[4]*b[7]+a[7]*b[8], a[2]*b[6]+a[5]*b[7]+a[8]*b[8],
    ];
    const baseR=rot(aim, .052*recoil-.28*reload-.06*walk-.1*dash);
    const aimR=rot(aim);
    const tp=joints.torso.p;
    const applyRel=(k, dp, lr)=>{
      joints[k]={p:move(tp, aimR, [dp[0], dp[1]-recoil*.65, dp[2]]), r:mul3(baseR, lr)};
    };
    applyRel('upperArmR', [-6.5354,-4.6657, 6.85],   [-0.29788,-0.89403, 0.33462, 0.55642, 0.12222, 0.82186,-0.77567, 0.43100, 0.46106]);
    applyRel('forearmR',  [-5.7073,-2.1803, 5.9197], [-0.31391,-0.89721, 0.31060, 0.54754, 0.09619, 0.83123,-0.77567, 0.43100, 0.46106]);
    applyRel('handR',     [-3.7265, 3.4811, 3.9598], [-0.31391,-0.89721, 0.31060, 0.54754, 0.09619, 0.83123,-0.77567, 0.43100, 0.46106]);
    applyRel('shoulderL', [ 6.3055, 5.6916, 6.85],   [ 0.81388, 0.58104, 0.0,    -0.58104, 0.81388, 0.0,     0.0,     0.0,     1.0    ]);
    applyRel('upperArmL', [ 6.5354, 4.6657, 6.85],   [-0.53469, 0.68177,-0.49929, 0.51761,-0.20281,-0.83123,-0.66797,-0.70289,-0.24445]);
    applyRel('forearmL',  [ 3.3928, 7.2805, 5.3258], [-0.88315, 0.45911,-0.09625,-0.08632, 0.04261, 0.99536, 0.46108, 0.88736, 0.00200]);
    applyRel('handL',     [-2.0581,12.8315, 3.6906], [-0.86470, 0.21771,-0.45264, 0.29237, 0.95094,-0.10115, 0.40842,-0.21980,-0.88594]);
    const gR=mul3(baseR, [0.97431,-0.22523,0.0, 0.22523,0.97431,0.0, 0.0,0.0,1.0]);
    const gP=move(tp, aimR, [-5.2089, 7.2895-recoil*.86, 2.7256]);
    delete equipment.gun;
    equipment.gun={p:gP, r:gR};
    muzzle=move(gP, gR, [0, 17.5, 1.2]);
  }else if(zaku&&!blade){
    const name=input.heavy||'gun', shoulder=name==='bazooka'||id==='dom';
    const center=joints.shoulderL.p.map((v,i)=>(v+joints.shoulderR.p[i])*.5);
    const r=rot(aim,.052*recoil-.28*reload-.06*walk-.1*dash);
    const offset = id==='kampfer'
      ? [-8.2, 8.8-recoil*.86, -3.2+.3*recoil]
      : id==='dom'
      ? [-7.6, 6.4-recoil*.86, 0.2]
      : [shoulder?-5.6:-3.75, 4.35-recoil*.86, shoulder?-.35:-5.1+.4*recoil];
    const p=move(center,rot(aim),offset);
    const gun={p,r};
    const front=id==='kampfer'?[0.8,5.4,-0.6]:id==='dom'?[2.0,5.2,-1.2]:shoulder?[1.65,4.4,0]:name==='asr'?[.4,8.8,.35]:[.5,8.7,-.24];
    // Draw the stock closer during extreme lean so neither arm exceeds its reach.
    const limit=Math.abs(pivot("handL")[0]-pivot("upperArmL")[0])+1.54;
    if(id!=='kampfer'){
      for(const [jointName,socket] of [["shoulderL",front],["shoulderR",[0,0,0]]]){
        const delta=minus(move(p,r,socket),joints[jointName].p);
        const length=Math.hypot(...delta);
        if(length>limit)for(let i=0;i<3;i++)p[i]-=delta[i]*(1-limit/length);
      }
    }
    holdGun(joints,bones,aim,gun,-1,id==='kampfer'?[0,-1.2,-0.8]:[0,0,0]);
    holdGun(joints,bones,aim,gun,1,front);
    delete equipment.gun;
    equipment[name]=gun;
    muzzle=move(p,r,id==='kampfer'?[0,17.5,1.2]:shoulder?[0,22.8,3.1]:name==='asr'?[0,41.0,2.65]:[0,21.3,1.9]);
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
    if(mesh)draws.push({mesh,shin,x:p[0],y:p[1],z:p[2],rot:r,hitFlash:input.hitFlash||0,rigTint:input.rigTint||null});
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
    const ownGear = models[id]?.inspection?.gear;
    const source=name==='shield'&&id==='ref_rx78'?'ref_gm79':id==='char'?'zaku':name==='rifle'&&id==='ref_gm79'?'ref_rx78':(name==='saber'&&id!=='dom')?'refRx78Saber':id==='gm'||name==='supplyLauncher'?'gundam':id;
    const gear=models[source]?.inspection?.gear;
    const kampferGear = id==='kampfer' && name!=='saber' ? ((name==='bazooka'||name==='bazookaL')?ownGear?.bazooka:(name==='asr'||name==='faustL')?ownGear?.faust:ownGear?.[name]) : null;
    const domGear = id==='dom' ? ownGear?.[name] : null;
    const mesh=kampferGear??domGear??models.heavy?.[name]??(name==='efsfBazooka'?models.heavy?.bazooka:null)??gear?.[id==='gm'&&name==='shield'?'gmShield':name];
    if(name==='saber' && id!=='dom' && input.swing>=0 && models.ref_gm79 && mesh){
      draw({...mesh,parts:mesh.parts.filter(part=>!part.forceEmissive)},j);
      const beam=flexBlade(models.ref_gm79,j,input.swing,input.combo||0);
      draw(beam.mesh,beam);
    }else draw(j.mesh??mesh,j);
  }
  if(!input.isGhost && input.swing>.16 && input.swing<.96 && (equipment.saber||equipment.sword||equipment.axe)){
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
  const {mesh,tip}=bladeFrame(gm,Math.round(24*bend));
  const theta=[.56+Math.PI,.52,1.19+Math.PI][step];
  const roll=rot(0,0,theta);
  const r=[0,3,6].flatMap(i=>move([0,0,0],hilt.r,roll.slice(i,i+3)));
  return {mesh,r,p:hilt.p,tip:move([0,0,0],roll,tip)};
}
