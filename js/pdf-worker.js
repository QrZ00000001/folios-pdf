importScripts(
  "https://unpkg.com/pdf-lib/dist/pdf-lib.min.js",
  "https://unpkg.com/@pdf-lib/fontkit/dist/fontkit.umd.min.js"
);

const BASELINE_Y_COMPENSATION = 1;

function hexToRgb01(hex) {
  const cleaned = String(hex || "#000000").replace("#", "");
  const value = parseInt(cleaned, 16);
  return {
    r: ((value >> 16) & 255) / 255,
    g: ((value >> 8) & 255) / 255,
    b: (value & 255) / 255
  };
}

function sanitizeFileNamePart(value) {
  return String(value || "")
    .replace(/[<>:"/\\|?*]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function computeTextOrigin(style, textWidth, fontScale, offsetX, offsetY) {
  let x = style.x + offsetX;
  let y = style.y + BASELINE_Y_COMPENSATION + offsetY;
  const size = style.fontSize * fontScale;
  const lineHeight = size;

  if (style.align === "Centro") x -= textWidth / 2;
  if (style.align === "Derecha") x -= textWidth;

  if (style.verticalAlign === "Arriba") y += style.boxHeight - lineHeight;
  if (style.verticalAlign === "Medio") y += (style.boxHeight - lineHeight) / 2;

  return { x, y, size };
}

function buildOutputFileName(baseName, mode, startIndex, endIndex) {
  const safeName = sanitizeFileNamePart(baseName) || "FOLIOS";
  if (mode === "sample") return `${safeName} PRUEBA.pdf`;
  return `${safeName} ${String(startIndex + 1).padStart(5, "0")}-${String(endIndex).padStart(5, "0")}.pdf`;
}

function buildFixedTextStyle(item) {
  return {
    text: item.text,
    x: item.x,
    y: item.y,
    boxWidth: 0,
    boxHeight: item.size * 1.2,
    rotation: item.rotation,
    fontSize: item.size,
    color: item.color,
    align: item.align,
    verticalAlign: "Abajo"
  };
}

function drawText(page, text, style, font, fontScale, offsetX, offsetY, widthCache) {
  const normalizedText = String(text ?? "");
  const size = style.fontSize * fontScale;
  const widthKey = `${size}::${normalizedText}`;
  let textWidth = widthCache.get(widthKey);
  if (textWidth === undefined) {
    textWidth = font.widthOfTextAtSize(normalizedText, size);
    widthCache.set(widthKey, textWidth);
  }

  const origin = computeTextOrigin(style, textWidth, fontScale, offsetX, offsetY);
  const { width, height } = page.getSize();
  const x = Math.min(width, Math.max(0, origin.x));
  const y = Math.min(height, Math.max(0, origin.y));
  const color = hexToRgb01(style.color);

  page.drawText(normalizedText, {
    x,
    y,
    size: origin.size,
    font,
    color: PDFLib.rgb(color.r, color.g, color.b),
    rotate: PDFLib.degrees(style.rotation)
  });
}

async function generatePdfBlock(payload, sourcePdf, blockRows, blockIndex, totalBlocks, startIndex) {
  const outPdf = await PDFLib.PDFDocument.create();
  let font;
  if (payload.fontBytes) {
    outPdf.registerFontkit(fontkit);
    font = await outPdf.embedFont(payload.fontBytes, { subset: true });
  } else {
    font = await outPdf.embedFont(PDFLib.StandardFonts.Helvetica);
  }

  const tiroFixedTexts = (payload.fixedTexts || [])
    .filter((item) => item.side === "tiro")
    .map(buildFixedTextStyle);
  const retiroFixedTexts = (payload.fixedTexts || [])
    .filter((item) => item.side === "retiro")
    .map(buildFixedTextStyle);
  const widthCache = new Map();

  for (let rowIndex = 0; rowIndex < blockRows.length; rowIndex += 1) {
    const row = blockRows[rowIndex];

    const [tiroPage] = await outPdf.copyPages(sourcePdf, [0]);
    drawText(
      tiroPage,
      row.tiro,
      payload.tiroStyle,
      font,
      payload.fontScale,
      payload.offsetX,
      payload.offsetY,
      widthCache
    );
    tiroFixedTexts.forEach((style) => {
      drawText(tiroPage, style.text || "", style, font, payload.fontScale, payload.offsetX, payload.offsetY, widthCache);
    });
    outPdf.addPage(tiroPage);

    const [retiroPage] = await outPdf.copyPages(sourcePdf, [1]);
    drawText(
      retiroPage,
      row.retiro,
      payload.retiroStyle,
      font,
      payload.fontScale,
      payload.offsetX,
      payload.offsetY,
      widthCache
    );
    retiroFixedTexts.forEach((style) => {
      drawText(retiroPage, style.text || "", style, font, payload.fontScale, payload.offsetX, payload.offsetY, widthCache);
    });
    outPdf.addPage(retiroPage);

    if ((rowIndex + 1) % 25 === 0 || rowIndex === blockRows.length - 1) {
      self.postMessage({
        type: "progress",
        blockIndex,
        blockTotal: totalBlocks,
        folioIndex: rowIndex + 1,
        folioTotal: blockRows.length
      });
    }
  }

  const bytes = await outPdf.save({ useObjectStreams: true });
  const endIndex = startIndex + blockRows.length;
  const fileName = buildOutputFileName(payload.exportBaseName, payload.mode, startIndex, endIndex);
  return { bytes, fileName };
}

self.onmessage = async (event) => {
  if (event.data?.type !== "generate") return;

  try {
    const payload = event.data.payload;
    const totalBlocks = Math.ceil(payload.rows.length / payload.blockSize);
    const sourcePdf = await PDFLib.PDFDocument.load(payload.pdfBytes, { ignoreEncryption: true });
    if (sourcePdf.getPageCount() < 2) {
      throw new Error("El PDF base debe tener 2 páginas: tiro y retiro.");
    }

    for (let blockIndex = 0; blockIndex < totalBlocks; blockIndex += 1) {
      const startIndex = blockIndex * payload.blockSize;
      const endIndex = Math.min(startIndex + payload.blockSize, payload.rows.length);
      const blockRows = payload.rows.slice(startIndex, endIndex);

      self.postMessage({
        type: "progress",
        blockIndex,
        blockTotal: totalBlocks,
        folioIndex: 0,
        folioTotal: blockRows.length
      });

      const { bytes, fileName } = await generatePdfBlock(
        payload,
        sourcePdf,
        blockRows,
        blockIndex,
        totalBlocks,
        startIndex
      );
      self.postMessage({
        type: "block_done",
        blockIndex,
        totalBlocks,
        fileName,
        bytes,
        folioTotal: blockRows.length
      }, [bytes.buffer]);
    }

    self.postMessage({ type: "done" });
  } catch (error) {
    self.postMessage({
      type: "error",
      message: error?.message || "Error desconocido en el Worker PDF."
    });
  }
};
