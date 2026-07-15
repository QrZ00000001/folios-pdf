const BASELINE_Y_COMPENSATION = 1;

function $(id) {
  return document.getElementById(id);
}

function setStatus(message) {
  $("status").textContent = message;
}

function readFileAsArrayBuffer(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file);
  });
}

function downloadJson(data, fileName) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 4000);
}

function normalizeCell(value) {
  if (value === undefined || value === null) return "";
  return String(value).trim();
}

function baseNameWithoutExtension(fileName) {
  return String(fileName || "").replace(/\.[^.]+$/, "");
}

function normalizeFileName(fileName) {
  return String(fileName || "").trim().toLowerCase();
}

function sanitizeFileNamePart(value) {
  return String(value || "")
    .replace(/[<>:"/\\|?*]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getPdfFontScale() {
  return Number($("pdf-font-scale")?.value || 1);
}

function getPdfOffsetX() {
  return Number($("pdf-offset-x")?.value || 0);
}

function getPdfOffsetY() {
  return Number($("pdf-offset-y")?.value || 0);
}

function computeTextOrigin(style, text, textWidth) {
  let x = style.x + getPdfOffsetX();
  let y = style.y + BASELINE_Y_COMPENSATION + getPdfOffsetY();
  const size = style.fontSize * getPdfFontScale();
  const lineHeight = size;

  if (style.align === "Centro") x -= textWidth / 2;
  if (style.align === "Derecha") x -= textWidth;

  if (style.verticalAlign === "Arriba") y += style.boxHeight - lineHeight;
  if (style.verticalAlign === "Medio") y += (style.boxHeight - lineHeight) / 2;

  return { x, y, size };
}
