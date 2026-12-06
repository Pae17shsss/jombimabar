// ===== Dunia: Kota Lembayung (grid, bangunan, collision, flow field) =====
import * as THREE from './lib/three.module.min.js';
import { PAL, CONTAINERS, LOOT, ITEMS } from './config.js?v=20261206g';
import * as Mdl from './models.js?v=20261206g';
import { bakeFlat, bakeWorld } from './bake.js?v=20261206g';

export const CS = .5, G = 220, WM = G * CS; // 110 m x 110 m (kota diperluas)
export const WORLD_VER = 2;
export const C = { EMPTY: 0, WALL: 1, SOLID: 2, OBJ: 3 };
const WH = 2.5; // tinggi dinding
const DIRS = new Float32Array([1, 0, 1, -1, 0, 1, 0, 1, 1, 0, -1, 1, 1, 1, 1.414, 1, -1, 1.414, -1, 1, 1.414, -1, -1, 1.414]);
const HEAP_K = new Int32Array(G * G * 4), HEAP_D = new Float32Array(G * G * 4);

export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export function hashStr(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

const ROADS = [[24, 30], [52, 58], [80, 86]];
const BLK = [[2, 24], [30, 52], [58, 80], [86, 108]];
const LAYOUT = [
  // [bx, bz, type, door, w(m), d(m)]
  [0, 0, 'rumah', 'S', 13, 10], [1, 0, 'minimarket', 'S', 16, 12], [2, 0, 'rumah', 'S', 12, 10], [3, 0, 'rumah_sakit', 'S', 18, 14],
  [0, 1, 'apotek', 'E', 11, 12], [1, 1, 'taman'], [2, 1, 'polisi', 'W', 12, 13], [3, 1, 'toko_baju', 'W', 12, 10],
  [0, 2, 'rumah', 'N', 13, 10, true], [1, 2, 'kafe', 'N', 13, 10], [2, 2, 'bengkel', 'N', 14, 11], [3, 2, 'sekolah', 'N', 17, 13],
  [0, 3, 'kebun'], [1, 3, 'gudang', 'N', 16, 12], [2, 3, 'spbu', 'N', 10, 8], [3, 3, 'pos_tentara', 'N', 13, 11],
];
const SPLIT = { rumah: 1, polisi: 1, rumah_sakit: 1, sekolah: 1, pos_tentara: 1 };
const BCOL = {
  rumah: [[0xf6d6e4, 0xe98aa9], [0xd9ecf7, 0x9fb7d6], [0xe7ddf6, 0xa996d1], [0xfbe9c8, 0xf0a98d]],
  minimarket: [[0xdff3ea, 0x8fcdb3]], apotek: [[0xffffff, 0xf59ab8]], polisi: [[0xd7e2f2, 0x7f95bf]],
  kafe: [[0xffe1ea, 0xf7b2c9]], bengkel: [[0xf3e2cf, 0xb9a3ea]],
  rumah_sakit: [[0xf4f8ff, 0x9fc4e8]], sekolah: [[0xfbeed2, 0xf0a98d]], gudang: [[0xe3dccf, 0x9f93b5]],
  toko_baju: [[0xfde6f0, 0xd99ac0]], pos_tentara: [[0xdfe6cf, 0x9fb38a]], spbu: [[0xfff3e4, 0xf59ab8]],
};
let GLOW_GEO = null;
const SIGN = { minimarket: 'MINIMARKET', apotek: 'APOTEK', polisi: 'POS POLISI', kafe: 'KAFE MANIS', bengkel: 'BENGKEL', rumah_sakit: 'RUMAH SAKIT', sekolah: 'SEKOLAH', gudang: 'GUDANG', toko_baju: 'BUTIK PITA', pos_tentara: 'POS TENTARA', spbu: 'SPBU' };
export const BNAME = { rumah: 'Rumah', minimarket: 'Minimarket', apotek: 'Apotek', polisi: 'Pos Polisi', kafe: 'Kafe Manis', bengkel: 'Bengkel', rumah_sakit: 'Rumah Sakit', sekolah: 'Sekolah', gudang: 'Gudang', toko_baju: 'Butik Pita', pos_tentara: 'Pos Tentara', spbu: 'SPBU' };

export class World {
  constructor(seed) {
    this.seed = seed; this.rnd = rng(seed);
    this.grid = new Uint8Array(G * G);
    this.objAt = new Int32Array(G * G).fill(-1);
    this.owner = new Int16Array(G * G).fill(-1); // building index per sel (termasuk dinding)
    this.reserved = new Uint8Array(G * G);
    this.buildings = []; this.openings = []; this.furn = []; this.containers = {};
    this.lamps = []; this.piles = {}; this.pileSeq = 1;
    this.plots = {}; this.barrels = {}; this.traps = {}; this.drops = {}; this.canopies = [];
    this.group = new THREE.Group();
    this.dyn = new THREE.Group(); this.group.add(this.dyn);
    this.generate();
  }
  I(i, j) { return j * G + i; }
  cell(x, z) { return [Math.floor(x / CS), Math.floor(z / CS)]; }
  inside(i, j) { return i >= 0 && j >= 0 && i < G && j < G; }

  // ---------- query ----------
  openPass(o) {
    if (o.barricade > 0) return false;
    return o.kind === 'door' ? (o.open || o.hp <= 0) : o.broken;
  }
  blocked(i, j) {
    if (!this.inside(i, j)) return true;
    const k = j * G + i, t = this.grid[k];
    if (t === C.EMPTY) return false;
    if (t === C.OBJ) return !this.openPass(this.openings[this.objAt[k]]);
    return true;
  }
  opaque(i, j) {
    if (!this.inside(i, j)) return true;
    const k = j * G + i, t = this.grid[k];
    if (t === C.WALL) return true;
    if (t === C.OBJ) { const o = this.openings[this.objAt[k]]; return o.kind === 'door' ? (!o.open && o.hp > 0) || o.barricade > 0 : o.barricade >= 2; }
    return false;
  }
  buildingAt(x, z) {
    const [i, j] = this.cell(x, z); if (!this.inside(i, j)) return -1;
    const b = this.owner[j * G + i]; if (b < 0) return -1;
    const B = this.buildings[b];
    return (i > B.x0 && i < B.x1 - 1 && j > B.z0 && j < B.z1 - 1) ? b : -1;
  }
  los(x0, z0, x1, z1) {
    const dx = x1 - x0, dz = z1 - z0, d = Math.hypot(dx, dz), n = Math.ceil(d / .25);
    for (let s = 1; s < n; s++) { const t = s / n; const i = Math.floor((x0 + dx * t) / CS), j = Math.floor((z0 + dz * t) / CS); if (this.opaque(i, j)) return false; }
    return true;
  }
  collide(p, r) {
    for (let it = 0; it < 2; it++) {
      const i0 = Math.floor((p.x - r) / CS), i1 = Math.floor((p.x + r) / CS), j0 = Math.floor((p.z - r) / CS), j1 = Math.floor((p.z + r) / CS);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        if (!this.blocked(i, j)) continue;
        const bx = i * CS, bz = j * CS;
        const cx = clamp(p.x, bx, bx + CS), cz = clamp(p.z, bz, bz + CS);
        let dx = p.x - cx, dz = p.z - cz; const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 > 1e-9) { const d = Math.sqrt(d2), push = r - d; p.x += dx / d * push; p.z += dz / d * push; }
        else { // pusat di dalam sel: dorong ke sisi terdekat
          const l = p.x - bx, rr = bx + CS - p.x, t = p.z - bz, b = bz + CS - p.z, m = Math.min(l, rr, t, b);
          if (m === l) p.x = bx - r; else if (m === rr) p.x = bx + CS + r; else if (m === t) p.z = bz - r; else p.z = bz + CS + r;
        }
      }
    }
    p.x = clamp(p.x, .6, WM - .6); p.z = clamp(p.z, .6, WM - .6);
  }
  move(p, dx, dz, r) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .15));
    for (let s = 0; s < n; s++) { p.x += dx / n; p.z += dz / n; this.collide(p, r); }
  }
  randomFree(rnd, x0 = 2, z0 = 2, x1 = WM - 2, z1 = WM - 2) {
    for (let t = 0; t < 200; t++) {
      const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0); const [i, j] = this.cell(x, z);
      let ok = true; for (let a = -1; a <= 1 && ok; a++) for (let b = -1; b <= 1; b++) if (this.blocked(i + a, j + b)) { ok = false; break; }
      if (ok) return { x, z };
    }
    return { x: 40, z: 27 };
  }

  // ---------- flow field (Dijkstra dari pemain) ----------
  // heap biner bertipe (tanpa alokasi per node). `out` = buffer tujuan (bot pakai buffer sendiri)
  flow(sources, maxD = 110, out) {
    const N = G * G, dist = out || this._dist || (this._dist = new Float32Array(N));
    dist.fill(1e9);
    const hk = HEAP_K, hd = HEAP_D; let n = 0;
    const push = (k, d) => { let i = n++; while (i > 0) { const p = (i - 1) >> 1; if (hd[p] <= d) break; hk[i] = hk[p]; hd[i] = hd[p]; i = p; } hk[i] = k; hd[i] = d; };
    const grid = this.grid, objAt = this.objAt, ops = this.openings;
    for (const s of sources) { const i = Math.floor(s.x / CS), j = Math.floor(s.z / CS); if (!this.inside(i, j)) continue; dist[j * G + i] = 0; push(j * G + i, 0); }
    while (n) {
      const k = hk[0], d = hd[0];
      // pop
      n--; if (n) { const lk = hk[n], ld = hd[n]; let i = 0; for (;;) { const l = 2 * i + 1; if (l >= n) break; let m = l; if (l + 1 < n && hd[l + 1] < hd[l]) m = l + 1; if (hd[m] >= ld) break; hk[i] = hk[m]; hd[i] = hd[m]; i = m; } hk[i] = lk; hd[i] = ld; }
      if (d > dist[k] || d > maxD) continue;
      const i = k % G, j = (k / G) | 0;
      for (let q = 0; q < 8; q++) {
        const a = DIRS[q * 3], b = DIRS[q * 3 + 1], ni = i + a, nj = j + b;
        if (ni < 0 || nj < 0 || ni >= G || nj >= G) continue;
        const nk = nj * G + ni, t = grid[nk];
        if (t === C.WALL || t === C.SOLID) continue;
        let cost = DIRS[q * 3 + 2];
        if (t === C.OBJ && !this.openPass(ops[objAt[nk]])) cost += 9;
        if (a && b && (grid[j * G + ni] !== C.EMPTY || grid[nj * G + i] !== C.EMPTY)) continue;
        const nd = d + cost; if (nd < dist[nk] && n < HEAP_K.length) { dist[nk] = nd; push(nk, nd); }
      }
    }
    return dist;
  }

  // ---------- generator ----------
  generate() {
    const R = this.rnd;
    this.groundCanvas();
    LAYOUT.forEach(([bx, bz, type, door, w, d, home]) => {
      const [X0, X1] = BLK[bx], [Z0, Z1] = BLK[bz];
      if (type === 'taman') { this.makePark(X0, Z0, X1, Z1); return; }
      if (type === 'kebun') { this.makeGarden(X0, Z0, X1, Z1); return; }
      let x0, z0;
      const cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2;
      if (door === 'S') { x0 = cx - w / 2 + (R() - .5) * 2; z0 = Z1 - 3.5 - d; }
      else if (door === 'N') { x0 = cx - w / 2 + (R() - .5) * 2; z0 = Z0 + 3.5; }
      else if (door === 'E') { x0 = X1 - 3.5 - w; z0 = cz - d / 2; }
      else { x0 = X0 + 3.5; z0 = cz - d / 2; }
      const b = this.makeBuilding(type, door, Math.round(x0 / CS), Math.round(z0 / CS), Math.round(w / CS), Math.round(d / CS), !!home);
      if (home) this.homeGarden(b, X0, Z0, X1, Z1);
      if (type === 'spbu') this.makeStation(b);
      if (type === 'pos_tentara') this.makeSandbags(b);
      this.yard(X0, Z0, X1, Z1, b);
    });
    this.makeRoadProps();
    this.makeBorder();
    this.paintGround();
    this.bakeStatic();
  }
  // gabungkan semua mesh statis → jauh lebih sedikit draw call (kunci performa di luar rumah)
  bakeStatic() {
    this.dyn.userData.dyn = true;
    for (const B of this.buildings) {
      const cut = new THREE.Group(); cut.userData.dyn = true;
      const keep = [];
      for (const w of B.walls) {
        const cuts = w.side === 'S' || w.side === 'E' || w.side === 'I';
        if (!w.open && w.y0 === 0 && cuts) cut.add(w.g);
        else if (!w.open && !cuts) continue; // dinding utara/barat: ikut digabung statis
        else { w.g.userData.dyn = true; if (w.open) { if (w.open.hinge) { bakeFlat(w.open.hinge); w.open.hinge.userData.noBake = true; w.open.leaf = w.open.hinge; } w.open.planks.forEach(p => p.userData.noBake = true); if (w.open.shards) w.open.shards.userData.noBake = true; } bakeFlat(w.g); keep.push(w); }
      }
      this.group.add(cut); bakeFlat(cut); keep.push({ g: cut, side: 'I', h: WH, y0: 0 }); B.walls = keep;
      if (B.roofMesh) { B.roofMesh.userData.dyn = true; if (B.siren) B.siren.userData.noBake = true; bakeFlat(B.roofMesh); }
      if (B.sign) B.sign.userData.dyn = true;
    }
    if (this.carousel) { const sp = this.carousel.userData.spin; sp.userData.dyn = true; bakeFlat(sp); }
    for (const l of this.lamps) l.glow.userData.dyn = true;
    for (const c of this.canopies) bakeFlat(c.g);
    this.statics = bakeWorld(this.group, 20);
  }

  setRect(x0, z0, x1, z1, t) { for (let j = z0; j < z1; j++) for (let i = x0; i < x1; i++) if (this.inside(i, j)) this.grid[j * G + i] = t; }
  rectFree(x0, z0, x1, z1, allowRes = false) {
    for (let j = z0; j < z1; j++) for (let i = x0; i < x1; i++) { if (!this.inside(i, j) || this.grid[j * G + i] !== C.EMPTY) return false; if (!allowRes && this.reserved[j * G + i]) return false; }
    return true;
  }
  reserve(i0, j0, i1, j1) { for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) if (this.inside(i, j)) this.reserved[j * G + i] = 1; }

  makeBuilding(type, door, x0, z0, w, d, home) {
    const R = this.rnd, bi = this.buildings.length;
    const x1 = x0 + w, z1 = z0 + d;
    const pal = BCOL[type][R() * BCOL[type].length | 0];
    const B = { i: bi, type, door, x0, z0, x1, z1, wall: pal[0], roof: pal[1], home, walls: [], roofMesh: null, cut: 0 };
    this.buildings.push(B);
    for (let j = z0; j < z1; j++) for (let i = x0; i < x1; i++) this.owner[j * G + i] = bi;
    for (let i = x0; i < x1; i++) { this.grid[z0 * G + i] = C.WALL; this.grid[(z1 - 1) * G + i] = C.WALL; }
    for (let j = z0; j < z1; j++) { this.grid[j * G + x0] = C.WALL; this.grid[j * G + x1 - 1] = C.WALL; }
    // dinding interior (rumah)
    let iw = -1;
    if (SPLIT[type]) {
      iw = x0 + Math.round(w * .42);
      for (let j = z0; j < z1; j++) this.grid[j * G + iw] = C.WALL;
      const dz = z0 + Math.round(d / 2) - 1;
      this.grid[dz * G + iw] = C.EMPTY; this.grid[(dz + 1) * G + iw] = C.EMPTY; this.grid[(dz + 2) * G + iw] = C.EMPTY;
      this.reserve(iw - 3, dz - 1, iw + 4, dz + 4);
      B.doorway = { i: iw, j: dz };
    }
    // pintu depan
    const sideCells = (s) => {
      if (s === 'S') return [...Array(w).keys()].map(k => [x0 + k, z1 - 1]);
      if (s === 'N') return [...Array(w).keys()].map(k => [x0 + k, z0]);
      if (s === 'W') return [...Array(d).keys()].map(k => [x0, z0 + k]);
      return [...Array(d).keys()].map(k => [x1 - 1, z0 + k]);
    };
    const dc = sideCells(door);
    const at = (door === 'S' || door === 'N') ? Math.round(dc.length * (iw > 0 ? .72 : .5)) : Math.round(dc.length * .5);
    this.addOpening('door', [dc[at - 1], dc[at]], door, B);
    // jendela
    for (const s of ['N', 'S', 'W', 'E']) {
      const cs = sideCells(s), n = cs.length;
      for (let k = 4; k < n - 5; k += 7) {
        const a = cs[k], b = cs[k + 1];
        if (this.grid[a[1] * G + a[0]] !== C.WALL || this.grid[b[1] * G + b[0]] !== C.WALL) continue;
        if (s === door && Math.abs(k - at) < 4) continue;
        if (iw > 0 && (Math.abs(a[0] - iw) < 2 || Math.abs(b[0] - iw) < 2)) continue;
        if (R() < .2) continue;
        this.addOpening('win', [a, b], s, B);
      }
    }
    // furnitur
    const rooms = iw > 0 ? [[x0 + 1, z0 + 1, iw, z1 - 1], [iw + 1, z0 + 1, x1 - 1, z1 - 1]] : [[x0 + 1, z0 + 1, x1 - 1, z1 - 1]];
    const F = (room, list) => list.forEach(f => this.placeFurn(B, room, ...f));
    if (type === 'rumah') {
      F(rooms[0], [['bed', 3, 4, null, 'sleep'], ['wardrobe', 3, 2, 'wardrobe'], ['desk', 3, 2, 'desk'], ['bookshelf', 3, 1], ['plant', 1, 1]]);
      F(rooms[1], [['fridge', 2, 2, 'fridge'], ['kitchen', 3, 2, 'kitchen'], ['stove', 2, 2, null, 'cook'], ['sink', 2, 2, null, 'water'], ['sofa', 4, 2], ['tv', 3, 1], ['kitchen', 2, 2, 'kitchen']]);
      if (home) F(rooms[0], [['crate', 2, 2, 'crate']]);
    } else if (type === 'minimarket') {
      const [rx0, rz0, rx1, rz1] = rooms[0];
      for (let j = rz0 + 3; j < rz1 - 6; j += 5) for (let i = rx0 + 4; i < rx1 - 10; i += 11) this.placeAt(B, i, j, 8, 2, 0, R() < .7 ? 'shelfFood' : 'shelfMisc', 'shelfFood');
      F(rooms[0], [['fridge', 2, 2, 'fridge'], ['fridge', 2, 2, 'fridge'], ['fridge', 2, 2, 'fridge'], ['counter', 4, 2, 'desk'], ['crate', 2, 2, 'crate'], ['shelfMisc', 4, 1, 'shelfMisc']]);
    } else if (type === 'apotek') {
      F(rooms[0], [['medcab', 3, 1, 'medcab'], ['medcab', 3, 1, 'medcab'], ['medcab', 3, 1, 'medcab'], ['medcab', 3, 1, 'medcab'], ['counter', 4, 2, 'desk'], ['shelfMisc', 4, 1, 'shelfMisc'], ['plant', 1, 1]]);
      const [rx0, rz0] = rooms[0]; this.placeAt(B, rx0 + 6, rz0 + 9, 6, 2, 0, 'shelfFood', 'shelfMisc');
    } else if (type === 'polisi') {
      F(rooms[0], [['locker', 3, 1, 'locker'], ['locker', 3, 1, 'locker'], ['crate', 2, 2, 'crate'], ['medcab', 3, 1, 'medcab']]);
      F(rooms[1], [['desk', 3, 2, 'desk'], ['desk', 3, 2, 'desk'], ['sofa', 4, 2], ['bookshelf', 3, 1], ['locker', 3, 1, 'locker'], ['plant', 1, 1]]);
    } else if (type === 'kafe') {
      F(rooms[0], [['cafe', 4, 2, 'cafe'], ['cafe', 4, 2, 'cafe'], ['counter', 4, 2, 'cafe'], ['kitchen', 3, 2, 'kitchen'], ['stove', 2, 2, null, 'cook'], ['fridge', 2, 2, 'fridge'], ['sink', 2, 2, null, 'water'], ['plant', 1, 1]]);
      const [rx0, rz0, rx1, rz1] = rooms[0];
      for (let k = 0; k < 3; k++) this.placeAt(B, rx0 + 4 + k * 7, Math.round((rz0 + rz1) / 2) - 1, 3, 3, 0, 'table', null);
    } else if (type === 'bengkel') {
      F(rooms[0], [['tools', 3, 2, 'tools'], ['tools', 3, 2, 'tools'], ['tools', 3, 2, 'tools'], ['crate', 2, 2, 'crate'], ['crate', 2, 2, 'crate'], ['shelfMisc', 4, 1, 'shelfMisc'], ['shelfMisc', 4, 1, 'shelfMisc']]);
      const [rx0, rz0] = rooms[0];
      this.placeCarAt(rx0 + 8, rz0 + 4, false);
    } else if (type === 'rumah_sakit') {
      F(rooms[0], [['hbed', 3, 4, null, 'sleep'], ['hbed', 3, 4, null, 'sleep'], ['hbed', 3, 4], ['medcab', 3, 1, 'hospital'], ['medcab', 3, 1, 'hospital'], ['plant', 1, 1]]);
      F(rooms[1], [['counter', 4, 2, 'desk'], ['medcab', 3, 1, 'hospital'], ['medcab', 3, 1, 'medcab'], ['sofa', 4, 2], ['shelfMisc', 4, 1, 'shelfMisc'], ['plant', 1, 1], ['fridge', 2, 2, 'fridge']]);
    } else if (type === 'sekolah') {
      F(rooms[0], [['blackboard', 5, 1], ['desk', 3, 2, 'desk'], ['bookshelf', 3, 1, 'books']]);
      const [ax0, az0, ax1, az1] = rooms[0];
      for (let j = az0 + 4; j < az1 - 3; j += 4) for (let i = ax0 + 2; i < ax1 - 3; i += 4) this.placeAt(B, i, j, 2, 2, 0, 'schooldesk', null);
      F(rooms[1], [['bookshelf', 3, 1, 'books'], ['bookshelf', 3, 1, 'books'], ['bookshelf', 3, 1, 'books'], ['table', 3, 3], ['plant', 1, 1], ['kitchen', 3, 2, 'kitchen']]);
    } else if (type === 'gudang') {
      const [rx0, rz0, rx1, rz1] = rooms[0];
      for (let j = rz0 + 3; j < rz1 - 6; j += 5) for (let i = rx0 + 4; i < rx1 - 10; i += 11) this.placeAt(B, i, j, 8, 2, 0, 'shelfMisc', 'shelfMisc');
      F(rooms[0], [['crate', 2, 2, 'crate'], ['crate', 2, 2, 'crate'], ['crate', 2, 2, 'crate'], ['crate', 2, 2, 'crate'], ['tools', 3, 2, 'tools'], ['tools', 3, 2, 'tools'], ['shedbox', 3, 2, 'shed']]);
    } else if (type === 'toko_baju') {
      F(rooms[0], [['rack', 4, 1, 'clothes'], ['rack', 4, 1, 'clothes'], ['rack', 4, 1, 'clothes'], ['wardrobe', 3, 2, 'clothes'], ['counter', 4, 2, 'desk'], ['plant', 1, 1], ['sofa', 4, 2]]);
      const [rx0, rz0] = rooms[0]; this.placeAt(B, rx0 + 6, rz0 + 7, 5, 1, 0, 'rack', 'clothes');
    } else if (type === 'pos_tentara') {
      F(rooms[0], [['crate', 2, 2, 'army'], ['crate', 2, 2, 'army'], ['locker', 3, 1, 'army'], ['locker', 3, 1, 'locker'], ['crate', 2, 2, 'crate']]);
      F(rooms[1], [['bed', 3, 4, null, 'sleep'], ['desk', 3, 2, 'desk'], ['medcab', 3, 1, 'medcab'], ['sofa', 4, 2]]);
    } else if (type === 'spbu') {
      F(rooms[0], [['shelfFood', 4, 1, 'shelfFood'], ['shelfFood', 4, 1, 'shelfFood'], ['fridge', 2, 2, 'fridge'], ['counter', 4, 2, 'desk'], ['shelfMisc', 4, 1, 'shelfMisc']]);
    }
    this.buildMeshes(B);
    return B;
  }

  addOpening(kind, cells, side, B) {
    const id = this.openings.length;
    const [a, b] = cells;
    const o = { id, kind, side, cells, b: B.i, x: (a[0] + b[0] + 1) / 2 * CS, z: (a[1] + b[1] + 1) / 2 * CS, axis: (side === 'N' || side === 'S') ? 'x' : 'z', open: false, hp: kind === 'door' ? 120 : 14, broken: false, barricade: 0, bhp: 0 };
    this.openings.push(o);
    for (const [i, j] of cells) { this.grid[j * G + i] = C.OBJ; this.objAt[j * G + i] = id; }
    const dd = kind === 'door' ? 4 : 3;
    if (o.axis === 'x') this.reserve(a[0] - 1, a[1] - dd, b[0] + 2, a[1] + dd + 1); else this.reserve(a[0] - dd, a[1] - 1, a[0] + dd + 1, b[1] + 2);
    if (kind === 'door') B.doorO = o;
  }

  placeFurn(B, room, kind, w, d, cont, act) {
    const R = this.rnd; const [rx0, rz0, rx1, rz1] = room;
    for (let t = 0; t < 60; t++) {
      const side = 'NSWE'[R() * 4 | 0];
      let i, j, fw, fd, rot;
      if (side === 'N' || side === 'S') { fw = w; fd = d; i = rx0 + (R() * (rx1 - rx0 - fw + 1) | 0); j = side === 'N' ? rz0 : rz1 - fd; rot = side === 'N' ? 0 : Math.PI; }
      else { fw = d; fd = w; j = rz0 + (R() * (rz1 - rz0 - fd + 1) | 0); i = side === 'W' ? rx0 : rx1 - fw; rot = side === 'W' ? Math.PI / 2 : -Math.PI / 2; }
      if (!this.rectFree(i, j, i + fw, j + fd)) continue;
      this.addFurn(B, kind, i, j, fw, fd, rot, w, d, cont, act);
      return true;
    }
    return false;
  }
  placeAt(B, i, j, w, d, rot, kind, cont) {
    if (!this.rectFree(i, j, i + w, j + d, true)) return;
    this.addFurn(B, kind, i, j, w, d, rot, w, d, cont, null);
  }
  addFurn(B, kind, i, j, fw, fd, rot, w, d, cont, act) {
    const id = 'f' + this.furn.length;
    const f = { id, kind, i, j, fw, fd, mw: w * CS, md: d * CS, x: (i + fw / 2) * CS, z: (j + fd / 2) * CS, rot, cont, act, b: B ? B.i : -1 };
    this.furn.push(f);
    this.setRect(i, j, i + fw, j + fd, C.SOLID);
    const m = Mdl.makeFurniture(kind, w * CS, d * CS, this.rnd);
    m.position.set(f.x, 0, f.z); m.rotation.y = rot;
    this.group.add(m); f.mesh = m;
    if (cont) this.containers[id] = { id, kind: cont, x: f.x, z: f.z, items: null, name: CONTAINERS[cont].n };
    return f;
  }
  placeCarAt(i, j, alongX) {
    const fw = alongX ? 8 : 4, fd = alongX ? 4 : 8;
    if (!this.rectFree(i, j, i + fw, j + fd, true)) return;
    const id = 'f' + this.furn.length;
    const f = { id, kind: 'car', i, j, fw, fd, x: (i + fw / 2) * CS, z: (j + fd / 2) * CS, cont: 'car', b: -1 };
    this.furn.push(f); this.setRect(i, j, i + fw, j + fd, C.SOLID);
    const m = Mdl.makeCar(this.rnd); m.position.set(f.x, 0, f.z); m.rotation.y = alongX ? Math.PI / 2 * (this.rnd() < .5 ? 1 : -1) : (this.rnd() < .5 ? 0 : Math.PI);
    this.group.add(m);
    this.containers[id] = { id, kind: 'car', x: f.x, z: f.z, items: null, name: 'Bagasi Mobil' };
  }
  addSolidProp(mesh, x, z, ci, cj, cont, name) {
    const [i, j] = this.cell(x, z);
    const i0 = i - (ci >> 1), j0 = j - (cj >> 1);
    if (!this.rectFree(i0, j0, i0 + ci, j0 + cj)) return null;
    this.setRect(i0, j0, i0 + ci, j0 + cj, C.SOLID);
    mesh.position.set(x, 0, z); this.group.add(mesh);
    if (cont) { const id = 'o' + i + '_' + j; this.containers[id] = { id, kind: cont, x, z, items: null, name: name || CONTAINERS[cont].n }; }
    return mesh;
  }

  // petak kebun: tidak menghalangi jalan
  addPlot(x, z, rot) {
    const id = 'g' + Object.keys(this.plots).length;
    const m = Mdl.makeFurniture('plot', 1.8, .9); m.position.set(x, 0, z); m.rotation.y = rot || 0; this.group.add(m);
    const P = { id, x, z, rot: rot || 0, crop: null, t: 0, wet: 0, stage: -1, mesh: null };
    this.plots[id] = P; return P;
  }
  addBarrel(x, z) {
    const m = Mdl.makeFurniture('barrel', .8, .8);
    if (!this.addSolidProp(m, x, z, 2, 2)) return null;
    const id = 'w' + Object.keys(this.barrels).length;
    this.barrels[id] = { id, x, z, lvl: 3 }; return this.barrels[id];
  }
  homeGarden(B, X0, Z0, X1, Z1) {
    // halaman belakang rumah (sisi selatan untuk rumah berpintu utara)
    const zb = B.z1 * CS + 1.6, x0 = B.x0 * CS + .8;
    for (let k = 0; k < 4; k++) this.addPlot(x0 + 1.1 + k * 2.3, Math.min(zb + .6, Z1 - 1.5), 0);
    this.addBarrel(x0 + 10.4, Math.min(zb + .6, Z1 - 1.5));
    const [ri, rj] = this.cell(x0, zb - .6); this.reserve(ri - 1, rj - 1, ri + 25, rj + 5);
  }
  makeGarden(X0, Z0, X1, Z1) {
    const R = this.rnd, cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2;
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) this.addPlot(cx - 6 + c * 3.4 + 1, cz - 5.5 + r * 2.4, 0);
    const shed = Mdl.makeFurniture('shedbox', 1.5, 1); shed.rotation.y = Math.PI;
    this.addSolidProp(shed, cx - 7.5, Z0 + 3, 3, 2, 'shed', 'Lemari Kebun');
    const s2 = Mdl.makeFurniture('shedbox', 1.5, 1); s2.rotation.y = Math.PI; this.addSolidProp(s2, cx + 7.5, Z0 + 3, 3, 2, 'shed', 'Lemari Kebun');
    this.addBarrel(cx - 9, cz + 5); this.addBarrel(cx + 9, cz + 5);
    const sg = Mdl.textSign('KEBUN KOMUNITAS', '#f3fff4', '#3f7a5a', 3.4, .7); sg.position.set(cx, 1.6, Z0 + 1.2); this.group.add(sg);
    for (const s of [-1, 1]) { const post = new THREE.Mesh(Mdl.G.cyl(.06, .06, 1.6, 6), Mdl.toon(0xe2b38f)); post.position.set(cx + s * 1.5, .8, Z0 + 1.15); this.group.add(post); }
    for (let t = 0; t < 10; t++) {
      const x = X0 + 1 + R() * (X1 - X0 - 2), z = Z0 + 1 + R() * (Z1 - Z0 - 2);
      if (Math.abs(x - cx) < 10 && Math.abs(z - cz) < 8) continue;
      if (R() < .6) this.addSolidProp(Mdl.makeTree(R, false), x, z, 2, 2); else { const b = Mdl.makeBush(R); b.position.set(x, 0, z); this.group.add(b); }
    }
    this.garden = { x: cx, z: cz };
  }
  makeStation(B) {
    // kanopi + pompa bensin di depan toko SPBU
    const o = B.doorO, cz = o.z - 4.2, cx = o.x;
    for (const dx of [-2.2, 2.2]) this.addSolidProp(Mdl.makeFurniture('pump', .9, .6), cx + dx, cz, 2, 2, 'pump', 'Pompa Bensin');
    const can = new THREE.Group();
    const top = Mdl.outline(new THREE.Mesh(Mdl.G.box(8, .35, 4.6), Mdl.toon(0xfff3e4)), 1.01); top.position.y = 3.3; can.add(top);
    const band = new THREE.Mesh(Mdl.G.box(8.05, .14, 4.65), Mdl.toon(0xf59ab8)); band.position.y = 3.15; can.add(band);
    can.position.set(cx, 0, cz); can.userData.dyn = true; this.group.add(can); this.canopies.push({ g: can, x0: cx - 4, x1: cx + 4, z0: cz - 2.3, z1: cz + 2.3 });
    for (const [dx, dz] of [[-3.6, -2], [3.6, -2], [-3.6, 2], [3.6, 2]]) {
      const post = new THREE.Mesh(Mdl.G.cyl(.12, .12, 3.2, 8), Mdl.toon(0xf7b2c9)); post.position.y = 1.6;
      const pg = new THREE.Group(); pg.add(post); this.addSolidProp(pg, cx + dx, cz + dz, 1, 1);
    }
  }
  makeSandbags(B) {
    const o = B.doorO;
    for (const dx of [-2.6, 2.6]) { const sb = Mdl.makeFurniture('sandbag', 1.6, .5); this.addSolidProp(sb, o.x + dx, o.z - 1.8, 4, 1); }
    const flag = new THREE.Group(); const pole = new THREE.Mesh(Mdl.G.cyl(.04, .04, 4, 6), Mdl.toon(0xdde3ee)); pole.position.y = 2; flag.add(pole);
    const cloth = new THREE.Mesh(Mdl.G.box(.9, .55, .03), Mdl.toon(0xf59ab8)); cloth.position.set(.47, 3.6, 0); flag.add(cloth);
    this.addSolidProp(flag, o.x + 4.6, o.z - 1.6, 1, 1);
  }
  // titik acak di LUAR bangunan, jauh dari titik-titik tertentu (spawn zombie / kiriman)
  randomOutdoor(rnd, avoid = [], minD = 0, x0 = 3, z0 = 3, x1 = WM - 3, z1 = WM - 3) {
    for (let t = 0; t < 300; t++) {
      const x = x0 + rnd() * (x1 - x0), z = z0 + rnd() * (z1 - z0), i = Math.floor(x / CS), j = Math.floor(z / CS);
      if (!this.inside(i, j)) continue;
      let ok = true;
      for (let a = -2; a <= 2 && ok; a++) for (let b = -2; b <= 2; b++) { const ii = i + a, jj = j + b; if (!this.inside(ii, jj) || this.owner[jj * G + ii] >= 0 || (Math.abs(a) < 2 && Math.abs(b) < 2 && this.blocked(ii, jj))) { ok = false; break; } }
      if (!ok) continue;
      if (avoid.some(p => Math.hypot(p.x - x, p.z - z) < minD)) continue;
      return { x, z };
    }
    return null;
  }

  yard(X0, Z0, X1, Z1, B) {
    const R = this.rnd;
    const bx0 = B.x0 * CS - 1.5, bx1 = B.x1 * CS + 1.5, bz0 = B.z0 * CS - 1.5, bz1 = B.z1 * CS + 1.5;
    for (let t = 0; t < 9; t++) {
      const x = X0 + 1 + R() * (X1 - X0 - 2), z = Z0 + 1 + R() * (Z1 - Z0 - 2);
      if (x > bx0 && x < bx1 && z > bz0 && z < bz1) continue;
      if (R() < .65) this.addSolidProp(Mdl.makeTree(R, R() < .25), x, z, 2, 2);
      else { const b = Mdl.makeBush(R); b.position.set(x, 0, z); this.group.add(b); }
    }
    const o = B.doorO, out = { S: [0, 1.6], N: [0, -1.6], W: [-1.6, 0], E: [1.6, 0] }[B.door];
    const perp = { S: [1, 0], N: [1, 0], W: [0, 1], E: [0, 1] }[B.door];
    this.addSolidProp(Mdl.makeFurniture('trash', .5, .5, R), o.x + out[0] + perp[0] * 2.2, o.z + out[1] + perp[1] * 2.2, 1, 1, 'trash');
    if (B.type === 'rumah') { const mb = Mdl.makeMailbox(); this.addSolidProp(mb, o.x + out[0] * 1.6 - perp[0] * 2.2, o.z + out[1] * 1.6 - perp[1] * 2.2, 1, 1); }
    if (B.type === 'bengkel' || B.type === 'minimarket') this.addSolidProp(Mdl.makeFurniture('dumpster', 2, 1, R), B.x1 * CS + 1.6, B.z0 * CS + 2.5, 4, 2, 'trash', 'Tong Besar');
  }

  makePark(X0, Z0, X1, Z1) {
    const R = this.rnd, cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2;
    const car = Mdl.makeCarousel();
    const [i, j] = this.cell(cx, cz);
    for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) if (a * a + b * b <= 18) this.grid[(j + b) * G + i + a] = C.SOLID;
    car.position.set(cx, 0, cz); this.group.add(car); this.carousel = car;
    const sw = Mdl.makeSwing(); this.addSolidProp(sw, cx - 6, cz - 6, 1, 1); this.swing = sw;
    for (const [x, z, r] of [[cx + 6, cz - 6, 0], [cx - 6, cz + 6.5, Math.PI], [cx + 6.5, cz + 6, Math.PI]]) { const b = Mdl.makeBench(); b.rotation.y = r; this.addSolidProp(b, x, z, 3, 1); }
    for (let t = 0; t < 14; t++) {
      const a = R() * Math.PI * 2, rr = 7.5 + R() * 2.5;
      this.addSolidProp(Mdl.makeTree(R, R() < .3), cx + Math.cos(a) * rr, cz + Math.sin(a) * rr, 2, 2);
    }
    this.park = { x: cx, z: cz };
  }

  makeRoadProps() {
    const R = this.rnd;
    // lampu jalan
    for (const [a, b] of ROADS) for (let t = 4; t < WM - 2; t += 12) {
      for (const [x, z, ry] of [[a - .8, t, Math.PI / 2], [t + 6, b + .8, Math.PI]]) {
        if (ROADS.some(([c, d]) => (z > c - 1 && z < d + 1 && x > c - 1 && x < d + 1))) continue;
        const l = Mdl.makeLamp(); l.rotation.y = ry;
        if (this.addSolidProp(l, x, z, 1, 1)) {
          const glow = new THREE.Mesh(GLOW_GEO || (GLOW_GEO = new THREE.PlaneGeometry(6, 6)), this.glowMat || (this.glowMat = new THREE.MeshBasicMaterial({ map: Mdl.radialTex('rgba(255,236,170,.75)', 'rgba(255,236,170,0)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })));
          glow.rotation.x = -Math.PI / 2; const off = new THREE.Vector3(0, 0, .6).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
          glow.position.set(x + off.x, .03, z + off.z); this.group.add(glow);
          this.lamps.push({ mesh: l, glow });
        }
      }
    }
    // mobil terparkir
    let made = 0;
    for (let t = 0; t < 40 && made < 9; t++) {
      const road = ROADS[R() * 2 | 0], along = R() * (WM - 10) + 5, vertical = R() < .5;
      if (ROADS.some(([c, d]) => along > c - 5 && along < d + 5)) continue;
      const lane = road[0] + 1.2 + (R() < .5 ? 0 : 2.8);
      const x = vertical ? lane : along, z = vertical ? along : lane;
      const [i, j] = this.cell(x, z);
      const before = this.furn.length;
      this.placeCarAt(i - (vertical ? 2 : 4), j - (vertical ? 4 : 2), !vertical);
      if (this.furn.length > before) made++;
    }
  }
  makeBorder() {
    const R = this.rnd;
    for (let t = 0; t < WM; t += 3.2) for (const [x, z] of [[t, .9], [t, WM - .9], [.9, t], [WM - .9, t]]) {
      if (ROADS.some(([a, b]) => (x > a - 1 && x < b + 1) || (z > a - 1 && z < b + 1))) {
        // ujung jalan: barikade beton
        const bl = new THREE.Mesh(Mdl.G.box(2.4, .9, .6), Mdl.toon(0xf4a6c0)); bl.position.set(x, .45, z);
        if (x < 2 || x > WM - 2) bl.rotation.y = Math.PI / 2;
        this.group.add(bl);
        continue;
      }
      const tr = Mdl.makeTree(R, R() < .5); tr.position.set(x + (R() - .5), 0, z + (R() - .5)); tr.scale.setScalar(.9 + R() * .5); this.group.add(tr);
    }
  }

  // ---------- mesh bangunan ----------
  buildMeshes(B) {
    const wallM = Mdl.toon(B.wall), capM = Mdl.toon(0xfff8f0), baseM = Mdl.toon(B.roof);
    const used = new Uint8Array(G * G);
    const isW = (i, j) => this.inside(i, j) && this.owner[j * G + i] === B.i && this.grid[j * G + i] === C.WALL;
    for (let j = B.z0; j < B.z1; j++) for (let i = B.x0; i < B.x1; i++) {
      if (!isW(i, j) || used[j * G + i]) continue;
      let li = i; while (isW(li + 1, j) && !used[j * G + li + 1]) li++;
      let lj = j; if (li === i) while (isW(i, lj + 1) && !used[(lj + 1) * G + i]) lj++;
      for (let a = i; a <= li; a++) for (let b = j; b <= lj; b++) used[b * G + a] = 1;
      const w = (li - i + 1) * CS, d = (lj - j + 1) * CS;
      const side = (j === B.z1 - 1 && li > i) ? 'S' : (j === B.z0 && li > i) ? 'N' : (i === B.x0 && lj >= j) ? 'W' : (i === B.x1 - 1) ? 'E' : 'I';
      this.wallSeg(B, (i * CS + w / 2), (j * CS + d / 2), w, d, WH, side, wallM, capM, baseM, 0);
    }
    for (const o of this.openings.filter(o => o.b === B.i)) this.openingMesh(B, o, wallM, capM);
    if (B.doorway) {
      const { i, j } = B.doorway;
      this.wallSeg(B, (i + .5) * CS, (j + 1.5) * CS, CS, 3 * CS, .4, 'I', wallM, capM, baseM, 2.1);
    }
    // atap
    const w = (B.x1 - B.x0) * CS, d = (B.z1 - B.z0) * CS, cx = B.x0 * CS + w / 2, cz = B.z0 * CS + d / 2;
    const roof = new THREE.Group();
    if (B.type === 'rumah' || B.type === 'kafe') {
      const along = w >= d, span = (along ? d : w) + .8, len = (along ? w : d) + .8, h = 1.8;
      const sh = new THREE.Shape(); sh.moveTo(-span / 2, 0); sh.lineTo(span / 2, 0); sh.lineTo(0, h); sh.closePath();
      const geo = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }); geo.translate(0, 0, -len / 2);
      const rm = new THREE.Mesh(geo, Mdl.toon(B.roof)); if (along) rm.rotation.y = Math.PI / 2;
      roof.add(rm);
      const ridge = new THREE.Mesh(Mdl.G.box(along ? len : .25, .18, along ? .25 : len), Mdl.toon(0xfff3e4)); ridge.position.y = h; roof.add(ridge);
      const chim = Mdl.outline(new THREE.Mesh(Mdl.G.box(.6, 1.2, .6), Mdl.toon(0xe9d6cf))); chim.position.set(along ? w * .25 : .8, 1.4, along ? .7 : d * .2); roof.add(chim);
    } else {
      const top = Mdl.outline(new THREE.Mesh(Mdl.G.box(w + .4, .35, d + .4), Mdl.toon(B.roof)), 1.01); top.position.y = .17; roof.add(top);
      const rim = new THREE.Mesh(Mdl.G.box(w + .5, .12, d + .5), Mdl.toon(0xfff3e4)); rim.position.y = .4; roof.add(rim);
      if (B.type === 'polisi') { const s = new THREE.Mesh(Mdl.G.sph(.25), new THREE.MeshBasicMaterial({ color: 0x9fc4ff })); s.position.set(0, .7, 0); roof.add(s); B.siren = s; }
      if (B.type === 'apotek' || B.type === 'rumah_sakit') { const c1 = new THREE.Mesh(Mdl.G.box(1.4, .4, .4), Mdl.toon(0xf59ab8)); c1.position.y = .7; roof.add(c1); const c2 = c1.clone(); c2.rotation.y = Math.PI / 2; roof.add(c2); }
    }
    roof.position.set(cx, WH, cz); this.group.add(roof); B.roofMesh = roof;
    if (SIGN[B.type]) {
      const s = Mdl.textSign(SIGN[B.type], '#fff3e4', '#5d4277', Math.min(5, w * .6), .9);
      const o = B.doorO, n = { S: [0, 1], N: [0, -1], W: [-1, 0], E: [1, 0] }[B.door];
      s.position.set(o.x + n[0] * .3, WH - .45, o.z + n[1] * .3); s.rotation.y = Math.atan2(n[0], n[1]);
      this.group.add(s); B.sign = s;
    }
    B.cx = cx; B.cz = cz;
  }
  wallSeg(B, x, z, w, d, h, side, wallM, capM, baseM, y0) {
    const g = new THREE.Group(); g.position.set(x, y0, z);
    const m = new THREE.Mesh(Mdl.G.box(w, h, d), wallM); m.position.y = h / 2; g.add(m);
    const cap = new THREE.Mesh(Mdl.G.box(w + .04, .07, d + .04), capM); cap.position.y = h; g.add(cap);
    if (y0 === 0) { const base = new THREE.Mesh(Mdl.G.box(w + .03, .18, d + .03), baseM); base.position.y = .09; g.add(base); }
    this.group.add(g);
    B.walls.push({ g, side, h, y0 });
    return g;
  }
  openingMesh(B, o, wallM, capM) {
    const g = new THREE.Group(); g.position.set(o.x, 0, o.z);
    if (o.axis === 'z') g.rotation.y = Math.PI / 2;
    const L = 1; // 2 sel
    const plankM = Mdl.toon(0xe8bf96);
    const planks = [];
    if (o.kind === 'win') {
      const lo = new THREE.Mesh(Mdl.G.box(L, .9, CS), wallM); lo.position.y = .45; g.add(lo);
      const hi = new THREE.Mesh(Mdl.G.box(L, .6, CS), wallM); hi.position.y = 2.2; g.add(hi);
      const cap = new THREE.Mesh(Mdl.G.box(L + .04, .07, CS + .04), capM); cap.position.y = WH; g.add(cap);
      const fr = Mdl.toon(0xffffff);
      for (const y of [.92, 1.88]) { const b = new THREE.Mesh(Mdl.G.box(L, .06, CS * .6), fr); b.position.y = y; g.add(b); }
      for (const x of [-.47, .47, 0]) { const b = new THREE.Mesh(Mdl.G.box(.05, .96, CS * .4), fr); b.position.set(x, 1.4, 0); g.add(b); }
      const glass = new THREE.Mesh(Mdl.G.box(L - .06, .92, .04), new THREE.MeshToonMaterial({ color: 0xbfe3ff, transparent: true, opacity: .45 })); glass.position.y = 1.4; g.add(glass);
      const shards = new THREE.Group(); shards.visible = false; g.add(shards);
      for (let k = 0; k < 4; k++) { const s = new THREE.Mesh(Mdl.G.cone(.06, .18, 3), glass.material); s.position.set(-.35 + k * .23, 1.0, 0); shards.add(s); }
      for (let k = 0; k < 3; k++) { const p = Mdl.outline(new THREE.Mesh(Mdl.G.box(1.15, .14, .06), plankM), 1.04); p.position.set(0, 1.05 + k * .3, CS / 2 + .03); p.rotation.z = (k - 1) * .18; p.visible = false; g.add(p); planks.push(p); }
      o.glass = glass; o.shards = shards;
    } else {
      const hi = new THREE.Mesh(Mdl.G.box(L, .4, CS), wallM); hi.position.y = 2.3; g.add(hi);
      const cap = new THREE.Mesh(Mdl.G.box(L + .04, .07, CS + .04), capM); cap.position.y = WH; g.add(cap);
      const hinge = new THREE.Group(); hinge.position.set(-L / 2, 0, 0); g.add(hinge);
      const leaf = Mdl.outline(new THREE.Mesh(Mdl.G.box(L - .04, 2.08, .1), Mdl.toon(B.roof)), 1.02); leaf.position.set(L / 2, 1.05, 0); hinge.add(leaf);
      const knob = new THREE.Mesh(Mdl.G.sph(.05), Mdl.toon(PAL.butter)); knob.position.set(L - .15, 1.0, .08); hinge.add(knob);
      const win = new THREE.Mesh(Mdl.G.sph(.14), Mdl.toon(0xfff3e4)); win.position.set(L / 2, 1.6, .05); win.scale.z = .3; hinge.add(win);
      for (let k = 0; k < 3; k++) { const p = Mdl.outline(new THREE.Mesh(Mdl.G.box(1.2, .16, .06), plankM), 1.04); p.position.set(0, .6 + k * .55, CS / 2 + .05); p.rotation.z = (k - 1) * .22; p.visible = false; g.add(p); planks.push(p); }
      o.hinge = hinge; o.leaf = leaf;
    }
    o.planks = planks; o.g = g;
    this.group.add(g);
    B.walls.push({ g, side: o.side, h: WH, y0: 0, open: o });
    this.refreshOpening(o);
  }
  refreshOpening(o) {
    if (o.kind === 'win') { o.glass.visible = !o.broken; o.shards.visible = o.broken; }
    else { o.leaf.visible = o.hp > 0; o.hinge.userData.target = o.open ? -Math.PI / 2 * (o.side === 'S' || o.side === 'E' ? -1 : 1) : 0; }
    o.planks.forEach((p, k) => p.visible = k < o.barricade);
  }

  // ---------- tanah (canvas) ----------
  groundCanvas() {
    this.gc = document.createElement('canvas'); this.gc.width = this.gc.height = 2048;
  }
  paintGround() {
    const c = this.gc, x = c.getContext('2d'), S = c.width / WM, R = rng(this.seed + 7);
    x.fillStyle = '#c4e7d3'; x.fillRect(0, 0, c.width, c.height);
    for (let k = 0; k < 9000; k++) { x.fillStyle = R() < .5 ? 'rgba(150,205,180,.45)' : 'rgba(230,250,238,.5)'; x.fillRect(R() * c.width, R() * c.height, 3 + R() * 5, 2 + R() * 3); }
    for (let k = 0; k < 500; k++) { x.fillStyle = ['#f7b2c9', '#fbe6a2', '#ffffff', '#c8b6e8'][k % 4]; x.beginPath(); x.arc(R() * c.width, R() * c.height, 2.5, 0, 7); x.fill(); }
    if (this.park) { x.fillStyle = '#f5e2c9'; x.beginPath(); x.arc(this.park.x * S, this.park.z * S, 7 * S, 0, 7); x.fill(); x.strokeStyle = '#e9cfae'; x.lineWidth = 6; x.stroke(); }
    if (this.garden) { const g = this.garden; x.fillStyle = '#e6d3b4'; x.fillRect((g.x - 8) * S, (g.z - 7) * S, 16 * S, 14 * S); }
    for (const c of this.canopies) { x.fillStyle = '#d9d3e0'; x.fillRect((c.x0 - 1.5) * S, (c.z0 - 1.5) * S, (c.x1 - c.x0 + 3) * S, (c.z1 - c.z0 + 4) * S); x.fillStyle = '#fbe6a2'; for (let t = c.x0; t < c.x1; t += 1.2) x.fillRect(t * S, (c.z1 + 1.8) * S, .6 * S, .12 * S); }
    for (const P of Object.values(this.plots)) { x.fillStyle = '#a77a5e'; x.fillRect((P.x - 1) * S, (P.z - .55) * S, 2 * S, 1.1 * S); }
    // trotoar + jalan
    for (const [a, b] of ROADS) {
      x.fillStyle = '#efe2d6'; x.fillRect((a - 1.6) * S, 0, (b - a + 3.2) * S, c.height); x.fillRect(0, (a - 1.6) * S, c.width, (b - a + 3.2) * S);
    }
    x.strokeStyle = 'rgba(190,170,190,.5)'; x.lineWidth = 2;
    for (const [a, b] of ROADS) for (let t = 0; t < WM; t += 1.6) {
      x.beginPath(); x.moveTo((a - 1.6) * S, t * S); x.lineTo(a * S, t * S); x.moveTo(b * S, t * S); x.lineTo((b + 1.6) * S, t * S);
      x.moveTo(t * S, (a - 1.6) * S); x.lineTo(t * S, a * S); x.moveTo(t * S, b * S); x.lineTo(t * S, (b + 1.6) * S); x.stroke();
    }
    x.fillStyle = '#a79fb8';
    for (const [a, b] of ROADS) { x.fillRect(a * S, 0, (b - a) * S, c.height); x.fillRect(0, a * S, c.width, (b - a) * S); }
    x.fillStyle = '#fbe6a2';
    for (const [a, b] of ROADS) { const m = (a + b) / 2; for (let t = 0; t < WM; t += 3) { if (ROADS.some(([p, q]) => t > p - 2 && t < q + 1)) continue; x.fillRect((m - .08) * S, t * S, .16 * S, 1.6 * S); x.fillRect(t * S, (m - .08) * S, 1.6 * S, .16 * S); } }
    x.fillStyle = 'rgba(255,255,255,.85)';
    for (const [a, b] of ROADS) for (const [p, q] of ROADS) for (let k = 0; k < 6; k++) {
      x.fillRect((a + .4 + k) * S, (q + .3) * S, .5 * S, 1.4 * S); x.fillRect((a + .4 + k) * S, (p - 1.7) * S, .5 * S, 1.4 * S);
    }
    // noda goo
    for (let k = 0; k < 40; k++) { const px = R() * c.width, pz = R() * c.height; x.fillStyle = 'rgba(176,48,111,.35)'; x.beginPath(); x.ellipse(px, pz, 8 + R() * 20, 5 + R() * 12, R() * 3, 0, 7); x.fill(); }
    // lantai + bayangan bangunan
    for (const B of this.buildings) {
      const x0 = B.x0 * CS * S, z0 = B.z0 * CS * S, w = (B.x1 - B.x0) * CS * S, d = (B.z1 - B.z0) * CS * S;
      x.fillStyle = 'rgba(70,40,90,.18)'; x.fillRect(x0 + 10, z0 + 14, w + 14, d + 14);
      const wood = B.type === 'rumah' || B.type === 'polisi' || B.type === 'bengkel';
      x.fillStyle = wood ? '#f3d3b9' : '#f6f0fb'; x.fillRect(x0, z0, w, d);
      if (wood) { x.strokeStyle = 'rgba(200,150,120,.45)'; x.lineWidth = 2; for (let t = 0; t < d; t += 10) { x.beginPath(); x.moveTo(x0, z0 + t); x.lineTo(x0 + w, z0 + t); x.stroke(); } }
      else { x.fillStyle = B.type === 'kafe' ? '#ffd9e6' : '#dff2ea'; for (let a = 0; a < w; a += 16) for (let b = 0; b < d; b += 16) if (((a + b) / 16) % 2 === 0) x.fillRect(x0 + a, z0 + b, 16, 16); }
      if (B.doorO) { const o = B.doorO, n = { S: [0, 1], N: [0, -1], W: [-1, 0], E: [1, 0] }[B.door]; x.fillStyle = '#efe2d6'; const px = o.x + n[0] * 1.5, pz = o.z + n[1] * 1.5; x.fillRect((px - 1) * S, (pz - 1) * S, 2 * S, 2 * S); x.fillStyle = '#f7b2c9'; x.fillRect((o.x + n[0] * .55 - .5) * S, (o.z + n[1] * .55 - .3) * S, 1 * S, .6 * S); }
    }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(WM + 60, WM + 60), new THREE.MeshToonMaterial({ color: 0xc4e7d3, gradientMap: null }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(WM / 2, -.02, WM / 2); this.group.add(ground);
    const g2 = new THREE.Mesh(new THREE.PlaneGeometry(WM, WM), new THREE.MeshLambertMaterial({ map: tex }));
    g2.rotation.x = -Math.PI / 2; g2.position.set(WM / 2, 0, WM / 2); this.group.add(g2);
    this.groundMesh = g2;
    this.minimap = this.makeMinimap();
  }
  makeMinimap() {
    const N = 440, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'); const S = N / WM;
    x.drawImage(this.gc, 0, 0, N, N);
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      const t = this.grid[j * G + i];
      if (t === C.WALL) { x.fillStyle = '#5d4277'; x.fillRect(i * CS * S, j * CS * S, CS * S + .5, CS * S + .5); }
      else if (t === C.OBJ) { x.fillStyle = '#f59ab8'; x.fillRect(i * CS * S, j * CS * S, CS * S + .5, CS * S + .5); }
    }
    return c;
  }

  // ---------- loot ----------
  lootFor(cid) {
    const c = this.containers[cid];
    if (c.items) return c.items;
    const R = rng(hashStr(this.seed + ':' + cid));
    const def = CONTAINERS[c.kind], table = LOOT[def.loot] || [];
    const items = [];
    const rolls = def.rolls[0] + Math.floor(R() * (def.rolls[1] - def.rolls[0] + 1));
    const tw = table.reduce((s, e) => s + e[1], 0);
    for (let r = 0; r < rolls; r++) {
      let v = R() * tw;
      for (const [id, w, mn, mx] of table) { v -= w; if (v <= 0) { addItem(items, id, mn + Math.floor(R() * (mx - mn + 1))); break; } }
    }
    c.items = items;
    return items;
  }
  homeStarter() {
    const B = this.buildings.find(b => b.home);
    for (const f of this.furn.filter(f => f.b === B.i && f.cont)) {
      const it = [];
      if (f.cont === 'fridge') { addItem(it, 'roti', 2); addItem(it, 'air', 2); addItem(it, 'susu', 1); }
      if (f.cont === 'kitchen') { addItem(it, 'mie', 2); addItem(it, 'wajan', 1); }
      if (f.cont === 'wardrobe') { addItem(it, 'kain', 2); addItem(it, 'perban', 2); addItem(it, 'boneka', 1); }
      if (f.cont === 'crate') { addItem(it, 'palu', 1); addItem(it, 'paku', 10); addItem(it, 'papan', 4); }
      if (f.cont === 'desk') { addItem(it, 'bunga', 1); addItem(it, 'senter', 1); }
      this.containers[f.id].items = it;
    }
    return B;
  }

  // ---------- tumpukan barang di tanah ----------
  addPile(x, z, items, id) {
    id = id || ('p' + Date.now().toString(36) + (this.pileSeq++));
    const c = { id, kind: 'pile', x, z, items, name: 'Barang di Tanah' };
    this.containers[id] = c; this.piles[id] = c;
    this.refreshPile(c);
    return c;
  }
  refreshPile(c) {
    if (c.mesh) { this.dyn.remove(c.mesh); c.mesh = null; }
    if (!c.items.length) { delete this.containers[c.id]; delete this.piles[c.id]; return; }
    const g = new THREE.Group();
    const m = Mdl.makeItem(c.items[0].id); m.position.y = .25; m.scale.setScalar(1.3); g.add(m);
    const ring = new THREE.Mesh(new THREE.RingGeometry(.3, .4, 20), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .6 }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = .03; g.add(ring);
    g.position.set(c.x, 0, c.z); g.userData.bob = m; this.dyn.add(g); c.mesh = g;
  }

  // ---------- kebun ----------
  // tumbuh: 16 jam game kalau disiram, 30 jam kalau tidak
  plotStage(P, now) {
    if (!P.crop) return -1;
    const k = (now - P.t) / (P.wet ? 960 : 1800);
    return k >= 1 ? 2 : k >= .35 ? 1 : 0;
  }
  refreshPlot(P, now) {
    const st = this.plotStage(P, now), key = st + ':' + P.crop + ':' + P.wet;
    if (key === P.key) return st; P.key = key;
    if (P.mesh) { this.dyn.remove(P.mesh); P.mesh = null; }
    if (!P.crop && !P.wet) return st;
    const g = new THREE.Group(); g.position.set(P.x, 0, P.z); g.rotation.y = P.rot;
    if (P.wet) { const w = new THREE.Mesh(Mdl.G.box(1.7, .02, .8), Mdl.toon(0x6f4c40)); w.position.y = .125; g.add(w); }
    if (P.crop) for (const dx of [-.55, 0, .55]) { const c = Mdl.makeCrop(P.crop, st); c.position.x = dx; g.add(c); }
    if (st === 2) { const r = new THREE.Mesh(Mdl.G.tor(.95, .025), Mdl.basic(0xfff3a0)); r.rotation.x = Math.PI / 2; r.scale.set(1, .55, 1); r.position.y = .2; g.add(r); }
    this.dyn.add(g); P.mesh = g;
    return st;
  }
  // ---------- jebakan ----------
  addTrap(x, z, hp, id) {
    id = id || ('t' + Date.now().toString(36) + (this.pileSeq++));
    const m = Mdl.makeTrap(); m.position.set(x, 0, z); m.rotation.y = Math.random() * 3; this.dyn.add(m);
    return (this.traps[id] = { id, x, z, hp, mesh: m });
  }
  removeTrap(id) { const t = this.traps[id]; if (!t) return; this.dyn.remove(t.mesh); delete this.traps[id]; }
  // ---------- kiriman udara ----------
  addDrop(x, z, items, id, fall) {
    id = id || ('d' + Date.now().toString(36) + (this.pileSeq++));
    const m = Mdl.makeDrop(); m.position.set(x, fall ? 24 : 0, z); this.dyn.add(m);
    if (!fall) m.userData.chute.visible = false;
    const c = { id, kind: 'airdrop', x, z, items: items ?? null, name: 'Kiriman Udara', mesh: m, fall: fall ? 1 : 0 };
    this.containers[id] = c; this.drops[id] = c; return c;
  }
  refreshDrop(c) { if (c.items && !c.items.length) { this.dyn.remove(c.mesh); delete this.containers[c.id]; delete this.drops[c.id]; } }

  // ---------- simpan/muat ----------
  state() {
    const containers = {};
    for (const [id, c] of Object.entries(this.containers)) if (c.items && c.kind !== 'pile') containers[id] = c.items;
    const openings = this.openings.filter(o => o.open || o.broken || o.barricade || o.hp !== (o.kind === 'door' ? 120 : 14)).map(o => [o.id, o.open ? 1 : 0, Math.round(o.hp), o.broken ? 1 : 0, o.barricade, Math.round(o.bhp)]);
    const piles = Object.values(this.piles).map(p => ({ id: p.id, x: +p.x.toFixed(2), z: +p.z.toFixed(2), items: p.items }));
    const plots = Object.values(this.plots).filter(p => p.crop || p.wet).map(p => [p.id, p.crop, Math.round(p.t), p.wet]);
    const barrels = Object.values(this.barrels).map(b => [b.id, +b.lvl.toFixed(1)]);
    const traps = Object.values(this.traps).map(t => [t.id, +t.x.toFixed(2), +t.z.toFixed(2), t.hp]);
    const drops = Object.values(this.drops).map(d => ({ id: d.id, x: +d.x.toFixed(2), z: +d.z.toFixed(2), items: d.items }));
    for (const d of drops) delete containers[d.id];
    return { v: WORLD_VER, containers, openings, piles, plots, barrels, traps, drops };
  }
  load(s) {
    if (!s) return;
    for (const [id, items] of Object.entries(s.containers || {})) if (this.containers[id]) this.containers[id].items = items;
    for (const [id, open, hp, broken, bar, bhp] of s.openings || []) { const o = this.openings[id]; if (!o) continue; Object.assign(o, { open: !!open, hp, broken: !!broken, barricade: bar, bhp }); this.refreshOpening(o); }
    for (const p of Object.values(this.piles)) { p.items = []; this.refreshPile(p); }
    for (const p of s.piles || []) this.addPile(p.x, p.z, p.items, p.id);
    for (const P of Object.values(this.plots)) { P.crop = null; P.t = 0; P.wet = 0; }
    for (const [id, crop, t, wet] of s.plots || []) { const P = this.plots[id]; if (P) Object.assign(P, { crop, t, wet }); }
    for (const [id, lvl] of s.barrels || []) if (this.barrels[id]) this.barrels[id].lvl = lvl;
    for (const id of Object.keys(this.traps)) this.removeTrap(id);
    for (const [id, x, z, hp] of s.traps || []) this.addTrap(x, z, hp, id);
    for (const id of Object.keys(this.drops)) { this.dyn.remove(this.drops[id].mesh); delete this.containers[id]; delete this.drops[id]; }
    for (const d of s.drops || []) this.addDrop(d.x, d.z, d.items, d.id, false);
  }
}

export function addItem(list, id, n = 1, dur) {
  const def = ITEMS[id];
  if (def && def.wpn && !def.wpn.ranged) { for (let k = 0; k < n; k++) list.push({ id, n: 1, dur: dur ?? def.wpn.dur }); return list; }
  const ex = list.find(e => e.id === id && e.dur === undefined && dur === undefined);
  if (ex) ex.n += n; else list.push(dur === undefined ? { id, n } : { id, n, dur });
  return list;
}
