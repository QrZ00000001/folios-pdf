let pdfWorker = null;
let pdfWorkerBlobUrl = null;

function getOrCreatePdfWorker() {
  if (pdfWorker) return pdfWorker;

  // Leemos el código del worker desde el bloque <script id="pdf-worker-src"> del HTML.
  // Esto evita fetch() y funciona con file:// sin servidor.
  if (!pdfWorkerBlobUrl) {
    const scriptEl = document.getElementById("pdf-worker-src");
    if (!scriptEl) throw new Error("No se encontró el script del worker en el HTML.");
    const blob = new Blob([scriptEl.textContent], { type: "application/javascript" });
    pdfWorkerBlobUrl = URL.createObjectURL(blob);
  }
  pdfWorker = new Worker(pdfWorkerBlobUrl);
  return pdfWorker;
}

function terminatePdfWorker() {
  if (pdfWorker) {
    pdfWorker.terminate();
    pdfWorker = null;
  }
  if (pdfWorkerBlobUrl) {
    URL.revokeObjectURL(pdfWorkerBlobUrl);
    pdfWorkerBlobUrl = null;
  }
}

function collectStyle(side) {
  const align = appState.align[side].h;
  const boxWidth = appState.boxes[side].width;
  const anchorOffset = align === "Centro" ? boxWidth / 2 : align === "Derecha" ? boxWidth : 0;
  return {
    x: appState.positions[side].x + anchorOffset,
    y: appState.positions[side].y,
    boxWidth,
    boxHeight: appState.boxes[side].height,
    rotation: Number($(`${side}-rotation`).value || 0),
    fontSize: Number($(`${side}-size`).value || 12),
    color: $(`${side}-color`).value,
    align,
    verticalAlign: appState.align[side].v
  };
}

function createDownloadEntry(fileName, bytes) {
  const blob = new Blob([bytes], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.textContent = `Descargar ${fileName}`;
  link.className = "download-link";
  link.dataset.objectUrl = url;
  $("downloads").appendChild(link);
  link.click();
}

function clearDownloadEntries() {
  document.querySelectorAll("#downloads a[data-object-url]").forEach((link) => {
    URL.revokeObjectURL(link.dataset.objectUrl);
  });
  $("downloads").innerHTML = "";
}

function setGenerationUiBusy(isBusy) {
  $("btn-sample").disabled = isBusy;
  $("btn-generate").disabled = isBusy;
}

function updateProgress(progress) {
  const { blockIndex, blockTotal, folioIndex, folioTotal } = progress;
  const blockFraction = blockTotal > 0 ? blockIndex / blockTotal : 0;
  const folioFraction = folioTotal > 0 ? folioIndex / folioTotal : 0;
  const overall = (blockFraction + (folioFraction / Math.max(1, blockTotal))) * 100;
  $("progress").value = Math.min(99, overall);
  setStatus(`Bloque ${blockIndex + 1}/${blockTotal} · Folio ${folioIndex}/${folioTotal}`);
}

function markBlockComplete(message) {
  const completedBlocks = message.blockIndex + 1;
  $("progress").value = Math.min(99, (completedBlocks / message.totalBlocks) * 100);
  setStatus(`Bloque ${completedBlocks}/${message.totalBlocks} listo para descargar.`);
}

async function generateFolios(mode) {
  if (!appState.pdfBytes || !appState.folios.length) {
    alert("Carga el PDF base y el Excel/CSV primero.");
    return;
  }

  if (mode === "all" && !confirm("¿Generar todos los bloques? Haz una prueba antes.")) return;

  setGenerationUiBusy(true);
  clearDownloadEntries();
  $("progress").value = 0;
  setStatus("Preparando generación…");

  try {
    const sampleCount = Number($("sample-count").value || 3);
    const blockSize = Number($("block-size").value || 1000);
    const rows = mode === "sample" ? appState.folios.slice(0, sampleCount) : appState.folios;
    const worker = getOrCreatePdfWorker();
    const pdfBytes = appState.pdfBytes.slice(0);
    const fontBytes = appState.fontBytes ? appState.fontBytes.slice(0) : null;

    const payload = {
      pdfBytes,
      fontBytes,
      tiroStyle: collectStyle("tiro"),
      retiroStyle: collectStyle("retiro"),
      fixedTexts: structuredClone(appState.fixedTexts),
      rows,
      blockSize,
      mode,
      exportBaseName: $("export-base-name")?.value || "FOLIOS",
      fontScale: getPdfFontScale(),
      offsetX: getPdfOffsetX(),
      offsetY: getPdfOffsetY()
    };

    const transferList = [pdfBytes];
    if (fontBytes) transferList.push(fontBytes);

    await new Promise((resolve, reject) => {
      worker.onmessage = (event) => {
        const message = event.data;
        if (message.type === "progress") {
          updateProgress(message);
          return;
        }
        if (message.type === "block_done") {
          createDownloadEntry(message.fileName, message.bytes);
          markBlockComplete(message);
          return;
        }
        if (message.type === "done") {
          $("progress").value = 100;
          setStatus(`Listo. Folios leídos: ${rows.length}.`);
          terminatePdfWorker();
          resolve();
          return;
        }
        if (message.type === "error") {
          terminatePdfWorker();
          reject(new Error(message.message));
        }
      };

      worker.onerror = (event) => {
        terminatePdfWorker();
        reject(new Error(event.message || "Error en el Worker PDF."));
      };

      worker.postMessage({ type: "generate", payload }, transferList);
    });
  } catch (error) {
    console.error(error);
    alert(`Error generando PDF: ${error.message}`);
    setStatus(`Error: ${error.message}`);
  } finally {
    setGenerationUiBusy(false);
  }
}
