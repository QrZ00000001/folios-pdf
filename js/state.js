const appState = {
  pdfFile: null,
  pdfBytes: null,
  pdfDocPreview: null,
  dataFile: null,
  folios: [],
  fontFile: null,
  fontBytes: null,
  projectFileName: "",
  workspaceFiles: [],
  pendingProjectFiles: null,
  side: "tiro",
  scale: 1,
  pageSize: { width: 0, height: 0 },
  canvasLeft: 0,
  canvasTop: 0,
  positions: {
    tiro: { x: 50, y: 50 },
    retiro: { x: 50, y: 50 }
  },
  boxes: {
    tiro: { width: 120, height: 24 },
    retiro: { width: 120, height: 24 }
  },
  align: {
    tiro: { h: "Izquierda", v: "Arriba" },
    retiro: { h: "Izquierda", v: "Arriba" }
  },
  preview: {
    enabled: false,
    index: 0
  },
  zoom: 1,
  mobileScale: 1,
  fixedTexts: [],
  selectedFixedTextId: null
};
