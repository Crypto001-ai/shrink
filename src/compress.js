// SHRINK compression engine.
// Goal: land safely UNDER the portal limit, as close to it as possible for
// maximum quality. Portals disagree on whether 1KB = 1000 or 1024 bytes, so
// we treat the limit as targetKB * 1000 bytes — safe under both definitions.

export function targetBytes(kb) {
  return Math.floor(kb * 1000);
}

export async function decodeImage(file) {
  if ("createImageBitmap" in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      try {
        return await createImageBitmap(file);
      } catch {
        /* fall through to <img> */
      }
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error("decode-failed"));
      img.src = url;
    });
    return img;
  } finally {
    // Keep URL alive until drawn; caller draws immediately, then we revoke.
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
}

function sourceSize(src) {
  return {
    w: src.naturalWidth || src.width,
    h: src.naturalHeight || src.height,
  };
}

// Compute the crop rectangle (centre crop) and output size for options.
function plan(src, options) {
  const { w, h } = sourceSize(src);
  let sx = 0, sy = 0, sw = w, sh = h;
  let outW = w, outH = h;

  if (options.passport) {
    const side = Math.min(w, h);
    sx = Math.floor((w - side) / 2);
    sy = Math.floor((h - side) / 2);
    sw = side; sh = side;
    outW = 300; outH = 300;
  } else if (options.width && options.height) {
    // Exact dimensions: centre-crop to the requested aspect, then resize.
    const targetRatio = options.width / options.height;
    const ratio = w / h;
    if (ratio > targetRatio) {
      sw = Math.floor(h * targetRatio);
      sx = Math.floor((w - sw) / 2);
    } else {
      sh = Math.floor(w / targetRatio);
      sy = Math.floor((h - sh) / 2);
    }
    outW = options.width; outH = options.height;
  } else if (options.width) {
    outW = options.width;
    outH = Math.max(1, Math.round((h * options.width) / w));
  } else if (options.height) {
    outH = options.height;
    outW = Math.max(1, Math.round((w * options.height) / h));
  }
  return { sx, sy, sw, sh, outW, outH };
}

function drawToBlob(src, p, scale, quality) {
  const w = Math.max(1, Math.round(p.outW * scale));
  const h = Math.max(1, Math.round(p.outH * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  // Flatten transparency onto white (portals expect JPEG on white).
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, p.sx, p.sy, p.sw, p.sh, 0, 0, w, h);
  return new Promise((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", quality)
  ).then((blob) => ({ blob, width: w, height: h }));
}

// Binary-search the highest JPEG quality at a given scale that fits the cap.
async function bestAtScale(src, p, scale, cap) {
  let lo = 0.05, hi = 0.96, best = null;
  // Quick check: even max quality fits?
  const top = await drawToBlob(src, p, scale, hi);
  if (top.blob && top.blob.size <= cap) return { ...top, quality: hi };
  for (let i = 0; i < 8; i++) {
    const q = (lo + hi) / 2;
    const r = await drawToBlob(src, p, scale, q);
    if (!r.blob) break;
    if (r.blob.size <= cap) {
      best = { ...r, quality: q };
      lo = q;
    } else {
      hi = q;
    }
  }
  return best;
}

/**
 * Compress one image file to <= targetKB (counted as KB*1000 bytes).
 * Returns { blob, width, height, quality }.
 * Re-encoding strips EXIF/GPS metadata.
 */
export async function compressImage(file, targetKB, options = {}) {
  const cap = targetBytes(targetKB);
  let src;
  try {
    src = await decodeImage(file);
  } catch {
    throw new Error(
      "This image format could not be opened in your browser. HEIC photos from iPhones sometimes need converting to JPG first (share/export as JPG), then try again."
    );
  }
  const p = plan(src, options);
  const fixedSize = Boolean(options.passport || (options.width && options.height));

  // Cap the starting size: huge photos waste data and time. Portals never
  // need more than ~1600px on the long edge for a KB-limited upload.
  const longEdge = Math.max(p.outW, p.outH);
  const startScale = fixedSize ? 1 : Math.min(1, 1600 / longEdge);

  const scales = fixedSize
    ? [1]
    : [1, 0.85, 0.7, 0.57, 0.46, 0.37, 0.3, 0.24, 0.19, 0.15, 0.12];

  let fallback = null;
  for (const s of scales) {
    const scale = startScale * s;
    const result = await bestAtScale(src, p, scale, cap);
    if (result && result.blob) {
      // Good enough if we used at least ~55% of the budget, or this is the
      // first (largest) scale. Otherwise a smaller size at higher quality
      // can look better — keep searching briefly.
      if (result.blob.size >= cap * 0.55 || s === 1) {
        return finish(result, file, cap);
      }
      if (!fallback || result.blob.size > fallback.blob.size) fallback = result;
    }
  }
  if (fallback) return finish(fallback, file, cap);

  // Last resort: tiny dimensions, low quality. Practically always fits.
  const tiny = await drawToBlob(src, p, Math.min(startScale * 0.08, 120 / longEdge), 0.4);
  if (tiny.blob && tiny.blob.size <= cap) return finish(tiny, file, cap);
  throw new Error("Could not shrink this image under the target. Try a larger target size.");
}

function finish(result, file, cap) {
  // Never hand back something bigger than the original when the original
  // already fits and no resize was requested — handled by caller via sizes;
  // here we simply guarantee the cap.
  if (result.blob.size > cap) {
    throw new Error("Could not shrink this image under the target. Try a larger target size.");
  }
  return result;
}
