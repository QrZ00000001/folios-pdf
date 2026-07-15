const canvas = $("pdf-canvas");
const stage = $("preview-stage");
const previewWrapper = $("preview-scale-wrapper");
const folioBox = $("folio-box");
let dragOffsetPdf = { x: 0, y: 0 };
let resizing = false;
let resizeStart = null;
const textMeasureCanvas = document.createElement("canvas");
const textMeasureContext = textMeasureCanvas.getContext("2d");
let previewFontUrl = null;
let fixedTextDrag = null;
const SNAP_TOLERANCE_PT = 4;
const SMART_GUIDES_ENABLED = false;
const SETTINGS_STORAGE_KEY = "folios_pdf_settings_v1";
let persistTimer = null;
let applyingProjectState = false;

folioBox.innerHTML = '<div class="folio-content"></div><div class="resize-handle"></div>';
const folioContent = folioBox.querySelector(".folio-content");
const resizeHandle = folioBox.querySelector(".resize-handle");

function currentSide() {
  return appState.side;
}

function pageNumber() {
  return appState.side === "tiro" ? 1 : 2;
}

function sampleText() {
  const side = currentSide();
  if (appState.preview.enabled && appState.folios[appState.preview.index]) {
    const value = side === "tiro"
      ? appState.folios[appState.preview.index].tiro
      : appState.folios[appState.preview.index].retiro;
    return value;
  }
  return appState.side === "tiro" ? "ABC9K2L01" : "000001";
}

function closeSavedFontsCustomSelect() {
  $("saved-fonts-options").classList.add("hidden");
  $("saved-fonts-trigger").setAttribute("aria-expanded", "false");
  $("saved-fonts-select").classList.remove("open");
}

function openSavedFontsCustomSelect() {
  $("saved-fonts-options").classList.remove("hidden");
  $("saved-fonts-trigger").setAttribute("aria-expanded", "true");
  $("saved-fonts-select").classList.add("open");
}

