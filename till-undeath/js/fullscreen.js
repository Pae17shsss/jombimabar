// ===== Layar penuh (Chrome HP) + kunci landscape =====
// Browser hanya mengizinkan layar penuh setelah ketukan pengguna, jadi saat HP diputar
// ke landscape, ketukan berikutnya di mana saja langsung masuk layar penuh.
const doc = document, root = doc.documentElement;
const get = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v === '1'; } catch (e) { return d; } };
const put = (k, v) => { try { localStorage.setItem(k, v ? '1' : '0'); } catch (e) {} };
const landscapeMQ = matchMedia('(orientation: landscape)');

export const FS = {
  supported: !!(root.requestFullscreen || root.webkitRequestFullscreen),
  standalone: matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: standalone)').matches || !!navigator.standalone,
  touch: matchMedia('(pointer: coarse)').matches,
  auto: get('tu_fs', true),     // otomatis layar penuh saat landscape
  lockPref: get('tu_lock', false), // kunci orientasi landscape
  userExited: false, ours: false, listeners: new Set(),
  get on() { return !!(doc.fullscreenElement || doc.webkitFullscreenElement); },
  get landscape() { return landscapeMQ.matches; },
  get usable() { return this.supported && !this.standalone; },
  async enter() {
    if (!this.supported || this.on) return this.on;
    try {
      if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: 'hide' });
      else root.webkitRequestFullscreen();
    } catch (e) { return false; }
    this.userExited = false;
    if (this.lockPref) this.lock(true);
    return true;
  },
  async exit() {
    if (!this.on) return;
    this.ours = true;
    try { if (doc.exitFullscreen) await doc.exitFullscreen(); else doc.webkitExitFullscreen?.(); } catch (e) {}
  },
  toggle() { return this.on ? this.exit() : this.enter(); },
  async lock(on) {
    const o = screen.orientation;
    if (!o) return false;
    try { if (on) await o.lock('landscape'); else o.unlock(); return true; } catch (e) { return false; }
  },
  setAuto(v) { this.auto = v; put('tu_fs', v); if (v) this.userExited = false; },
  async setLock(v) {
    this.lockPref = v; put('tu_lock', v);
    if (v) { if (!this.on) await this.enter(); return this.lock(true); }
    this.lock(false); return true;
  },
  onChange(f) { this.listeners.add(f); },
  emit() { for (const f of this.listeners) try { f(this); } catch (e) {} },
};

export function initFullscreen(hint) {
  if (!FS.usable) { doc.body.classList.add('no-fs'); return; }
  // ketukan pertama setelah diputar ke landscape → layar penuh
  const tryAuto = () => {
    if (FS.auto && FS.touch && FS.landscape && !FS.on && !FS.userExited) FS.enter();
  };
  doc.addEventListener('pointerup', tryAuto, true);
  doc.addEventListener('touchend', tryAuto, true);
  const changed = () => {
    if (!FS.on) { if (!FS.ours && FS.landscape) FS.userExited = true; FS.ours = false; }
    doc.body.classList.toggle('is-fs', FS.on);
    FS.emit();
  };
  doc.addEventListener('fullscreenchange', changed);
  doc.addEventListener('webkitfullscreenchange', changed);
  landscapeMQ.addEventListener?.('change', () => {
    if (FS.landscape) { FS.userExited = false; if (FS.auto && FS.touch && !FS.on) hint?.(); }
    FS.emit();
  });
}
