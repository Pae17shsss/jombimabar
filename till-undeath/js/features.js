// ===== Fitur dunia: misi harian, kebun, jebakan, petasan, kucing Mochi, hujan, kiriman udara =====
import * as THREE from './lib/three.module.min.js';
import { ITEMS, MISSIONS, MISSION_REWARDS } from './config.js?v=20261206g';
import { addItem, CS, G, WM, BNAME } from './world.js?v=20261206g';
import * as Mdl from './models.js?v=20261206g';
import { bakeNode, disposeBaked } from './bake.js?v=20261206g';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const angLerp = (a, b, t) => { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; };
const D2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const CAT_FOOD = ['ikan', 'kaleng', 'susu', 'roti'];

// ---------- kucing ----------
class Cat {
  constructor(g, x, z) {
    this.g = g; this.x = x; this.z = z; this.tx = x; this.tz = z; this.yaw = 0; this.tyaw = 0; this.spd = 0; this.t = 0;
    this.st = 0; this.adopted = false; this.idleT = 0; this.wT = 0; this.goal = null; this.meowT = 6 + Math.random() * 10; this.stuckT = 0;
    this.mesh = bakeNode(Mdl.makeCat()); this.p = this.mesh.userData.parts;
    const sh = new THREE.Mesh(g.blobGeo, g.blobMat); sh.rotation.x = -Math.PI / 2; sh.position.y = .02; sh.scale.setScalar(.7); this.mesh.add(sh);
    g.scene.add(this.mesh);
  }
  dispose() { this.g.scene.remove(this.mesh); disposeBaked(this.mesh); }
  anim(dt) {
    this.t += dt; const P = this.p, w = Math.min(1, this.spd / 2), ph = this.t * (8 + this.spd * 3);
    P.fl.rotation.x = Math.sin(ph) * .7 * w; P.br.rotation.x = Math.sin(ph) * .7 * w;
    P.fr.rotation.x = -Math.sin(ph) * .7 * w; P.bl.rotation.x = -Math.sin(ph) * .7 * w;
    P.tail.rotation.z = Math.sin(this.t * (this.st === 3 ? .8 : 2.4)) * .45; P.tail.rotation.x = this.st === 2 ? -.6 : 0;
    P.head.rotation.y = Math.sin(this.t * .7) * .3 * (1 - w);
    let by = .22, bx = 0, sy = 1;
    if (this.st === 2) { bx = -.45; by = .2; P.bl.rotation.x = P.br.rotation.x = -1.2; }      // duduk
    if (this.st === 3) { by = .12; sy = .75; P.head.rotation.x = .4; for (const k of ['fl', 'fr', 'bl', 'br']) P[k].rotation.x = 1.4; } // tidur meringkuk
    else P.head.rotation.x = 0;
    P.body.position.y = by + Math.abs(Math.sin(ph)) * .02 * w; P.body.rotation.x = bx; P.body.scale.y = sy;
    this.mesh.position.set(this.x, 0, this.z); this.mesh.rotation.y = this.yaw;
  }
}