function refreshSavedFontsCustomSelect() {
  const select = $("saved-fonts");
  const optionsContainer = $("saved-fonts-options");
  const selectedValue = $("saved-fonts-value");
  const currentValue = select.value;
  const currentOption = select.options[select.selectedIndex] || select.options[0];

  optionsContainer.innerHTML = "";
  selectedValue.textContent = currentOption?.textContent || "Helvetica por defecto";

  Array.from(select.options).forEach((option) => {
    const item = document.createElement("button");
    item.type = "button";
    item.className = `custom-select-option${option.value === currentValue ? " active" : ""}`;
    item.textContent = option.textContent;
    item.dataset.value = option.value;
    item.setAttribute("role", "option");
    item.setAttribute("aria-selected", option.value === currentValue ? "true" : "false");
    item.addEventListener("click", () => {
      select.value = option.value;
      refreshSavedFontsCustomSelect();
      closeSavedFontsCustomSelect();
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    optionsContainer.appendChild(item);
  });
}

function stepNumberInput(input, direction) {
  if (!input || input.readOnly || input.disabled) return;
  const step = Number(input.step) || 1;
  const min = input.min !== "" ? Number(input.min) : null;
  const max = input.max !== "" ? Number(input.max) : null;
  const current = input.value === "" ? 0 : Number(input.value);
  let next = current + (step * direction);

  if (min !== null) next = Math.max(min, next);
  if (max !== null) next = Math.min(max, next);

  const decimals = String(step).includes(".")
    ? String(step).split(".")[1].length
    : 0;

  input.value = decimals > 0 ? next.toFixed(decimals) : String(next);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

function initCustomNumberSteppers() {
  document.querySelectorAll('input[type="number"]').forEach((input) => {
    if (input.closest(".number-stepper")) return;

    const wrapper = document.createElement("div");
    wrapper.className = `number-stepper${input.readOnly ? " readonly" : ""}`;

    input.parentNode.insertBefore(wrapper, input);
    wrapper.appendChild(input);

    const controls = document.createElement("div");
    controls.className = "number-stepper-controls";

    const upButton = document.createElement("button");
    upButton.type = "button";
    upButton.className = "number-stepper-btn";
    upButton.setAttribute("aria-label", `Subir valor de ${input.id || "campo"}`);
    upButton.innerHTML = '<span class="number-stepper-chevron up"></span>';

    const downButton = document.createElement("button");
    downButton.type = "button";
    downButton.className = "number-stepper-btn";
    downButton.setAttribute("aria-label", `Bajar valor de ${input.id || "campo"}`);
    downButton.innerHTML = '<span class="number-stepper-chevron down"></span>';

    if (input.readOnly || input.disabled) {
      upButton.disabled = true;
      downButton.disabled = true;
    }

    upButton.addEventListener("click", () => stepNumberInput(input, 1));
    downButton.addEventListener("click", () => stepNumberInput(input, -1));

    controls.appendChild(upButton);
    controls.appendChild(downButton);
    wrapper.appendChild(controls);
  });
}

function setInputValue(id, value) {
  const node = $(id);
  if (node) node.value = value;
}

function setCheckedValue(id, checked) {
  const node = $(id);
  if (node) node.checked = Boolean(checked);
}

function updateAlignmentButtons() {
  document.querySelectorAll(".icon-row .icon-btn").forEach((button) => {
    const row = button.closest(".icon-row");
    if (row.dataset.fixedAxis) return;
    const side = row.dataset.side;
    const axis = row.dataset.axis;
    button.classList.toggle("active", button.dataset.value === appState.align[side][axis]);
  });
  updateFixedTextPanel();
}

function expectedProjectFiles() {
  return {
    pdf: appState.pdfFile?.name || appState.pendingProjectFiles?.pdf || "",
    data: appState.dataFile?.name || appState.pendingProjectFiles?.data || "",
    font: appState.fontFile?.name || $("saved-fonts").value || appState.pendingProjectFiles?.font || ""
  };
}

function buildSettingsSnapshot() {
  return {
    positions: structuredClone(appState.positions),
    boxes: structuredClone(appState.boxes),
    align: structuredClone(appState.align),
    fixedTexts: structuredClone(appState.fixedTexts),
    side: appState.side,
    zoom: appState.zoom,
    sampleCount: Number($("sample-count").value || 3),
    blockSize: Number($("block-size").value || 1000),
    exportBaseName: $("export-base-name").value || "FOLIOS",
    pdfFontScale: Number($("pdf-font-scale").value || 1),
    pdfOffsetX: Number($("pdf-offset-x").value || 0),
    pdfOffsetY: Number($("pdf-offset-y").value || 0),
    tiro: {
      size: Number($("tiro-size").value || 12),
      color: $("tiro-color").value,
      rotation: Number($("tiro-rotation").value || 0)
    },
    retiro: {
      size: Number($("retiro-size").value || 12),
      color: $("retiro-color").value,
      rotation: Number($("retiro-rotation").value || 0)
    },
    columns: {
      useColumnPosition: $("use-column-position").checked,
      tiroColumn: $("tiro-column").value || "",
      retiroColumn: $("retiro-column").value || ""
    },
    selectedFontName: $("saved-fonts").value || "",
    expectedFiles: expectedProjectFiles()
  };
}

function applySettingsSnapshot(settings = {}) {
  applyingProjectState = true;
  appState.positions = structuredClone(settings.positions || appState.positions);
  appState.boxes = structuredClone(settings.boxes || appState.boxes);
  appState.align = structuredClone(settings.align || appState.align);
  appState.fixedTexts = structuredClone(settings.fixedTexts || []);
  appState.side = settings.side || appState.side;
  appState.zoom = Number(settings.zoom || 1);
  setInputValue("sample-count", settings.sampleCount ?? 3);
  setInputValue("block-size", settings.blockSize ?? 1000);
  setInputValue("export-base-name", settings.exportBaseName || "FOLIOS");
  setInputValue("pdf-font-scale", settings.pdfFontScale ?? 0.95);
  setInputValue("pdf-offset-x", settings.pdfOffsetX ?? 0);
  setInputValue("pdf-offset-y", settings.pdfOffsetY ?? 0);
  setInputValue("tiro-size", settings.tiro?.size ?? 12);
  setInputValue("tiro-color", settings.tiro?.color || "#000000");
  setInputValue("tiro-rotation", settings.tiro?.rotation ?? 0);
  setInputValue("retiro-size", settings.retiro?.size ?? 12);
  setInputValue("retiro-color", settings.retiro?.color || "#000000");
  setInputValue("retiro-rotation", settings.retiro?.rotation ?? 0);
  setCheckedValue("use-column-position", settings.columns?.useColumnPosition ?? true);
  setInputValue("tiro-column", settings.columns?.tiroColumn || "alfanumerico");
  setInputValue("retiro-column", settings.columns?.retiroColumn || "num_correlativo");
  setInputValue("saved-fonts", settings.selectedFontName || "");
  appState.pendingProjectFiles = settings.expectedFiles || null;
  $("column-name-options").style.display = $("use-column-position").checked ? "none" : "block";
  syncInputsFromState();
  switchSide(appState.side);
  updateAlignmentButtons();
  updatePreviewScaleVars();
  renderFixedTexts();
  applyingProjectState = false;
  schedulePersistSettings();
}

function schedulePersistSettings() {
  if (applyingProjectState) return;
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(buildSettingsSnapshot()));
  }, 120);
}

function restoreSettingsFromStorage() {
  const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
  if (!raw) return;
  try {
    applySettingsSnapshot(JSON.parse(raw));
  } catch (error) {
    console.error("No se pudo restaurar la configuración guardada.", error);
  }
}

async function applySavedFontSelection(name) {
  $("saved-fonts").value = name || "";
  if (!name) {
    appState.fontFile = null;
    appState.fontBytes = null;
    $("font-name").textContent = "Helvetica por defecto.";
    applyPreviewFont();
    updateFolioBox();
    return;
  }
  const saved = await getFontFromDb(name);
  if (!saved) return;
  appState.fontFile = { name: saved.name };
  appState.fontBytes = saved.bytes;
  $("font-name").textContent = `${saved.name} (guardada)`;
  applyPreviewFont();
  updateFolioBox();
}

function buildProjectPayload() {
  return {
    version: 1,
    savedAt: new Date().toISOString(),
    projectName: baseNameWithoutExtension(appState.projectFileName || $("export-base-name").value || "trabajo-folios"),
    settings: buildSettingsSnapshot()
  };
}

function projectFileNameFromState() {
  const baseName = sanitizeFileNamePart($("export-base-name").value || "trabajo-folios") || "trabajo-folios";
  return `${baseName}.folios.json`;
}

async function saveProjectFile() {
  const payload = buildProjectPayload();
  const fileName = projectFileNameFromState();
  downloadJson(payload, fileName);
  appState.projectFileName = fileName;
  $("project-name").textContent = fileName;
  setStatus(`Trabajo guardado: ${fileName}`);
  schedulePersistSettings();
}

