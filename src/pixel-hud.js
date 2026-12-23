// Coordinates are native pixels in the supplied 4096 x 304 HUD crop.
const order = ['frame', 'ap-plate', 'thr-plate', 'radar',
  'slot-1', 'slot-2', 'slot-3', 'slot-4'];
const valueAreas = [[1680,245,41],[1958,234,65],[2262,233,40],[2572,245,39]];
const reserve = [[1676,277,41],[1957,268,60],[2262,268,40],[2569,277,43]];
const alphabet = {
  '0':'01110/11011/11011/11011/11011/11011/01110',
  '1':'00100/01100/00100/00100/00100/00100/01110',
  '2':'01110/11011/00011/00110/01100/11000/11111',
  '3':'11110/00011/00011/01110/00011/00011/11110',
  '4':'00110/01110/10110/10110/11111/00110/00110',
  '5':'11111/11000/11000/11110/00011/11011/01110',
  '6':'01110/11000/11000/11110/11011/11011/01110',
  '7':'11111/00011/00110/00110/01100/01100/01100',
  '8':'01110/11011/11011/01110/11011/11011/01110',
  '9':'01110/11011/11011/01111/00011/00011/01110',
  '%':'11000/11001/00010/00100/01000/10011/00011',
  '∞':'0000000/0000000/0100010/1011101/1011101/0100010/0000000',
  '.':'00/00/00/00/00/11/11',
  ':':'00/11/11/00/11/11/00',
  '-':'000/000/000/111/000/000/000',
  '/':'00001/00001/00010/00100/01000/10000/10000',
  's':'0000/0011/0100/0010/0001/0110/0000',
  '—':'00000/00000/00000/11111/00000/00000/00000',
};
const limit = n => Math.min(1, Math.max(0, n));

function digits(ctx, value, x, y, width, pitch, color) {
  const chars = Array.from(String(value), char => alphabet[char]?.split('/'));
  if (chars.some(char => !char)) {
    ctx.font = 'bold 20px Consolas, monospace';
    ctx.textBaseline = 'top';
    ctx.fillStyle = color;
    ctx.fillText(value, x, y, width);
    return;
  }
  const units = chars.reduce((sum, rows) => sum + rows[0].length + 1, -1);
  const step = Math.min(pitch, width / Math.max(1, units));
  ctx.fillStyle = color;
  for (const rows of chars) {
    rows.forEach((row, yy) => {
      Array.from(row).forEach((bit, xx) => {
        if (bit === '1') ctx.fillRect(x + xx*step, y + yy*step, step, step);
      });
    });
    x += (rows[0].length + 1)*step;
  }
}

export async function loadPixelHud(root = new URL('../assets/ui/pixel-hud/', import.meta.url)) {
  const response = await fetch(new URL('layout.json', root));
  if (!response.ok) throw new Error('HUD layout ' + response.status);
  const layout = await response.json();
  const images = Object.fromEntries(await Promise.all(Object.keys(layout.sprites).map(async name => {
    const image = new Image();
    image.src = new URL('sprites/' + name + '.webp', root).href;
    await image.decode();
    return [name, image];
  })));
  return {layout,images};
}

function radar(ctx, time, contacts) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(1834,34);ctx.lineTo(2259,34);ctx.lineTo(2291,152);ctx.lineTo(1802,152);ctx.closePath();
  ctx.clip();
  const cx=2047,cy=96,rx=159,ry=43;
  ctx.translate(cx,cy);
  ctx.scale(1,ry/rx);
  const theta=time*1.7;
  for (let i=0;i<10;i++) {
    ctx.beginPath();
    ctx.moveTo(0,0);
    ctx.arc(0,0,rx,theta-(10-i)*.06,theta-(9-i)*.06);
    ctx.fillStyle='rgba(72,255,149,'+(i*.018)+')';
    ctx.fill();
  }
  ctx.restore();
  contacts?.(ctx,cx,cy,rx,ry);
  ctx.fillStyle='#efffe7';
  ctx.fillRect(cx-6,cy-2,13,5);
  ctx.fillRect(cx-2,cy-6,5,13);
}

function drawRail(ctx,image,from,to,rightSide) {
  const width = to - from;
  if (width <= 0) return;
  const shoulder = Math.min(180,image.width,width);
  const straight = image.width - 180;
  const height = image.height;
  if (width > shoulder) {
    ctx.drawImage(image,rightSide ? 180 : 0,0,straight,height,
      rightSide ? from+shoulder : from,0,width-shoulder,height);
  }
  ctx.drawImage(image,rightSide ? 0 : image.width-shoulder,0,shoulder,height,
    rightSide ? from : to-shoulder,0,shoulder,height);
}

function drawWaveInfo(ctx,layout,info) {
  for (const [i,value] of info.entries()) {
    const area = layout.sprites['slot-'+(i+1)];
    ctx.fillStyle = i===1 ? '#ffce78' : '#e9f4f7';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 44px Consolas, "Microsoft JhengHei", monospace';
    ctx.fillText(value,area.x+area.w/2,area.y+area.h/2,area.w-37);
  }
}

