// ===== UI: HUD, kontrol sentuh/keyboard, tas, racik, ikon item =====
import { FS } from './fullscreen.js?v=20261206g';
import * as THREE from './lib/three.module.min.js';
import { ITEMS, RECIPES, BOND_TIERS, SKILLS } from './config.js?v=20261206g';
import { makeItem, makeHuman } from './models.js?v=20261206g';
import { bondTier } from './game.js?v=20261206g';
import { WM } from './world.js?v=20261206g';

const $ = (s) => document.getElementById(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');

// ---------- render ikon 3D ke gambar ----------
let iconR, iconScene, iconCam;
const iconCache = {};
function iconSetup() {
  if (iconR) return;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  iconR = new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: true, preserveDrawingBuffer: true });
  iconR.outputColorSpace = THREE.SRGBColorSpace;
  iconScene = new THREE.Scene();
  iconScene.add(new THREE.HemisphereLight(0xffffff, 0xd9c8ff, 2.2));
  const d = new THREE.DirectionalLight(0xffffff, 1.2); d.position.set(2, 3, 4); iconScene.add(d);
  iconCam = new THREE.PerspectiveCamera(30, 1, .1, 50);
}
function snap(obj, size, dist) {
  iconSetup();
  iconR.setSize(size, size, false);
  const box = new THREE.Box3().setFromObject(obj), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()).length();
  obj.position.sub(c);
  const holder = new THREE.Group(); holder.add(obj); iconScene.add(holder);
  iconCam.position.set(s * .55 * dist, s * .55 * dist, s * 1.3 * dist); iconCam.lookAt(0, 0, 0);
  iconR.render(iconScene, iconCam);
  const url = iconR.domElement.toDataURL('image/png');
  iconScene.remove(holder);
  return url;
}
export function iconFor(id) {
  if (iconCache[id]) return iconCache[id];
  const m = makeItem(id); m.rotation.set(.3, -.6, ITEMS[id]?.wpn && !ITEMS[id].wpn.ranged ? -.8 : 0);
  return iconCache[id] = snap(m, 96, 1);
}
export function portrait(look) {
  const h = makeHuman(look); h.userData.parts.xray.visible = false; h.rotation.y = -.35;
  return snap(h, 240, .72);
}

export class UI {
  constructor(sound) {
    this.snd = sound; this.g = null;
    this.floatLayer = $('floats'); this.partnerArrow = $('parrow');
    this.keys = new Set(); this.joy = null; this.actSig = ''; this.sheet = null; this.cont = null; this.sel = null; this.filter = 'semua';
    this.touch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
    document.body.classList.toggle('touch', this.touch);
    this.bindControls();
  }
  onStart(g) {
    this.g = g; $('hud').classList.remove('hidden'); this.joy = null; requestAnimationFrame(() => this.joyRest?.());
    this.mm = $('mm').getContext('2d');
    $('k-run').classList.toggle('on', false); $('k-sneak').classList.toggle('on', false);
    this.closeSheet();
  }
  hideHud() { $('hud').classList.add('hidden'); this.closeSheet(); $('down').classList.add('hidden'); $('ask').classList.add('hidden'); this.partnerArrow.style.display = 'none'; }

