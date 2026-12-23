// Retro Pixel-Art Portrait Processor
// Loads local official Gundam artwork PNGs and converts them into crisp,
// Bayer-dithered, palette-quantized retro military pixel portraits for:
//   - Title / Faction Select Cards
//   - Mecha Showcase Hangar Cards
//   - Live HUD Active Unit & Boss Portrait Frames

const BAYER4 = [
   0,  8,  2, 10,
  12,  4, 14,  6,
   3, 11,  1,  9,
  15,  7, 13,  5,
];

// Unified 1:1 Bust-Up Portrait Presets
// - MS units use `bust: { cx, top, h }` in normalized source coords so EVERY MS renders
//   at the EXACT same head+chest scale & headroom (zero uneven height or letterboxing!).
// - Tanks use `crop: [sx, sy, sw, sh]` centered cleanly in the square frame.
export const PORTRAIT_SPECS = {
  zaku:    { src: './assets/portraits/zaku.webp',    bust: { cx: 0.49, top: -0.025, h: 0.36 }, bgTop: '#16281d', bgBot: '#0b140f', accent: '#6ec288' },
  char:    { src: './assets/portraits/char.webp',    bust: { cx: 0.48, top: -0.015, h: 0.37 }, bgTop: '#36171c', bgBot: '#150b12', accent: '#ff7567' },
  gouf:    { src: './assets/portraits/gouf.webp',    bust: { cx: 0.50, top: -0.015, h: 0.38 }, bgTop: '#142336', bgBot: '#0b121c', accent: '#6aa9e8' },
  dom:     { src: './assets/portraits/dom.webp',     bust: { cx: 0.48, top: 0.045,  h: 0.37 }, bgTop: '#291c38', bgBot: '#110b19', accent: '#a78bfa' },
  kampfer: { src: './assets/portraits/kampfer.webp', bust: { cx: 0.47, top: 0.020,  h: 0.37 }, bgTop: '#13283d', bgBot: '#08121d', accent: '#38bdf8' },
  gm:      { src: './assets/portraits/gm.webp',      bust: { cx: 0.53, top: -0.025, h: 0.36 }, bgTop: '#29221a', bgBot: '#14110e', accent: '#e0894a' },
  gundam:  { src: './assets/portraits/gundam.webp',  bust: { cx: 0.48, top: -0.020, h: 0.37 }, bgTop: '#1c2436', bgBot: '#0d121c', accent: '#f5c249' },
  gm79:    { src: './assets/portraits/gm79.webp?v=2', bust: { cx: 0.50, top: -0.008, h: 0.355 }, bgTop: '#18302f', bgBot: '#0b171c', accent: '#7cdace' },
  rx78:      { src: './assets/portraits/rx78.webp',      bust: { cx: 0.51, top: -0.020, h: 0.37 }, bgTop: '#182844', bgBot: '#0c1526', accent: '#f7c650' },
  guncannon: { src: './assets/portraits/guncannon.webp', bust: { cx: 0.52, top: 0.045,  h: 0.37 }, bgTop: '#361616', bgBot: '#14090b', accent: '#f87171' },
  magella: { src: './assets/portraits/magella.webp', crop: [0.02, 0.04, 0.96, 0.92], bgTop: '#16281c', bgBot: '#0a140e', accent: '#8cc984' },
  type61:  { src: './assets/portraits/type61.webp',  crop: [0.02, 0.04, 0.96, 0.92], bgTop: '#22241d', bgBot: '#11120e', accent: '#b8b28e' },
  ball:      { src: './assets/portraits/ball.webp',      crop: [0.02, 0.02, 0.96, 0.96], bgTop: '#1c2638', bgBot: '#0a0f18', accent: '#90c8f8' },
  oggo:      { src: './assets/portraits/oggo.webp',      crop: [0.02, 0.02, 0.96, 0.96], bgTop: '#2b2416', bgBot: '#120f08', accent: '#e0bc5c' },
  whitebase: { src: './assets/portraits/whitebase.webp', crop: [0.02, 0.02, 0.96, 0.96], bgTop: '#1a2740', bgBot: '#0a101d', accent: '#ffd56b' },
  salamis:   { src: './assets/portraits/salamis.webp',   crop: [0.02, 0.02, 0.96, 0.96], bgTop: '#1e223b', bgBot: '#0c0e1c', accent: '#8fa4e8' },
  magellan:  { src: './assets/portraits/magellan.webp',  crop: [0.02, 0.02, 0.96, 0.96], bgTop: '#172038', bgBot: '#0a0e1a', accent: '#7c9ce0' },
  musai:     { src: './assets/portraits/musai.webp',     crop: [0.02, 0.02, 0.96, 0.96], bgTop: '#16291a', bgBot: '#09120b', accent: '#7cd878' },
  chibe:     { src: './assets/portraits/chibe.webp',     crop: [0.02, 0.02, 0.96, 0.96], bgTop: '#361418', bgBot: '#16080b', accent: '#f06464' },
  emblem_efsf: { src: './assets/portraits/emblem_efsf.webp', crop: [0.02, 0.02, 0.96, 0.96], flag: true, w: 108, h: 68 },
  emblem_zeon: { src: './assets/portraits/emblem_zeon.webp', crop: [0.02, 0.02, 0.96, 0.96], flag: true, w: 108, h: 68 },
};

