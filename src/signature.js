// Signature cleaner: photo of a signature on paper -> cropped, cleaned
// signature on white (JPEG) or transparent (PNG). Light canvas maths only:
// Otsu threshold to find ink, bounding-box crop, soft alpha from darkness.
import { decodeImage, targetBytes } from "./compress.js";

function otsu(hist, total) {
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0, wB = 0, max = 0, threshold = 180;
  for (let i = 0; i < 256; i++) {
    wB += hist[i];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += i * hist[i];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > max) { max = between; threshold = i; }
  }
  return threshold;
}

export async function cleanSignature(file, { transparent = false, targetKB = 20 } = {}) {
  let src;
  try {
    src = await decodeImage(file);
  } catch {
    throw new Error("This image could not be opened in your browser. Try a JPG or PNG photo of the signature.");
  }
  const sw = src.naturalWidth || src.width;
  const sh = src.naturalHeight || src.height;
  const scale = Math.min(1, 1600 / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * scale));
  const h = Math.max(1, Math.round(sh * scale));

  const work = document.createElement("canvas");
  work.width = w; work.height = h;
  const wctx = work.getContext("2d", { willReadFrequently: true });
  wctx.fillStyle = "#ffffff";
  wctx.fillRect(0, 0, w, h);
  wctx.drawImage(src, 0, 0, w, h);
  if (src.close) src.close();

  const img = wctx.getImageData(0, 0, w, h);
  const d = img.data;
  const lum = new Uint8Array(w * h);
  const hist = new Array(256).fill(0);
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    const l = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
    lum[p] = l;
    hist[l]++;
  }
  // Background level: bright percentile (paper), ink threshold from Otsu,
  // clamped so shadows/gradients are not treated as ink.
  let acc = 0, bg = 245;
  for (let i = 255; i >= 0; i--) {
    acc += hist[i];
    if (acc >= w * h * 0.05) { bg = i; break; }
  }
  const t = Math.min(otsu(hist, w * h), bg - 35);
  const inkCut = Math.max(60, t);

  // Local background estimate: heavily blurred copy tracks paper shading
  // and shadows, so ink is measured against its neighbourhood, not globally.
  const bgSmall = document.createElement("canvas");
  bgSmall.width = 48; bgSmall.height = Math.max(8, Math.round(48 * h / w));
  bgSmall.getContext("2d").drawImage(work, 0, 0, bgSmall.width, bgSmall.height);
  const bgCanvas = document.createElement("canvas");
  bgCanvas.width = w; bgCanvas.height = h;
  const bgCtx = bgCanvas.getContext("2d", { willReadFrequently: true });
  bgCtx.imageSmoothingEnabled = true;
  bgCtx.imageSmoothingQuality = "high";
  bgCtx.drawImage(bgSmall, 0, 0, w, h);
  const bgData = bgCtx.getImageData(0, 0, w, h).data;
  const bgLum = new Uint8Array(w * h);
  for (let i = 0, p = 0; i < bgData.length; i += 4, p++) {
    bgLum[p] = Math.round(0.299 * bgData[i] + 0.587 * bgData[i + 1] + 0.114 * bgData[i + 2]);
  }
  const inkAt = (x, y) => {
    const p = y * w + x;
    return bgLum[p] - lum[p] > 38 && lum[p] < inkCut + 40;
  };

  let minX = w, minY = h, maxX = -1, maxY = -1, inkCount = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (inkAt(x, y)) {
        inkCount++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0 || inkCount < 20) {
    throw new Error("No signature ink found. Take the photo closer, in good light, with dark ink on plain paper.");
  }
  const pad = Math.round(Math.max(maxX - minX, maxY - minY) * 0.04) + 6;
  minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
  maxX = Math.min(w - 1, maxX + pad); maxY = Math.min(h - 1, maxY + pad);
  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;

  // Build cleaned crop at up to 1200px wide.
  const outScale = Math.min(1, 1200 / cw);
  const ow = Math.max(1, Math.round(cw * outScale));
  const oh = Math.max(1, Math.round(ch * outScale));
  const crop = document.createElement("canvas");
  crop.width = cw; crop.height = ch;
  const cctx = crop.getContext("2d");
  const out = cctx.createImageData(cw, ch);
  const od = out.data;
  const span = Math.max(30, bg - inkCut);
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const p = (minY + y) * w + (minX + x);
      // 0 = paper, 1 = solid ink, measured against local paper shading.
      let a = Math.min(1, Math.max(0, (bgLum[p] - lum[p] - 12) / 75));
      if (a < 0.18) a = 0; else if (a > 0.85) a = 1; // kill paper noise, solid ink
      const o = (y * cw + x) * 4;
      if (transparent) {
        od[o] = 20; od[o + 1] = 24; od[o + 2] = 40;
        od[o + 3] = Math.round(a * 15) * 17; // quantised alpha: much smaller PNG
      } else {
        const v = Math.round(255 - a * 235);
        od[o] = v; od[o + 1] = v; od[o + 2] = Math.min(255, v + 6);
        od[o + 3] = 255;
      }
    }
  }
  cctx.putImageData(out, 0, 0);

  const cap = targetBytes(targetKB);
  const type = transparent ? "image/png" : "image/jpeg";
  const encode = (s, q) => new Promise((resolve) => {
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(ow * s));
    c.height = Math.max(1, Math.round(oh * s));
    const ctx = c.getContext("2d");
    if (!transparent) { ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, c.width, c.height); }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(crop, 0, 0, c.width, c.height);
    c.toBlob((blob) => resolve({ blob, width: c.width, height: c.height }), type, q);
  });

  for (const s of [1, 0.85, 0.7, 0.57, 0.46, 0.37, 0.3, 0.24, 0.19, 0.15, 0.12, 0.1, 0.08]) {
    if (transparent) {
      const r = await encode(s);
      if (r.blob && r.blob.size <= cap) return r;
    } else {
      let lo = 0.4, hi = 0.95, best = null;
      const top = await encode(s, hi);
      if (top.blob && top.blob.size <= cap) return top;
      for (let i = 0; i < 7; i++) {
        const q = (lo + hi) / 2;
        const r = await encode(s, q);
        if (!r.blob) break;
        if (r.blob.size <= cap) { best = r; lo = q; } else hi = q;
      }
      if (best) return best;
    }
  }
  throw new Error(`Could not clean this signature under ${targetKB}KB. Try a larger target.`);
}
