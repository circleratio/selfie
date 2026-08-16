// Photo style filters. Each function mutates the given canvas 2D context in place.
// All filters operate on a canvas already sized to the working resolution.

function clampByte(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

function computeEdgeMask(imageData, w, h, threshold) {
  const d = imageData.data;
  const gray = new Float32Array(w * h);
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    gray[p] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  }
  const mask = new Uint8Array(w * h);
  const gx = [-1, 0, 1, -2, 0, 2, -1, 0, 1];
  const gy = [-1, -2, -1, 0, 0, 0, 1, 2, 1];
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      let sx = 0;
      let sy = 0;
      let k = 0;
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
          const val = gray[(y + j) * w + (x + i)];
          sx += val * gx[k];
          sy += val * gy[k];
          k++;
        }
      }
      const mag = Math.sqrt(sx * sx + sy * sy);
      mask[y * w + x] = mag > threshold ? 1 : 0;
    }
  }
  return mask;
}

function applyGrayscale(ctx, w, h) {
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const v = clampByte((gray - 128) * 1.15 + 128);
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(imgData, 0, 0);
}

function applyLineArt(ctx, w, h) {
  const src = ctx.getImageData(0, 0, w, h);
  const mask = computeEdgeMask(src, w, h, 70);
  const out = ctx.createImageData(w, h);
  const od = out.data;
  for (let p = 0; p < mask.length; p++) {
    const idx = p * 4;
    const v = mask[p] ? 0 : 255;
    od[idx] = od[idx + 1] = od[idx + 2] = v;
    od[idx + 3] = 255;
  }
  ctx.putImageData(out, 0, 0);
}

function applyOilPainting(ctx, w, h, radius, levels) {
  radius = radius || 3;
  levels = levels || 12;
  const src = ctx.getImageData(0, 0, w, h);
  const sd = src.data;
  const out = ctx.createImageData(w, h);
  const od = out.data;
  const binCount = new Array(levels);
  const binR = new Array(levels);
  const binG = new Array(levels);
  const binB = new Array(levels);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      binCount.fill(0);
      binR.fill(0);
      binG.fill(0);
      binB.fill(0);
      for (let dy = -radius; dy <= radius; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -radius; dx <= radius; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= w) continue;
          const idx = (ny * w + nx) * 4;
          const r = sd[idx];
          const g = sd[idx + 1];
          const b = sd[idx + 2];
          let bin = Math.floor(((r + g + b) / 3 / 256) * levels);
          if (bin >= levels) bin = levels - 1;
          binCount[bin]++;
          binR[bin] += r;
          binG[bin] += g;
          binB[bin] += b;
        }
      }
      let maxBin = 0;
      let maxCount = 0;
      for (let i = 0; i < levels; i++) {
        if (binCount[i] > maxCount) {
          maxCount = binCount[i];
          maxBin = i;
        }
      }
      const idx = (y * w + x) * 4;
      od[idx] = binR[maxBin] / maxCount;
      od[idx + 1] = binG[maxBin] / maxCount;
      od[idx + 2] = binB[maxBin] / maxCount;
      od[idx + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);
}

function applyAnime(ctx, w, h) {
  const original = ctx.getImageData(0, 0, w, h);
  const edgeMask = computeEdgeMask(original, w, h, 55);

  const levels = 6;
  const step = 255 / (levels - 1);
  const out = ctx.createImageData(w, h);
  const od = out.data;
  const sd = original.data;
  for (let i = 0; i < sd.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      od[i + c] = clampByte(Math.round(Math.round(sd[i + c] / step) * step));
    }
    od[i + 3] = 255;
  }
  for (let p = 0; p < edgeMask.length; p++) {
    if (edgeMask[p]) {
      const idx = p * 4;
      od[idx] = 25;
      od[idx + 1] = 25;
      od[idx + 2] = 25;
    }
  }
  ctx.putImageData(out, 0, 0);
}

function boxBlurGray(gray, w, h, radius) {
  const temp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  const windowSize = radius * 2 + 1;

  for (let y = 0; y < h; y++) {
    let sum = 0;
    for (let x = -radius; x <= radius; x++) {
      const xx = Math.min(w - 1, Math.max(0, x));
      sum += gray[y * w + xx];
    }
    for (let x = 0; x < w; x++) {
      temp[y * w + x] = sum / windowSize;
      const xAdd = Math.min(w - 1, x + radius + 1);
      const xRemove = Math.max(0, x - radius);
      sum += gray[y * w + xAdd] - gray[y * w + xRemove];
    }
  }

  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = -radius; y <= radius; y++) {
      const yy = Math.min(h - 1, Math.max(0, y));
      sum += temp[yy * w + x];
    }
    for (let y = 0; y < h; y++) {
      out[y * w + x] = sum / windowSize;
      const yAdd = Math.min(h - 1, y + radius + 1);
      const yRemove = Math.max(0, y - radius);
      sum += temp[yAdd * w + x] - temp[yRemove * w + x];
    }
  }
  return out;
}

