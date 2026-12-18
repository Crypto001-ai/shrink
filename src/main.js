import "./styles.css";
import { compressImage, targetBytes } from "./compress.js";
import { makeZip } from "./zip.js";

const $ = (s) => document.querySelector(s);
const drop = $("#drop");
const fileInput = $("#fileInput");
const resultsEl = $("#results");
const resultsWrap = $("#resultsWrap");
const statusEl = $("#status");
const targetNote = $("#targetNote");
const customKb = $("#customKb");
const downloadAllBtn = $("#downloadAll");

let targetKB = 50;
let items = []; // { id, file, status, blob, width, height, error, url }
let nextId = 1;
let processing = false;

function fmtKB(bytes) {
  if (bytes < 1000) return `${bytes} B`;
  const kb = bytes / 1000;
  return `${kb >= 100 ? Math.round(kb) : kb.toFixed(1)}KB`;
}
function outName(name, kb) {
  const base = name.replace(/\.[^.]+$/, "").replace(/[^\w-]+/g, "-") || "photo";
  return `${base}-shrink-${kb}kb.jpg`;
}
function options() {
  const w = parseInt($("#dimW").value, 10);
  const h = parseInt($("#dimH").value, 10);
  return {
    passport: $("#passport").checked,
    width: Number.isFinite(w) && w >= 16 ? w : null,
    height: Number.isFinite(h) && h >= 16 ? h : null,
  };
}

/* ---------- target selection ---------- */
function setTarget(kb, sourceEl) {
  targetKB = kb;
  document.querySelectorAll(".target").forEach((b) =>
    b.classList.toggle("is-active", Number(b.dataset.kb) === kb)
  );
  document.querySelectorAll(".chip").forEach((b) =>
    b.classList.toggle("is-active", b === sourceEl)
  );
  if (document.activeElement !== customKb) customKb.value = "";
  targetNote.innerHTML =
    `Your photo will be shrunk to <strong>safely under ${kb >= 1024 ? "1MB" : kb + "KB"}</strong> ` +
    `(${targetBytes(kb).toLocaleString()} bytes max) as a JPG.`;
  if (items.length) reprocessAll();
}
document.querySelectorAll(".target").forEach((b) =>
  b.addEventListener("click", () => setTarget(Number(b.dataset.kb)))
);
document.querySelectorAll(".chip").forEach((b) =>
  b.addEventListener("click", () => setTarget(Number(b.dataset.kb), b))
);
let customTimer;
customKb.addEventListener("input", () => {
  clearTimeout(customTimer);
  customTimer = setTimeout(() => {
    const v = parseInt(customKb.value, 10);
    if (Number.isFinite(v) && v >= 5 && v <= 10240) {
      targetKB = v;
      document.querySelectorAll(".target,.chip").forEach((b) => b.classList.remove("is-active"));
      targetNote.innerHTML =
        `Your photo will be shrunk to <strong>safely under ${v}KB</strong> ` +
        `(${targetBytes(v).toLocaleString()} bytes max) as a JPG.`;
      if (items.length) reprocessAll();
    }
  }, 500);
});

/* ---------- file intake ---------- */
drop.addEventListener("click", () => fileInput.click());
drop.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileInput.click(); }
});
["dragenter", "dragover"].forEach((ev) =>
  drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("is-over"); })
);
["dragleave", "drop"].forEach((ev) =>
  drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("is-over"); })
);
drop.addEventListener("drop", (e) => addFiles(e.dataTransfer.files));
fileInput.addEventListener("change", () => {
  addFiles(fileInput.files);
  fileInput.value = "";
});

function addFiles(fileList) {
  const files = [...fileList];
  if (!files.length) return;
  let rejected = 0;
  for (const file of files) {
    const isImage = file.type.startsWith("image/") || /\.(heic|heif)$/i.test(file.name);
    if (!isImage) {
      rejected++;
      items.push({
        id: nextId++, file, status: "error",
        error: file.type === "application/pdf" || /\.pdf$/i.test(file.name)
          ? "PDF shrinking is coming soon. For now, SHRINK works with JPG, PNG and WebP images."
          : "This is not an image file. SHRINK works with JPG, PNG and WebP.",
      });
      continue;
    }
    items.push({ id: nextId++, file, status: "waiting" });
  }
  render();
  processQueue();
  if (rejected && files.length === rejected) {
    statusEl.textContent = "That file type is not supported yet — try a JPG, PNG or WebP image.";
  }
}

