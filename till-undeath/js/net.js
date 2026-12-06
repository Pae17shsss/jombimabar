// ===== Supabase: simpan progres + realtime co-op =====
import { SUPABASE_URL, SUPABASE_KEY } from './supabase-config.js?v=20261206d';

let loaded = null;
function loadLib() {
  if (window.supabase) return Promise.resolve();
  if (loaded) return loaded;
  loaded = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = new URL('./lib/supabase.umd.js?v=20261206d', import.meta.url).href;
    s.onload = res; s.onerror = () => rej(new Error('Gagal memuat library Supabase')); document.head.appendChild(s);
  });
  return loaded;
}

export function getConfig() {
  const valid = (u, k) => !!(u && k && /^https:\/\/[^ ]+\.supabase\.co\/?$/.test(u.trim()) && k.trim().length > 30);
  let url = SUPABASE_URL, key = SUPABASE_KEY;
  try { const c = JSON.parse(localStorage.getItem('tu_sb') || 'null'); if (c && valid(c.url, c.key)) { url = c.url.trim().replace(/\/$/, ''); key = c.key.trim(); } else if (c) localStorage.removeItem('tu_sb'); } catch (e) {}
  return { url, key, ok: valid(url, key) };
}
export function setConfig(url, key) { try { localStorage.setItem('tu_sb', JSON.stringify({ url: url.trim(), key: key.trim() })); } catch (e) {} }

export class Net {
  constructor() { this.sb = null; this.ch = null; this.room = null; this.handlers = {}; this.online = {}; this.slot = null; this.connected = false; }
  async init() {
    const c = getConfig(); if (!c.ok) throw new Error('Supabase belum diatur. Buka Pengaturan → isi URL & kunci publik.');
    await loadLib();
    this.sb = window.supabase.createClient(c.url, c.key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  async rpc(fn, args) {
    const { data, error } = await this.sb.rpc(fn, args);
    if (error) throw new Error(prettyErr(error.message));
    return data;
  }
  async createRoom(code, pass, nickname, player, world) {
    await this.init();
    const r = await this.rpc('tu_create_room', { p_code: code, p_pass: pass, p_nickname: nickname, p_player: player, p_world: world });
    this.room = { id: r, code, pass }; this.slot = 'p1';
    return r;
  }
  async joinRoom(code, pass, slot, nickname) {
    await this.init();
    const r = await this.rpc('tu_join_room', { p_code: code, p_pass: pass, p_slot: slot, p_nickname: nickname });
    this.room = { id: r.room_id, code, pass }; this.slot = slot;
    return r; // { room_id, world, members:[{slot,nickname,player}] }
  }
  async saveWorld(world) { if (!this.room) return; return this.rpc('tu_save_world', { p_code: this.room.code, p_pass: this.room.pass, p_world: world }); }
  async savePlayer(player) { if (!this.room) return; return this.rpc('tu_save_player', { p_code: this.room.code, p_pass: this.room.pass, p_slot: this.slot, p_player: player }); }

  connect(onMsg, onPresence) {
    const ch = this.sb.channel('tu-' + this.room.id, { config: { broadcast: { self: false, ack: false }, presence: { key: this.slot } } });
    ch.on('broadcast', { event: 'm' }, ({ payload }) => onMsg(payload));
    ch.on('presence', { event: 'sync' }, () => {
      const st = ch.presenceState(); this.online = {}; for (const k of Object.keys(st)) this.online[k] = Math.min(...st[k].map(x => x.at || Date.now())); onPresence(this.online);
    });
    return new Promise((res) => {
      ch.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') { this.connected = true; await ch.track({ at: this.joinedAt || (this.joinedAt = Date.now()) }); res(true); }
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') { this.connected = false; onPresence(this.online, status); res(false); }
      });
      this.ch = ch;
    });
  }
  send(msg) { if (this.ch && this.connected) this.ch.send({ type: 'broadcast', event: 'm', payload: msg }); }
  async leave() { try { if (this.ch) await this.sb.removeChannel(this.ch); } catch (e) {} this.ch = null; this.connected = false; this.room = null; }
}
function prettyErr(m) {
  if (/wrong_pass/.test(m)) return 'Kode ruangan atau kata sandi salah.';
  if (/code_taken/.test(m)) return 'Kode ruangan sudah dipakai, coba kode lain.';
  if (/Could not find the function|schema cache/.test(m)) return 'Tabel/fungsi belum dibuat. Jalankan supabase/schema.sql di SQL Editor Supabase.';
  if (/Failed to fetch|NetworkError/.test(m)) return 'Tidak bisa terhubung ke Supabase. Cek internet/URL.';
  return m;
}