async function loadProjectFromFile(file) {
  const text = await file.text();
  const project = JSON.parse(text);
  if (!project?.settings) throw new Error("El archivo de trabajo no es válido.");
  appState.projectFileName = file.name;
  $("project-name").textContent = file.name;
  applySettingsSnapshot(project.settings);
  if (project.settings.selectedFontName) {
    await applySavedFontSelection(project.settings.selectedFontName);
  }
  await resolvePendingProjectFiles();
  setStatus("Trabajo cargado. Si los archivos no están cargados, puedes usar la carpeta de trabajo o elegirlos manualmente.");
}

function findWorkspaceFileByName(fileName) {
  const normalized = normalizeFileName(fileName);
  if (!normalized) return null;
  return appState.workspaceFiles.find((file) => normalizeFileName(file.name) === normalized) || null;
}

async function resolvePendingProjectFiles() {
  if (!appState.pendingProjectFiles) return;
  const { pdf, data, font } = appState.pendingProjectFiles;
  if (!appState.pdfBytes && pdf) {
    const pdfFile = findWorkspaceFileByName(pdf);
    if (pdfFile) await loadPdfFile(pdfFile);
  }
  if (!appState.folios.length && data) {
    const dataFile = findWorkspaceFileByName(data);
    if (dataFile) await loadDataFile(dataFile);
  }
  if (!appState.fontBytes && font) {
    const fontFile = findWorkspaceFileByName(font);
    if (fontFile) await loadFontFile(fontFile);
  }
}

async function loadWorkspaceFiles(files) {
  appState.workspaceFiles = Array.from(files || []);
  const projectFile = appState.workspaceFiles.find((file) => file.name.toLowerCase().endsWith(".folios.json"));
  if (projectFile) {
    await loadProjectFromFile(projectFile);
  }
  await resolvePendingProjectFiles();
  if (appState.pendingProjectFiles) {
    const missing = [];
    if (appState.pendingProjectFiles.pdf && !appState.pdfBytes) missing.push(`PDF: ${appState.pendingProjectFiles.pdf}`);
    if (appState.pendingProjectFiles.data && !appState.folios.length) missing.push(`Folios: ${appState.pendingProjectFiles.data}`);
    if (appState.pendingProjectFiles.font && !appState.fontBytes) missing.push(`Fuente: ${appState.pendingProjectFiles.font}`);
    if (missing.length) {
      setStatus(`Trabajo cargado. Faltan archivos por vincular: ${missing.join(" · ")}`);
    } else {
      setStatus("Trabajo y archivos vinculados desde la carpeta.");
    }
  }
}

function syncInputsFromState() {
  $("tiro-x").value = appState.positions.tiro.x.toFixed(1);
  $("tiro-y").value = appState.positions.tiro.y.toFixed(1);
  $("retiro-x").value = appState.positions.retiro.x.toFixed(1);
  $("retiro-y").value = appState.positions.retiro.y.toFixed(1);
  $("tiro-box-width").value = appState.boxes.tiro.width.toFixed(1);
  $("tiro-box-height").value = appState.boxes.tiro.height.toFixed(1);
  $("retiro-box-width").value = appState.boxes.retiro.width.toFixed(1);
  $("retiro-box-height").value = appState.boxes.retiro.height.toFixed(1);
}

function updateFolioBox() {
  if (!appState.pdfDocPreview) return;
  const side = currentSide();
  const position = appState.positions[side];
  const box = appState.boxes[side];
  const size = Number($(`${side}-size`).value || 12);
  const finalSize = size * getPdfFontScale();
  const color = $(`${side}-color`).value;
  const align = appState.align[side].h;
  const verticalAlign = appState.align[side].v;
  const rotation = Number($(`${side}-rotation`).value || 0);
  const text = sampleText();
  const computedFont = getComputedStyle(folioContent).fontFamily || "Arial, sans-serif";
  textMeasureContext.font = `${finalSize}px ${computedFont}`;
  const textWidth = textMeasureContext.measureText(text).width;
  const origin = computeTextOrigin({
    x: 0,
    y: 0,
    boxWidth: box.width,
    boxHeight: box.height,
    fontSize: size,
    align,
    verticalAlign
  }, text, textWidth);

  folioContent.textContent = text;
  folioBox.style.display = "block";
  folioBox.style.left = `${position.x * appState.scale}px`;
  folioBox.style.top = `${canvas.height - (position.y + box.height) * appState.scale}px`;
  folioBox.style.width = `${box.width * appState.scale}px`;
  folioBox.style.height = `${box.height * appState.scale}px`;
  folioBox.style.fontSize = `${origin.size * appState.scale}px`;
  folioBox.style.color = color;
  folioBox.style.transform = `rotate(${rotation}deg)`;
  folioContent.style.left = `${(origin.x + (align === "Centro" ? box.width / 2 : align === "Derecha" ? box.width : 0)) * appState.scale}px`;
  folioContent.style.top = `${(box.height - origin.y - origin.size) * appState.scale}px`;
  renderFixedTexts();
}

