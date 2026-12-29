// html`...` tự thoát ký tự đặc biệt; chỉ kết quả của html/raw mới được chèn nguyên.
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const put = (v) => {
  if (v === null || v === undefined || v === false) return '';
  if (v instanceof Raw) return v.s;
  if (Array.isArray(v)) return v.map(put).join('');
  return String(v).replace(/[&<>"']/g, (c) => ESC[c]);
};
export const raw = (s) => new Raw(s);
export const html = (parts, ...vals) => new Raw(parts.reduce((out, p, i) => out + put(vals[i - 1]) + p));

const app = document.getElementById('app');
let key = null;
let cache = {};

// Vẽ khung một lần cho mỗi màn, sau đó chỉ thay vùng nào thật sự đổi để hoạt hình không bị ngắt.
export function paint(nextKey, frame, regions = {}) {
  if (key !== nextKey) {
    key = nextKey;
    cache = {};
    app.innerHTML = frame;
    app.dataset.view = nextKey;
    window.scrollTo(0, 0);
  }
  for (const [name, value] of Object.entries(regions)) {
    const s = put(value);
    if (cache[name] === s) continue;
    cache[name] = s;
    const el = app.querySelector(`[data-r="${name}"]`);
    if (el) el.innerHTML = s;
  }
}

export const $ = (sel) => app.querySelector(sel);
export const $$ = (sel) => [...app.querySelectorAll(sel)];

const dialog = document.getElementById('dialog');
export function openDialog(content) {
  dialog.innerHTML = content;
  if (!dialog.open) dialog.showModal();
}
export const closeDialog = () => dialog.open && dialog.close();
dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });

export function ask(title, text, yes) {
  openDialog(html`<h2>${title}</h2><p>${text}</p>
    <div class="row"><button class="btn ghost" value="no">Thôi</button><button class="btn" value="yes">${yes}</button></div>`);
  return new Promise((resolve) => {
    const done = (v) => { dialog.removeEventListener('close', onClose); closeDialog(); resolve(v); };
    const onClose = () => done(false);
    dialog.addEventListener('close', onClose);
    dialog.querySelectorAll('button').forEach((b) => { b.onclick = () => done(b.value === 'yes'); });
  });
}