function drawKey(ctx,key,area,color) {
  const x = area.x + area.w/2;
  const y = area.y + area.h/2;
  ctx.fillStyle = color;
  if (key==='LMB'||key==='RMB'||key==='MMB') {
    ctx.strokeStyle=color;
    ctx.lineWidth=2.5;
    ctx.strokeRect(x-8,y-11,16,22);
    ctx.fillRect(x-8,y-2,16,2);
    ctx.fillRect(x+(key==='LMB'?-6:key==='RMB'?1:-2),y-9,key==='MMB'?4:5,7);
    return;
  }
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.font='bold 25px Consolas, "Microsoft JhengHei", monospace';
  ctx.fillText(key,x,y,area.w-7);
}

/**
 * Draw the cockpit using the full viewport width and independently sized core.
 * The game supplies a radar contact renderer and either four weapon states
 * or the touch layout's wave summary.
 */
export function drawPixelHud(ctx,kit,{width,bottom,center=width/2,coreWidth=width*.54,
    ap=1600,maxAp=1600,boost=1,overheated=false,time=0,contacts,slots=[],waveInfo,progressOnly=false}){
  if(width<=0||coreWidth<=0)return;
  const {layout,images}=kit;
  const scale=Math.min(width,coreWidth)/layout.core.width;
  const sprite=(name, opacity=1)=>{
    const p=layout.sprites[name];
    ctx.globalAlpha=opacity;
    ctx.drawImage(images[name],p.x,p.y);
    ctx.globalAlpha=1;
  };
  ctx.save();
  ctx.translate(center-layout.width*scale/2,bottom-layout.height*scale);
  ctx.scale(scale,scale);
  ctx.imageSmoothingEnabled=false;
  const left=layout.core.x, right=left+layout.core.width;
  const visibleL=layout.width/2-center/scale,visibleR=visibleL+width/scale;
  drawRail(ctx,images['rail-left'],visibleL,left,false);
  drawRail(ctx,images['rail-right'],right,visibleR,true);
  order.forEach(name=>sprite(name));
  for (const [name,ratio] of [['ap',limit(ap/Math.max(1,maxAp))],['thr',limit(boost)]]) {
    for (let i=1;i<=6;i++) {
      const key=name+'-'+i;
      sprite(key+'-off');
      const amount=limit(6*ratio-(i-1));
      if(amount<=0) continue;
      const opacity = name==='thr' && overheated ? .72+.28*Math.sin(time*12) : 1;
      if(amount<1){
        const p=layout.sprites[key+'-on'];
        ctx.save();
        ctx.beginPath();
        ctx.rect(p.x,p.y+p.h*(1-amount),p.w,p.h*amount);
        ctx.clip();
        sprite(key+'-on',opacity);
        ctx.restore();
      }else sprite(key+'-on',opacity);
    }
  }
  digits(ctx,Math.ceil(ap),1645,48,77,3.1,ap/maxAp<.28?'#ff8a73':'#fff8df');
  digits(ctx,Math.round(limit(boost)*100)+'%',2424,47,76,3.0,overheated?'#ff9176':'#fff8df');
  radar(ctx,time,contacts);
  if(waveInfo){
    drawWaveInfo(ctx,layout,waveInfo);
    ctx.restore();
    return;
  }
  for(let i=0;i<4;i++){
    const slot=slots[i]??{}, n=i+1, key=layout.sprites['key-'+n];
    sprite('key-'+n);
    const highlight=slot.auto?'#ffcd77':slot.active?'#95e6ea':null;
    drawKey(ctx,slot.key??String(n),key,highlight??'#e3e9eb');
    if(slot.icon?.naturalWidth) {
      const area=layout.sprites['weapon-'+n];
      const scale=Math.min(area.w/slot.icon.width,area.h/slot.icon.height);
      const w=slot.icon.width*scale,h=slot.icon.height*scale;
      ctx.globalAlpha=slot.disabled ? .35 : 1;
      ctx.drawImage(slot.icon,area.x+(area.w-w)/2,area.y+(area.h-h)/2,w,h);
      ctx.globalAlpha=1;
    } else if (!slot.unavailable) sprite('weapon-'+n,slot.disabled ? .35 : 1);
    digits(ctx,slot.value??'—',...valueAreas[i],2.7,slot.warn?'#ff826c':'#fff');
    if(slot.progress!=null && (!progressOnly || slot.progress<1)) {
      const [x,y,w]=reserve[i];
      ctx.fillStyle='#3b4956';
      ctx.fillRect(x,y,w,3);
      ctx.fillStyle=slot.warn?'#ff826c':'#94e7ec';
      ctx.fillRect(x,y,w*limit(slot.progress),3);
    }
    if(highlight){
      const p=layout.sprites['slot-'+n];
      ctx.fillStyle=highlight;
      ctx.fillRect(p.x+20,p.y+10,p.w-40,3);
    }
  }
  ctx.restore();
}