function renderFixedTexts() {
  document.querySelectorAll(".fixed-text-box").forEach((node) => node.remove());
  appState.fixedTexts
    .filter((item) => item.side === currentSide())
    .forEach((item) => {
      const finalSize = item.size * getPdfFontScale();
      const computedFont = getComputedStyle(folioContent).fontFamily || "Arial, sans-serif";
      textMeasureContext.font = `${finalSize}px ${computedFont}`;
      const textWidth = textMeasureContext.measureText(item.text).width;
      const origin = computeTextOrigin({
        x: item.x,
        y: item.y,
        boxWidth: 0,
        boxHeight: item.size * 1.2,
        fontSize: item.size,
        align: item.align,
        verticalAlign: "Abajo"
      }, item.text, textWidth);
      const node = document.createElement("div");
      node.className = `fixed-text-box ${item.id === appState.selectedFixedTextId ? "selected" : ""}`;
      node.dataset.id = item.id;
      node.textContent = item.text;
      node.style.fontSize = `${origin.size * appState.scale}px`;
      node.style.color = item.color;
      node.style.fontFamily = getComputedStyle(folioContent).fontFamily;
      node.style.left = `${origin.x * appState.scale}px`;
      node.style.top = `${canvas.height - origin.y * appState.scale - origin.size * appState.scale}px`;
      node.style.transform = `rotate(${item.rotation}deg)`;
      $("preview-scaled").appendChild(node);
    });
  schedulePersistSettings();
}

function selectedFixedText() {
  return appState.fixedTexts.find((item) => item.id === appState.selectedFixedTextId) || null;
}

function updateFixedTextPanel() {
  const item = selectedFixedText();
  $("fixed-text-panel").classList.toggle("hidden", !item);
  if (!item) return;
  $("fixed-text-value").value = item.text;
  $("fixed-text-x").value = item.x.toFixed(1);
  $("fixed-text-y").value = item.y.toFixed(1);
  $("fixed-text-rotation").value = item.rotation;
  $("fixed-text-size").value = item.size;
  $("fixed-text-color").value = item.color;
  document.querySelectorAll("[data-fixed-axis='h'] .icon-btn").forEach((button) => {
    button.classList.toggle("active", button.dataset.value === item.align);
  });
}

function selectFixedText(id) {
  appState.selectedFixedTextId = id;
  updateFixedTextPanel();
  renderFixedTexts();
}

function updatePreviewScaleVars() {
  document.documentElement.style.setProperty("--preview-zoom", appState.zoom);
  document.documentElement.style.setProperty("--mobile-scale", appState.mobileScale);
  $("zoom-value").value = Math.round(appState.zoom * 100);
  if (canvas.width && canvas.height) {
    previewWrapper.style.setProperty("--preview-width", `${canvas.width}px`);
    previewWrapper.style.setProperty("--preview-height", `${canvas.height}px`);
  }
}

function getFolioBounds() {
  const side = currentSide();
  const position = appState.positions[side];
  const box = appState.boxes[side];
  return {
    id: "folio",
    x: position.x,
    y: position.y,
    width: box.width,
    height: box.height,
    cx: position.x + box.width / 2,
    cy: position.y + box.height / 2
  };
}

function getFixedTextBounds(item) {
  const size = item.size * getPdfFontScale();
  const computedFont = getComputedStyle(folioContent).fontFamily || "Arial, sans-serif";
  textMeasureContext.font = `${size}px ${computedFont}`;
  const width = textMeasureContext.measureText(item.text).width;
  const height = size;
  const origin = computeTextOrigin({
    x: item.x,
    y: item.y,
    boxWidth: 0,
    boxHeight: item.size * 1.2,
    fontSize: item.size,
    align: item.align,
    verticalAlign: "Abajo"
  }, item.text, width);
  return {
    id: item.id,
    x: origin.x,
    y: origin.y,
    width,
    height,
    cx: origin.x + width / 2,
    cy: origin.y + height / 2
  };
}

function alignmentTargets(excludeId = null) {
  const targets = [
    {
      id: "page",
      x: 0,
      y: 0,
      width: appState.pageSize.width,
      height: appState.pageSize.height,
      cx: appState.pageSize.width / 2,
      cy: appState.pageSize.height / 2
    }
  ];

  if (excludeId !== "folio") targets.push(getFolioBounds());
  appState.fixedTexts
    .filter((item) => item.side === currentSide() && item.id !== excludeId)
    .forEach((item) => targets.push(getFixedTextBounds(item)));
  return targets;
}

function hideSmartGuides() {
  if (!SMART_GUIDES_ENABLED) return;
  $("guide-v").classList.add("hidden");
  $("guide-h").classList.add("hidden");
}

function showSmartGuides(snap) {
  if (!SMART_GUIDES_ENABLED) return;
  if (snap.x !== null) {
    $("guide-v").style.left = `${snap.x * appState.scale}px`;
    $("guide-v").classList.remove("hidden");
  } else {
    $("guide-v").classList.add("hidden");
  }

  if (snap.y !== null) {
    $("guide-h").style.top = `${canvas.height - snap.y * appState.scale}px`;
    $("guide-h").classList.remove("hidden");
  } else {
    $("guide-h").classList.add("hidden");
  }
}

