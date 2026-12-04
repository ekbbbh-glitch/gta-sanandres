// Kayıt: localStorage (erişilemezse sessizce yok sayılır)
const KEY = 'neon-sehir-save-v1';

export function loadSave() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    return d && d.v === 1 ? d : null;
  } catch (e) { return null; }
}

export function writeSave(data) {
  try { localStorage.setItem(KEY, JSON.stringify({ v: 1, ...data })); return true; }
  catch (e) { return false; }
}

export function clearSave() {
  try { localStorage.removeItem(KEY); } catch (e) { /* yoksay */ }
}
