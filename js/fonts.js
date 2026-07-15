const FONT_DB_NAME = "folios_pdf_fonts";
const FONT_STORE = "fonts";

function openFontDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(FONT_DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(FONT_STORE, { keyPath: "name" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function saveFontToDb(name, bytes) {
  const db = await openFontDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(FONT_STORE, "readwrite");
    tx.objectStore(FONT_STORE).put({ name, bytes });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getFontFromDb(name) {
  const db = await openFontDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(FONT_STORE, "readonly");
    const request = tx.objectStore(FONT_STORE).get(name);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error);
  });
}

async function deleteFontFromDb(name) {
  const db = await openFontDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(FONT_STORE, "readwrite");
    tx.objectStore(FONT_STORE).delete(name);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function listFontsFromDb() {
  const db = await openFontDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(FONT_STORE, "readonly");
    const request = tx.objectStore(FONT_STORE).getAllKeys();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

async function refreshSavedFontsSelect() {
  const select = $("saved-fonts");
  const selected = select.value;
  const names = await listFontsFromDb();
  select.innerHTML = '<option value="">Helvetica por defecto</option>';
  names.forEach((name) => {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    select.appendChild(option);
  });
  if (names.includes(selected)) select.value = selected;
  if (typeof refreshSavedFontsCustomSelect === "function") {
    refreshSavedFontsCustomSelect();
  }
}