function applySmartSnap(bounds, excludeId = null) {
  if (!SMART_GUIDES_ENABLED) {
    return { dx: 0, dy: 0, x: null, y: null };
  }
  const snap = { dx: 0, dy: 0, x: null, y: null };
  const movingX = [bounds.x, bounds.cx, bounds.x + bounds.width];
  const movingY = [bounds.y, bounds.cy, bounds.y + bounds.height];

  for (const target of alignmentTargets(excludeId)) {
    const targetX = [target.x, target.cx, target.x + target.width];
    const targetY = [target.y, target.cy, target.y + target.height];

    for (const mx of movingX) {
      for (const tx of targetX) {
        const delta = tx - mx;
        if (Math.abs(delta) <= SNAP_TOLERANCE_PT && (snap.x === null || Math.abs(delta) < Math.abs(snap.dx))) {
          snap.dx = delta;
          snap.x = tx;
        }
      }
    }

    for (const my of movingY) {
      for (const ty of targetY) {
        const delta = ty - my;
        if (Math.abs(delta) <= SNAP_TOLERANCE_PT && (snap.y === null || Math.abs(delta) < Math.abs(snap.dy))) {
          snap.dy = delta;
          snap.y = ty;
        }
      }
    }
  }

  showSmartGuides(snap);
  return snap;
}

function updateMobileScale() {
  if (!canvas.width) return;
  if (window.innerWidth < 1100) {
    const available = Math.max(260, window.innerWidth - 48);
    appState.mobileScale = Math.min(1, available / (canvas.width * appState.zoom));
  } else {
    appState.mobileScale = 1;
  }
  updatePreviewScaleVars();
}

function applyPreviewFont() {
  let style = document.getElementById("preview-font-style");
  if (!style) {
    style = document.createElement("style");
    style.id = "preview-font-style";
    document.head.appendChild(style);
  }

  if (previewFontUrl) {
    URL.revokeObjectURL(previewFontUrl);
    previewFontUrl = null;
  }

  if (!appState.fontBytes) {
    style.textContent = "";
    folioContent.style.fontFamily = "Arial, Helvetica, sans-serif";
    return;
  }

  previewFontUrl = URL.createObjectURL(new Blob([appState.fontBytes]));
  style.textContent = `@font-face{font-family:FolioPreviewFont;src:url("${previewFontUrl}")}`;
  folioContent.style.fontFamily = "FolioPreviewFont, Arial, Helvetica, sans-serif";
}

function updatePreviewControls() {
  const total = appState.folios.length;
  const enabled = appState.preview.enabled;
  $("folio-preview-controls").classList.toggle("hidden", !enabled);
  $("btn-preview-codes").textContent = enabled ? "Desactivar preview de folios" : "Activar preview de folios";
  $("preview-index").max = Math.max(1, total);
  $("preview-index").value = Math.min(total || 1, appState.preview.index + 1);
  $("preview-prev").disabled = !enabled || appState.preview.index <= 0;
  $("preview-next").disabled = !enabled || appState.preview.index >= total - 1;
}

function setPreviewIndex(value) {
  if (!appState.folios.length) return;
  const next = Math.min(appState.folios.length - 1, Math.max(0, Number(value) - 1));
  appState.preview.index = next;
  updatePreviewControls();
  updateFolioBox();
}

async function renderPreview() {
  if (!appState.pdfDocPreview) return;
  const page = await appState.pdfDocPreview.getPage(pageNumber());
  const base = page.getViewport({ scale: 1 });
  const [, , width, height] = base.viewBox;
  appState.pageSize = { width, height };

  const maxWidth = Math.max(360, stage.clientWidth - 60);
  const maxHeight = Math.max(360, stage.clientHeight - 60);
  appState.scale = Math.min(maxWidth / width, maxHeight / height, 2.4);

  const viewport = page.getViewport({ scale: appState.scale });
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  canvas.style.display = "block";
  $("empty-state").style.display = "none";

  await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;

  const stageRect = stage.getBoundingClientRect();
  const canvasRect = canvas.getBoundingClientRect();
  appState.canvasLeft = canvasRect.left - stageRect.left + stage.scrollLeft;
  appState.canvasTop = canvasRect.top - stageRect.top + stage.scrollTop;
  $("page-info").textContent = `Página ${pageNumber()} · ${Math.round(width)} × ${Math.round(height)} pt · escala ${appState.scale.toFixed(3)}`;
  updatePreviewScaleVars();
  updateMobileScale();
  updateFolioBox();
}

function pointFromEvent(event) {
  const rect = canvas.getBoundingClientRect();
  const xScreenPx = event.clientX - rect.left;
  const yScreenPx = event.clientY - rect.top;
  const xPdf = xScreenPx * (appState.pageSize.width / rect.width);
  const yPdf = appState.pageSize.height - (yScreenPx * (appState.pageSize.height / rect.height));

  return {
    x: Math.min(appState.pageSize.width, Math.max(0, xPdf)),
    y: Math.min(appState.pageSize.height, Math.max(0, yPdf))
  };
}

function moveFolioKeepingGrabPoint(event) {
  const point = pointFromEvent(event);
  const box = appState.boxes[currentSide()];
  const next = {
    x: Math.min(appState.pageSize.width - box.width, Math.max(0, point.x - dragOffsetPdf.x)),
    y: Math.min(appState.pageSize.height - box.height, Math.max(0, point.y - dragOffsetPdf.y - box.height))
  };
  const snap = applySmartSnap({
    id: "folio",
    x: next.x,
    y: next.y,
    width: box.width,
    height: box.height,
    cx: next.x + box.width / 2,
    cy: next.y + box.height / 2
  }, "folio");
  appState.positions[currentSide()] = {
    x: Math.min(appState.pageSize.width - box.width, Math.max(0, next.x + snap.dx)),
    y: Math.min(appState.pageSize.height - box.height, Math.max(0, next.y + snap.dy))
  };
  syncInputsFromState();
  updateFolioBox();
}

