// Fourth cockpit mockup. All geometry uses half of the 2000 x 380 drawing units.
// Keep vector outlines and type at the display's native resolution.
const SIDE = .4, SLOPE = .09;
function layer(name) {
  const image = new Image();
  image.src = './assets/ui/cockpit-' + name + '.png';
  return image;
}
const frame = layer('frame');
const gauges = layer('gauges');

function polygon(ctx,points) {
  ctx.beginPath();
  for (const [x,y] of points) ctx.lineTo(x,y);
  ctx.closePath();
}

function label(ctx,value,x,y,size,color,width) {
  ctx.fillStyle = color;
  ctx.font = 'bold ' + size + 'px Consolas, monospace';
  ctx.fillText(value,x,y,width);
}

function wing(ctx,right,ratio,value,warning,time,baseAlpha=1) {
  ctx.save();
  if (right) {
    ctx.translate(1000,0);
    ctx.scale(-1,1);
  }
  // Slanted mask in the same x + 0.4*y coordinates as the six painted cells.
  // AP drains toward the outside, boost drains toward the radar.
  const u = 96 + 264 * (right ? 1-ratio : ratio);
  const from = right ? u : 96, to = right ? 360 : u;
  polygon(ctx,[[from,0],[to,0],[to-SIDE*190,190],[from-SIDE*190,190]]);
  ctx.clip();
  if (right) {
    ctx.translate(1000,0);
    ctx.scale(-1,1);
  }
  if (warning) ctx.globalAlpha = baseAlpha * (.68 + .32*Math.sin(time*12));
  ctx.drawImage(gauges,0,0,1000,190);
  ctx.restore();

  ctx.save();
  ctx.translate(right ? 705 : 295,38);
  ctx.rotate(right ? .09 : -.09);
  const ink = warning ? '#ff6756' : right ? '#ffcf80' : '#82ffe1';
  label(ctx,right ? 'THR' : 'AP',-24,0,14,ink,25);
  label(ctx,value,10,0,17,warning ? ink : '#efffff',43);
  ctx.restore();
}