  // ---------- kontrol ----------
  bindControls() {
    const inp = () => this.g?.input;
    // joystick dinamis: muncul tepat di bawah jari, ikut bergeser kalau jari terlalu jauh
    const jz = $('joy'), st = $('stick'), knob = st.querySelector('i');
    const R = 50, FOLLOW = 88, DEAD = 5;
    const place = (x, y) => { st.style.left = x + 'px'; st.style.top = y + 'px'; };
    const clampC = (x, y) => {
      const m = 64, w = innerWidth, h = innerHeight;
      return [Math.min(Math.max(x, m), w - m), Math.min(Math.max(y, m), h - m)];
    };
    const rest = () => { // posisi bayangan saat tidak disentuh
      if (this.joy) return;
      const r = jz.getBoundingClientRect(); if (!r.width) return;
      const [x, y] = clampC(r.left + Math.max(84, Math.min(110, r.width * .25)), r.bottom - Math.max(84, Math.min(110, r.height * .3)));
      place(x, y); knob.style.transform = 'translate(-50%,-50%)'; st.classList.add('idle');
    };
    this.joyRest = rest;
    const release = () => { this.joy = null; if (inp()) { inp().jx = 0; inp().jy = 0; inp().run = this.runToggle; } rest(); };
    jz.addEventListener('pointerdown', e => {
      if (!this.g || this.joy) return; e.preventDefault(); this.snd.init();
      const [x, y] = clampC(e.clientX, e.clientY);
      this.joy = { id: e.pointerId, x, y };
      try { jz.setPointerCapture(e.pointerId); } catch (er) {}
      st.classList.remove('idle'); place(x, y); knob.style.transform = 'translate(-50%,-50%)';
      this.joyMove(e.clientX, e.clientY);
    });
    this.joyMove = (cx, cy) => {
      const J = this.joy; if (!J || !inp()) return;
      let dx = cx - J.x, dy = cy - J.y, d = Math.hypot(dx, dy);
      if (d > FOLLOW) { // dasar joystick ikut jari
        const k = (d - FOLLOW) / d; J.x += dx * k; J.y += dy * k; [J.x, J.y] = clampC(J.x, J.y); place(J.x, J.y);
        dx = cx - J.x; dy = cy - J.y; d = Math.hypot(dx, dy);
      }
      const kd = Math.min(d, R), ux = d ? dx / d : 0, uy = d ? dy / d : 0;
      knob.style.transform = `translate(calc(-50% + ${ux * kd}px),calc(-50% + ${uy * kd}px))`;
      const mag = d < DEAD ? 0 : Math.min(1, (d - DEAD) / (R - DEAD));
      inp().jx = ux * mag; inp().jy = -uy * mag;
      inp().run = this.runToggle || d > R * 1.6;
    };
    jz.addEventListener('pointermove', e => { if (this.joy && e.pointerId === this.joy.id) this.joyMove(e.clientX, e.clientY); });
    const end = e => { if (!this.joy || e.pointerId !== this.joy.id) return; release(); };
    jz.addEventListener('pointerup', end); jz.addEventListener('pointercancel', end); jz.addEventListener('lostpointercapture', end);
    // jangan sampai karakter "jalan sendiri" kalau layar diputar / aplikasi ditinggal
    const reset = () => { if (this.joy) release(); else rest(); };
    addEventListener('resize', () => requestAnimationFrame(reset)); addEventListener('blur', reset);
    document.addEventListener('visibilitychange', reset); document.addEventListener('fullscreenchange', () => requestAnimationFrame(reset));
    // tombol serang
    const atk = $('k-atk');
    atk.addEventListener('pointerdown', e => { e.preventDefault(); this.snd.init(); if (inp()) { inp().atk = true; inp().atkTap = true; } });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) atk.addEventListener(ev, () => { if (inp()) inp().atk = false; });
    $('k-run').onclick = () => { this.runToggle = !this.runToggle; $('k-run').classList.toggle('on', this.runToggle); if (inp()) inp().run = this.runToggle; };
    $('k-sneak').onclick = () => { this.sneakToggle = !this.sneakToggle; $('k-sneak').classList.toggle('on', this.sneakToggle); if (inp()) inp().sneak = this.sneakToggle; };
    $('k-hug').onclick = () => this.g?.hug();
    $('k-jurus').onclick = () => this.g?.jurusCinta();
    $('k-bag').onclick = () => this.openInv();
    $('k-craft').onclick = () => this.openCraft();
    $('h-misp').onclick = () => { this.snd.init(); this.sheet?.kind === 'missions' ? this.closeSheet() : this.openMissions(); };
    $('k-emote').onclick = () => this.openEmote();
    $('k-light').onclick = () => this.toggleLight();
    $('k-menu').onclick = () => this.openPause();
    $('k-fs').onclick = () => { this.snd.play('ui'); FS.userExited = false; FS.toggle(); };
    const fsIcon = () => { $('k-fs').querySelector('use').setAttribute('href', FS.on ? '#i-unfull' : '#i-full'); $('k-fs').setAttribute('aria-label', FS.on ? 'Keluar layar penuh' : 'Layar penuh'); };
    FS.onChange(() => { fsIcon(); if (this.sheet?.kind === 'pause') this.fsRow?.(); });
    // mouse (desktop)
    const cv = $('c');
    cv.addEventListener('mousedown', e => { if (!this.g || this.g.mode !== 'play' || this.touch || e.button !== 0) return; this.snd.init(); inp().atk = true; inp().atkTap = true; inp().aim = { x: e.clientX, y: e.clientY }; });
    addEventListener('mouseup', () => { if (inp()) inp().atk = false; });
    cv.addEventListener('wheel', e => { if (!this.g) return; this.g.zoom = Math.min(1.7, Math.max(.55, this.g.zoom + e.deltaY * .001)); }, { passive: true });
    // pinch zoom
    const tp = new Map(); let pd = 0;
    cv.addEventListener('pointerdown', e => { tp.set(e.pointerId, e); });
    cv.addEventListener('pointermove', e => { if (!tp.has(e.pointerId)) return; tp.set(e.pointerId, e); if (tp.size === 2 && this.g) { const [a, b] = [...tp.values()]; const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (pd) this.g.zoom = Math.min(1.7, Math.max(.55, this.g.zoom - (d - pd) * .004)); pd = d; } });
    const pe = e => { tp.delete(e.pointerId); pd = 0; };
    cv.addEventListener('pointerup', pe); cv.addEventListener('pointercancel', pe);
    // keyboard
    addEventListener('keydown', e => {
      if (!this.g || this.g.mode !== 'play' || e.target.tagName === 'INPUT') return;
      const k = e.key.toLowerCase(); this.snd.init();
      if (k === 'tab' || k === 'i') { e.preventDefault(); this.sheet?.kind === 'inv' ? this.closeSheet() : this.openInv(); return; }
      if (k === 'escape') { this.sheet ? this.closeSheet() : this.openPause(); return; }
      if (this.sheet) return;
      this.keys.add(k);
      if (k === ' ') { e.preventDefault(); inp().atkTap = true; }
      if (k === 'e') this.doAction(0);
      if (k === 'r') this.doAction(1);
      if (k === 'b') this.openCraft();
      if (k === 'm') this.openMissions();
      if (k === 'h') this.g.hug();
      if (k === 'j') this.g.jurusCinta();
      if (k === 'f') this.toggleLight();
      if (k === 'q') this.openEmote();
      if (k === 'c') { this.sneakToggle = !this.sneakToggle; $('k-sneak').classList.toggle('on', this.sneakToggle); }
      this.keyInput();
    });
    addEventListener('keyup', e => { this.keys.delete(e.key.toLowerCase()); this.keyInput(); });
    addEventListener('blur', () => { this.keys.clear(); this.keyInput(); });
  }
  keyInput() {
    const i = this.g?.input; if (!i) return; const K = this.keys;
    i.jx = (K.has('d') || K.has('arrowright') ? 1 : 0) - (K.has('a') || K.has('arrowleft') ? 1 : 0);
    i.jy = (K.has('w') || K.has('arrowup') ? 1 : 0) - (K.has('s') || K.has('arrowdown') ? 1 : 0);
    const n = Math.hypot(i.jx, i.jy); if (n > 1) { i.jx /= n; i.jy /= n; }
    i.run = K.has('shift') || this.runToggle; i.sneak = this.sneakToggle;
  }
  toggleLight() {
    const g = this.g; if (!g) return;
    if (!g.has('senter')) { this.toast('Kamu belum punya senter', ''); return; }
    g.me.d.lightOn = !g.me.d.lightOn; $('k-light').classList.toggle('on', !!g.me.d.lightOn);
    this.toast(g.me.d.lightOn ? 'Senter menyala saat gelap' : 'Senter dimatikan', ''); this.snd.play('ui');
  }

  // ---------- HUD ----------
  hud(g) {
    const d = g.me.d, set = (id, v) => { $(id).style.width = Math.max(0, Math.min(100, v)) + '%'; };
    $('h-name').textContent = d.name;
    set('b-hp', d.hp); set('b-food', d.food); set('b-water', d.water); set('b-energy', d.energy); set('b-mood', d.mood); set('b-sta', d.stamina);
    const wt = g.weight(), cap = g.capacity();
    $('h-wt').textContent = `${wt}/${cap} kg`; $('h-wt').style.color = wt > cap ? '#b0306f' : '';
    const b = [];
    if (d.bleed) b.push('<span class="badge bad">Berdarah</span>');
    if (d.infection > 0) b.push(`<span class="badge inf">Infeksi ${Math.round(d.infection)}%</span>`);
    if (d.food < 20) b.push('<span class="badge bad">Lapar</span>');
    if (d.water < 20) b.push('<span class="badge bad">Haus</span>');
    if (d.energy < 15) b.push('<span class="badge">Ngantuk</span>');
    if (d.mood < 25) b.push('<span class="badge">Stres</span>');
    if (g.me.sneak) b.push('<span class="badge">Mengendap</span>');
    const bh = b.join(''); if (bh !== this._bh) { $('h-badges').innerHTML = bh; this._bh = bh; }
    const h = Math.floor(g.time / 60), m = Math.floor(g.time % 60);
    $('h-time').textContent = `Hari ${g.day} · ${pad(h)}:${pad(m)}${g.timeScale > 1 ? ' ⏩' : ''}${g.rain > .3 ? ' 🌧' : ''}`;
    const ms = g.me.d.missions?.list || [], done = ms.filter(q => q.p >= q.n).length, mt = `Misi ${done}/${ms.length}`;
    if (mt !== this._mt) { $('h-mis').textContent = mt; $('h-misp').classList.toggle('done', ms.length > 0 && done === ms.length); this._mt = mt; }
    $('h-sky').innerHTML = `<use href="#i-${g.night > .5 ? 'moon' : 'sun'}"/>`;
    const t = bondTier(g.bond);
    $('h-bond').textContent = `${BOND_TIERS[t].n} · ${Math.round(g.bond)}%`;
    // pasangan
    const P = g.partner, pe = $('h-partner');
    if (P) {
      pe.style.display = 'block';
      pe.style.top = (document.querySelector('.stat').getBoundingClientRect().bottom + 8) + 'px';
      const stt = P.offline ? 'offline' : P.downed ? 'PINGSAN!' : P.sleep ? 'tidur' : P.kind === 'bot' ? 'AI' : 'online';
      const html = `${esc(P.d.name)} <span style="opacity:.7">· ${stt}</span><div class="tr"><div class="fi" style="width:${Math.max(0, P.d.hp)}%"></div></div>`;
      if (html !== this._ph) { pe.innerHTML = html; this._ph = html; }
    } else pe.style.display = 'none';
    $('k-jurus').classList.toggle('hidden', t < 4);
    $('k-hug').style.opacity = g.partnerNear(2.2) ? 1 : .45;
    $('k-light').classList.toggle('on', !!d.lightOn && g.has('senter'));
    // senjata
    const hand = d.hand, atk = $('k-atk');
    const sig = hand ? hand.id + ':' + (hand.dur ?? '') + ':' + g.count('peluru') : 'none';
    if (sig !== this._as) {
      this._as = sig;
      if (hand) { const def = ITEMS[hand.id]; const extra = def.wpn?.ranged ? `${g.count('peluru')} peluru` : hand.dur !== undefined ? `${Math.round(hand.dur / def.wpn.dur * 100)}%` : ''; atk.innerHTML = `<img src="${iconFor(hand.id)}" alt="">${extra ? `<span class="dur">${extra}</span>` : ''}`; }
      else atk.innerHTML = '<svg><use href="#i-fist"/></svg>';
    }
    this.drawMinimap(g);
    if (g.me.downed) $('down-t').textContent = g.partner && !g.partner.offline && !g.partner.downed ? `Tunggu ${g.partner.d.name} menolong… ${Math.ceil(g.me.downT)} dtk` : `Kembali ke rumah dalam ${Math.ceil(g.me.downT)} dtk`;
    if (this.sheet?.kind === 'cont' && this.cont && Math.hypot(this.cont.x - g.me.x, this.cont.z - g.me.z) > 3) this.closeSheet();
  }
  drawMinimap(g) {
    const x = this.mm, W = 200, R = 24, me = g.me, S = W / (R * 2);
    x.fillStyle = '#c4e7d3'; x.fillRect(0, 0, W, W);
    const src = g.world.minimap, k = src.width / WM;
    x.drawImage(src, (me.x - R) * k, (me.z - R) * k, R * 2 * k, R * 2 * k, 0, 0, W, W);
    const dot = (px, pz, c, r) => { const sx = (px - me.x + R) * S, sz = (pz - me.z + R) * S; if (sx < -5 || sz < -5 || sx > W + 5 || sz > W + 5) return; x.fillStyle = c; x.beginPath(); x.arc(sx, sz, r, 0, 7); x.fill(); x.strokeStyle = '#2f2440'; x.lineWidth = 2; x.stroke(); };
    for (const z of g.zombies.values()) if (!z.dead && Math.hypot(z.x - me.x, z.z - me.z) < 16) dot(z.x, z.z, z.state === 'chase' ? '#b0306f' : '#8fa88a', 3.5);
    if (this.pingAt && performance.now() - this.pingAt.t < 8000) dot(this.pingAt.x, this.pingAt.z, this.pingAt.d ? '#ff4f8b' : '#fbe6a2', 6 + Math.sin(performance.now() / 150) * 2);
    if (g.partner && !g.partner.offline) dot(g.partner.x, g.partner.z, '#f59ab8', 6);
    if (g.cat?.adopted) dot(g.cat.x, g.cat.z, '#ffb070', 4);
    for (const c of Object.values(g.world.drops)) { // kiriman udara: titik berkedip, panah di tepi kalau jauh
      let sx = (c.x - me.x + R) * S, sz = (c.z - me.z + R) * S; const out = sx < 6 || sz < 6 || sx > W - 6 || sz > W - 6;
      if (out) { const a = Math.atan2(sz - W / 2, sx - W / 2); sx = W / 2 + Math.cos(a) * (W / 2 - 9); sz = W / 2 + Math.sin(a) * (W / 2 - 9); }
      x.fillStyle = performance.now() % 800 < 450 ? '#ff4f8b' : '#fff3a0'; x.strokeStyle = '#2f2440'; x.lineWidth = 2;
      x.beginPath(); x.rect(sx - 5, sz - 5, 10, 10); x.fill(); x.stroke();
    }
    const hp = g.homePos; if (hp) { const sx = (hp.x - me.x + R) * S, sz = (hp.z - me.z + R) * S; x.fillStyle = '#fff'; x.font = '900 16px Nunito'; x.textAlign = 'center'; if (sx > 0 && sz > 0 && sx < W && sz < W) x.fillText('⌂', sx, sz + 5); }
    x.save(); x.translate(W / 2, W / 2); x.rotate(-me.yaw + Math.PI); x.fillStyle = '#fff'; x.strokeStyle = '#2f2440'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(0, -8); x.lineTo(6, 6); x.lineTo(-6, 6); x.closePath(); x.fill(); x.stroke(); x.restore();
  }
  setActions(list) {
    this.actions = list;
    const sig = list.map(a => a.label).join('|');
    if (sig === this.actSig) return; this.actSig = sig;
    const el = $('inter'); el.innerHTML = '';
    list.slice(0, 3).reverse().forEach((a, ri) => {
      const i = Math.min(list.length, 3) - 1 - ri;
      const b = document.createElement('button'); b.className = 'ibtn pe' + (i > 0 ? ' sec' : ''); b.textContent = a.label + (this.touch ? '' : i === 0 ? '  [E]' : i === 1 ? '  [R]' : '');
      b.onclick = () => this.doAction(i); el.appendChild(b);
    });
  }
  doAction(i) { const a = this.actions?.[i]; if (a) { this.snd.init(); this.snd.play('ui'); a.fn(); this.actSig = ''; } }
  progress(f, label) {
    const p = $('prog'); if (!f || f <= 0 || f >= 1) { p.classList.add('hidden'); return; }
    p.classList.remove('hidden'); $('prog-l').textContent = label || ''; $('prog-f').style.width = (f * 100) + '%';
  }
  toast(text, kind = '') {
    const el = document.createElement('div'); el.className = 'toast ' + kind; el.textContent = text;
    const box = $('toasts'); box.appendChild(el); while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => el.remove(), 3200);
  }
  banner(t, s) {
    $('bn-t').textContent = t; $('bn-s').textContent = s || ''; const b = $('banner'); b.style.opacity = 1;
    clearTimeout(this._bt); this._bt = setTimeout(() => b.style.opacity = 0, 4200);
  }
  hurtFlash() { const h = $('hurt'); h.style.opacity = 1; clearTimeout(this._ht); this._ht = setTimeout(() => h.style.opacity = 0, 180); if (navigator.vibrate) try { navigator.vibrate(40); } catch (e) {} }
  downed(on) { $('down').classList.toggle('hidden', !on); }
  saved(t) { const s = $('h-saved'); s.textContent = t; s.style.opacity = 1; clearTimeout(this._st); this._st = setTimeout(() => s.style.opacity = 0, 2200); }
  ping(x, z, d) { this.pingAt = { x, z, d, t: performance.now() }; }
  // ---------- misi harian ----------
  openMissions() {
    const g = this.g; if (!g) return;
    this.openSheet('missions', `Misi Hari ${g.day}`); this.renderMissions(); this.snd.play('open', undefined, undefined, .5);
  }
  refreshMissions() { if (this.sheet?.kind === 'missions') this.renderMissions(); }
  renderMissions() {
    const g = this.g, ms = g.me.d.missions?.list || [], body = this.sheet.body;
    body.innerHTML = ms.map(q => { const ok = q.p >= q.n; return `<div class="recipe mis${ok ? ' ok' : ''}"><img src="${iconFor(q.r)}" alt=""><div style="flex:1"><b>${ok ? '✓ ' : ''}${esc(q.t)}</b><div class="need">Hadiah: ${esc(ITEMS[q.r].n)}${q.rn > 1 ? ' ×' + q.rn : ''} · +ikatan · +XP semua skill</div><div class="tr"><div class="fi" style="width:${Math.round(q.p / q.n * 100)}%"></div></div></div><b class="mcount">${q.p}/${q.n}</b></div>`; }).join('')
      + `<p class="note">Misi baru setiap pagi. Kerjakan berdua — hadiahnya bikin ikatan makin kuat.</p>
      <h4>Tips kota yang diperluas</h4><ul class="tips">
      <li>🌱 Tanam benih di petak kebun belakang rumah, siram dengan Botol Air → panen tomat/wortel.</li>
      <li>🛢️ Tong air hujan terisi sendiri saat hujan. Hujan juga membuat zombie lebih sulit melihat & mendengar.</li>
      <li>🪂 Kiriman udara jatuh siang hari mulai Hari 2 — isinya langka, tapi suaranya memancing zombie.</li>
      <li>🧨 Petasan memancing zombie menjauh. Jebakan Paku menahan & melukai mereka.</li>
      <li>🐱 Beri makan kucing liar di taman — Mochi akan ikut dan mendesis kalau ada zombie.</li>
      <li>🚪 Zombie hanya bisa masuk lewat pintu terbuka/rusak atau jendela pecah. Tutup pintu & barikade jendela!</li></ul>`;
  }
  askHug(name, ok) {
    const a = $('ask'); a.innerHTML = `<span>${esc(name)} mau memelukmu</span>`;
    const b = document.createElement('button'); b.className = 'btn sm'; b.textContent = 'Peluk balik'; b.onclick = () => { a.classList.add('hidden'); ok(); };
    a.appendChild(b); a.classList.remove('hidden'); clearTimeout(this._ak); this._ak = setTimeout(() => a.classList.add('hidden'), 7000);
  }

  // ---------- sheet ----------
  openSheet(kind, title, body) {
    this.closeSheet(); const root = $('sheet-root');
    const s = document.createElement('div'); s.className = 'sheet pe';
    s.innerHTML = `<header><div class="h">${esc(title)}</div><button class="x" aria-label="Tutup">✕</button></header><div class="sbody"></div>`;
    s.querySelector('.x').onclick = () => this.closeSheet();
    root.appendChild(s); this.sheet = { kind, el: s, body: s.querySelector('.sbody') };
    if (this.g) { this.g.input.jx = this.g.input.jy = 0; this.g.input.atk = false; }
    return this.sheet.body;
  }
  closeSheet() { if (this.sheet) { this.sheet.el.remove(); this.sheet = null; this.cont = null; if (this.g && this.g.solo) this.g.paused = false; } }

  itemCard(it, i, sel) {
    const def = ITEMS[it.id] || { n: it.id, cat: '' };
    const cls = def.cat === 'makanan' || def.cat === 'minuman' ? 'food' : def.cat === 'medis' ? 'med' : def.cat === 'senjata' ? 'wpn' : '';
    const du = it.dur !== undefined && def.wpn ? `<div class="du"><i style="width:${Math.round(it.dur / def.wpn.dur * 100)}%"></i></div>` : '';
    return `<button class="it ${cls}${sel ? ' sel' : ''}" data-i="${i}"><img src="${iconFor(it.id)}" alt=""><span class="n">${esc(def.n)}</span>${it.n > 1 ? `<span class="q">${it.n}</span>` : ''}${du}</button>`;
  }
  openInv(tab = 'tas') {
    const g = this.g; if (!g) return;
    const body = this.openSheet('inv', 'Tas & Diri'); this.invTab = tab;
    this.renderInv();
    this.snd.play('open', undefined, undefined, .5);
    return body;
  }
  refreshInv() { if (this.sheet?.kind === 'inv') this.renderInv(); }
  renderInv() {
    const g = this.g, d = g.me.d, body = this.sheet.body;
    const cats = [['semua', 'Semua'], ['makanan', 'Makan/Minum'], ['medis', 'Medis'], ['senjata', 'Senjata'], ['bahan', 'Bahan & Alat']];
    if (this.invTab === 'diri') { this.renderSelf(body); return; }
    const list = d.inv.map((it, i) => [it, i]).filter(([it]) => {
      const c = ITEMS[it.id]?.cat; if (this.filter === 'semua') return true;
      if (this.filter === 'makanan') return c === 'makanan' || c === 'minuman';
      if (this.filter === 'bahan') return c === 'bahan' || c === 'alat' || c === 'spesial';
      return c === this.filter;
    });
    body.innerHTML = `<div class="tabs"><button class="on">Tas</button><button data-tab="diri">Skill &amp; Ikatan</button></div>
      <div class="row" style="align-items:center;margin:8px 0"><b style="flex:2">Berat ${g.weight()} / ${g.capacity()} kg</b>
      ${d.hand ? `<button class="btn sm ghost" id="unq" style="flex:2"><img src="${iconFor(d.hand.id)}" width="28" alt="">Lepas ${esc(ITEMS[d.hand.id].n)}</button>` : '<span style="flex:2;font-size:14px;opacity:.7">Tangan kosong (dorong zombie)</span>'}</div>
      <div class="row" style="gap:6px;margin-bottom:8px">${cats.map(([k, n]) => `<button class="chip${this.filter === k ? ' on' : ''}" data-f="${k}" style="flex:none">${n}</button>`).join('')}</div>
      <div class="grid">${list.map(([it, i]) => this.itemCard(it, i, this.sel === i)).join('') || '<p class="note">Kosong. Geledah lemari & kulkas!</p>'}</div>
      <div id="dt"></div>`;
    body.querySelector('[data-tab=diri]').onclick = () => { this.invTab = 'diri'; this.renderInv(); };
    body.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { this.filter = b.dataset.f; this.sel = null; this.renderInv(); });
    const u = body.querySelector('#unq'); if (u) u.onclick = () => { g.unequip(); this.renderInv(); };
    body.querySelectorAll('.it').forEach(b => b.onclick = () => { this.sel = +b.dataset.i; this.renderInv(); });
    if (this.sel !== null && d.inv[this.sel]) this.renderDetail(body.querySelector('#dt'), this.sel);
  }
  renderDetail(el, i) {
    const g = this.g, it = g.me.d.inv[i], def = ITEMS[it.id];
    const acts = [];
    if (def.eat) acts.push([def.cat === 'minuman' ? 'Minum' : 'Makan', () => g.useItem(i)]);
    if (def.med) acts.push(['Obati diri', () => g.useItem(i)]);
    if (def.comfort) acts.push(['Peluk boneka', () => g.useItem(i)]);
    if (def.book) acts.push(['Baca buku', () => g.useItem(i)]);
    if (def.trap) acts.push(['Pasang di depanku', () => g.useItem(i)]);
    if (def.wpn || def.throwable) acts.push(['Pegang', () => g.equip(i)]);
    if (it.id === 'senter') acts.push([g.me.d.lightOn ? 'Matikan' : 'Nyalakan', () => g.equip(i)]);
    if (g.partner && !g.partner.offline) acts.push([def.gift ? `Hadiahkan ke ${g.partner.d.name}` : def.eat ? `Suapin ${g.partner.d.name}` : `Beri ke ${g.partner.d.name}`, () => g.giveTo(i)]);
    acts.push(['Buang 1', () => g.dropItem(i, 1)]);
    if (it.n > 1) acts.push(['Buang semua', () => g.dropItem(i)]);
    const eff = def.eat || def.med;
    const effT = eff ? Object.entries(eff).map(([k, v]) => ({ food: 'Kenyang', water: 'Minum', mood: 'Mood', energy: 'Energi', hp: 'Darah', bleed: 'Stop darah', infection: 'Sembuhkan infeksi' }[k] + (typeof v === 'number' && k !== 'bleed' && k !== 'infection' ? ` ${v > 0 ? '+' : ''}${v}` : ''))).join(' · ') : def.wpn ? `Damage ${def.wpn.dmg} · Jangkauan ${def.wpn.rng} m${it.dur !== undefined ? ` · Ketahanan ${it.dur}/${def.wpn.dur}` : ''}` : '';
    el.innerHTML = `<div class="detail"><div class="h">${esc(def.n)}</div><p>${esc(def.d || '')} ${effT ? `<b>${effT}</b>` : ''} <span style="opacity:.6">· ${def.w} kg</span></p><div class="row" style="gap:6px"></div></div>`;
    const row = el.querySelector('.row');
    acts.forEach(([n, fn], k) => { const b = document.createElement('button'); b.className = 'btn sm ' + (k === 0 ? '' : 'ghost'); b.textContent = n; b.onclick = () => { fn(); this.sel = null; this.renderInv(); }; row.appendChild(b); });
  }
  renderSelf(body) {
    const g = this.g, d = g.me.d, t = bondTier(g.bond);
    const perks = ['Mulai dari sini', 'Menolong pasangan lebih cepat', '+15% damage saat berdekatan', 'Pelukan menyembuhkan 2x, mood stabil berdua', 'Jurus Cinta: gelombang kejut berdua (tombol bintang / J)'];
    body.innerHTML = `<div class="tabs"><button data-tab="tas">Tas</button><button class="on">Skill &amp; Ikatan</button></div>
      <div class="skills">${Object.entries(SKILLS).map(([k, n]) => { const s = d.skills[k], need = 40 * Math.pow(s.l + 1, 1.4); return `<div class="sk"><span>${n}</span><div class="tr"><div class="fi" style="width:${s.l >= 10 ? 100 : s.x / need * 100}%"></div></div><span>Lv ${s.l}</span></div>`; }).join('')}</div>
      <div class="lbl">Ikatan kalian · ${Math.round(g.bond)}%</div>
      ${BOND_TIERS.map((b, i) => `<div class="tier${i <= t ? ' on' : ''}"><svg width="20" height="20"><use href="#i-hug"/></svg><span>${b.n} — ${perks[i]}</span></div>`).join('')}
      <p class="note">Zombie dikalahkan: ${d.kills} (berdua: ${g.stats?.kills ?? 0}) · Bertahan sampai Hari ${g.day}</p>`;
    body.querySelector('[data-tab=tas]').onclick = () => { this.invTab = 'tas'; this.renderInv(); };
  }
  openCont(c) {
    const body = this.openSheet('cont', c.name); this.cont = c; this.renderCont(); return body;
  }
  refreshCont() { if (this.sheet?.kind === 'cont') this.renderCont(); if (this.sheet?.kind === 'inv') this.renderInv(); }
  renderCont() {
    const g = this.g, c = this.cont, body = this.sheet.body; if (!c) return;
    const items = c.items || [];
    body.innerHTML = `<div class="cols"><div><h4>${esc(c.name)} <button class="chip" id="all" style="margin-left:6px">Ambil semua</button></h4><div class="grid" id="cg">${items.map((it, i) => this.itemCard(it, i)).join('') || '<p class="note">Kosong.</p>'}</div></div>
      <div><h4>Tas kamu · ${g.weight()}/${g.capacity()} kg</h4><div class="grid" id="mg">${g.me.d.inv.map((it, i) => this.itemCard(it, i)).join('') || '<p class="note">Tas kosong.</p>'}</div></div></div>
      <p class="note">Ketuk barang untuk memindahkan.</p>`;
    body.querySelectorAll('#cg .it').forEach(b => b.onclick = () => { g.transfer(c, +b.dataset.i, true); this.after(); });
    body.querySelectorAll('#mg .it').forEach(b => b.onclick = () => { g.transfer(c, +b.dataset.i, false); this.after(); });
    body.querySelector('#all').onclick = () => { while ((c.items || []).length) g.transfer(c, 0, true); this.after(); };
  }
  after() { if (this.cont && !this.cont.items?.length && this.cont.kind === 'pile') { this.closeSheet(); return; } this.renderCont(); }
  openCraft(filter) {
    const g = this.g; if (!g) return;
    const body = this.openSheet('craft', filter === 'stove' ? 'Masak di Kompor' : 'Racik Barang');
    const render = () => {
      body.innerHTML = RECIPES.filter(r => filter === 'stove' ? r.at === 'stove' : true).map(r => {
        const okAll = Object.entries(r.need).every(([id, n]) => g.count(id) >= n), needStove = r.at === 'stove' && filter !== 'stove';
        return `<div class="recipe"><img src="${iconFor(r.out)}" alt=""><div><b>${esc(ITEMS[r.out].n)}${r.n > 1 ? ' ×' + r.n : ''}</b><div class="need">${Object.entries(r.need).map(([id, n]) => `<span class="${g.count(id) >= n ? '' : 'no'}">${esc(ITEMS[id].n)} ${g.count(id)}/${n}</span>`).join(' · ')}${needStove ? ' · <span class="no">butuh kompor</span>' : ''}</div></div>
          <button class="btn sm ${okAll && !needStove ? 'mint' : 'ghost'}" data-r="${r.id}" ${okAll && !needStove ? '' : 'disabled style="opacity:.5"'}>${r.at === 'stove' ? 'Masak' : 'Racik'}</button></div>`;
      }).join('') + '<p class="note">Barikade dibuat langsung di jendela/pintu (palu + papan + 2 paku).</p>';
      body.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { const r = RECIPES.find(x => x.id === b.dataset.r); if (r.at === 'stove') { g.startAction(2, 'Memasak…', () => { g.craft(r); this.toast('Harum sekali…', 'good'); }); this.closeSheet(); } else { g.craft(r); render(); } });
    };
    render();
  }
  openEmote() {
    const g = this.g; if (!g) return;
    const body = this.openSheet('emote', 'Ekspresi');
    const E = [['hati', 'Kirim hati'], ['sini', 'Sini!'], ['bahaya', 'Awas zombie!'], ['ayo', 'Ayo pergi!'], ['lapar', 'Laper…'], ['makasih', 'Makasih sayang']];
    body.innerHTML = `<div class="emotes">${E.map(([k, n]) => `<button class="btn sm ${k === 'hati' ? '' : k === 'bahaya' ? 'butter' : 'lav'}" data-e="${k}">${n}</button>`).join('')}</div><p class="note">"Sini!" dan "Awas zombie!" juga menandai posisimu di peta pasangan.</p>`;
    body.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { g.emote(b.dataset.e); this.closeSheet(); });
  }
  openPause() {
    const g = this.g; if (!g) return;
    const body = this.openSheet('pause', g.solo ? 'Jeda' : 'Menu');
    if (g.solo) g.paused = true;
    body.innerHTML = `<div class="menu" style="width:100%">
      <button class="btn mint" id="p-res">Lanjutkan</button>
      <div id="p-fsbox"></div>
      <button class="btn lav" id="p-save">Simpan sekarang</button>
      <div class="range"><span>Musik</span><input type="range" id="p-mu" min="0" max="1" step=".05" value="${this.snd.vol.music}"></div>
      <div class="range"><span>Efek</span><input type="range" id="p-sf" min="0" max="1" step=".05" value="${this.snd.vol.sfx}"></div>
      <div class="tabs"><button data-q="low" class="${g.quality === 'low' ? 'on' : ''}">Grafis hemat</button><button data-q="high" class="${g.quality === 'high' ? 'on' : ''}">Grafis bagus</button></div>
      ${g.net ? `<p class="note">Ruangan <b>${esc(g.net.room.code)}</b> · kamu ${g.slot === 'p1' ? 'Pemain 1' : 'Pemain 2'} · ${g.isHost ? 'host dunia' : 'tamu'}</p>` : '<p class="note">Mode sendiri: progres tersimpan di perangkat ini.</p>'}
      <button class="btn ghost" id="p-quit">Simpan &amp; keluar ke judul</button></div>`;
    body.querySelector('#p-res').onclick = () => this.closeSheet();
    body.querySelector('#p-save').onclick = () => g.save(true);
    body.querySelector('#p-mu').oninput = e => { this.snd.vol.music = +e.target.value; this.snd.applyVol(); };
    body.querySelector('#p-sf').oninput = e => { this.snd.vol.sfx = +e.target.value; this.snd.applyVol(); };
    body.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { g.setQuality(b.dataset.q); body.querySelectorAll('[data-q]').forEach(x => x.classList.toggle('on', x === b)); });
    body.querySelector('#p-quit').onclick = () => this.onQuit?.();
    const box = body.querySelector('#p-fsbox');
    this.fsRow = () => {
      if (!box.isConnected) return;
      if (FS.standalone) { box.innerHTML = '<p class="note">Dibuka dari layar utama — sudah tampil penuh.</p>'; return; }
      if (!FS.supported) { box.innerHTML = '<p class="note">Browser ini belum mendukung layar penuh. Di iPhone: tombol Bagikan → <b>Tambah ke Layar Utama</b>, lalu buka game dari ikonnya.</p>'; return; }
      box.innerHTML = `<div class="tabs"><button id="p-fs" class="${FS.on ? 'on' : ''}">${FS.on ? 'Keluar layar penuh' : 'Layar penuh'}</button><button id="p-lock" class="${FS.lockPref ? 'on' : ''}">Kunci landscape</button></div>
        <label class="chk"><input type="checkbox" id="p-auto" ${FS.auto ? 'checked' : ''}> Otomatis layar penuh saat HP dimiringkan</label>`;
      box.querySelector('#p-fs').onclick = async () => { FS.userExited = false; await FS.toggle(); this.fsRow(); };
      box.querySelector('#p-lock').onclick = async () => { const ok = await FS.setLock(!FS.lockPref); if (FS.lockPref && !ok) this.toast('HP ini tidak mengizinkan kunci layar — matikan rotasi otomatis di HP saja.', 'bad'); this.fsRow(); };
      box.querySelector('#p-auto').onchange = e => FS.setAuto(e.target.checked);
    };
    this.fsRow();
  }
}