function resizeFolioBox(event) {
  const point = pointFromEvent(event);
  const side = currentSide();
  appState.boxes[side] = {
    width: Math.min(appState.pageSize.width - resizeStart.origin.x, Math.max(10, point.x - resizeStart.origin.x)),
    height: Math.min(appState.pageSize.height - resizeStart.origin.y, Math.max(8, point.y - resizeStart.origin.y))
  };
  syncInputsFromState();
  updateFolioBox();
}

function switchSide(side) {
  appState.side = side;
  const selected = selectedFixedText();
  if (selected && selected.side !== side) {
    appState.selectedFixedTextId = null;
    updateFixedTextPanel();
  }
  $("btn-tiro").classList.toggle("active", side === "tiro");
  $("btn-retiro").classList.toggle("active", side === "retiro");
  renderPreview();
}

async function loadPdfFile(file) {
  appState.pdfFile = file;
  appState.pdfBytes = await readFileAsArrayBuffer(file);
  appState.pdfDocPreview = await pdfjsLib.getDocument({ data: appState.pdfBytes.slice(0) }).promise;
  if (appState.pdfDocPreview.numPages < 2) {
    alert("El PDF debe tener 2 páginas: tiro y retiro.");
    return;
  }
  $("pdf-name").textContent = file.name;
  setStatus("PDF cargado. Ahora ubica el folio visualmente.");
  await renderPreview();
  schedulePersistSettings();
}

async function loadDataFile(file) {
  appState.dataFile = file;
  const bytes = await readFileAsArrayBuffer(file);

  // Para CSV detectamos el delimitador (punto y coma muy común en Excel en español)
  const isCSV = /\.csv$/i.test(file.name);
  let workbook;
  if (isCSV) {
    const text = new TextDecoder("utf-8").decode(new Uint8Array(bytes));
    const firstLine = text.split(/\r?\n/)[0] || "";
    const semicolons = (firstLine.match(/;/g) || []).length;
    const commas = (firstLine.match(/,/g) || []).length;
    const sep = semicolons > commas ? ";" : ",";
    workbook = XLSX.read(text, { type: "string", FS: sep });
  } else {
    workbook = XLSX.read(bytes, { type: "array" });
  }

  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const useColumnPosition = $("use-column-position").checked;

  // Siempre leemos con header:1 para tener acceso a los nombres reales de columnas
  const allRows = XLSX.utils.sheet_to_json(sheet, { defval: "", raw: false, header: 1 });
  if (!allRows.length) throw new Error("El archivo está vacío o no tiene filas.");

  const headerRow = allRows[0].map((h) => String(h ?? "").trim());
  const dataRows = allRows.slice(1);

  console.log("[FoliosPDF] Columnas encontradas:", headerRow);

  let tiroColIdx, retiroColIdx;

  if (useColumnPosition) {
    // Modo posición: columna 1 = tiro, columna 2 = retiro (índice 0 y 1)
    tiroColIdx = 0;
    retiroColIdx = 1;
  } else {
    // Modo nombre: buscamos la columna por nombre (insensible a mayúsculas y espacios)
    const tiroColumnRaw = $("tiro-column").value.trim().toLowerCase();
    const retiroColumnRaw = $("retiro-column").value.trim().toLowerCase();
    tiroColIdx = headerRow.findIndex((h) => h.toLowerCase() === tiroColumnRaw);
    retiroColIdx = headerRow.findIndex((h) => h.toLowerCase() === retiroColumnRaw);

    if (tiroColIdx === -1) {
      throw new Error(
        `No se encontró la columna de tiro "${$("tiro-column").value}".\n` +
        `Columnas disponibles: ${headerRow.join(", ")}`
      );
    }
    if (retiroColIdx === -1) {
      throw new Error(
        `No se encontró la columna de retiro "${$("retiro-column").value}".\n` +
        `Columnas disponibles: ${headerRow.join(", ")}`
      );
    }
  }

  appState.folios = dataRows
    .map((row, index) => ({
      index: index + 2,
      tiro: normalizeCell(row[tiroColIdx]),
      retiro: normalizeCell(row[retiroColIdx])
    }))
    .filter((row) => row.tiro || row.retiro); // ignorar filas completamente vacías

  if (!appState.folios.length) {
    throw new Error(
      useColumnPosition
        ? "No se encontraron datos en las columnas 1 y 2. Verifica que el archivo tenga datos desde la fila 2."
        : `No se encontraron datos en las columnas "${$("tiro-column").value}" y "${$("retiro-column").value}".`
    );
  }

  const incomplete = appState.folios.find((row) => !row.tiro || !row.retiro);
  if (incomplete) {
    throw new Error(`Fila ${incomplete.index}: falta tiro o retiro.`);
  }

  $("data-name").textContent = `${file.name} · ${appState.folios.length} folios`;
  appState.preview.index = 0;
  updatePreviewControls();
  setStatus(`Folios cargados: ${appState.folios.length}.`);
  schedulePersistSettings();
}

async function loadFontFile(file) {
  appState.fontFile = file;
  appState.fontBytes = await readFileAsArrayBuffer(file);
  $("font-name").textContent = file.name;
  await saveFontToDb(file.name, appState.fontBytes);
  await refreshSavedFontsSelect();
  $("saved-fonts").value = file.name;
  applyPreviewFont();
  updateFolioBox();
  setStatus(`Fuente guardada: ${file.name}`);
  schedulePersistSettings();
}