function radar(ctx,time,contacts,warning) {
  const cx=500, cy=56.5, rx=83, ry=22;
  const angle=time*2.1;
  const ray = a => [cx+rx*Math.cos(a),cy+ry*Math.sin(a)];
  for(let i=0;i<12;i++){
    const a=angle-(12-i)*.068;
    polygon(ctx,[[cx,cy],ray(a),ray(a+.072)]);
    ctx.fillStyle='rgba(51,255,178,'+(.025*i)+')';
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(cx,cy);
  ctx.lineTo(...ray(angle));
  ctx.lineWidth=1.25;
  ctx.strokeStyle='#7dfcd1';
  ctx.stroke();
  for(const [letter,x,y] of [['N',500,30],['S',500,83],['W',406,57],['E',594,57]]){
    label(ctx,letter,x,y,11,'#b6fff0',10);
  }
  contacts(ctx,cx,cy,rx,ry);
  polygon(ctx,[[500,51],[504.5,60],[500,58.5],[495.5,60]]);
  ctx.fillStyle='#efffff';
  ctx.fill();
  if(warning) label(ctx,'!',608,42,15,'#ff7250',11);
}

// Offset both gauge edges by the same perpendicular distance, then intersect.
const sideU = 228 + 3*Math.hypot(1,SIDE);
const topY = x => 125.5 + 3*Math.hypot(1,SLOPE) - SLOPE*x;
const sideX = y => sideU - SIDE*y;
const cornerX = sideX(topY(0))/(1-SIDE*SLOPE);
const cornerY = topY(cornerX);
const outer=[[cornerX+5,topY(cornerX+5)],[347,topY(347)],[352,topY(352)+5],
  [352,157],[347,162],[sideX(162)+5,162],[sideX(157),157],[sideX(cornerY+5),cornerY+5]];
const inner=[[363,96.5],[492,96.5],[497,101.5],[497,157],[492,162],[363,162],[358,157],[358,101.5]];
const mirror = points => points.map(([x,y])=>[1000-x,y]);
const shapes=[outer,inner,mirror(inner),mirror(outer)];

function keycap(ctx,key,x,y,ink,active) {
  const mouse=['LMB','RMB','MMB'].includes(key);
  const half=mouse || key.length<3 ? 10 : Math.min(21,key.length*3.8);
  const dark='#0a1b29';
  ctx.save();
  ctx.translate(x,y);
  polygon(ctx,[[-half+3,-9],[half-3,-9],[half,-6],[half,6],[half-3,9],[-half+3,9],[-half,6],[-half,-6]]);
  ctx.fillStyle=active?ink:dark;
  ctx.fill();
  ctx.strokeStyle=ink;
  ctx.lineWidth=1.2;
  ctx.stroke();
  const fg=active?dark:ink;
  if(mouse){
    ctx.strokeStyle=fg;
    ctx.strokeRect(-4.5,-6,9,12);
    ctx.fillStyle=fg;
    ctx.fillRect(-4,-1,8,1);
    ctx.fillRect(key==='RMB'?0:key==='LMB'?-4:-1,-6,key==='MMB'?2:4,5);
  } else label(ctx,key,0,0,14,fg,half*2-2);
  ctx.restore();
}

function weapon(ctx,slot,i,art,baseAlpha=1) {
  const x=[267,427.5,572.5,733][i], y=i===0||i===3?130:124.5;
  const lit=slot.active||slot.autoLit;
  const ink=slot.warn?'#ff7867':slot.autoLit?'#ffcf70':lit?'#96ffff':'#aecad9';
  polygon(ctx,shapes[i]);
  const gradient=ctx.createLinearGradient(0,97,0,162);
  gradient.addColorStop(0,lit?'#244b5b':'#233645');
  gradient.addColorStop(1,lit?'#0b2836':'#0c1925');
  ctx.fillStyle=gradient;
  ctx.fill();
  if(lit){
    ctx.strokeStyle=ink+'44';
    ctx.lineWidth=4;
    ctx.stroke();
  }
  ctx.strokeStyle=lit||slot.warn?ink:'#5a798f';
  ctx.lineWidth=lit?1.8:1.3;
  ctx.stroke();
  const left=x-52;
  const val=slot.valMain;
  const width=Math.min(36,Math.max(19,val.length*8));
  const right=x+61-width/2;
  keycap(ctx,slot.id,left,y,ink,lit);
  const start=left+(!/^[LRM]MB$/.test(slot.id)&&slot.id.length>2?24:14);
  const end=right-width/2-4;
  if(art?.naturalWidth){
    const scale=Math.min((end-start)/art.naturalWidth,39/art.naturalHeight);
    const w=art.naturalWidth*scale, h=art.naturalHeight*scale;
    ctx.globalAlpha=baseAlpha * (slot.dim ? .24 : 1);
    ctx.drawImage(art,(start+end-w)/2,y-h/2,w,h);
    // Reinforce fine blueprint strokes at small display sizes.
    if(!slot.dim){
      ctx.globalAlpha=baseAlpha * (lit ? .8 : .45);
      ctx.drawImage(art,(start+end-w)/2,y-h/2,w,h);
    }
    ctx.globalAlpha=baseAlpha;
  }
  label(ctx,val,right,y,val==='∞'?20:16,ink,width);
  ctx.fillStyle='#344c5e';
  ctx.fillRect(x-61,152,122,3.5);
  ctx.fillStyle=ink;
  ctx.fillRect(x-61,152,122*Math.max(0,Math.min(1,slot.ratio)),3.5);
}

// Mobile Touch Mode: replaces the 4 weapon slots with a single wide recessed Wave & Kill Status Display!
const waveBay = [
  [cornerX + 5, topY(cornerX + 5)],
  [355, topY(355)],
  [363, 96.5],
  [637, 96.5],
  [645, topY(355)],
  [1000 - (cornerX + 5), topY(cornerX + 5)],
  [1000 - sideX(cornerY + 5), cornerY + 5],
  [1000 - sideX(157), 157],
  [1000 - (sideX(162) + 5), 162],
  [sideX(162) + 5, 162],
  [sideX(157), 157],
  [sideX(cornerY + 5), cornerY + 5],
];

function drawWaveStatusBay(ctx, info) {
  polygon(ctx, waveBay);
  const g = ctx.createLinearGradient(0, 96, 0, 162);
  g.addColorStop(0, '#1e3140');
  g.addColorStop(1, '#0b1824');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = '#5a798f';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const cy = 131;
  ctx.font = '900 22px Consolas, "Microsoft JhengHei", monospace';
  ctx.fillStyle = '#eef8ff';
  ctx.fillText(info.waveText, 272, cy, 130);

  ctx.font = '900 20px Consolas, "Microsoft JhengHei", monospace';
  ctx.fillStyle = '#ffd470';
  ctx.fillText(info.tierText, 405, cy, 108);

  // Crisp vertical divider ticks
  ctx.fillStyle = 'rgba(130, 168, 192, 0.42)';
  ctx.fillRect(344, 114, 2, 34);
  ctx.fillRect(466, 114, 2, 34);
  ctx.fillRect(634, 114, 2, 34);

  ctx.font = '900 21px Consolas, "Microsoft JhengHei", monospace';
  ctx.fillStyle = '#d4e8f6';
  ctx.fillText(info.killsText, 550, cy, 152);

  ctx.fillStyle = '#92f0ff';
  ctx.fillText(info.totalText, 718, cy, 148);
}

export function drawCockpit(ctx,cw,ch,ap,apRatio,boost,hot,time,slots,images,contacts,opts) {
  if(!frame.naturalWidth||!gauges.naturalWidth)return;
  const w = opts?.width || .70*Math.min(cw,960,ch*1.4);
  const cx = opts?.centerX ?? cw * 0.5;
  const baseAlpha = opts?.alpha ?? ctx.globalAlpha ?? 1;
  ctx.save();
  ctx.globalAlpha = baseAlpha;
  ctx.translate(cx - w/2, ch - w*.175);
  ctx.scale(w/1000,w/1000);
  ctx.imageSmoothingEnabled=true;
  ctx.imageSmoothingQuality='high';
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.drawImage(frame,0,0,1000,190);
  ctx.globalAlpha = baseAlpha * .16;
  ctx.drawImage(gauges,0,0,1000,190);
  ctx.globalAlpha = baseAlpha;
  wing(ctx,false,apRatio,String(Math.ceil(ap)),apRatio<.28,time,baseAlpha);
  wing(ctx,true,boost,Math.round(boost*100)+'%',hot,time,baseAlpha);
  radar(ctx,time,contacts,apRatio<.28||hot);
  if (opts?.waveInfo) {
    drawWaveStatusBay(ctx, opts.waveInfo);
  } else if (slots) {
    slots.forEach((slot,i)=>weapon(ctx,slot,i,images[slot.art],baseAlpha));
  }
  ctx.restore();
}

