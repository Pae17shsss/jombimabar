// ===== Alur menu: judul → karakter → solo / ruangan online =====
import { Sound } from './audio.js?v=20261206f';
import { UI, portrait } from './ui.js?v=20261206f';
import { Game, newPlayerData } from './game.js?v=20261206f';
import { Net, getConfig, setConfig } from './net.js?v=20261206f';
import { PLAYER_COLORS, HAIR_COLORS, ACCESSORIES } from './config.js?v=20261206f';
import { FS, initFullscreen } from './fullscreen.js?v=20261206f';

const $ = (s) => document.getElementById(s);
const snd = new Sound();
const ui = new UI(snd);
const game = new Game($('c'), ui, snd);
game.menuScene();
window.__game = game;

const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
const prof = store.get('tu_profile', { name: '', bot: 'Buby', look: { color: PLAYER_COLORS[0].hex, hair: HAIR_COLORS[0], acc: 'pita' } });
let mode = 'solo', net = null;

function show(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('hidden', s.id !== id));
  if (id === 's-title') $('b-cont').classList.toggle('hidden', !store.get('tu_solo', null));
}
document.querySelectorAll('[data-back]').forEach(b => b.onclick = () => { snd.init(); snd.play('ui'); show(b.dataset.back); });
document.addEventListener('pointerdown', () => snd.init(), { once: true });

// ---------- pembuat karakter ----------
function renderCreator() {
  $('f-name').value = prof.name; $('f-bot').value = prof.bot;
  $('f-color').innerHTML = PLAYER_COLORS.map(c => `<button class="sw${c.hex === prof.look.color ? ' on' : ''}" style="background:#${c.hex.toString(16).padStart(6, '0')}" data-c="${c.hex}" aria-label="${c.name}"></button>`).join('');
  $('f-hair').innerHTML = HAIR_COLORS.map(c => `<button class="sw${c === prof.look.hair ? ' on' : ''}" style="background:#${c.toString(16).padStart(6, '0')}" data-h="${c}" aria-label="Rambut"></button>`).join('');
  $('f-acc').innerHTML = ACCESSORIES.map(a => `<button class="chip${a.id === prof.look.acc ? ' on' : ''}" data-a="${a.id}">${a.name}</button>`).join('');
  $('f-color').querySelectorAll('[data-c]').forEach(b => b.onclick = () => { prof.look.color = +b.dataset.c; renderCreator(); snd.play('ui'); });
  $('f-hair').querySelectorAll('[data-h]').forEach(b => b.onclick = () => { prof.look.hair = +b.dataset.h; renderCreator(); snd.play('ui'); });
  $('f-acc').querySelectorAll('[data-a]').forEach(b => b.onclick = () => { prof.look.acc = b.dataset.a; renderCreator(); snd.play('ui'); });
  try { $('pv').src = portrait(prof.look); } catch (e) {}
  $('botname-wrap').classList.toggle('hidden', mode !== 'solo');
}
function readCreator() {
  prof.name = ($('f-name').value || '').trim().slice(0, 14) || 'Aku';
  prof.bot = ($('f-bot').value || '').trim().slice(0, 14) || 'Buby';
  store.set('tu_profile', prof);
}
function botLook() {
  const i = PLAYER_COLORS.findIndex(c => c.hex === prof.look.color);
  return { color: PLAYER_COLORS[(i + 1) % PLAYER_COLORS.length].hex, hair: HAIR_COLORS[(HAIR_COLORS.indexOf(prof.look.hair) + 1) % HAIR_COLORS.length], acc: prof.look.acc === 'pita' ? 'kupluk' : 'pita' };
}

$('b-solo').onclick = () => { snd.init(); snd.play('ui'); mode = 'solo'; renderCreator(); show('s-create'); };
$('b-online').onclick = () => { snd.init(); snd.play('ui'); mode = 'online'; renderCreator(); show('s-create'); };
$('b-help').onclick = () => { snd.init(); snd.play('ui'); show('s-help'); };
$('b-set').onclick = () => { snd.init(); snd.play('ui'); openSettings(); };
$('b-cont').onclick = () => { snd.init(); startSolo(store.get('tu_solo', null)); };
$('b-go').onclick = () => {
  snd.play('ui'); readCreator();
  if (mode === 'solo') {
    if (store.get('tu_solo', null) && !confirmInline('Mulai dunia baru? Simpanan mode sendiri yang lama akan ditimpa.')) return;
    startSolo(null);
  } else { prepOnline(); show('s-online'); }
};
let confirmArmed = 0;
function confirmInline(msg) {
  if (Date.now() - confirmArmed < 5000) { confirmArmed = 0; return true; }
  confirmArmed = Date.now(); $('b-go').textContent = 'Ketuk lagi untuk mulai baru'; ui.toast(msg, 'bad');
  setTimeout(() => { $('b-go').textContent = 'Lanjut'; }, 5000); return false;
}

// ---------- mode sendiri ----------
function startSolo(save) {
  show(''); document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden'));
  const seed = save?.seed ?? (Math.random() * 1e9 | 0);
  const me = save?.me ?? newPlayerData('p1', prof.name, { ...prof.look });
  const bot = save?.bot ?? newPlayerData('p2', prof.bot, botLook());
  game.start({ mode: 'solo', seed, save: save?.world || null, me, partner: bot, bot: true });
  if (!save) game.save();
}