let dragging = false;
folioBox.addEventListener("pointerdown", (event) => {
  if (!appState.pdfDocPreview) return;
  if (event.target === resizeHandle) return;
  dragging = true;
  const point = pointFromEvent(event);
  const position = appState.positions[currentSide()];
  const box = appState.boxes[currentSide()];
  dragOffsetPdf = {
    x: point.x - position.x,
    y: point.y - position.y - box.height
  };
  folioBox.setPointerCapture(event.pointerId);
  event.preventDefault();
});
folioBox.addEventListener("pointermove", (event) => {
  if (dragging) moveFolioKeepingGrabPoint(event);
});
folioBox.addEventListener("pointerup", () => {
  dragging = false;
  hideSmartGuides();
});
canvas.addEventListener("click", (event) => {
  event.preventDefault();
});

resizeHandle.addEventListener("pointerdown", (event) => {
  if (!appState.pdfDocPreview) return;
  resizing = true;
  resizeStart = {
    origin: { ...appState.positions[currentSide()] }
  };
  resizeHandle.setPointerCapture(event.pointerId);
  event.preventDefault();
  event.stopPropagation();
});

resizeHandle.addEventListener("pointermove", (event) => {
  if (resizing) resizeFolioBox(event);
});

resizeHandle.addEventListener("pointerup", () => {
  resizing = false;
});

$("preview-scaled").addEventListener("pointerdown", (event) => {
  const node = event.target.closest(".fixed-text-box");
  if (!node) return;
  const item = appState.fixedTexts.find((entry) => entry.id === node.dataset.id);
  if (!item) return;
  selectFixedText(item.id);
  const point = pointFromEvent(event);
  fixedTextDrag = {
    id: item.id,
    offsetX: point.x - item.x,
    offsetY: point.y - item.y
  };
  node.setPointerCapture(event.pointerId);
  event.preventDefault();
  event.stopPropagation();
});

$("preview-scaled").addEventListener("pointermove", (event) => {
  if (!fixedTextDrag) return;
  const item = appState.fixedTexts.find((entry) => entry.id === fixedTextDrag.id);
  if (!item) return;
  const point = pointFromEvent(event);
  item.x = Math.min(appState.pageSize.width, Math.max(0, point.x - fixedTextDrag.offsetX));
  item.y = Math.min(appState.pageSize.height, Math.max(0, point.y - fixedTextDrag.offsetY));
  const bounds = getFixedTextBounds(item);
  const snap = applySmartSnap(bounds, item.id);
  item.x = Math.min(appState.pageSize.width, Math.max(0, item.x + snap.dx));
  item.y = Math.min(appState.pageSize.height, Math.max(0, item.y + snap.dy));
  updateFixedTextPanel();
  renderFixedTexts();
});

$("preview-scaled").addEventListener("pointerup", () => {
  fixedTextDrag = null;
  hideSmartGuides();
});

$("pdf-input").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    await loadPdfFile(file);
  } catch (error) {
    console.error(error);
    alert(`Error cargando PDF: ${error.message}`);
  }
});

$("data-input").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    await loadDataFile(file);
  } catch (error) {
    console.error(error);
    alert(`Error cargando folios: ${error.message}`);
  }
});

$("font-input").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  await loadFontFile(file);
});

$("saved-fonts").addEventListener("change", async (event) => {
  const name = event.target.value;
  await applySavedFontSelection(name);
  refreshSavedFontsCustomSelect();
  schedulePersistSettings();
});

$("delete-font").addEventListener("click", async () => {
  const name = $("saved-fonts").value;
  if (!name) return;
  if (!confirm(`¿Eliminar la fuente guardada "${name}"?`)) return;
  await deleteFontFromDb(name);
  appState.fontFile = null;
  appState.fontBytes = null;
  $("font-name").textContent = "Helvetica por defecto.";
  await refreshSavedFontsSelect();
  applyPreviewFont();
  updateFolioBox();
  schedulePersistSettings();
});

$("saved-fonts-trigger").addEventListener("click", () => {
  if ($("saved-fonts-options").classList.contains("hidden")) {
    openSavedFontsCustomSelect();
  } else {
    closeSavedFontsCustomSelect();
  }
});

document.addEventListener("click", (event) => {
  if (!event.target.closest("#saved-fonts-select")) {
    closeSavedFontsCustomSelect();
  }
});

$("save-project").addEventListener("click", () => {
  saveProjectFile().catch((error) => {
    console.error(error);
    alert(`Error guardando trabajo: ${error.message}`);
  });
});

$("load-project").addEventListener("click", () => $("project-input").click());
$("load-workspace").addEventListener("click", () => $("workspace-input").click());

$("project-input").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    await loadProjectFromFile(file);
  } catch (error) {
    console.error(error);
    alert(`Error cargando trabajo: ${error.message}`);
  } finally {
    event.target.value = "";
  }
});

$("workspace-input").addEventListener("change", async (event) => {
  const files = event.target.files;
  if (!files?.length) return;
  try {
    await loadWorkspaceFiles(files);
  } catch (error) {
    console.error(error);
    alert(`Error cargando carpeta: ${error.message}`);
  } finally {
    event.target.value = "";
  }
});

$("use-column-position").addEventListener("change", () => {
  $("column-name-options").style.display = $("use-column-position").checked ? "none" : "block";
  schedulePersistSettings();
});