function applySumiE(ctx, w, h) {
  const src = ctx.getImageData(0, 0, w, h);
  const sd = src.data;

  const gray = new Float32Array(w * h);
  for (let i = 0, p = 0; i < sd.length; i += 4, p++) {
    gray[p] = 0.299 * sd[i] + 0.587 * sd[i + 1] + 0.114 * sd[i + 2];
  }
  const blurred = boxBlurGray(gray, w, h, 2);

  // Ink bands: quantize the blurred tone into a handful of wash levels.
  const levels = 5;
  const step = 255 / (levels - 1);

  // Washi paper tone instead of pure white.
  const paperR = 238;
  const paperG = 230;
  const paperB = 209;

  const out = ctx.createImageData(w, h);
  const od = out.data;
  for (let p = 0; p < blurred.length; p++) {
    const v = Math.round(Math.round(blurred[p] / step) * step);
    const ink = 1 - v / 255;
    const idx = p * 4;
    od[idx] = clampByte(paperR - ink * paperR);
    od[idx + 1] = clampByte(paperG - ink * paperG);
    od[idx + 2] = clampByte(paperB - ink * paperB);
    od[idx + 3] = 255;
  }

  // Bold brush-stroke outlines along strong edges of the original.
  const edgeMask = computeEdgeMask(src, w, h, 50);
  for (let p = 0; p < edgeMask.length; p++) {
    if (edgeMask[p]) {
      const idx = p * 4;
      od[idx] *= 0.15;
      od[idx + 1] *= 0.15;
      od[idx + 2] *= 0.15;
    }
  }

  ctx.putImageData(out, 0, 0);
}

function applyGhibli(ctx, w, h) {
  const src = ctx.getImageData(0, 0, w, h);
  const sd = src.data;
  const n = w * h;

  const rC = new Float32Array(n);
  const gC = new Float32Array(n);
  const bC = new Float32Array(n);
  for (let i = 0, p = 0; i < sd.length; i += 4, p++) {
    rC[p] = sd[i];
    gC[p] = sd[i + 1];
    bC[p] = sd[i + 2];
  }
  // Soft glow: blend the sharp image with a blurred version of itself.
  const radius = 3;
  const rB = boxBlurGray(rC, w, h, radius);
  const gB = boxBlurGray(gC, w, h, radius);
  const bB = boxBlurGray(bC, w, h, radius);

  const out = ctx.createImageData(w, h);
  const od = out.data;
  const cx = w / 2;
  const cy = h / 2;
  const maxDist = Math.sqrt(cx * cx + cy * cy);

  for (let p = 0; p < n; p++) {
    const idx = p * 4;
    let r = sd[idx] * 0.65 + rB[p] * 0.35;
    let g = sd[idx + 1] * 0.65 + gB[p] * 0.35;
    let b = sd[idx + 2] * 0.65 + bB[p] * 0.35;

    // Warm pastel color grade.
    r = r * 1.08 + 6;
    g = g * 1.03 + 4;
    b = b * 0.92;

    // Saturation boost.
    const avg = (r + g + b) / 3;
    const satBoost = 1.18;
    r = avg + (r - avg) * satBoost;
    g = avg + (g - avg) * satBoost;
    b = avg + (b - avg) * satBoost;

    // Gentle vignette.
    const x = p % w;
    const y = (p / w) | 0;
    const dx = x - cx;
    const dy = y - cy;
    const dist = Math.sqrt(dx * dx + dy * dy) / maxDist;
    const vignette = 1 - dist * dist * 0.25;

    od[idx] = clampByte(r * vignette);
    od[idx + 1] = clampByte(g * vignette);
    od[idx + 2] = clampByte(b * vignette);
    od[idx + 3] = 255;
  }
  ctx.putImageData(out, 0, 0);
}

function applyCubism(ctx, w, h) {
  const src = ctx.getImageData(0, 0, w, h);

  function colorAt(x, y) {
    x = Math.min(w - 1, Math.max(0, Math.round(x)));
    y = Math.min(h - 1, Math.max(0, Math.round(y)));
    const idx = (y * w + x) * 4;
    return [src.data[idx], src.data[idx + 1], src.data[idx + 2]];
  }

  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, w, h);

  const cell = Math.max(16, Math.floor(Math.min(w, h) / 20));
  const jitter = cell * 0.4;
  const levels = 6;
  const step = 255 / (levels - 1);

  for (let gy = 0; gy < h; gy += cell) {
    for (let gx = 0; gx < w; gx += cell) {
      const rand = () => (Math.random() - 0.5) * 2 * jitter;
      const x0 = gx + rand();
      const y0 = gy + rand();
      const x1 = gx + cell + rand();
      const y1 = gy + rand();
      const x2 = gx + cell + rand();
      const y2 = gy + cell + rand();
      const x3 = gx + rand();
      const y3 = gy + cell + rand();
      const cx = (x0 + x1 + x2 + x3) / 4;
      const cy = (y0 + y1 + y2 + y3) / 4;

      let [r, g, b] = colorAt(cx, cy);
      r = Math.round(Math.round(r / step) * step);
      g = Math.round(Math.round(g / step) * step);
      b = Math.round(Math.round(b / step) * step);
      const shift = (Math.random() - 0.5) * 30;
      r = clampByte(r + shift);
      g = clampByte(g + shift);
      b = clampByte(b + shift);

      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x3, y3);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.55)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

const PHOTO_STYLES = [
  { id: "none", label: "そのまま保存" },
  { id: "line", label: "線画調" },
  { id: "oil", label: "油絵調" },
  { id: "anime", label: "アニメ調" },
  { id: "mono", label: "白黒写真" },
  { id: "sumie", label: "水墨画" },
  { id: "ghibli", label: "ジブリ調" },
  { id: "cubism", label: "ピカソ風キュービズム調" },
];

function applyPhotoStyle(ctx, w, h, styleId) {
  switch (styleId) {
    case "line":
      applyLineArt(ctx, w, h);
      break;
    case "oil":
      applyOilPainting(ctx, w, h);
      break;
    case "anime":
      applyAnime(ctx, w, h);
      break;
    case "mono":
      applyGrayscale(ctx, w, h);
      break;
    case "sumie":
      applySumiE(ctx, w, h);
      break;
    case "ghibli":
      applyGhibli(ctx, w, h);
      break;
    case "cubism":
      applyCubism(ctx, w, h);
      break;
    case "none":
    default:
      break;
  }
}