// ---------- online ----------
function prepOnline() {
  const last = store.get('tu_room', null);
  $('o-code1').value = 'LMB-' + (1000 + Math.random() * 9000 | 0); $('o-pass1').value = '';
  if (last) { $('o-code2').value = last.code; $('o-pass2').value = last.pass; setSlot(last.slot); }
  $('o-err').textContent = getConfig().ok ? '' : 'Supabase belum diatur — buka Pengaturan di layar judul.';
}
document.querySelectorAll('[data-tab]').forEach(b => {
  if (!b.closest('#s-online')) return;
  b.onclick = () => { b.parentElement.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); $('t-mk').classList.toggle('hidden', b.dataset.tab !== 'mk'); $('t-jn').classList.toggle('hidden', b.dataset.tab !== 'jn'); };
});
let slot = 'p2';
function setSlot(s) { slot = s; $('o-slot').querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.slot === s)); }
$('o-slot').querySelectorAll('button').forEach(b => b.onclick = () => setSlot(b.dataset.slot));

async function busy(btn, fn) {
  const t = btn.textContent; btn.disabled = true; btn.textContent = 'Menghubungkan…'; $('o-err').textContent = '';
  try { await fn(); } catch (e) { $('o-err').textContent = e.message || String(e); } finally { btn.disabled = false; btn.textContent = t; }
}
$('b-mk').onclick = () => busy($('b-mk'), async () => {
  const code = $('o-code1').value.trim().toUpperCase(), pass = $('o-pass1').value;
  if (code.length < 4) throw new Error('Kode minimal 4 karakter'); if (pass.length < 4) throw new Error('Kata sandi minimal 4 karakter');
  net = new Net();
  const seed = Math.random() * 1e9 | 0;
  const me = newPlayerData('p1', prof.name, { ...prof.look });
  await net.createRoom(code, pass, prof.name, me, { seed, day: 1 });
  store.set('tu_room', { code, pass, slot: 'p1' });
  await enterOnline({ seed, save: null, me, partner: newPlayerData('p2', 'Pasangan', botLook()) });
  ui.toast(`Ruangan ${code} siap. Bagikan kode & sandi ke pasanganmu!`, 'love');
});
$('b-jn').onclick = () => busy($('b-jn'), async () => {
  const code = $('o-code2').value.trim().toUpperCase(), pass = $('o-pass2').value;
  net = new Net();
  const r = await net.joinRoom(code, pass, slot, prof.name);
  store.set('tu_room', { code, pass, slot });
  const w = r.world || {}, other = slot === 'p1' ? 'p2' : 'p1';
  const mine = (r.members || []).find(m => m.slot === slot), theirs = (r.members || []).find(m => m.slot === other);
  const me = mine?.player?.slot ? { ...mine.player, name: prof.name, look: { ...prof.look } } : newPlayerData(slot, prof.name, { ...prof.look });
  const partner = theirs?.player?.slot ? { ...theirs.player } : newPlayerData(other, theirs?.nickname || 'Pasangan', botLook());
  await enterOnline({ seed: w.seed ?? (Math.random() * 1e9 | 0), save: w.objs ? w : null, me, partner });
});
async function enterOnline({ seed, save, me, partner }) {
  document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden'));
  game.start({ mode: 'online', seed, save, me, partner, net });
  const ok = await net.connect(m => game.onMsg(m), o => game.onPresence(o));
  if (!ok) ui.toast('Realtime gagal tersambung — progres tetap tersimpan, coba masuk ulang.', 'bad');
  net.send({ t: 'hello' }); game.sendState(true);
  game.save();
}

// ---------- keluar ----------
ui.onQuit = async () => {
  await game.save();
  if (net) { await net.leave(); net = null; }
  ui.hideHud(); game.menuScene();
show('s-title');
};
document.addEventListener('visibilitychange', () => { if (document.hidden && game.mode === 'play') game.save(); });

// ---------- pengaturan ----------
function openSettings() {
  const c = getConfig(); $('sb-url').value = c.url || ''; $('sb-key').value = c.key || ''; $('set-msg').textContent = '';
  $('v-music').value = snd.vol.music; $('v-sfx').value = snd.vol.sfx;
  $('q-tabs').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.q === game.quality));
  show('s-set');
}
$('v-music').oninput = e => { snd.vol.music = +e.target.value; snd.applyVol(); };
$('v-sfx').oninput = e => { snd.vol.sfx = +e.target.value; snd.applyVol(); snd.play('pickup'); };
$('q-tabs').querySelectorAll('button').forEach(b => b.onclick = () => { game.setQuality(b.dataset.q); $('q-tabs').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); });
$('b-sbsave').onclick = async () => {
  setConfig($('sb-url').value, $('sb-key').value);
  const m = $('set-msg'); m.style.color = '#2f7a5a'; m.textContent = 'Mengecek…';
  try {
    const n = new Net(); await n.init();
    try { await n.rpc('tu_list_backups', { p_code: 'CEK-KONEKSI', p_pass: 'xxxx' }); m.textContent = 'Terhubung!'; }
    catch (e) { if (/salah/.test(e.message)) m.textContent = 'Terhubung! Skema database siap.'; else throw e; }
  } catch (e) { m.style.color = '#b0306f'; m.textContent = e.message; }
};

initFullscreen(() => ui.toast('Ketuk layar sekali untuk mode layar penuh', 'love'));
show('s-title');