$("btn-tiro").addEventListener("click", () => switchSide("tiro"));
$("btn-retiro").addEventListener("click", () => switchSide("retiro"));
$("btn-sample").addEventListener("click", () => generateFolios("sample"));
$("btn-generate").addEventListener("click", () => generateFolios("all"));
$("add-fixed-text").addEventListener("click", () => {
  if (!appState.pdfDocPreview) {
    alert("Carga el PDF primero.");
    return;
  }
  const side = currentSide();
  const item = {
    id: `fixed_${Date.now()}_${Math.random().toString(16).slice(2)}`,
    side,
    text: "N°",
    x: appState.positions[side].x - 24,
    y: appState.positions[side].y,
    size: 12,
    color: "#000000",
    rotation: 0,
    align: "Izquierda"
  };
  appState.fixedTexts.push(item);
  selectFixedText(item.id);
  renderFixedTexts();
  schedulePersistSettings();
});
$("btn-preview-codes").addEventListener("click", () => {
  if (!appState.folios.length) {
    alert("Carga el Excel/CSV primero.");
    return;
  }
  appState.preview.enabled = !appState.preview.enabled;
  updatePreviewControls();
  updateFolioBox();
});
$("preview-prev").addEventListener("click", () => setPreviewIndex(appState.preview.index));
$("preview-next").addEventListener("click", () => setPreviewIndex(appState.preview.index + 2));
$("preview-index").addEventListener("change", (event) => setPreviewIndex(event.target.value));
$("preview-index").addEventListener("keydown", (event) => {
  if (event.key === "Enter") setPreviewIndex(event.target.value);
});
[
  "tiro-size", "tiro-color", "tiro-rotation",
  "retiro-size", "retiro-color", "retiro-rotation",
  "pdf-font-scale", "pdf-offset-x", "pdf-offset-y"
].forEach((id) => $(id).addEventListener("input", updateFolioBox));

["sample-count", "block-size", "export-base-name", "tiro-column", "retiro-column"].forEach((id) => {
  $(id).addEventListener("input", schedulePersistSettings);
});

document.querySelectorAll(".icon-row .icon-btn").forEach((button) => {
  button.addEventListener("click", () => {
    const row = button.closest(".icon-row");
    if (row.dataset.fixedAxis) return;
    const side = row.dataset.side;
    const axis = row.dataset.axis;
    appState.align[side][axis] = button.dataset.value;
    row.querySelectorAll(".icon-btn").forEach((item) => item.classList.remove("active"));
    button.classList.add("active");
    updateFolioBox();
  });
});

$("fixed-text-value").addEventListener("input", (event) => {
  const item = selectedFixedText();
  if (!item) return;
  item.text = event.target.value;
  renderFixedTexts();
});
$("fixed-text-size").addEventListener("input", (event) => {
  const item = selectedFixedText();
  if (!item) return;
  item.size = Number(event.target.value || 12);
  renderFixedTexts();
});
$("fixed-text-color").addEventListener("input", (event) => {
  const item = selectedFixedText();
  if (!item) return;
  item.color = event.target.value;
  renderFixedTexts();
});
$("fixed-text-rotation").addEventListener("input", (event) => {
  const item = selectedFixedText();
  if (!item) return;
  item.rotation = Number(event.target.value || 0);
  renderFixedTexts();
});
$("delete-fixed-text").addEventListener("click", () => {
  const item = selectedFixedText();
  if (!item) return;
  appState.fixedTexts = appState.fixedTexts.filter((entry) => entry.id !== item.id);
  appState.selectedFixedTextId = null;
  updateFixedTextPanel();
  renderFixedTexts();
  schedulePersistSettings();
});
document.querySelectorAll("[data-fixed-axis='h'] .icon-btn").forEach((button) => {
  button.addEventListener("click", () => {
    const item = selectedFixedText();
    if (!item) return;
    item.align = button.dataset.value;
    updateFixedTextPanel();
    renderFixedTexts();
  });
});

let resizeRaf = null;
window.addEventListener("resize", () => {
  cancelAnimationFrame(resizeRaf);
  resizeRaf = requestAnimationFrame(() => {
    updateMobileScale();
    updateFolioBox();
  });
}, { passive: true });

$("zoom-in").addEventListener("click", () => {
  appState.zoom = Math.min(3, Number((appState.zoom + 0.1).toFixed(2)));
  updateMobileScale();
  updateFolioBox();
});

$("zoom-out").addEventListener("click", () => {
  appState.zoom = Math.max(0.3, Number((appState.zoom - 0.1).toFixed(2)));
  updateMobileScale();
  updateFolioBox();
});

$("zoom-reset").addEventListener("click", () => {
  appState.zoom = 1;
  updateMobileScale();
  updateFolioBox();
});

$("zoom-value").addEventListener("change", (event) => {
  const percent = Math.min(300, Math.max(30, Number(event.target.value || 100)));
  appState.zoom = Number((percent / 100).toFixed(2));
  updateMobileScale();
  updateFolioBox();
});

$("column-name-options").style.display = $("use-column-position").checked ? "none" : "block";
initCustomNumberSteppers();
refreshSavedFontsSelect()
  .then(async () => {
    refreshSavedFontsCustomSelect();
    restoreSettingsFromStorage();
    const savedFontName = $("saved-fonts").value;
    if (savedFontName) await applySavedFontSelection(savedFontName);
    refreshSavedFontsCustomSelect();
  })
  .catch(console.error);