/* ---------- processing ---------- */
async function processQueue() {
  if (processing) return;
  processing = true;
  try {
    for (const item of items) {
      if (item.status !== "waiting") continue;
      item.status = "working";
      render();
      try {
        const r = await compressImage(item.file, targetKB, options());
        // Never return larger than the original if the original already fits
        // and no resize/crop was requested.
        const o = options();
        if (!o.passport && !o.width && !o.height &&
            item.file.size <= targetBytes(targetKB) && r.blob.size > item.file.size &&
            /jpe?g$/i.test(item.file.type)) {
          item.blob = item.file;
          item.width = r.width; item.height = r.height;
          item.alreadyFit = true;
        } else {
          item.blob = r.blob;
          item.width = r.width; item.height = r.height;
          item.alreadyFit = false;
        }
        if (item.url) URL.revokeObjectURL(item.url);
        item.url = URL.createObjectURL(item.blob);
        item.status = "done";
        item.error = null;
      } catch (err) {
        item.status = "error";
        item.error = err.message || "Something went wrong shrinking this image.";
      }
      render();
    }
  } finally {
    processing = false;
    const done = items.filter((i) => i.status === "done").length;
    if (done) statusEl.textContent = `Done — ${done} photo${done > 1 ? "s" : ""} ready, safely under ${targetKB >= 1024 ? "1MB" : targetKB + "KB"}.`;
  }
}
function reprocessAll() {
  items.forEach((i) => { if (i.status === "done" || i.status === "error") i.status = "waiting"; });
  render();
  processQueue();
}
$("#applyAdvanced").addEventListener("click", () => {
  if (items.length) reprocessAll();
  else statusEl.textContent = "Options saved — now add your photo.";
});

/* ---------- rendering ---------- */
function render() {
  resultsWrap.hidden = items.length === 0;
  downloadAllBtn.disabled = items.filter((i) => i.status === "done").length < 2;
  resultsEl.innerHTML = "";
  for (const item of items) {
    const li = document.createElement("li");
    li.className = "result";

    if (item.status === "done" && item.url) {
      const img = document.createElement("img");
      img.className = "thumb";
      img.src = item.url;
      img.alt = "";
      li.appendChild(img);
    } else if (item.status === "working" || item.status === "waiting") {
      const sp = document.createElement("div");
      sp.className = "spinner";
      sp.setAttribute("aria-label", "Shrinking");
      li.appendChild(sp);
    }

    const main = document.createElement("div");
    main.className = "result-main";
    const name = document.createElement("div");
    name.className = "result-name";
    name.textContent = item.file.name;
    main.appendChild(name);

    const meta = document.createElement("div");
    meta.className = "result-meta";
    if (item.status === "done") {
      const saved = Math.max(0, Math.round((1 - item.blob.size / item.file.size) * 100));
      meta.innerHTML =
        `${fmtKB(item.file.size)} → <span class="ok">${fmtKB(item.blob.size)}</span>` +
        (item.width ? ` · ${item.width}×${item.height}px` : "") +
        (saved > 0 ? ` <span class="saved">−${saved}%</span>` : "") +
        (item.alreadyFit ? ` · already under the limit` : "");
    } else if (item.status === "error") {
      meta.innerHTML = `<span class="result-error"></span>`;
      meta.querySelector(".result-error").textContent = item.error;
    } else {
      meta.textContent = item.status === "working" ? "Shrinking…" : "Waiting…";
    }
    main.appendChild(meta);
    li.appendChild(main);

    const actions = document.createElement("div");
    actions.className = "result-actions";
    if (item.status === "done") {
      const a = document.createElement("a");
      a.className = "btn btn-primary btn-small";
      a.href = item.url;
      a.download = outName(item.file.name, targetKB);
      a.textContent = "Download";
      actions.appendChild(a);
    }
    if (item.status === "error") {
      const retry = document.createElement("button");
      retry.type = "button";
      retry.className = "icon-btn";
      retry.textContent = "Retry";
      retry.addEventListener("click", () => { item.status = "waiting"; render(); processQueue(); });
      actions.appendChild(retry);
    }
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "icon-btn";
    remove.textContent = "Remove";
    remove.setAttribute("aria-label", `Remove ${item.file.name}`);
    remove.addEventListener("click", () => {
      if (item.url) URL.revokeObjectURL(item.url);
      items = items.filter((i) => i.id !== item.id);
      render();
    });
    actions.appendChild(remove);
    li.appendChild(actions);
    resultsEl.appendChild(li);
  }
}

$("#clearAll").addEventListener("click", () => {
  items.forEach((i) => i.url && URL.revokeObjectURL(i.url));
  items = [];
  statusEl.textContent = "";
  render();
});

downloadAllBtn.addEventListener("click", async () => {
  const done = items.filter((i) => i.status === "done");
  if (!done.length) return;
  downloadAllBtn.disabled = true;
  downloadAllBtn.textContent = "Preparing ZIP…";
  try {
    const seen = new Map();
    const files = done.map((i) => {
      let name = outName(i.file.name, targetKB);
      const n = (seen.get(name) || 0) + 1;
      seen.set(name, n);
      if (n > 1) name = name.replace(/\.jpg$/, `-${n}.jpg`);
      return { name, blob: i.blob };
    });
    const zip = await makeZip(files);
    const url = URL.createObjectURL(zip);
    const a = document.createElement("a");
    a.href = url;
    a.download = `shrink-${targetKB}kb.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  } finally {
    downloadAllBtn.textContent = "Download all (ZIP)";
    render();
  }
});

/* ---------- init ---------- */
setTarget(50);
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