const portraitCache = new Map();

function hexRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// Render an image through a crisp pixel-art Bayer dithering + quantized military palette filter
function pixelizeImage(img, spec, pixelSize = 72) {
  const c = document.createElement('canvas');
  c.width = pixelSize;
  c.height = pixelSize;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.clearRect(0, 0, pixelSize, pixelSize);

  if (spec.bust) {
    // True 1:1 square bust-up crop centered on head+chest (supports negative top/side headroom cleanly!)
    const side = img.height * spec.bust.h;
    const vx0 = img.width * spec.bust.cx - side * 0.5;
    const vy0 = img.height * spec.bust.top;
    const sx0 = Math.max(0, vx0);
    const sy0 = Math.max(0, vy0);
    const sx1 = Math.min(img.width, vx0 + side);
    const sy1 = Math.min(img.height, vy0 + side);
    if (sx1 > sx0 && sy1 > sy0) {
      const scale = pixelSize / side;
      ctx.drawImage(
        img,
        sx0, sy0, sx1 - sx0, sy1 - sy0,
        (sx0 - vx0) * scale, (sy0 - vy0) * scale,
        (sx1 - sx0) * scale, (sy1 - sy0) * scale
      );
    }
  } else {
    // Full-vehicle centered aspect-preserving crop (for tanks)
    const [cx, cy, cw, ch] = spec.crop;
    const sx = img.width * cx;
    const sy = img.height * cy;
    const sw = img.width * cw;
    const sh = img.height * ch;
    const aspect = sw / sh;
    let dw = pixelSize, dh = pixelSize, dx = 0, dy = 0;
    if (aspect > 1) {
      dh = pixelSize / aspect;
      dy = (pixelSize - dh) * 0.5;
    } else {
      dw = pixelSize * aspect;
      dx = (pixelSize - dw) * 0.5;
    }
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  }

  const imgData = ctx.getImageData(0, 0, pixelSize, pixelSize);
  const d = imgData.data;
  const bgT = hexRgb(spec.bgTop);
  const bgB = hexRgb(spec.bgBot);
  const acc = hexRgb(spec.accent);

  // Pass 1: Detect crisp alpha mask for pixel outline
  const opaque = new Uint8Array(pixelSize * pixelSize);
  for (let i = 0; i < pixelSize * pixelSize; i++) {
    opaque[i] = d[i * 4 + 3] > 95 ? 1 : 0;
  }

  // Pass 2: Bayer-dithered quantization + crisp 1px dark silhouette outline + tactical scanline backdrop
  const levels = 7; // crisp retro 32-bit arcade palette steps!
  for (let y = 0; y < pixelSize; y++) {
    const tY = y / (pixelSize - 1);
    const scan = (y % 2 === 0) ? 1.0 : 0.88;
    for (let x = 0; x < pixelSize; x++) {
      const idx = y * pixelSize + x;
      const o = idx * 4;
      const bayer = (BAYER4[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * (255 / levels) * 0.85;

      if (opaque[idx]) {
        // Subtle contrast punch + ordered Bayer pixel quantization
        let r = ((d[o + 0] - 128) * 1.12 + 128) + bayer;
        let g = ((d[o + 1] - 128) * 1.12 + 128) + bayer;
        let b = ((d[o + 2] - 128) * 1.12 + 128) + bayer;
        const step = 255 / (levels - 1);
        d[o + 0] = Math.max(0, Math.min(255, Math.round(r / step) * step));
        d[o + 1] = Math.max(0, Math.min(255, Math.round(g / step) * step));
        d[o + 2] = Math.max(0, Math.min(255, Math.round(b / step) * step));
        d[o + 3] = 255;
      } else {
        // Check 4-neighbor for crisp 1px dark pixel ink border around the mecha bust!
        const border =
          (x > 0 && opaque[idx - 1]) ||
          (x < pixelSize - 1 && opaque[idx + 1]) ||
          (y > 0 && opaque[idx - pixelSize]) ||
          (y < pixelSize - 1 && opaque[idx + pixelSize]);
        if (border) {
          d[o + 0] = 16; d[o + 1] = 20; d[o + 2] = 26; d[o + 3] = 255;
        } else {
          // Retro military tactical grid + subtle scanline backdrop
          const grid = (x % 12 === 0 || y % 12 === 0) ? 0.14 : 0.0;
          d[o + 0] = Math.round(((bgT[0] * (1 - tY) + bgB[0] * tY) + acc[0] * grid) * scan);
          d[o + 1] = Math.round(((bgT[1] * (1 - tY) + bgB[1] * tY) + acc[1] * grid) * scan);
          d[o + 2] = Math.round(((bgT[2] * (1 - tY) + bgB[2] * tY) + acc[2] * grid) * scan);
          d[o + 3] = 255;
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return c;
}

// Crisp rectangular pixel-art processor for EFSF / ZEON faction emblems
function pixelizeFlag(img, spec) {
  const pw = spec.w || 108;
  const ph = spec.h || 68;
  const c = document.createElement('canvas');
  c.width = pw;
  c.height = ph;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;

  const [cx, cy, cw, ch] = spec.crop;
  ctx.drawImage(img, img.width * cx, img.height * cy, img.width * cw, img.height * ch, 0, 0, pw, ph);

  const imgData = ctx.getImageData(0, 0, pw, ph);
  const d = imgData.data;
  const levels = 6;
  const step = 255 / (levels - 1);
  for (let y = 0; y < ph; y++) {
    const scan = (y % 2 === 0) ? 1.0 : 0.93;
    for (let x = 0; x < pw; x++) {
      const o = (y * pw + x) * 4;
      const bayer = (BAYER4[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * (255 / levels) * 0.45;
      const r = ((d[o + 0] - 128) * 1.15 + 128) + bayer;
      const g = ((d[o + 1] - 128) * 1.15 + 128) + bayer;
      const b = ((d[o + 2] - 128) * 1.15 + 128) + bayer;
      d[o + 0] = Math.max(0, Math.min(255, Math.round((r / step)) * step * scan));
      d[o + 1] = Math.max(0, Math.min(255, Math.round((g / step)) * step * scan));
      d[o + 2] = Math.max(0, Math.min(255, Math.round((b / step)) * step * scan));
      d[o + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return c;
}

// Preload and pixel-filter all available official portraits asynchronously
export function loadPixelPortraits(onReady) {
  const entries = Object.entries(PORTRAIT_SPECS);
  let remaining = entries.length;
  for (const [key, spec] of entries) {
    const img = new Image();
    img.onload = () => {
      portraitCache.set(key, spec.flag ? pixelizeFlag(img, spec) : pixelizeImage(img, spec, 72));
      remaining--;
      if (remaining <= 0 && onReady) onReady();
    };
    img.onerror = () => {
      remaining--;
      if (remaining <= 0 && onReady) onReady();
    };
    img.src = spec.src;
  }
}

export function getPixelPortrait(key) {
  return portraitCache.get(key) || null;
}

export function getPortraitDataUrl(key) {
  const c = portraitCache.get(key);
  return c ? c.toDataURL('image/png') : '';
}
