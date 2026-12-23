// Active 2D Canvas HUD drawing primitives & world-projected FX overlays
import { clamp, lerp, worldToScreen } from './math.js';

export function drawPixelBox(ctx, x, y, w, h, fill, border, inner = '#1d2733') {
  ctx.fillStyle = '#090c10';
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = border;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = inner;
  ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
  ctx.fillStyle = fill;
  ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
}

// Project both edges of the moving blade into the same camera as the voxel pass.
export function drawTrail(ctx, frame, { name, rays, alpha }) {
  const tint = { axe: '#46ff7b', saber: '#ff459f', sword: '#c6d0dc' }[name];
  const project = (p) => worldToScreen(...p, frame.camX, frame.camY, frame.zoom);
  const points = rays.map(([hilt, tip], i) => {
    const a = project(hilt), b = project(tip);
    const u = i / (rays.length - 1);
    const width = Math.pow(u, 0.84) * Math.pow(1 - u, 0.28) * 1.86;
    return (radius, weight) => {
      const f = radius + weight * width;
      return [a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f];
    };
  });
  function ribbon(radius, inner, outer, color, opacity) {
    ctx.beginPath();
    for (const p of points) ctx.lineTo(...p(radius, outer));
    for (let i = points.length - 1; i >= 0; i--) ctx.lineTo(...points[i](radius, inner));
    ctx.closePath();
    ctx.globalAlpha = opacity * alpha;
    ctx.fillStyle = color;
    ctx.fill();
  }
  ribbon(1, -0.63, 0.1, tint, 0.12);
  ribbon(1, -0.43, 0.045, tint, 0.26);
  ribbon(1, -0.25, 0, tint, 0.53);
  ribbon(1, -0.09, -0.012, '#fffaff', 0.94);
  ribbon(1.068, -0.022, 0, tint, 0.84);
  ribbon(0.8, -0.016, 0, '#fffaff', 0.65);
  ribbon(0.63, -0.02, 0, tint, 0.68);
}

export function drawHeatRodWire(ctx, frame, x0, y0, z0, x1, y1, z1, time, taut = false) {
  const segs = 20;
  const pts = [];
  const dx = x1 - x0, dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const px = -dy / len, py = dx / len;
  const amp = taut ? 1.8 : 7.5;
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const env = Math.sin(u * Math.PI);
    const wave = Math.sin(u * 14.0 - time * 32.0) * amp * env;
    const wx = lerp(x0, x1, u) + px * wave;
    const wy = lerp(y0, y1, u) + py * wave;
    const wz = lerp(z0, z1, u) + Math.cos(u * 10.0 - time * 24.0) * (taut ? 1.2 : 3.2) * env;
    const sp = worldToScreen(wx, wy, wz, frame.camX, frame.camY, frame.zoom);
    pts.push([sp.x, sp.y]);
  }
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.lineWidth = 4.2;
  ctx.strokeStyle = '#090d12';
  ctx.stroke();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = '#7f90a3';
  ctx.stroke();
  ctx.beginPath();
  pts.forEach(([x, y], i) => {
    const jx = (i > 0 && i < segs) ? (Math.sin(i * 19.3 + time * 65) * (taut ? 3.2 : 2.0)) : 0;
    const jy = (i > 0 && i < segs) ? (Math.cos(i * 23.7 + time * 58) * (taut ? 3.2 : 2.0)) : 0;
    if (i === 0) ctx.moveTo(x + jx, y + jy);
    else ctx.lineTo(x + jx, y + jy);
  });
  ctx.lineWidth = taut ? 2.0 : 1.4;
  ctx.strokeStyle = taut ? '#e6ffff' : '#6cf0ff';
  ctx.stroke();
  const [tx, ty] = pts[pts.length - 1];
  ctx.fillStyle = '#090d12';
  ctx.fillRect(tx - 4.5, ty - 4.5, 9, 9);
  ctx.fillStyle = '#d8f9ff';
  ctx.fillRect(tx - 3, ty - 3, 6, 6);
  ctx.restore();
}

