// "Why was my file rejected?" — reads the real format, size and dimensions
// of a file and compares them with a portal rule set, in plain language.
// It cannot judge faces, glasses or backgrounds; the UI says so plainly.
import { decodeImage } from "./compress.js";

export async function sniffFormat(file) {
  const buf = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  const hex = [...buf].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (hex.startsWith("ffd8ff")) return "JPEG";
  if (hex.startsWith("89504e47")) return "PNG";
  if (hex.startsWith("52494646") && hex.slice(16, 24) === "57454250") return "WebP";
  if (hex.startsWith("47494638")) return "GIF";
  if (hex.startsWith("25504446")) return "PDF";
  if (/heic|heif/i.test(file.type) || /\.(heic|heif)$/i.test(file.name)) return "HEIC";
  return file.type ? file.type.replace("image/", "").toUpperCase() : "Unknown";
}

export async function inspectFile(file) {
  const format = await sniffFormat(file);
  const info = { format, size: file.size, width: null, height: null };
  if (format !== "PDF") {
    try {
      const src = await decodeImage(file);
      info.width = src.naturalWidth || src.width;
      info.height = src.naturalHeight || src.height;
      if (src.close) src.close();
    } catch {
      info.decodeError = true;
    }
  }
  return info;
}

// rule: { kb, format: "JPEG"|null, square: bool, width, height }
export function evaluate(file, info, rule) {
  const cap = Math.floor(rule.kb * 1000);
  const checks = [];
  const kb = (b) => `${(b / 1000).toFixed(1)}KB`;

  checks.push({
    label: "File size",
    pass: info.size <= cap,
    detail: info.size <= cap
      ? `${kb(info.size)} — under the ${rule.kb}KB limit.`
      : `${kb(info.size)} — over the ${rule.kb}KB limit by ${kb(info.size - cap)}. This alone gets files rejected.`,
  });

  if (rule.format) {
    checks.push({
      label: "Format",
      pass: info.format === rule.format,
      detail: info.format === rule.format
        ? `${info.format} — the format this portal wants.`
        : `Your file is ${info.format}, but this rule wants ${rule.format}. Renaming the file does not change its real format.`,
    });
  }

  if (info.width && info.height) {
    if (rule.width && rule.height) {
      const ok = info.width === rule.width && info.height === rule.height;
      checks.push({
        label: "Dimensions",
        pass: ok,
        detail: ok
          ? `${info.width}×${info.height}px — exact match.`
          : `${info.width}×${info.height}px — this rule wants exactly ${rule.width}×${rule.height}px.`,
      });
    } else if (rule.square) {
      const ok = info.width === info.height;
      checks.push({
        label: "Shape",
        pass: ok,
        detail: ok
          ? `${info.width}×${info.height}px — square, as required.`
          : `${info.width}×${info.height}px — not square. This rule wants a square (2×2 inch) photo.`,
      });
    } else {
      checks.push({
        label: "Dimensions",
        pass: true,
        detail: `${info.width}×${info.height}px — no exact dimension rule selected.`,
      });
    }
  } else if (!info.decodeError) {
    checks.push({
      label: "Dimensions",
      pass: false,
      detail: "Could not read the image dimensions in this browser.",
    });
  }

  return { checks, allPass: checks.every((c) => c.pass), cap };
}