export const Features = {
  absNow() { return this.day * 1440 + this.time; },

  // ---------- siklus ----------
  initFeatures(S) {
    const W = this.world;
    this.visited = {}; this.featT = 0; this.plotT = 0; this.catNetSt = null; this.doorWarnDay = -1;
    this.rain = 0; this.rainTarget = 0; this.rainPlan = S?.rainPlan || null; this.dropDay = S?.dropDay || 0;
    this.lures = [];
    const cs = S?.cat, home = W.park || { x: WM / 2, z: WM / 2 };
    this.cat = new Cat(this, cs?.x ?? home.x + 3.5, cs?.z ?? home.z + 3.2);
    this.cat.adopted = !!cs?.adopted;
    if (!this.rainLines) this.makeRain();
    for (const P of Object.values(W.plots)) W.refreshPlot(P, this.absNow());
    this.missionsCheck();
  },
  clearFeatures() { if (this.cat) { this.cat.dispose(); this.cat = null; } this.rain = 0; if (this.rainLines) this.rainLines.visible = false; this.snd.setRain?.(0); },
  featSave() { const c = this.cat; return { cat: c ? { x: +c.x.toFixed(1), z: +c.z.toFixed(1), adopted: c.adopted } : null, rainPlan: this.rainPlan, dropDay: this.dropDay }; },

  updFeatures(dt) {
    const W = this.world, me = this.me;
    this.updRain(dt); this.updDrops(dt); this.updCat(dt); this.updLures(dt);
    if (this.isHost) this.updTraps();
    this.plotT -= dt;
    if (this.plotT <= 0) {
      this.plotT = 1.2; const now = this.absNow();
      for (const P of Object.values(W.plots)) W.refreshPlot(P, now);
    }
    this.featT -= dt;
    if (this.featT <= 0) {
      this.featT = 1;
      const bi = W.buildingAt(me.x, me.z);
      if (bi >= 0) { const t = W.buildings[bi].type; if (!this.visited[t]) { this.visited[t] = 1; this.mission('visit:' + t); } }
      // kiriman udara siang hari (mulai hari ke-2)
      if (this.isHost && this.day >= 2 && this.time >= 13 * 60 && this.time < 20 * 60 && this.dropDay !== this.day) { this.dropDay = this.day; this.spawnDrop(); }
      this.doorWarning();
    }
    for (const c of W.canopies) { const inside = me.x > c.x0 - .5 && me.x < c.x1 + .5 && me.z > c.z0 - .5 && me.z < c.z1 + .5; c.g.visible = !inside; }
  },

  // peringatan logis: zombie hanya masuk lewat pintu terbuka / rusak atau jendela pecah
  doorWarning() {
    if (this.night < .45 || this.doorWarnDay === this.day) return;
    const W = this.world, home = W.buildings.find(b => b.home); if (!home) return;
    const weak = W.openings.filter(o => o.b === home.i && !o.barricade && (o.kind === 'door' ? (o.open || o.hp <= 0) : o.broken));
    if (!weak.length) return;
    this.doorWarnDay = this.day;
    const d = weak.find(o => o.kind === 'door');
    this.ui.toast(d ? (d.hp <= 0 ? 'Pintu rumah rusak! Barikade sebelum zombie masuk.' : 'Pintu rumah masih terbuka — zombie bisa masuk lewat situ!') : 'Ada jendela rumah yang pecah. Barikade biar zombie tidak memanjat masuk!', 'bad');
  },

  // ---------- misi harian ----------
  missionsCheck() {
    const d = this.me.d;
    if (d.missions && d.missions.day === this.day) return;
    const pool = MISSIONS.slice().sort(() => Math.random() - .5), list = []; let visits = 0;
    for (const [k, t, a, b] of pool) {
      if (list.length >= 3) break;
      if (k.startsWith('visit:')) { if (visits++) continue; }
      const n = a + Math.floor(Math.random() * (b - a + 1)), r = MISSION_REWARDS[Math.random() * MISSION_REWARDS.length | 0];
      list.push({ k, t: t.replace('{n}', n), n, p: 0, r, rn: r === 'peluru' ? 6 : r === 'benih' ? 3 : 1 });
    }
    d.missions = { day: this.day, list };
    if (this.mode === 'play' && this.day > 1) this.ui.toast('Misi harian baru tersedia! 📜', 'love');
  },
  mission(k, amt = 1) {
    const m = this.me?.d?.missions; if (!m) return;
    for (const q of m.list) {
      if (q.k !== k || q.p >= q.n) continue;
      q.p = Math.min(q.n, q.p + amt);
      if (q.p >= q.n) {
        addItem(this.me.d.inv, q.r, q.rn); this.bondAdd(2, 'mission');
        for (const s of ['tarung', 'tukang', 'masak', 'bugar']) this.xp(s, 8);
        this.snd.play('level'); this.hearts(this.me.x, this.me.z, 6);
        this.ui.toast(`Misi selesai: ${q.t}! Hadiah: ${ITEMS[q.r].n}${q.rn > 1 ? ' ×' + q.rn : ''} 🎁`, 'good');
        if (m.list.every(x => x.p >= x.n)) this.ui.banner('Semua misi hari ini selesai!', 'Kalian tim terbaik. Ikatan makin kuat ❤');
      } else if (k !== 'kill' || q.p % 3 === 0) this.ui.toast(`📜 ${q.t} (${q.p}/${q.n})`, '');
      this.ui.refreshMissions?.();
    }
  },

  // ---------- kebun ----------
  plotNear(r = 1.4) { let best = null, bd = r; for (const P of Object.values(this.world.plots)) { const d = D2(P, this.me); if (d < bd) { bd = d; best = P; } } return best; },
  syncPlot(P) { this.send({ t: 'plot', id: P.id, c: P.crop, tt: Math.round(P.t), w: P.wet }); this.world.refreshPlot(P, this.absNow()); },
  plantPlot(P) {
    if (!this.take('benih', 1)) { this.snd.play('deny'); return; }
    P.crop = Math.random() < .5 ? 'tomat' : 'wortel'; P.t = this.absNow(); P.wet = this.rain > .5 ? 1 : 0;
    this.snd.play('plant', P.x, P.z); this.xp('masak', 6); this.mission('plant'); this.syncPlot(P);
    if (this.partnerNear(4)) { this.bondAdd(1, 'garden'); this.hearts(P.x, P.z, 3); }
    this.ui.toast(`Menanam ${ITEMS[P.crop].n}${P.wet ? ' (tersiram hujan)' : ' — jangan lupa disiram'}`, 'good');
  },
  waterPlot(P) {
    if (!this.take('air', 1)) { this.snd.play('deny'); return; }
    this.give('botol', 1); P.wet = 1; this.snd.play('drink', P.x, P.z); this.syncPlot(P);
    this.ui.toast('Tanaman disiram — tumbuh 2x lebih cepat 💧', 'good');
  },
  harvestPlot(P) {
    const n = 3 + (Math.random() * 2 | 0) + (this.me.d.skills.masak.l >= 3 ? 1 : 0);
    this.give(P.crop, n); if (Math.random() < .6) this.give('benih', 1 + (Math.random() < .3 ? 1 : 0));
    this.ui.toast(`Panen ${n} ${ITEMS[P.crop].n}! 🌱`, 'good'); this.snd.play('pickup', P.x, P.z);
    P.crop = null; P.t = 0; P.wet = 0; this.xp('masak', 14); this.mission('harvest'); this.syncPlot(P);
    if (this.partnerNear(4)) { this.bondAdd(1.5, 'garden'); this.hearts(P.x, P.z, 5); }
  },
  barrelNear(r = 1.6) { let best = null, bd = r; for (const b of Object.values(this.world.barrels)) { const d = D2(b, this.me); if (d < bd) { bd = d; best = b; } } return best; },
  syncBarrel(b) { this.send({ t: 'bar', id: b.id, l: +b.lvl.toFixed(1) }); },

  featureActions(A) {
    const me = this.me, W = this.world;
    const P = this.plotNear();
    if (P) {
      const st = W.plotStage(P, this.absNow());
      if (!P.crop) A.push(this.count('benih') ? { label: 'Tanam benih', fn: () => this.startAction(1.4, 'Menanam…', () => this.plantPlot(P)), tgt: P } : { label: 'Petak kebun (butuh benih)', fn: () => { this.snd.play('deny'); this.ui.toast('Cari Benih Sayur di Kebun Komunitas, minimarket, atau kiriman udara.', ''); }, tgt: P });
      else if (st === 2) A.push({ label: `Panen ${ITEMS[P.crop].n}`, fn: () => this.startAction(1.2, 'Memanen…', () => this.harvestPlot(P)), tgt: P });
      else {
        const left = Math.max(0, (P.wet ? 960 : 1800) - (this.absNow() - P.t)), h = Math.ceil(left / 60);
        if (!P.wet) A.push(this.count('air') ? { label: 'Siram tanaman', fn: () => this.waterPlot(P), tgt: P } : { label: `Tumbuh… ±${h} jam (siram pakai Botol Air)`, fn: () => this.snd.play('deny'), tgt: P });
        else A.push({ label: `Tumbuh subur… ±${h} jam lagi`, fn: () => this.ui.toast('Sabar ya, tanamannya sedang tumbuh 🌱', ''), tgt: P });
      }
    }
    const b = this.barrelNear();
    if (b) {
      if (b.lvl >= 1) {
        A.push({ label: `Minum air hujan (${Math.floor(b.lvl)})`, fn: () => { b.lvl -= .5; me.d.water = clamp(me.d.water + 25, 0, 100); this.snd.play('drink'); this.syncBarrel(b); }, tgt: b });
        if (this.count('botol')) A.push({ label: 'Isi botol dari tong', fn: () => { b.lvl -= 1; this.take('botol', 1); this.give('air', 1); this.snd.play('drink'); this.syncBarrel(b); this.ui.toast('Botol terisi air hujan', 'good'); }, tgt: b });
      } else A.push({ label: 'Tong air hujan kosong (tunggu hujan)', fn: () => this.snd.play('deny'), tgt: b });
    }
    const c = this.cat;
    if (c && D2(c, me) < 1.7) {
      if (c.adopted) A.push({ label: 'Elus Mochi 🐱', fn: () => this.petCat(), tgt: c });
      else {
        const food = CAT_FOOD.find(id => this.count(id));
        A.push(food ? { label: `Beri ${ITEMS[food].n} ke kucing liar`, fn: () => this.adoptCat(food), tgt: c } : { label: 'Kucing liar (beri ikan/makanan)', fn: () => { this.snd.play('meow', c.x, c.z); this.ui.toast('Kucingnya lapar… coba bawa Ikan Kaleng atau makanan.', ''); }, tgt: c });
      }
    }
  },

  // ---------- jebakan ----------
  placeTrap() {
    const me = this.me, W = this.world, x = me.x + Math.sin(me.yaw) * .9, z = me.z + Math.cos(me.yaw) * .9;
    const [i, j] = W.cell(x, z);
    if (W.blocked(i, j) || W.buildingAt(x, z) < 0 && W.owner[j * G + i] >= 0) { this.ui.toast('Tidak bisa dipasang di situ', 'bad'); return; }
    if (!this.take('jebakan', 1)) return;
    const t = W.addTrap(x, z, ITEMS.jebakan.trap);
    this.send({ t: 'trap', a: 'add', id: t.id, x: +x.toFixed(2), z: +z.toFixed(2), hp: t.hp });
    this.snd.play('hammer', x, z); this.ui.toast('Jebakan paku terpasang', 'good'); this.xp('tukang', 8);
  },
  updTraps() {
    const W = this.world, now = performance.now();
    for (const t of Object.values(W.traps)) {
      for (const z of this.zombies.values()) {
        if (z.dead || (z.trapCd || 0) > now || Math.hypot(z.x - t.x, z.z - t.z) > .6) continue;
        z.trapCd = now + 2500; z.stun = 1.4; z.kx = z.kz = 0; z.flash = .2;
        this.snd.play('snap', t.x, t.z); this.gooBurst(z.x, z.z, 6); this.mission('trap');
        t.hp--; this.send({ t: 'trap', a: 'hp', id: t.id, hp: t.hp, x: t.x, z: t.z });
        z.hp -= 35; if (z.hp <= 0) this.killZombie(z, this.slot);
        if (t.hp <= 0) { W.removeTrap(t.id); this.ui.toast('Satu jebakan paku hancur', ''); break; }
      }
    }
  },

  // ---------- lempar (molotov / petasan) ----------
  throwItem(id) {
    const me = this.me, d = me.d;
    if (d.hand && d.hand.id === id) { d.hand = null; if (this.take(id, 1)) d.hand = { id, n: 1 }; me.setHeld(d.hand?.id || null); }
    else if (!this.take(id, 1)) return;
    const lure = !!ITEMS[id].throwable.lure;
    const t = lure ? null : this.nearestZombie(me, 9, .8), far = lure ? 11 : 6;
    let tx = t ? t.x : me.x + Math.sin(me.yaw) * far, tz = t ? t.z : me.z + Math.cos(me.yaw) * far;
    tx = clamp(tx, 1, WM - 1); tz = clamp(tz, 1, WM - 1);
    me.atkCd = 1; me.swing = 1;
    const m = Mdl.makeItem(id); m.position.set(me.x, 1.2, me.z); this.scene.add(m);
    this.fx.push({ m, life: lure ? .8 : .6, max: lure ? .8 : .6, kind: 'proj', sx: me.x, sz: me.z, tx, tz, done: () => lure ? this.lureAt(tx, tz, true) : this.fireAt(tx, tz, true) });
  },
  lureAt(x, z, local) {
    this.snd.play('bang', x, z, 1.2); this.lures.push({ x, z, t: 2.6 });
    if (local) { this.noise(x, z, ITEMS.petasan.throwable.noise, false, true); this.send({ t: 'lure', x: +x.toFixed(2), z: +z.toFixed(2) }); this.ui.toast('Dor dor dor! Zombie terpancing ke arah petasan.', 'good'); }
  },
  updLures(dt) {
    for (let i = this.lures.length - 1; i >= 0; i--) {
      const L = this.lures[i]; L.t -= dt;
      if (Math.random() < dt * 18) this.particle(L.x + (Math.random() - .5) * .6, .3, L.z + (Math.random() - .5) * .6, [0xfff3a0, 0xff8fb8, 0xa8d2f0][Math.random() * 3 | 0], { vy: 3 + Math.random() * 2, life: .5, size: .22 });
      if (L.t <= 0) this.lures.splice(i, 1);
    }
  },

  // ---------- kucing ----------
  adoptCat(food) {
    const c = this.cat; if (!c || c.adopted || !this.take(food, 1)) return;
    c.adopted = true; this.snd.play('meow', c.x, c.z); this.hearts(c.x, c.z, 10); this.bondAdd(3, 'cat');
    this.ui.banner('Mochi ikut kalian! 🐱', 'Kucing oren ini akan mengikuti dan memperingatkan kalian kalau ada zombie.');
    this.send({ t: 'cat', a: 'adopt' }); this.mission('pet');
  },
  petCat() {
    const d = this.me.d, now = Date.now(), c = this.cat;
    if ((d.cd.pet || 0) > now) { this.snd.play('meow', c.x, c.z); this.ui.toast('Mochi sudah puas dielus. Nanti lagi~', ''); return; }
    d.cd.pet = now + 45000; d.mood = clamp(d.mood + 12, 0, 100);
    this.snd.play('purr', c.x, c.z); this.hearts(c.x, c.z, 5); this.mission('pet'); this.sendFx({ k: 'pet' });
    this.ui.toast('Mochi mendengkur… hati jadi tenang (+12 mood)', 'love');
  },
  updCat(dt) {
    const c = this.cat; if (!c) return;
    const W = this.world;
    if (!this.isHost) {
      c.x = lerp(c.x, c.tx, dt * 8); c.z = lerp(c.z, c.tz, dt * 8); c.yaw = angLerp(c.yaw, c.tyaw, dt * 8);
      c.spd = c.st === 1 ? 2 : 0; c.anim(dt); return;
    }
    const ps = this.players.filter(p => !(p.kind === 'remote' && p.offline) && !p.downed);
    let goal = null, speed = 0, tgt = null;
    if (c.adopted && ps.length) {
      tgt = ps.reduce((a, b) => D2(a, c) < D2(b, c) ? a : b);
      const d = D2(tgt, c);
      if (d > 26) { // kucing selalu menemukan jalan pulang ke pemiliknya
        const bx = tgt.x - Math.sin(tgt.yaw) * 1.4, bz = tgt.z - Math.cos(tgt.yaw) * 1.4, [i, j] = W.cell(bx, bz);
        if (!W.blocked(i, j)) { c.x = bx; c.z = bz; }
      } else if (d > (tgt.sleep ? 1.1 : 2.2)) { goal = tgt; speed = d > 6 ? 4.6 : 2.3; }
    } else if (!c.adopted) {
      const home = W.park || { x: WM / 2, z: WM / 2 };
      c.wT -= dt;
      if (c.wT <= 0) { c.wT = 3 + Math.random() * 5; c.goal = Math.random() < .6 ? { x: home.x + (Math.random() - .5) * 12, z: home.z + (Math.random() - .5) * 12 } : null; }
      if (c.goal && D2(c.goal, c) > .4) { goal = c.goal; speed = 1.2; }
    }
    if (goal) {
      const dx = goal.x - c.x, dz = goal.z - c.z, d = Math.hypot(dx, dz) || 1, bx = c.x, bz = c.z;
      W.move(c, dx / d * speed * dt, dz / d * speed * dt, .18);
      c.spd = Math.hypot(c.x - bx, c.z - bz) / Math.max(dt, 1e-3); c.yaw = angLerp(c.yaw, Math.atan2(dx, dz), dt * 8);
      c.st = 1; c.idleT = 0;
      if (c.spd < .2) { c.stuckT += dt; if (c.stuckT > 1.5 && tgt && D2(tgt, c) > 4) { c.stuckT = 0; const bx2 = tgt.x - Math.sin(tgt.yaw) * 1.2, bz2 = tgt.z - Math.cos(tgt.yaw) * 1.2, [i, j] = W.cell(bx2, bz2); if (!W.blocked(i, j)) { c.x = bx2; c.z = bz2; } } else if (!tgt) c.goal = null; }
      else c.stuckT = 0;
    } else {
      c.spd = 0; c.idleT += dt;
      c.st = tgt?.sleep ? 3 : c.idleT > 2 ? 2 : 0;
      if (tgt) c.yaw = angLerp(c.yaw, Math.atan2(tgt.x - c.x, tgt.z - c.z), dt * 2);
    }
    c.meowT -= dt;
    if (c.meowT <= 0) { c.meowT = 10 + Math.random() * 18; if (c.st !== 3) this.snd.play('meow', c.x, c.z, .6); }
    // peringatan zombie
    if (c.adopted && D2(c, this.me) < 12) {
      c.warnT = (c.warnT || 0) - dt;
      if (c.warnT <= 0) for (const z of this.zombies.values()) if (!z.dead && D2(z, c) < 8 && W.los(z.x, z.z, c.x, c.z)) {
        c.warnT = 25; this.snd.play('hiss', c.x, c.z); this.ui.toast('Mochi mendesis — ada zombie mendekat!', 'bad'); this.bubble(c, '😾'); break;
      }
    }
    c.anim(dt);
  },
  catNet() { const c = this.cat; return c ? [Math.round(c.x * 10), Math.round(c.z * 10), Math.round(c.yaw * 100), c.st, c.adopted ? 1 : 0] : null; },
  catFromNet(a) {
    const c = this.cat; if (!c || !a) return;
    c.tx = a[0] / 10; c.tz = a[1] / 10; c.tyaw = a[2] / 100; c.st = a[3];
    if (a[4] && !c.adopted) c.adopted = true;
    if (Math.hypot(c.x - c.tx, c.z - c.tz) > 6) { c.x = c.tx; c.z = c.tz; }
  },

  // ---------- hujan ----------
  makeRain() {
    const N = 900, pos = new Float32Array(N * 6), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rainDrops = new Float32Array(N * 3);
    for (let k = 0; k < N; k++) { this.rainDrops[k * 3] = (Math.random() - .5) * 34; this.rainDrops[k * 3 + 1] = Math.random() * 14; this.rainDrops[k * 3 + 2] = (Math.random() - .5) * 34; }
    this.rainLines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xe6ecff, transparent: true, opacity: 0, depthWrite: false }));
    this.rainLines.frustumCulled = false; this.rainLines.visible = false; this.scene.add(this.rainLines);
  },
  rollWeather() {
    this.rainPlan = this.day >= 2 && Math.random() < .4 ? (() => { const s = (7 + Math.random() * 11) * 60; return { s: Math.round(s), e: Math.round(s + 90 + Math.random() * 220) }; })() : null;
  },
  updRain(dt) {
    if (this.isHost) { const R = this.rainPlan; this.rainTarget = R && this.time >= R.s && this.time <= R.e ? 1 : 0; }
    const was = this.rain > .5;
    this.rain = clamp(this.rain + (this.rainTarget - this.rain) * Math.min(1, dt * .35), 0, 1);
    if (!was && this.rain > .5) this.ui.toast('Hujan turun 🌧 — zombie lebih sulit melihat & mendengar kalian.', '');
    this.snd.setRain?.(this.rain);
    const L = this.rainLines; if (!L) return;
    L.visible = this.rain > .02; if (!L.visible) return;
    L.material.opacity = .55 * this.rain;
    const P = L.geometry.attributes.position.array, D = this.rainDrops, cx = this.camT.x, cz = this.camT.z, n = D.length / 3;
    const active = Math.floor(n * this.rain);
    for (let k = 0; k < n; k++) {
      let y = D[k * 3 + 1] - dt * 17; if (y < 0) { y += 14; D[k * 3] = (Math.random() - .5) * 34; D[k * 3 + 2] = (Math.random() - .5) * 34; }
      D[k * 3 + 1] = y; const x = cx + D[k * 3], z = cz + D[k * 3 + 2], o = k * 6, h = k < active ? .55 : 0;
      P[o] = x; P[o + 1] = y; P[o + 2] = z; P[o + 3] = x - .06; P[o + 4] = y - h; P[o + 5] = z - .03;
    }
    L.geometry.attributes.position.needsUpdate = true;
    if (this.isHost && this.rain > .5) {
      const dm = dt * 1.5 * this.timeScale;
      for (const b of Object.values(this.world.barrels)) { const before = Math.floor(b.lvl); b.lvl = Math.min(8, b.lvl + dm / 60); if (Math.floor(b.lvl) !== before) this.syncBarrel(b); }
      for (const P2 of Object.values(this.world.plots)) if (P2.crop && !P2.wet) { P2.wet = 1; this.syncPlot(P2); }
    }
  },

  // ---------- kiriman udara ----------
  spawnDrop() {
    const ref = this.players.filter(p => !(p.kind === 'remote' && p.offline)); if (!ref.length) return;
    const a = ref[Math.random() * ref.length | 0], W = this.world;
    const pos = W.randomOutdoor(Math.random, ref, 16, clamp(a.x - 40, 3, WM - 3), clamp(a.z - 40, 3, WM - 3), clamp(a.x + 40, 3, WM - 3), clamp(a.z + 40, 3, WM - 3));
    if (!pos) return;
    const c = W.addDrop(pos.x, pos.z, null, null, true);
    this.send({ t: 'drop', id: c.id, x: +pos.x.toFixed(2), z: +pos.z.toFixed(2) });
    this.announceDrop(c);
  },
  announceDrop(c) {
    this.snd.play('plane'); this.ui.banner('Kiriman Udara! 🪂', 'Peti bantuan sedang turun. Ikuti penanda pink di peta — zombie juga mendengarnya!');
    this.ui.ping(c.x, c.z, false);
  },
  updDrops(dt) {
    const t = performance.now() / 1000;
    for (const c of Object.values(this.world.drops)) {
      const m = c.mesh, U = m.userData;
      U.beacon.visible = t % 1 < .6;
      if (c.fall === 1) {
        m.position.y = Math.max(0, m.position.y - dt * 2.6);
        U.chute.rotation.z = Math.sin(t * 1.3) * .08; U.box.rotation.y += dt * .3;
        if (m.position.y <= 0) {
          c.fall = 2; c.landT = 3; this.snd.play('thud', c.x, c.z); this.puffs(c.x, c.z, 0xfff3e4, 8);
          if (this.isHost) this.noise(c.x, c.z, 22);
        }
      } else if (c.fall === 2) {
        c.landT -= dt; U.chute.scale.setScalar(Math.max(.01, c.landT / 3)); U.chute.position.y = 2.6 * (c.landT / 3);
        if (c.landT <= 0) { U.chute.visible = false; c.fall = 0; }
      }
    }
  },
};

export function installFeatures(Game) { Object.assign(Game.prototype, Features); }
export { CAT_FOOD };