export function drawStatusOverlay(ctx, frame, ent, sxScale, syScale, time, t) {
  const hasImmune = (ent.stunImmuneTimer || 0) > 0;
  const hasPara = (ent.paralysisTimer || 0) > 0;
  const hasStun = (ent.hitstunTimer || 0) > 0;
  if (!hasImmune && !hasPara && !hasStun) return;

  const sp = worldToScreen(ent.x, ent.y, (ent.z || 0) + 20, frame.camX, frame.camY, frame.zoom);
  const cx = sp.x * sxScale, cy = sp.y * syScale;

  if (hasImmune) {
    const pulse = 0.72 + 0.28 * Math.sin(time * 24);
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const gp = worldToScreen(ent.x + Math.cos(a) * 18, ent.y + Math.sin(a) * 18, (ent.z || 0) + 2, frame.camX, frame.camY, frame.zoom);
      if (i === 0) ctx.moveTo(gp.x * sxScale, gp.y * syScale);
      else ctx.lineTo(gp.x * sxScale, gp.y * syScale);
    }
    ctx.closePath();
    ctx.lineWidth = 3;
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.85 * pulse})`;
    ctx.stroke();
    ctx.font = '900 11px "Microsoft JhengHei", Consolas, monospace';
    ctx.textAlign = 'center';
    const protTxt = t('hud.status.protect', { sec: ent.stunImmuneTimer.toFixed(1) });
    ctx.fillStyle = '#06090d';
    ctx.fillText(protTxt, cx + 1, cy - 38);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(protTxt, cx, cy - 39);
    ctx.restore();
  } else if (hasPara) {
    ctx.save();
    for (let b = 0; b < 3; b++) {
      ctx.beginPath();
      const baseA = time * 9 + b * 2.1;
      for (let k = 0; k <= 4; k++) {
        const ang = baseA + k * 0.45;
        const r = (14 + (k % 2 ? 7 : -3)) * frame.zoom;
        const lx = cx + Math.cos(ang) * r;
        const ly = cy + Math.sin(ang) * r * 0.75 + (k - 2) * 5;
        if (k === 0) ctx.moveTo(lx, ly);
        else ctx.lineTo(lx, ly);
      }
      ctx.lineWidth = 2;
      ctx.strokeStyle = b === 0 ? '#ffffff' : '#6cf0ff';
      ctx.stroke();
    }
    ctx.font = '900 11px "Microsoft JhengHei", Consolas, monospace';
    ctx.textAlign = 'center';
    const paraTxt = t('hud.status.para', { sec: ent.paralysisTimer.toFixed(1) });
    ctx.fillStyle = '#06090d';
    ctx.fillText(paraTxt, cx + 1, cy - 38);
    ctx.fillStyle = '#7bf2ff';
    ctx.fillText(paraTxt, cx, cy - 39);
    ctx.restore();
  } else if (hasStun) {
    ctx.save();
    ctx.font = '900 11px "Microsoft JhengHei", Consolas, monospace';
    ctx.textAlign = 'center';
    const stunTxt = t('hud.status.stun');
    ctx.fillStyle = '#06090d';
    ctx.fillText(stunTxt, cx + 1, cy - 38);
    ctx.fillStyle = '#ffe078';
    ctx.fillText(stunTxt, cx, cy - 39);
    ctx.restore();
  }
}

export function beamGlow(ctx, { x, y }, radius) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(radius) || radius <= 0.1) return;
  const halo = ctx.createRadialGradient(x, y, 0, x, y, radius);
  halo.addColorStop(0, '#ffffff');
  halo.addColorStop(0.13, '#fff0ffef');
  halo.addColorStop(0.34, '#ff67d18a');
  halo.addColorStop(1, '#ff239900');
  ctx.fillStyle = halo;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

export function hudPoly(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

export function drawArmorPlate(ctx, pts, y0, y1, topCol, midCol, botCol, strokeCol, lineWidth = 1.4) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, topCol);
  g.addColorStop(0.5, midCol);
  g.addColorStop(1, botCol);
  ctx.save();
  hudPoly(ctx, pts);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = strokeCol;
  ctx.stroke();
  ctx.restore();
}

export function drawHudHazardStripes(ctx, x, y, w, h, col = '#8a96a3', dir = 1) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = col;
  const step = 8;
  for (let sx = x - h; sx < x + w + h; sx += step) {
    ctx.beginPath();
    ctx.moveTo(sx, y + h);
    ctx.lineTo(sx + 3.5, y + h);
    ctx.lineTo(sx + 3.5 + dir * h * 0.7, y);
    ctx.lineTo(sx + dir * h * 0.7, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function drawHudLedSlit(ctx, x, y, w, h, col = '#b8c8d8') {
  ctx.fillStyle = col;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.fillRect(x + 1, y + 0.4, Math.max(1, w - 2), Math.max(0.8, h * 0.42));
}

export function drawHudSegBar(ctx, x, y, w, h, ratio, count, colOn, colOff = 'rgba(28, 34, 42, 0.90)', skew = 2) {
  const gap = 1.8;
  const sw = (w - gap * (count - 1)) / count;
  const lit = Math.round(clamp(ratio, 0, 1) * count);
  for (let i = 0; i < count; i++) {
    const sx = x + i * (sw + gap);
    hudPoly(ctx, [[sx + skew, y], [sx + sw + skew, y], [sx + sw, y + h], [sx, y + h]]);
    ctx.fillStyle = i < lit ? colOn : colOff;
    ctx.fill();
    if (i < lit) {
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(sx + skew, y, sw, 1.1);
    }
  }
}

export function drawFloatingTexts(ctx, frame, floatingTexts, sxScale, syScale) {
  if (!floatingTexts || floatingTexts.length === 0) return;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < floatingTexts.length; i++) {
    const ft = floatingTexts[i];
    const u = clamp(ft.age / Math.max(0.05, ft.life), 0, 1);
    const alpha = u < 0.65 ? 1.0 : Math.max(0, 1.0 - (u - 0.65) / 0.35);
    if (alpha <= 0.01) continue;
    const sp = worldToScreen(ft.x, ft.y, ft.z, frame.camX, frame.camY, frame.zoom);
    const cx = Math.round(sp.x * sxScale);
    const cy = Math.round(sp.y * syScale);
    const pxSize = Math.max(10, Math.round(12 * (ft.scale || 1.0)));
    ctx.globalAlpha = alpha;
    ctx.font = `900 ${pxSize}px Consolas, "Microsoft JhengHei", monospace`;
    ctx.fillStyle = '#06090d';
    ctx.fillText(ft.text, cx + 1, cy + 1);
    ctx.fillText(ft.text, cx - 1, cy);
    ctx.fillText(ft.text, cx + 1, cy);
    ctx.fillText(ft.text, cx, cy - 1);
    ctx.fillStyle = ft.color || '#ffe078';
    ctx.fillText(ft.text, cx, cy);
  }
  ctx.restore();
}
