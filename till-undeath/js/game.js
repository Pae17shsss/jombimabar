// ===== Inti game: entitas, AI zombie, combat, kebutuhan, couple, sinkronisasi =====
import * as THREE from './lib/three.module.min.js';
import { ITEMS, RECIPES, ZTYPES, BOND_TIERS, SKILLS, GAME, CONTAINERS } from './config.js?v=20261206g';
import { World, CS, G, WM, C, rng, addItem, WORLD_VER } from './world.js?v=20261206g';
import { installFeatures } from './features.js?v=20261206g';
import * as Mdl from './models.js?v=20261206g';
import { bakeNode, disposeBaked } from './bake.js?v=20261206g';

const ZT = Object.keys(ZTYPES);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const angLerp = (a, b, t) => { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; };
const D2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qc = new THREE.Quaternion();
const SKY_RAIN = new THREE.Color(0x9aa3b8), SKY_DAY = new THREE.Color(0xd5ebf8), SKY_NIGHT = new THREE.Color(0x2a2142), SKY_PINK = new THREE.Color(0x3a1f3e), SKY_DUSK = new THREE.Color(0xf4b7c9);
const NEED_W = { food: .045, water: .07, energy: .05 };

export function newPlayerData(slot, name, look) {
  return {
    slot, name, look, x: 0, z: 0, yaw: 0, hp: 100, food: 85, water: 85, energy: 90, mood: 70, stamina: 100, infection: 0, bleed: 0,
    inv: [{ id: 'roti', n: 1 }, { id: 'air', n: 1 }], hand: null,
    skills: { tarung: { l: 0, x: 0 }, tukang: { l: 0, x: 0 }, masak: { l: 0, x: 0 }, bugar: { l: 0, x: 0 } }, kills: 0, cd: {},
  };
}
export function bondTier(b) { let t = 0; BOND_TIERS.forEach((x, i) => { if (b >= x.at) t = i; }); return t; }

// ---------- entitas pemain ----------
class Pl {
  constructor(game, data, kind) {
    this.g = game; this.d = data; this.kind = kind; this.slot = data.slot;
    this.mesh = Mdl.makeHuman(data.look); this.p = this.mesh.userData.parts;
    if (this.p.mouth) this.p.mouth.userData.noBake = true;
    for (const e of this.p.eyes || []) e.userData.noBake = true;
    bakeNode(this.mesh);
    this.x = data.x; this.z = data.z; this.yaw = data.yaw || 0;
    this.tx = this.x; this.tz = this.z; this.tyaw = this.yaw;
    this.spd = 0; this.swing = 0; this.hurt = 0; this.hugT = 0; this.atkCd = 0; this.t = Math.random() * 10;
    this.downed = false; this.downT = 0; this.sleep = false; this.sneak = false; this.run = false; this.light = false;
    this.hp = data.hp; this.heldId = null; this.stepT = 0;
    const sh = new THREE.Mesh(game.blobGeo, game.blobMat); sh.rotation.x = -Math.PI / 2; sh.position.y = .02; this.mesh.add(sh);
    this.mesh.position.set(this.x, 0, this.z);
    game.scene.add(this.mesh);
    this.setHeld(data.hand ? data.hand.id : null);
  }
  setHeld(id) {
    if (this.heldId === id) return; this.heldId = id;
    const h = this.p.holder; while (h.children.length) h.remove(h.children[0]);
    if (id) { const m = Mdl.makeItem(id); m.rotation.x = Math.PI / 2; m.position.z = .15; if (ITEMS[id]?.wpn && !ITEMS[id].wpn.ranged) { m.rotation.x = Math.PI * .5; m.position.set(0, 0, .3); } h.add(m); }
  }
  dispose() { this.g.scene.remove(this.mesh); disposeBaked(this.mesh); }
  anim(dt) {
    this.t += dt; const P = this.p, m = this.mesh;
    const w = Math.min(1, this.spd / 3.2), ph = this.t * (5 + this.spd * 1.8);
    P.legL.rotation.x = Math.sin(ph) * .75 * w; P.legR.rotation.x = -Math.sin(ph) * .75 * w;
    P.armL.rotation.x = -Math.sin(ph) * .6 * w; P.armR.rotation.x = Math.sin(ph) * .6 * w;
    P.armL.rotation.z = .1; P.armR.rotation.z = -.1;
    P.head.rotation.z = Math.sin(this.t * 1.4) * .05; P.head.rotation.x = 0;
    let y = Math.abs(Math.sin(ph)) * .07 * w, rx = 0, sy = 1;
    if (this.swing > 0) { const s = this.swing; P.armR.rotation.x = s > .5 ? -2.6 * (1 - s) * 2 - .3 : -2.6 + (1 - s * 2) * 3.4; this.swing = Math.max(0, this.swing - dt * 3.2); }
    if (this.hugT > 0) { P.armL.rotation.x = P.armR.rotation.x = -1.35; P.armL.rotation.z = .7; P.armR.rotation.z = -.7; P.head.rotation.z = .25; y = Math.abs(Math.sin(this.t * 3)) * .03; }
    if (this.sneak && !this.downed) { sy = .82; P.head.rotation.x = .2; }
    if (this.downed) { rx = -1.45; y = .25; P.armL.rotation.x = -2.8 + Math.sin(this.t * 3) * .3; P.armR.rotation.x = -2.8 - Math.sin(this.t * 3) * .3; }
    if (P.xray) P.xray.visible = !this.sleep;
    if (P.holder) P.holder.visible = !this.sleep;
    if (P.eyes && P.eyes.closed !== this.sleep) { P.eyes.closed = this.sleep; P.eyes.forEach((e, i) => { if (i % 2) e.visible = !this.sleep; else e.scale.set(this.sleep ? 1.3 : 1, this.sleep ? .25 : 1.25, .6); }); }
    if (this.sleep) { // berbaring menyamping, saling menghadap & berpelukan di bawah selimut
      const side = this.slot === 'p1' ? -1 : 1, mate = this.g.sleepMate?.(this);
      const roll = mate ? -side * .55 : -side * .15;
      const inner = side < 0 ? P.armR : P.armL, outer = side < 0 ? P.armL : P.armR;
      P.legL.rotation.x = .25; P.legR.rotation.x = .35;
      inner.rotation.set(mate ? -1.5 : -.3, 0, mate ? -side * .35 : 0); outer.rotation.set(-.35, 0, 0);
      P.head.rotation.set(-.12, mate ? -side * .3 : 0, 0);
      m.position.set(this.x, .66 + Math.sin(this.t * 1.6) * .008, this.z); m.scale.set(1, 1, 1);
      _qa.setFromAxisAngle(AY, this.yaw); _qb.setFromAxisAngle(AX, -1.5); _qc.setFromAxisAngle(AY, roll);
      m.quaternion.copy(_qa).multiply(_qb).multiply(_qc);
      if (P.mouth) P.mouth.scale.y = .3;
      return;
    }
    m.position.set(this.x, y, this.z); m.rotation.set(rx, this.yaw, 0, 'YXZ'); m.scale.y = sy;
    if (this.hurt > 0) { this.hurt -= dt; m.position.x += Math.sin(this.t * 60) * .04; }
    if (P.mouth) P.mouth.scale.y = this.hurt > 0 ? 1.4 : this.hugT > 0 ? .3 : .6;
  }
}

// ---------- entitas zombie ----------
class Zb {
  constructor(game, id, type, x, z, hp) {
    this.g = game; this.id = id; this.type = type; this.T = ZTYPES[type];
    this.x = x; this.z = z; this.tx = x; this.tz = z; this.yaw = Math.random() * 6.28; this.tyaw = this.yaw;
    this.hp = hp ?? this.T.hp; this.state = 'wander'; this.goal = null; this.target = null;
    this.think = Math.random() * .3; this.atkCd = 0; this.stun = 0; this.kx = 0; this.kz = 0; this.t = Math.random() * 10;
    this.dead = false; this.deadT = 0; this.flash = 0; this.lastSeen = 0; this.groanT = 3 + Math.random() * 8; this.screamed = false; this.spd = 0; this.bashCd = 0; this.lastHit = null;
    this.mesh = bakeNode(Mdl.makeZombie(type)); this.p = this.mesh.userData.parts;
    const sh = new THREE.Mesh(game.blobGeo, game.blobMat); sh.rotation.x = -Math.PI / 2; sh.position.y = .02; sh.scale.setScalar(type === 'fatty' ? 1.5 : 1); this.mesh.add(sh);
    this.mesh.position.set(x, 0, z); game.scene.add(this.mesh);
  }
  dispose() { this.g.scene.remove(this.mesh); disposeBaked(this.mesh); }
  anim(dt) {
    this.t += dt; const P = this.p, m = this.mesh;
    const w = Math.min(1, this.spd / 1.5), fast = this.type === 'runner' && this.spd > 2;
    const ph = this.t * (fast ? 13 : 4 + this.spd * 2);
    P.legL.rotation.x = Math.sin(ph) * .55 * w; P.legR.rotation.x = -Math.sin(ph) * .55 * w;
    P.armL.rotation.x = -1.3 + Math.sin(this.t * 2.3) * .2 + (this.atkCd > .9 ? -.5 : 0); P.armR.rotation.x = -1.2 + Math.cos(this.t * 2.1) * .2 + (this.atkCd > .9 ? -.5 : 0);
    P.head.rotation.z = Math.sin(this.t * 1.1) * .25; P.head.rotation.x = .15 + Math.sin(this.t * .7) * .1;
    let rx = fast ? .35 : .12, rz = Math.sin(ph * .5) * (this.type === 'fatty' ? .12 : .06), y = Math.abs(Math.sin(ph)) * .04 * w;
    if (this.mesh.userData.crawl) { rx = 1.35; y = .18; P.armL.rotation.x = -2.6 + Math.sin(this.t * 4) * .5; P.armR.rotation.x = -2.6 - Math.sin(this.t * 4) * .5; }
    if (this.stun > 0) { rx -= .4; }
    if (this.climb > 0) { this.climb -= dt; rx = .7; y = .28 + Math.sin(this.t * 9) * .05; P.armL.rotation.x = -2.4; P.armR.rotation.x = -2.2; }
    if (this.dead) { this.deadT += dt; rx = Math.min(1.55, this.deadT * 4) * -1; y = .15 - Math.min(.1, this.deadT * .02); if (this.deadT > 4) m.scale.multiplyScalar(.97); }
    m.position.set(this.x, y, this.z); m.rotation.set(rx, this.yaw, rz, 'YXZ');
    if (this.flash > 0) { this.flash -= dt; m.scale.setScalar((this.type === 'fatty' ? 1.15 : 1) * (1 + this.flash * .6)); }
  }
}

export class Game {
  constructor(canvas, ui, sound) {
    this.ui = ui; this.snd = sound; this.canvas = canvas;
    this.mobile = matchMedia('(pointer:coarse)').matches;
    this.quality = localStorage.getItem('tu_q') || (this.mobile ? 'low' : 'high');
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.quality === 'high', powerPreference: 'high-performance' });
    this.prMax = Math.min(devicePixelRatio, this.quality === 'high' ? 2 : 1.3); this.pr = this.prMax; r.setPixelRatio(this.pr);
    this.ft = 16; this.prT = 0;
    // batas zombie aktif (HP lebih rendah)
    this.zCap = this.mobile ? 36 : 55; this.zOn = this.mobile ? 32 : 36; this.zOff = this.mobile ? 41 : 46;
    r.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xcfe6f7, 30, 75);
    this.cam = new THREE.PerspectiveCamera(36, 1, .5, 160);
    this.camOff = new THREE.Vector3(6.5, 15, 12.5); this.zoom = 1; this.camT = new THREE.Vector3(40, 0, 40);
    this.hemi = new THREE.HemisphereLight(0xfff4fb, 0xbfe6d6, 1.5); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff1d6, 1.3); this.sun.position.set(-20, 40, -10); this.scene.add(this.sun); this.scene.add(this.sun.target);
    this.flash = [0, 1].map(() => { const s = new THREE.SpotLight(0xfff6d8, 0, 16, .5, .5, 1.2); this.scene.add(s); this.scene.add(s.target); return s; });
    this.blobGeo = new THREE.CircleGeometry(.38, 16);
    this.blobMat = new THREE.MeshBasicMaterial({ color: 0x3a2850, transparent: true, opacity: .22, depthWrite: false });
    this.heartTex = heartTexture(); this.splat = Mdl.splatTex(); this.puff = Mdl.radialTex('rgba(255,255,255,.9)', 'rgba(255,255,255,0)', 64);
    this.fx = []; this.splats = []; this.fires = []; this.floats = []; this.noises = [];
    this.zombies = new Map(); this.dormant = []; this.zid = 1;
    this.players = []; this.me = null; this.partner = null;
    this.input = { jx: 0, jy: 0, run: false, sneak: false, atk: false, atkTap: false, aim: null };
    this.raycaster = new THREE.Raycaster(); this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.mode = 'menu'; this.time = 9 * 60; this.day = 1; this.bond = 0; this.paused = false;
    this.flowT = 0; this.netT = 0; this.zNetT = 0; this.wsT = 0; this.saveT = 0; this.hudT = 0; this.spawnT = 0; this.passiveT = 0;
    this.timeScale = 1; this.action = null; this.lastFlow = null;
    addEventListener('resize', () => this.resize()); this.resize();
    this.clock = new THREE.Clock();
    this.loop = this.loop.bind(this); requestAnimationFrame(this.loop);
  }
  resize() {
    const w = innerWidth, h = innerHeight; this.renderer.setSize(w, h, false); this.cam.aspect = w / h;
    this.cam.fov = w < h ? 48 : 36; this.cam.updateProjectionMatrix();
  }
  setQuality(q) { this.quality = q; localStorage.setItem('tu_q', q); this.prMax = this.pr = Math.min(devicePixelRatio, q === 'high' ? 2 : 1.3); this.renderer.setPixelRatio(this.pr); this.resize(); }
  // resolusi adaptif: turunkan sedikit saat frame berat, naikkan lagi saat lega
  adapt(raw) {
    this.ft += (Math.min(raw, .25) * 1000 - this.ft) * .05;
    this.prT += raw; if (this.prT < 2) return; this.prT = 0;
    let pr = this.pr;
    if (this.ft > 24 && pr > .75) pr = Math.max(.75, pr - .15);
    else if (this.ft < 15 && pr < this.prMax) pr = Math.min(this.prMax, pr + .1);
    if (pr !== this.pr) { this.pr = pr; this.renderer.setPixelRatio(pr); this.resize(); }
  }

  // ---------- menu (kota sebagai latar) ----------
  menuScene() {
    this.clearWorld();
    this.world = new World(424242); this.scene.add(this.world.group);
    const R = rng(5);
    for (let k = 0; k < 18; k++) { const p = this.world.randomFree(R, WM / 2 - 14, WM / 2 - 14, WM / 2 + 14, WM / 2 + 14); this.spawnZombie(ZT[(R() * 3) | 0], p.x, p.z); }
    this.mode = 'menu'; this.time = 19.4 * 60; this.isHost = true;
  }
  clearWorld() {
    for (const z of this.zombies.values()) z.dispose(); this.zombies.clear(); this.dormant = [];
    for (const p of this.players) p.dispose(); this.players = []; this.me = this.partner = null;
    for (const f of this.fx) this.scene.remove(f.m); this.fx = [];
    for (const s of this.splats) this.scene.remove(s); this.splats = [];
    for (const f of this.floats) f.el.remove(); this.floats = []; this.fires = [];
    if (this.world) { for (const f of this.world.furn) if (f.blanket) { this.scene.remove(f.blanket); disposeBaked(f.blanket); } this.scene.remove(this.world.group); }
    this.clearFeatures?.();
    this.world = null;
  }

  // ---------- mulai permainan ----------
  // o: {mode:'solo'|'online', seed, save (world save|null), me (player data), partner (data|null), bot, net, slot}
  start(o) {
    this.clearWorld();
    this.mode = 'play'; this.net = o.net || null; this.slot = o.me.slot; this.solo = o.mode === 'solo';
    this.seed = o.seed; this.world = new World(o.seed); this.scene.add(this.world.group);
    const home = this.world.buildings.find(b => b.home);
    this.homePos = { x: home.cx, z: home.cz + .3 };
    const S = o.save;
    const migrate = !!(S && S.objs && S.objs.v !== WORLD_VER); // kota lama → kota diperluas
    if (S && S.objs && !migrate) {
      this.world.load(S.objs); this.time = S.time ?? 8 * 60; this.day = S.day ?? 1; this.bond = S.bond ?? 0; this.dormant = S.dormant || []; this.zid = S.zid || 1;
      this.stats = S.stats || { kills: 0 }; this.sleptDay = S.sleptDay || 0;
    } else {
      this.world.homeStarter(); this.time = 8 * 60; this.day = S?.day ?? 1; this.bond = S?.bond ?? 0; this.stats = S?.stats || { kills: 0 }; this.sleptDay = S?.sleptDay || 0;
      this.dormant = []; this.populate(150);
    }
    const place = (d, off) => { if (!d.x || d.wv !== WORLD_VER) { d.wv = WORLD_VER; const p = this.world.randomFree(rng(off + 3), home.x0 * CS + 1.2, home.z0 * CS + 1.2, home.x1 * CS - 1.2, home.z1 * CS - 1.2); d.x = p.x; d.z = p.z; } };
    place(o.me, 1);
    this.me = new Pl(this, o.me, 'local'); this.players.push(this.me);
    if (o.me.hp <= 0) { o.me.hp = 40; }
    if (o.bot) { const bd = o.partner; place(bd, 2); this.partner = new Pl(this, bd, 'bot'); this.players.push(this.partner); }
    else if (o.partner) { this.partner = new Pl(this, o.partner, 'remote'); this.partner.offline = true; this.partner.mesh.visible = false; this.players.push(this.partner); }
    this.online = {}; this.isHost = this.solo || this.slot === 'p1';
    this.initFeatures(migrate ? { day: this.day } : S);
    if (!S || migrate) this.rollWeather();
    this.camT.set(this.me.x, 0, this.me.z);
    try { this.camera(1, this.zoom); this.renderer.compile(this.scene, this.cam); } catch (e) {}
    this.hugReq = null; this.action = null; this.timeScale = 1; this.paused = false;
    this.ui.onStart(this);
    if (migrate) this.ui.banner('Kota diperluas!', 'Ada rumah sakit, sekolah, gudang, SPBU, pos tentara, kebun & kucing. Cek misi harian!');
    else if (!S) this.ui.banner('Hari 1', 'Kota Lembayung sudah sunyi. Rumah kalian jadi tempat aman pertama.');
    else this.ui.banner('Hari ' + this.day, 'Selamat datang kembali. Progres kalian aman tersimpan.');
  }
  // zombie hanya dimunculkan di LUAR bangunan. Yang ada di dalam gedung jauh memang sudah
  // terkurung di sana sejak awal (tidak pernah muncul tiba-tiba di dalam rumah kalian).
  populate(n) {
    const R = Math.random, W = this.world, home = this.homePos;
    for (let k = 0; k < n; k++) {
      const p = W.randomOutdoor(R, [home], 18); if (!p) continue;
      this.dormant.push([this.pickType(), +p.x.toFixed(1), +p.z.toFixed(1), null]);
    }
    for (const B of W.buildings) {
      if (B.home || R() > .55) continue;
      const cx = (B.x0 + B.x1) / 2 * CS, cz = (B.z0 + B.z1) / 2 * CS; if (Math.hypot(cx - home.x, cz - home.z) < 30) continue;
      for (let k = 1 + (R() * 2 | 0); k > 0; k--) {
        const p = W.randomFree(R, B.x0 * CS + 1, B.z0 * CS + 1, B.x1 * CS - 1, B.z1 * CS - 1);
        if (W.buildingAt(p.x, p.z) === B.i) this.dormant.push([this.pickType(), +p.x.toFixed(1), +p.z.toFixed(1), null]);
      }
    }
  }
  pickType() {
    const ws = ZT.map(t => ZTYPES[t].w * (t === 'walker' ? 1 : Math.min(2.2, .5 + this.day * .25)));
    let v = Math.random() * ws.reduce((a, b) => a + b, 0);
    for (let i = 0; i < ZT.length; i++) { v -= ws[i]; if (v <= 0) return ZT[i]; }
    return 'walker';
  }
  spawnZombie(type, x, z, hp, id) {
    id = id || this.zid++;
    const zb = new Zb(this, id, type, x, z, hp); this.zombies.set(id, zb); return zb;
  }

  // ---------- loop ----------
  loop() {
    requestAnimationFrame(this.loop);
    const raw = this.clock.getDelta(), dt = Math.min(.05, raw);
    if (!this.world) return;
    if (!document.hidden) this.adapt(raw);
    if (this.mode === 'menu') this.updMenu(dt);
    else if (!(this.paused && this.solo)) this.update(dt);
    this.renderer.render(this.scene, this.cam);
    this.updFloats();
  }
  updMenu(dt) {
    this.time += dt * 2; if (this.time > 23 * 60) this.time = 18.5 * 60;
    const t = performance.now() / 1000 * .05;
    this.camT.set(WM / 2 + Math.cos(t) * 10, 0, WM / 2 + Math.sin(t) * 10);
    for (const z of this.zombies.values()) { this.zWander(z, dt); z.anim(dt); }
    if (this.world.carousel) this.world.carousel.userData.spin.rotation.y += dt * .3;
    this.lighting(dt); this.camera(dt, 1.35);
  }

  update(dt) {
    const me = this.me, inp = this.input, W = this.world;
    // waktu
    if (this.isHost) {
      const sleeping = this.players.every(p => p.sleep || (p.kind === 'remote' && p.offline) || p.kind === 'bot');
      this.timeScale = me.sleep && sleeping ? 22 : 1;
      const prev = this.time;
      this.time += dt * GAME.minutesPerSec * this.timeScale;
      if (this.time >= 1440) { this.time -= 1440; this.newDay(); }
      if (prev < 22 * 60 && this.time >= 22 * 60 && this.day % 3 === 0) this.horde();
      if (this.timeScale > 1 && this.time >= 7 * 60 && this.time < 8 * 60) this.wakeAll();
    }
    this.night = nightF(this.time);
    // pemain lokal
    this.updLocal(dt);
    if (this.partner) {
      if (this.partner.kind === 'bot') this.updBot(this.partner, dt);
      else this.updRemote(this.partner, dt);
    }
    for (const p of this.players) p.anim(dt);
    // zombie
    if (this.isHost) this.simZombies(dt); else this.lerpZombies(dt);
    // efek
    this.updFx(dt); this.updFires(dt); this.updFeatures(dt);
    for (const p of Object.values(W.piles)) if (p.mesh) { p.mesh.userData.bob.position.y = .3 + Math.sin(performance.now() / 300) * .05; p.mesh.userData.bob.rotation.y += dt; }
    if (W.carousel) W.carousel.userData.spin.rotation.y += dt * (this.carouselT > 0 ? 1.2 : .05);
    if (this.carouselT > 0) this.carouselT -= dt;
    for (const o of W.openings) if (o.hinge) o.hinge.rotation.y = lerp(o.hinge.rotation.y, o.hinge.userData.target || 0, dt * 10);
    this.cutaway(dt); this.lighting(dt); this.camera(dt, this.zoom);
    this.snd.setListener(me.x, me.z);
    this.snd.night = this.night;
    let near = 0; for (const z of this.zombies.values()) if (!z.dead && z.state === 'chase' && D2(z, me) < 14) near++;
    this.snd.tension = lerp(this.snd.tension, Math.min(1, near / 3), dt * 2);
    this.nearChasers = near;
    if (me.d.hp < 30 && !me.downed) { this.heartT = (this.heartT || 0) - dt; if (this.heartT <= 0) { this.heartT = .9; this.snd.play('heart'); } }
    // jaringan & simpan
    if (this.net) this.netTick(dt);
    this.saveT += dt; if (this.saveT > GAME.saveEvery) { this.saveT = 0; this.save(); }
    this.hudT -= dt; if (this.hudT <= 0) { this.hudT = .12; this.ui.hud(this); this.ui.setActions(this.actions()); }
    this.updSleep(dt);
    this.updPartnerArrow();
  }

  // ---------- pemain lokal ----------
  updLocal(dt) {
    const me = this.me, d = me.d, inp = this.input, dm = dt * GAME.minutesPerSec * this.timeScale;
    me.atkCd -= dt;
    // kebutuhan
    const runMul = me.run && me.spd > 3 ? 1.5 : 1;
    d.food = clamp(d.food - NEED_W.food * dm * runMul, 0, 100);
    d.water = clamp(d.water - NEED_W.water * dm * runMul, 0, 100);
    if (me.sleep) { d.energy = clamp(d.energy + dt * (this.timeScale > 1 ? 1.1 : .5), 0, 100); d.mood = clamp(d.mood + dt * .4, 0, 100); }
    else d.energy = clamp(d.energy - NEED_W.energy * dm, 0, 100);
    const pd = this.partner && !this.partner.offline ? D2(me, this.partner) : 99;
    const tier = bondTier(this.bond);
    let moodD = -.004 * dm;
    if (this.night > .5) moodD -= .015 * dm;
    if (this.nearChasers) moodD -= .5 * dt;
    if (pd < 7) moodD += (tier >= 3 ? .05 : .025) * dm;
    if (d.food < 15 || d.water < 15) moodD -= .02 * dm;
    d.mood = clamp(d.mood + moodD, 0, 100);
    let hpD = 0;
    if (d.bleed) hpD -= .3 * dt;
    if (d.food <= 0) hpD -= .12 * dt;
    if (d.water <= 0) hpD -= .18 * dt;
    if (d.infection > 0) { d.infection = Math.min(100, d.infection + .085 * dt); if (d.infection >= 100) hpD -= .6 * dt; }
    if (!d.bleed && d.food > 35 && d.water > 35 && d.infection < 100) hpD += (me.sleep ? .5 : .04) * dt;
    if (!me.downed) { d.hp = clamp(d.hp + hpD, 0, 100); if (d.hp <= 0) this.goDown(); }
    else {
      me.downT -= dt;
      if (me.downT <= 0) this.respawn();
    }
    me.hp = d.hp;
    if (me.hugT > 0) { me.hugT -= dt; me.spd = 0; if (this.partner) me.yaw = angLerp(me.yaw, Math.atan2(this.partner.x - me.x, this.partner.z - me.z), dt * 8); return; }
    if (me.sleep) { me.spd = 0; return; }
    // gerak
    const f = new THREE.Vector2(-this.camOff.x, -this.camOff.z).normalize(), r = new THREE.Vector2(-f.y, f.x);
    let mx = r.x * inp.jx + f.x * inp.jy, mz = r.y * inp.jx + f.y * inp.jy;
    const mag = Math.min(1, Math.hypot(mx, mz));
    me.sneak = inp.sneak && !me.downed;
    const cap = this.capacity(), wt = this.weight();
    let canRun = inp.run && d.stamina > 5 && d.energy > 5 && !me.sneak && !me.downed;
    let spd = me.downed ? .45 : me.sneak ? 1.6 : canRun ? 5.1 : 3.1;
    if (d.energy < 10) spd *= .75; if (wt > cap) spd *= .65; if (d.hp < 20) spd *= .85;
    me.run = canRun && mag > .3;
    if (me.run) { d.stamina = clamp(d.stamina - dt * 15 * (1 - d.skills.bugar.l * .06), 0, 100); this.xp('bugar', dt * .35); }
    else d.stamina = clamp(d.stamina + dt * (mag > .1 ? 7 : 12), 0, 100);
    if (mag > .05) {
      const vx = mx / Math.max(mag, 1e-6) * mag * spd * dt, vz = mz / Math.max(mag, 1e-6) * mag * spd * dt;
      this.world.move(me, vx, vz, .3);
      me.yaw = angLerp(me.yaw, Math.atan2(mx, mz), dt * 12);
      me.spd = mag * spd;
      if (this.action && this.action.move !== false) this.cancelAction();
      me.stepT -= dt * me.spd;
      if (me.stepT <= 0) { me.stepT = 1.5; this.snd.play('step', me.x, me.z, me.sneak ? .3 : me.run ? 1 : .6); this.noise(me.x, me.z, me.sneak ? 1.2 : me.run ? 9 : 4, true); }
    } else me.spd = 0;
    d.x = me.x; d.z = me.z; d.yaw = me.yaw;
    // senter
    me.light = !!d.lightOn && this.has('senter') && this.night > .15;
    // aksi bertahap
    if (this.action) {
      this.action.t += dt; this.ui.progress(this.action.t / this.action.dur, this.action.label);
      if (this.action.t >= this.action.dur) { const a = this.action; this.action = null; this.ui.progress(0); a.done(); }
    }
    if (inp.atkTap || (inp.atk && me.atkCd <= 0)) { inp.atkTap = false; this.attack(); }
    if (me.downed) me.d.stamina = 0;
  }
  capacity() { return GAME.baseCarry + (this.has('tas') ? ITEMS.tas.bag : 0); }
  weight() { const d = this.me.d; let w = 0; for (const it of d.inv) w += (ITEMS[it.id]?.w || 0) * it.n; if (d.hand) w += ITEMS[d.hand.id].w; return +w.toFixed(1); }
  has(id, n = 1) { const d = this.me.d; let c = d.hand && d.hand.id === id ? 1 : 0; for (const it of d.inv) if (it.id === id) c += it.n; return c >= n; }
  count(id) { const d = this.me.d; let c = 0; for (const it of d.inv) if (it.id === id) c += it.n; return c; }
  take(id, n = 1) {
    const inv = this.me.d.inv;
    for (let i = inv.length - 1; i >= 0 && n > 0; i--) { if (inv[i].id !== id) continue; const k = Math.min(n, inv[i].n); inv[i].n -= k; n -= k; if (inv[i].n <= 0) inv.splice(i, 1); }
    return n === 0;
  }
  give(id, n = 1, dur) { addItem(this.me.d.inv, id, n, dur); }

  xp(sk, amt) {
    const s = this.me.d.skills[sk]; if (!s || s.l >= 10) return;
    s.x += amt; const need = 40 * Math.pow(s.l + 1, 1.4);
    if (s.x >= need) { s.x -= need; s.l++; this.snd.play('level'); this.ui.toast(`${SKILLS[sk]} naik ke level ${s.l}!`, 'good'); }
  }

  // ---------- combat ----------
  attack() {
    const me = this.me, d = me.d;
    if (me.atkCd > 0 || me.downed || me.sleep || me.hugT > 0) return;
    this.cancelAction();
    const it = d.hand, def = it ? ITEMS[it.id] : null;
    // arah: tujuan mouse atau zombie terdekat di depan
    if (this.input.aim) { const p = this.screenToGround(this.input.aim.x, this.input.aim.y); this.input.aim = null; if (p) me.yaw = Math.atan2(p.x - me.x, p.z - me.z); }
    else { const t = this.nearestZombie(me, def?.wpn?.ranged ? 12 : 3.2, Math.PI * .6); if (t) me.yaw = Math.atan2(t.x - me.x, t.z - me.z); }
    if (def?.throwable) { this.throwItem(it.id); return; }
    const w = def?.wpn || { dmg: 6, rng: 1.25, cd: .55, kb: 3.4, shove: 1 };
    const lvl = d.skills.tarung.l;
    me.atkCd = w.cd * (1 - lvl * .03) * (d.energy < 10 ? 1.4 : 1);
    d.stamina = clamp(d.stamina - (w.ranged ? 1 : 6), 0, 100);
    me.swing = 1; this.sendFx({ k: 'swing', s: this.slot });
    let mult = 1 + lvl * .06; if (bondTier(this.bond) >= 2 && this.partner && !this.partner.offline && D2(me, this.partner) < 8) mult *= 1.15;
    if (w.ranged) {
      if (!this.take(w.ammo, 1)) { this.snd.play('deny'); this.ui.toast('Peluru habis!', 'bad'); return; }
      const t = this.nearestZombie(me, w.rng, .45, true) || this.nearestZombie(me, 6, 1.2, true);
      const fx = Math.sin(me.yaw), fz = Math.cos(me.yaw);
      const end = t ? { x: t.x, z: t.z } : { x: me.x + fx * w.rng, z: me.z + fz * w.rng };
      this.tracer(me.x + fx * .4, me.z + fz * .4, end.x, end.z);
      this.snd.play('shot', me.x, me.z); this.noise(me.x, me.z, w.noise);
      this.sendFx({ k: 'shot', x: me.x, z: me.z, ex: end.x, ez: end.z });
      if (t) this.hitZombie(t, w.dmg * mult, fx * 2, fz * 2);
      return;
    }
    setTimeout(() => this.melee(w, mult), 110);
  }
  melee(w, mult) {
    const me = this.me, d = me.d; if (me.downed) return;
    const fx = Math.sin(me.yaw), fz = Math.cos(me.yaw);
    let hits = 0;
    const list = [...this.zombies.values()].filter(z => !z.dead).map(z => [z, D2(z, me)]).sort((a, b) => a[1] - b[1]);
    for (const [z, dist] of list) {
      if (dist > w.rng + .35) break;
      const dx = (z.x - me.x) / dist, dz = (z.z - me.z) / dist;
      if (dist > .7 && dx * fx + dz * fz < .45) continue;
      if (!this.world.los(me.x, me.z, z.x, z.z)) continue;
      this.hitZombie(z, w.dmg * mult * (.85 + Math.random() * .3), dx * w.kb, dz * w.kb, w.shove);
      hits++; if (hits >= (w.shove ? 4 : 2)) break;
    }
    this.snd.play(hits ? (w.snd || 'hit') : 'swing', me.x, me.z);
    if (hits) {
      this.noise(me.x, me.z, 5);
      if (d.hand && d.hand.dur !== undefined) {
        d.hand.dur -= 1;
        if (d.hand.dur <= 0) { this.ui.toast(`${ITEMS[d.hand.id].n} patah!`, 'bad'); d.hand = null; me.setHeld(null); this.snd.play('deny'); }
      }
    }
  }
  nearestZombie(from, maxD, cone, needLos) {
    let best = null, bd = 1e9; const fx = Math.sin(from.yaw), fz = Math.cos(from.yaw);
    for (const z of this.zombies.values()) {
      if (z.dead) continue; const d = D2(z, from); if (d > maxD || d >= bd) continue;
      const dot = ((z.x - from.x) * fx + (z.z - from.z) * fz) / Math.max(d, .01);
      if (d > .8 && Math.acos(clamp(dot, -1, 1)) > cone) continue;
      if (needLos && !this.world.los(from.x, from.z, z.x, z.z)) continue;
      best = z; bd = d;
    }
    return best;
  }
  hitZombie(z, dmg, kx, kz, shove) {
    z.flash = .15; this.gooBurst(z.x, z.z, 4);
    this.floatText(z.x, 1.6, z.z, Math.round(dmg) + '', '#b0306f');
    if (this.me) this.xp('tarung', dmg * .08);
    if (this.isHost) this.applyZHit(z, dmg, kx, kz, this.slot, shove);
    else { this.send({ t: 'hit', id: z.id, d: Math.round(dmg), kx: +kx.toFixed(2), kz: +kz.toFixed(2), s: this.slot, sh: shove ? 1 : 0 }); z.x += kx * .15; z.z += kz * .15; }
  }
  applyZHit(z, dmg, kx, kz, slot, shove) {
    if (z.dead) return;
    z.hp -= dmg; z.stun = shove ? 1.1 : .35; z.kx = kx; z.kz = kz; z.flash = .15; z.lastHit = slot;
    const p = this.players.find(p => p.slot === slot); if (p && z.state !== 'chase') { z.state = 'chase'; z.target = p; z.lastSeen = performance.now(); }
    if (z.hp <= 0) this.killZombie(z, slot);
  }
  killZombie(z, slot) {
    z.dead = true; z.deadT = 0; z.spd = 0;
    this.snd.play('squish', z.x, z.z); this.gooBurst(z.x, z.z, 14); this.addSplat(z.x, z.z, z.type === 'fatty' ? 2.4 : 1.3);
    this.stats.kills++;
    if (slot === this.slot) { this.me.d.kills++; this.mission('kill'); }
    else if (this.net) this.send({ t: 'zd', id: z.id, k: slot });
    if (z.type === 'fatty') {
      for (const p of this.players) if (!p.downed && D2(p, z) < 2.2) this.damagePlayer(p, 8, false, z);
      this.puffs(z.x, z.z, 0xe9a3d0, 10);
    }
    if (Math.random() < .16) {
      const drop = ['permen', 'kain', 'peluru', 'perban', 'coklat', 'paku', 'botol'][Math.random() * 7 | 0];
      const c = this.world.addPile(z.x, z.z, addItem([], drop, drop === 'peluru' ? 3 : 1)); this.syncCont(c);
    }
  }
  fireAt(x, z, local) {
    this.snd.play('fire', x, z); this.snd.play('glass', x, z, .6);
    this.fires.push({ x, z, r: ITEMS.molotov.throwable.r, t: 6, tick: 0 });
    if (local) { this.noise(x, z, 20); this.send({ t: 'molo', x: +x.toFixed(2), z: +z.toFixed(2) }); }
  }
  updFires(dt) {
    for (let i = this.fires.length - 1; i >= 0; i--) {
      const f = this.fires[i]; f.t -= dt; f.tick -= dt;
      if (Math.random() < dt * 30) { const a = Math.random() * 6.28, r = Math.random() * f.r; this.particle(f.x + Math.cos(a) * r, .2, f.z + Math.sin(a) * r, [0xffb27a, 0xff8fb8, 0xffe08a][Math.random() * 3 | 0], { vy: 2 + Math.random() * 2, life: .7, size: .35 }); }
      if (f.tick <= 0) {
        f.tick = .5;
        if (this.isHost) for (const z of this.zombies.values()) if (!z.dead && Math.hypot(z.x - f.x, z.z - f.z) < f.r) { z.hp -= 12; z.flash = .1; if (z.hp <= 0) this.killZombie(z, this.slot); }
        if (D2(this.me, f) < f.r * .8 && !this.me.downed) this.damagePlayer(this.me, 3, false, null);
      }
      if (f.t <= 0) this.fires.splice(i, 1);
    }
  }
  damagePlayer(p, amt, bite, from) {
    if (p.kind === 'remote') { this.send({ t: 'dmg', s: p.slot, a: amt, b: bite ? 1 : 0 }); return; }
    if (p.kind === 'bot') { p.d.hp -= amt * .7; p.hurt = .25; if (p.d.hp <= 0 && !p.downed) { p.downed = true; p.downT = 50; this.ui.toast(`${p.d.name} pingsan! Tolong dia!`, 'bad'); this.snd.play('downed'); } return; }
    const d = p.d; if (p.downed) return;
    if (p.sleep) this.wake();
    if (this.count('jaket')) { amt *= 1 - ITEMS.jaket.armor; if (bite && Math.random() < .5) { bite = false; this.floatText(p.x, 1.8, p.z, 'Jaket menahan gigitan!', '#6a8fd8'); } }
    d.hp = clamp(d.hp - amt, 0, 100); p.hurt = .3; this.snd.play('hurt', p.x, p.z); this.ui.hurtFlash();
    d.mood = clamp(d.mood - 4, 0, 100);
    if (Math.random() < .35) { if (!d.bleed) this.ui.toast('Kamu berdarah! Pakai perban.', 'bad'); d.bleed = 1; }
    if (bite && d.infection <= 0) { d.infection = 1; this.ui.toast('Tergigit! Kamu terinfeksi… cari Serum Lembayung di apotek.', 'bad'); }
    this.cancelAction();
    if (d.hp <= 0) this.goDown();
  }
  goDown() {
    const me = this.me; if (me.downed) return;
    me.downed = true; me.d.hp = 0; me.sleep = false; me.hugT = 0;
    const hasHelper = this.partner && !this.partner.offline && !this.partner.downed;
    me.downT = hasHelper ? 45 : 6;
    this.snd.play('downed'); this.ui.downed(true, hasHelper ? (this.partner.d.name || 'Pasanganmu') : null);
    this.sendState(true);
  }
  revive(p, by) {
    p.downed = false; p.d.hp = 35; p.d.bleed = 0;
    if (p === this.me) { this.ui.downed(false); this.ui.toast(`${by || 'Pasanganmu'} menolongmu! ❤`, 'love'); this.hearts(p.x, p.z, 6); this.sendState(true); }
  }
  respawn() {
    const me = this.me, d = me.d;
    const items = d.inv.splice(0); if (d.hand) { items.push(d.hand); d.hand = null; me.setHeld(null); }
    if (items.length) { const c = this.world.addPile(me.x, me.z, items); this.syncCont(c); }
    me.downed = false; d.hp = 60; d.bleed = 0; d.mood = 40;
    me.x = d.x = this.homePos.x; me.z = d.z = this.homePos.z; this.world.collide(me, .3);
    this.ui.downed(false); this.ui.banner('Kamu terbangun di rumah', 'Barang-barangmu tertinggal di tempat kamu pingsan.');
    this.sendState(true);
  }

  // ---------- zombie (host) ----------
  simZombies(dt) {
    const W = this.world;
    const alive = this.players.filter(p => !p.downed && !(p.kind === 'remote' && p.offline));
    // flow field
    this.flowT -= dt;
    let anyChase = false; for (const z of this.zombies.values()) if (z.state === 'chase' && !z.dead) { anyChase = true; break; }
    if (this.flowT <= 0 && anyChase && alive.length) { this.flowT = .45; this.lastFlow = W.flow(alive.map(p => ({ x: p.x, z: p.z }))); }
    // aktifkan / tidurkan
    this.spawnT -= dt;
    if (this.spawnT <= 0) {
      this.spawnT = .25; this.sleepT = (this.sleepT || 0) + 1;
      const ref = this.players.filter(p => !(p.kind === 'remote' && p.offline));
      let woke = 0; // maks 3 per tick → tidak ada lonjakan saat keluar rumah
      for (let i = this.dormant.length - 1; i >= 0; i--) {
        if (this.zombies.size > this.zCap || woke >= 3) break;
        const [t, x, z, hp] = this.dormant[i];
        if (ref.some(p => Math.hypot(p.x - x, p.z - z) < this.zOn)) { this.dormant.splice(i, 1); this.spawnZombie(t, x, z, hp ?? undefined); woke++; }
      }
      if (this.sleepT >= 4) this.sleepT = 0;
      if (!this.sleepT) for (const z of [...this.zombies.values()]) {
        if (z.dead || z.state === 'chase') continue;
        if (ref.every(p => D2(p, z) > this.zOff)) { this.dormant.push([z.type, +z.x.toFixed(1), +z.z.toFixed(1), z.hp < z.T.hp ? Math.round(z.hp) : null]); z.dispose(); this.zombies.delete(z.id); }
      }
    }
    const nowMs = performance.now();
    const list = [...this.zombies.values()];
    for (const z of list) {
      if (z.dead) { z.anim(dt); if (z.deadT > 7) { z.dispose(); this.zombies.delete(z.id); } continue; }
      z.atkCd -= dt; z.bashCd -= dt; z.think -= dt; z.groanT -= dt;
      if (z.groanT <= 0) { z.groanT = 4 + Math.random() * 9; this.snd.play('groan', z.x, z.z, .7); }
      if (z.stun > 0) {
        z.stun -= dt; W.move(z, z.kx * dt * 2, z.kz * dt * 2, .3); z.kx *= .88; z.kz *= .88; z.spd = 0; z.anim(dt); continue;
      }
      if (z.think <= 0) { z.think = .25 + Math.random() * .2; this.perceive(z, alive, nowMs); }
      let speed = 0, tx = null, tz = null;
      const night = this.night > .5 ? 1.15 : 1;
      if (z.state === 'chase' && z.target) {
        const p = z.target;
        if (p.downed || (p.kind === 'remote' && p.offline) || !alive.includes(p)) { z.state = 'wander'; z.target = null; }
        else {
          const d = D2(z, p);
          speed = z.T.run * night;
          if (d < .9) {
            speed = 0; z.yaw = angLerp(z.yaw, Math.atan2(p.x - z.x, p.z - z.z), dt * 8);
            if (z.atkCd <= 0) { z.atkCd = 1.25; this.damagePlayer(p, z.T.dmg * (.8 + Math.random() * .4), Math.random() < z.T.bite, z); this.snd.play('bash', z.x, z.z, .5); }
          } else if (d < 6 && W.los(z.x, z.z, p.x, p.z)) { tx = p.x; tz = p.z; }
          else {
            const step = this.flowStep(z);
            if (step && step.bash) { this.bash(z, step.o, dt); speed = 0; }
            else if (step) { tx = step.x; tz = step.z; }
            else { tx = p.x; tz = p.z; }
          }
        }
      } else if (z.state === 'investigate' && z.goal) {
        speed = z.T.walk * 1.3; tx = z.goal.x; tz = z.goal.z;
        if (Math.hypot(z.x - tx, z.z - tz) < 1) { z.state = 'wander'; z.goal = null; }
      }
      if (z.state === 'wander') { this.zWander(z, dt); z.anim(dt); continue; }
      if (tx !== null && speed > 0) {
        let dx = tx - z.x, dz = tz - z.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
        // pisahkan dari zombie lain
        for (const o of list) { if (o === z || o.dead) continue; const ox = z.x - o.x, oz = z.z - o.z, od = ox * ox + oz * oz; if (od < .45 && od > 1e-4) { const k = (.45 - od) * 2.2; dx += ox * k; dz += oz * k; } }
        const n = Math.hypot(dx, dz) || 1;
        // dinding/jendela di depan → gedor
        const ahead = W.cell(z.x + dx / n * .55, z.z + dz / n * .55); const k = ahead[1] * G + ahead[0];
        if (W.inside(ahead[0], ahead[1]) && W.grid[k] === C.OBJ && !W.openPass(W.openings[W.objAt[k]])) { this.bash(z, W.openings[W.objAt[k]], dt); speed = 0; }
        else {
          // memanjat lewat jendela pecah: lambat & terlihat jelas
          const [ci, cj] = W.cell(z.x, z.z), ck = cj * G + ci, ak = W.inside(ahead[0], ahead[1]) ? k : -1;
          const win = (W.grid[ck] === C.OBJ && W.openings[W.objAt[ck]].kind === 'win') || (ak >= 0 && W.grid[ak] === C.OBJ && W.openings[W.objAt[ak]].kind === 'win');
          if (win) { speed *= .35; z.climb = .4; }
          const bx = z.x, bz = z.z; W.move(z, dx / n * speed * dt, dz / n * speed * dt, .28); z.spd = Math.hypot(z.x - bx, z.z - bz) / dt; z.yaw = angLerp(z.yaw, Math.atan2(dx, dz), dt * 6); }
      }
      if (speed === 0) z.spd = 0;
      z.anim(dt);
    }
    this.noises.length = 0;
  }
  zWander(z, dt) {
    z.wT = (z.wT || 0) - dt;
    if (z.wT <= 0) { z.wT = 3 + Math.random() * 6; z.goal = Math.random() < .55 ? { x: z.x + (Math.random() - .5) * 8, z: z.z + (Math.random() - .5) * 8 } : null; }
    if (z.goal) {
      const dx = z.goal.x - z.x, dz = z.goal.z - z.z, d = Math.hypot(dx, dz);
      if (d < .3) { z.goal = null; z.spd = 0; return; }
      const s = z.T.walk * .6, bx = z.x, bz = z.z;
      this.world.move(z, dx / d * s * dt, dz / d * s * dt, .28);
      z.spd = Math.hypot(z.x - bx, z.z - bz) / Math.max(dt, 1e-3);
      if (z.spd < .05) z.goal = null;
      z.yaw = angLerp(z.yaw, Math.atan2(dx, dz), dt * 3);
    } else z.spd = 0;
  }
  perceive(z, alive, nowMs) {
    const W = this.world;
    for (const n of this.noises) if (z.state !== 'chase' && Math.hypot(n.x - z.x, n.z - z.z) < n.r) { z.state = 'investigate'; z.goal = { x: n.x + (Math.random() - .5) * 2, z: n.z + (Math.random() - .5) * 2 }; }
    let best = null, bd = 1e9;
    const fx = Math.sin(z.yaw), fz = Math.cos(z.yaw);
    for (const p of alive) {
      const d = D2(z, p);
      let sight = z.T.sight * (this.night > .5 ? (p.light ? 1.1 : .6) : 1) * (p.sneak ? .55 : 1) * (1 - .25 * (this.rain || 0));
      if (p.sleep) sight *= .5;
      if (d > sight || d > bd) continue;
      const dot = ((p.x - z.x) * fx + (p.z - z.z) * fz) / Math.max(d, .01);
      if (d > 2.5 && dot < .25 && z.state !== 'chase') continue;
      if (!W.los(z.x, z.z, p.x, p.z)) continue;
      best = p; bd = d;
    }
    if (best) {
      if (z.state !== 'chase' && Math.random() < .5) this.snd.play('groan', z.x, z.z, 1);
      z.state = 'chase'; z.target = best; z.lastSeen = nowMs;
      if (z.type === 'screamer' && !z.screamed) { z.screamed = true; this.snd.play('scream', z.x, z.z, 1.2); this.noise(z.x, z.z, 26); this.sendFx({ k: 'scream', x: z.x, z: z.z }); this.ui.toast('Si Penjerit menjerit! Zombie lain datang…', 'bad'); }
    } else if (z.state === 'chase' && nowMs - z.lastSeen > 7000) {
      z.state = 'investigate'; z.goal = z.target ? { x: z.target.x, z: z.target.z } : null; z.target = null;
    }
  }
  flowStep(z) {
    const F = this.lastFlow, W = this.world; if (!F) return null;
    const [i, j] = W.cell(z.x, z.z); if (!W.inside(i, j)) return null;
    const cur = F[j * G + i]; if (cur >= 1e8) return null;
    let best = cur, bi = -1, bj = -1;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      if (!a && !b) continue; const ni = i + a, nj = j + b; if (!W.inside(ni, nj)) continue;
      const v = F[nj * G + ni]; if (v < best) { best = v; bi = ni; bj = nj; }
    }
    if (bi < 0) return null;
    const k = bj * G + bi;
    if (W.grid[k] === C.OBJ && !W.openPass(W.openings[W.objAt[k]])) return { bash: true, o: W.openings[W.objAt[k]] };
    return { x: (bi + .5) * CS, z: (bj + .5) * CS };
  }
  bash(z, o, dt) {
    z.yaw = angLerp(z.yaw, Math.atan2(o.x - z.x, o.z - z.z), dt * 6); z.spd = 0;
    if (Math.hypot(o.x - z.x, o.z - z.z) > 1.4) { const dx = o.x - z.x, dz = o.z - z.z, d = Math.hypot(dx, dz); this.world.move(z, dx / d * z.T.walk * dt, dz / d * z.T.walk * dt, .28); return; }
    if (z.bashCd > 0) return;
    z.bashCd = 1.4; z.atkCd = 1.25; const dmg = z.T.dmg * .7;
    if (o.barricade > 0) { o.bhp -= dmg; this.snd.play('bash', o.x, o.z); if (o.bhp <= 0) { o.barricade--; o.bhp = o.barricade > 0 ? 40 : 0; this.snd.play('hammer', o.x, o.z); } }
    else if (o.kind === 'win') { o.hp -= dmg; this.snd.play('bash', o.x, o.z, .6); if (o.hp <= 0 && !o.broken) { o.broken = true; this.snd.play('glass', o.x, o.z); this.noise(o.x, o.z, 10); } }
    else { o.hp -= dmg; this.snd.play('bash', o.x, o.z); if (o.hp <= 0) { this.snd.play('glass', o.x, o.z, .4); this.ui.toast('Pintu hancur didobrak zombie!', 'bad'); } }
    this.world.refreshOpening(o); this.syncOp(o);
  }
  noise(x, z, r, quiet) {
    r *= 1 - .3 * (this.rain || 0);
    if (this.isHost) this.noises.push({ x, z, r });
    else if (!quiet || r > 6) this.send({ t: 'nz', x: +x.toFixed(1), z: +z.toFixed(1), r });
    if (!quiet && r >= 15) this.ring(x, z, r);
  }
  newDay() {
    this.day++;
    const extra = 8 + this.day * 4;
    for (let k = 0; k < extra; k++) {
      const e = Math.random() * 4 | 0, t = 3 + Math.random() * (WM - 6);
      const x = e === 0 ? 3 : e === 1 ? WM - 3 : t, z = e === 2 ? 3 : e === 3 ? WM - 3 : t;
      this.dormant.push([this.pickType(), +x.toFixed(1), +z.toFixed(1), null]);
    }
    this.rollWeather(); this.missionsCheck();
    this.ui.banner('Hari ' + this.day, this.day % 3 === 0 ? 'Malam ini Bulan Pink. Gerombolan akan datang — barikade rumah kalian!' : 'Matahari pastel terbit lagi. Kalian masih bersama.');
    this.send({ t: 'banner', d: this.day });
    this.save();
  }
  horde() {
    const ref = this.players.filter(p => !(p.kind === 'remote' && p.offline));
    const n = 10 + this.day * 2;
    for (let k = 0; k < n; k++) {
      const p = ref[k % ref.length];
      const pos = this.world.randomOutdoor(Math.random, ref, 24, clamp(p.x - 40, 3, WM - 3), clamp(p.z - 40, 3, WM - 3), clamp(p.x + 40, 3, WM - 3), clamp(p.z + 40, 3, WM - 3));
      if (!pos) continue;
      const z = this.spawnZombie(this.pickType(), pos.x, pos.z); z.state = 'investigate'; z.goal = { x: p.x + (Math.random() - .5) * 3, z: p.z + (Math.random() - .5) * 3 };
    }
    this.ui.banner('Bulan Pink!', `${n} zombie bergerak ke arah kalian. Bertahan sampai pagi!`);
    this.send({ t: 'banner', h: n });
  }

  // ---------- zombie (tamu) ----------
  lerpZombies(dt) {
    for (const z of this.zombies.values()) {
      if (!z.dead) { const bx = z.x, bz = z.z; z.x = lerp(z.x, z.tx, dt * 8); z.z = lerp(z.z, z.tz, dt * 8); z.yaw = angLerp(z.yaw, z.tyaw, dt * 8); z.spd = Math.hypot(z.x - bx, z.z - bz) / Math.max(dt, 1e-3); }
      z.groanT -= dt; if (z.groanT <= 0 && !z.dead) { z.groanT = 5 + Math.random() * 9; this.snd.play('groan', z.x, z.z, .7); }
      z.anim(dt);
      if (z.dead && z.deadT > 7) { z.dispose(); this.zombies.delete(z.id); }
    }
  }

  // ---------- bot pasangan (mode solo) ----------
  updBot(b, dt) {
    const me = this.me, W = this.world; b.atkCd -= dt;
    if (b.downed) { b.spd = 0; b.downT -= dt; if (b.downT <= 0) { b.downed = false; b.d.hp = 60; b.x = this.homePos.x; b.z = this.homePos.z; this.ui.toast(`${b.d.name} kembali ke rumah.`, ''); } return; }
    if (b.hugT > 0) { b.hugT -= dt; b.spd = 0; b.yaw = angLerp(b.yaw, Math.atan2(me.x - b.x, me.z - b.z), dt * 8); return; }
    b.sleep = !!(me.sleep && me.bed && !me.downed && D2(b, me) < 14);
    if (b.sleep) {
      if (b.bed !== me.bed) { b.bed = me.bed; const sp = this.bedSpot(me.bed, b.slot); b.x = sp.x; b.z = sp.z; b.yaw = sp.yaw; this.ui.toast(`${b.d.name} naik ke kasur dan memelukmu 💕`, 'love'); }
      b.spd = 0; return;
    }
    if (b.bed) { b.bed = null; W.collide(b, .3); }
    // tutup lagi pintu yang tadi dibuka, kalau kalian berdua sudah di sisi yang sama
    const od = b.openedDoor;
    if (od && od.open && od.hp > 0 && !od.barricade && D2(b, od) > 1.7 && D2(me, od) > 1.7 && W.buildingAt(b.x, b.z) === W.buildingAt(me.x, me.z) && !this.zombieAt(od, 1)) { od.open = false; W.refreshOpening(od); this.snd.play('door', od.x, od.z); b.openedDoor = null; }
    else if (od && (!od.open || D2(b, od) > 12)) b.openedDoor = null;
    b.d.hp = Math.min(100, b.d.hp + dt * .4);
    let goal = null, spd = 3.1;
    const dme = D2(b, me);
    if (me.downed) {
      goal = me; spd = 5;
      if (dme < 1.3) { b.reviveT = (b.reviveT || 0) + dt; b.spd = 0; if (b.reviveT > 3) { b.reviveT = 0; this.revive(me, b.d.name); } return; }
    } else {
      let threat = null, td = 1e9;
      for (const z of this.zombies.values()) { if (z.dead) continue; const d1 = D2(z, b), d2 = D2(z, me); const d = Math.min(d1, d2); if (d < 7 && d1 < td && W.los(b.x, b.z, z.x, z.z)) { threat = z; td = d1; } }
      if (threat) {
        if (td > 1.4) { goal = threat; spd = 4.4; }
        else {
          b.yaw = angLerp(b.yaw, Math.atan2(threat.x - b.x, threat.z - b.z), dt * 10); b.spd = 0;
          if (b.atkCd <= 0) { b.atkCd = .75; b.swing = 1; setTimeout(() => { if (!threat.dead && D2(threat, b) < 2) { const dx = (threat.x - b.x), dz = threat.z - b.z, n = Math.hypot(dx, dz) || 1; threat.flash = .15; this.gooBurst(threat.x, threat.z, 4); this.snd.play('hit', b.x, b.z); this.applyZHit(threat, 19 + Math.random() * 6, dx / n * 2.4, dz / n * 2.4, b.slot); } }, 110); }
          return;
        }
      } else if (dme > 2.6) { goal = me; spd = dme > 8 ? 5 : 3.1; }
    }
    if (!goal) { b.spd = 0; b.yaw = angLerp(b.yaw, Math.atan2(me.x - b.x, me.z - b.z), dt * 2); return; }
    let tx = goal.x, tz = goal.z;
    if (!W.los(b.x, b.z, goal.x, goal.z)) {
      b.flowT = (b.flowT || 0) - dt;
      if (b.flowT <= 0 || !b.flow) { b.flowT = .8; b.flow = W.flow([{ x: goal.x, z: goal.z }], 140, b.flowBuf || (b.flowBuf = new Float32Array(G * G))); }
      const [i, j] = W.cell(b.x, b.z); let best = b.flow[j * G + i], bi = -1, bj = -1;
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const ni = i + x, nj = j + y; if (!W.inside(ni, nj) || W.blocked(ni, nj)) continue; const v = b.flow[nj * G + ni]; if (v < best) { best = v; bi = ni; bj = nj; } }
      if (bi >= 0) { tx = (bi + .5) * CS; tz = (bj + .5) * CS; }
      else { // pintu tertutup → buka
        for (const o of W.openings) if (o.kind === 'door' && !o.open && !o.barricade && o.hp > 0 && Math.hypot(o.x - b.x, o.z - b.z) < 1.6) { o.open = true; b.openedDoor = o; W.refreshOpening(o); this.snd.play('door', o.x, o.z); }
      }
    }
    const dx = tx - b.x, dz = tz - b.z, d = Math.hypot(dx, dz) || 1, bx = b.x, bz = b.z;
    W.move(b, dx / d * spd * dt, dz / d * spd * dt, .3);
    b.spd = Math.hypot(b.x - bx, b.z - bz) / Math.max(dt, 1e-3);
    b.yaw = angLerp(b.yaw, Math.atan2(dx, dz), dt * 10);
    if (b.spd < .2 && d > .5) { for (const o of W.openings) if (o.kind === 'door' && !o.open && !o.barricade && o.hp > 0 && Math.hypot(o.x - b.x, o.z - b.z) < 1.6) { o.open = true; b.openedDoor = o; W.refreshOpening(o); this.snd.play('door', o.x, o.z); } }
    b.light = this.night > .15; b.setHeld('tongkat');
    b.d.x = b.x; b.d.z = b.z;
  }
  updRemote(p, dt) {
    if (p.offline) return;
    if (p.sleep) { if (!p.bed) p.bed = this.nearestBed({ x: p.tx, z: p.tz }); } else p.bed = null;
    const bx = p.x, bz = p.z;
    p.x = lerp(p.x, p.tx, dt * 10); p.z = lerp(p.z, p.tz, dt * 10); p.yaw = angLerp(p.yaw, p.tyaw, dt * 10);
    p.spd = p.rspd ?? Math.hypot(p.x - bx, p.z - bz) / Math.max(dt, 1e-3);
    if (p.hugT > 0) p.hugT -= dt;
    if (this.isHost && p.spd > .5) { p.stepT -= dt * p.spd; if (p.stepT <= 0) { p.stepT = 1.5; this.noises.push({ x: p.x, z: p.z, r: p.sneak ? 1.2 : p.spd > 4 ? 9 : 4 }); } }
  }

  // ---------- interaksi ----------
  actions() {
    const me = this.me, W = this.world, A = [];
    if (!me || me.downed) return A;
    if (me.sleep) return [{ label: 'Bangun', fn: () => this.wake() }];
    const P = this.partner;
    if (P && !P.offline && D2(P, me) < 2) {
      if (P.downed) A.push({ label: `Tolong ${P.d.name}`, hold: true, fn: () => this.startAction(bondTier(this.bond) >= 1 ? 2.2 : 3.2, `Menolong ${P.d.name}…`, () => this.doRevive()) });
    }
    let best = null, bd = 1.9;
    for (const c of Object.values(W.containers)) { const d = Math.hypot(c.x - me.x, c.z - me.z); if (d < bd) { bd = d; best = { c }; } }
    for (const f of W.furn) if (f.act) { const d = Math.hypot(f.x - me.x, f.z - me.z); if (d < bd + .1) { bd = d; best = { f }; } }
    for (const o of W.openings) { const d = Math.hypot(o.x - me.x, o.z - me.z); if (d < Math.min(bd, 1.6)) { bd = d; best = { o }; } }
    if (W.park && Math.hypot(W.park.x - me.x, W.park.z - me.z) < 3.4) best = { car: true };
    if (best?.c) { const c = best.c; A.push({ label: c.kind === 'pile' ? 'Ambil barang' : `Geledah ${c.name}`, fn: () => this.openCont(c), tgt: c }); }
    if (best?.f) {
      const f = best.f;
      if (f.act === 'sleep') A.push({ label: 'Tidur', fn: () => this.sleepAt(f), tgt: f });
      if (f.act === 'cook') A.push({ label: 'Masak', fn: () => this.ui.openCraft('stove'), tgt: f });
      if (f.act === 'water') { A.push({ label: 'Minum air keran', fn: () => { this.me.d.water = clamp(this.me.d.water + 30, 0, 100); this.snd.play('drink'); this.ui.toast('Segar! (+30 minum)', 'good'); }, tgt: f }); if (this.count('botol')) A.push({ label: 'Isi botol', fn: () => { this.take('botol', 1); this.give('air', 1); this.snd.play('drink'); this.ui.toast('Botol terisi air', 'good'); }, tgt: f }); }
    }
    if (best?.o) {
      const o = best.o, canB = this.has('palu') && this.count('papan') >= 1 && this.count('paku') >= 2;
      if (o.kind === 'door' && o.hp > 0 && !o.barricade) A.push({ label: o.open ? 'Tutup pintu' : 'Buka pintu', fn: () => { if (o.open && this.zombieAt(o)) { this.blockedDoor(); return; } o.open = !o.open; W.refreshOpening(o); this.snd.play('door', o.x, o.z); this.syncOp(o); }, tgt: o });
      if (o.barricade < 3 && (o.kind === 'win' || !o.open || o.hp <= 0)) A.push({ label: canB ? `Barikade ${o.kind === 'door' ? 'pintu' : 'jendela'}` : 'Barikade (butuh palu, papan, 2 paku)', fn: () => canB ? this.zombieAt(o) ? this.blockedDoor() : this.startAction(2.6 * (1 - this.me.d.skills.tukang.l * .07), 'Memaku papan…', () => this.barricade(o), () => this.snd.play('hammer', o.x, o.z)) : this.snd.play('deny'), tgt: o });
      if (o.barricade > 0 && this.has('palu')) A.push({ label: 'Lepas papan', fn: () => this.startAction(1.6, 'Mencabut papan…', () => { o.barricade--; o.bhp = o.barricade ? 40 : 0; this.give('papan', 1); W.refreshOpening(o); this.syncOp(o); }), tgt: o });
    }
    const F = []; this.featureActions(F);
    if (F.length) { const fd = D2(F[0].tgt, me); if (!best || fd < bd) A.unshift(...F); else A.push(...F); }
    if (best?.car) A.push({ label: 'Naik komidi putar', fn: () => { this.carouselT = 8; this.snd.play('carousel', W.park.x, W.park.z); this.noise(W.park.x, W.park.z, 18); this.me.d.mood = clamp(this.me.d.mood + 15, 0, 100); this.ui.toast('Musiknya indah… dan zombie juga mendengarnya.', 'love'); this.sendFx({ k: 'carousel' }); } });
    return A;
  }
  startAction(dur, label, done, tick) {
    this.action = { t: 0, dur, label, done };
    if (tick) { tick(); const iv = setInterval(() => { if (this.action?.label !== label) return clearInterval(iv); tick(); }, 500); }
  }
  cancelAction() { if (this.action) { this.action = null; this.ui.progress(0); } }
  // ada zombie tepat di ambang pintu/jendela? (menutup pintu tidak boleh "memindahkan" zombie ke dalam)
  zombieAt(o, r = .8) { for (const z of this.zombies.values()) if (!z.dead && Math.hypot(z.x - o.x, z.z - o.z) < r) return z; return null; }
  blockedDoor() { this.snd.play('deny'); this.ui.toast('Ada zombie di ambang! Dorong / kalahkan dulu.', 'bad'); }
  barricade(o) {
    if (this.zombieAt(o)) { this.blockedDoor(); return; }
    if (!(this.has('palu') && this.take('papan', 1) && this.take('paku', 2))) return;
    o.barricade = Math.min(3, o.barricade + 1); o.bhp = 40 + this.me.d.skills.tukang.l * 8;
    this.world.refreshOpening(o); this.syncOp(o); this.snd.play('hammer', o.x, o.z); this.noise(o.x, o.z, 8);
    this.xp('tukang', 18); this.mission('barricade'); this.ui.toast(`Barikade ${o.barricade}/3 terpasang`, 'good');
  }
  doRevive() {
    const P = this.partner; if (!P || !P.downed) return;
    if (P.kind === 'bot') { P.downed = false; P.d.hp = 40; this.ui.toast(`${P.d.name} bangun lagi!`, 'love'); }
    else this.send({ t: 'revive', to: P.slot, by: this.me.d.name });
    P.downed = false; this.hearts(P.x, P.z, 6); this.bondAdd(3, 'revive');
  }
  openCont(c) {
    const fresh = c.items === null && c.kind !== 'pile';
    const go = () => { this.world.lootFor(c.id); this.snd.play('open', c.x, c.z); this.ui.openCont(c); if (fresh) this.mission('loot'); };
    if (fresh) this.startAction(.7, `Menggeledah ${c.name}…`, go); else go();
  }
  syncCont(c) { this.send({ t: 'ct', id: c.id, it: c.items, k: c.kind, x: +c.x.toFixed(2), z: +c.z.toFixed(2) }); }
  syncOp(o) { this.send({ t: 'op', o: [o.id, o.open ? 1 : 0, Math.round(o.hp), o.broken ? 1 : 0, o.barricade, Math.round(o.bhp)] }); }
  dropItem(idx, n) {
    const d = this.me.d, it = d.inv[idx]; if (!it) return;
    const k = Math.min(n || it.n, it.n); const one = { ...it, n: k };
    it.n -= k; if (it.n <= 0) d.inv.splice(idx, 1);
    let c = Object.values(this.world.piles).find(p => Math.hypot(p.x - this.me.x, p.z - this.me.z) < 1.2);
    if (c) { addItem(c.items, one.id, one.n, one.dur); this.world.refreshPile(c); }
    else c = this.world.addPile(this.me.x + Math.sin(this.me.yaw) * .6, this.me.z + Math.cos(this.me.yaw) * .6, addItem([], one.id, one.n, one.dur));
    this.syncCont(c);
  }
  transfer(c, idx, toMe) {
    const d = this.me.d;
    if (toMe) {
      const it = c.items[idx]; if (!it) return;
      addItem(d.inv, it.id, it.n, it.dur); c.items.splice(idx, 1); this.snd.play('pickup');
      if (this.weight() > this.capacity()) this.ui.toast('Tas kepenuhan — kamu jadi lambat', 'bad');
    } else {
      const it = d.inv[idx]; if (!it) return;
      addItem(c.items, it.id, it.n, it.dur); d.inv.splice(idx, 1); this.snd.play('ui');
    }
    if (c.kind === 'pile') this.world.refreshPile(c);
    this.syncCont(c);
    if (c.kind === 'airdrop') this.world.refreshDrop(c);
  }
  useItem(idx) {
    const d = this.me.d, it = d.inv[idx]; if (!it) return; const def = ITEMS[it.id];
    if (def.eat || def.med) {
      const e = def.eat || def.med, m = (it.id === 'mie_masak' || it.id === 'sup') ? 1 + d.skills.masak.l * .08 : 1;
      if (e.food) d.food = clamp(d.food + e.food * m, 0, 100);
      if (e.water) d.water = clamp(d.water + e.water * m, 0, 100);
      if (e.mood) d.mood = clamp(d.mood + e.mood * m, 0, 100);
      if (e.energy) d.energy = clamp(d.energy + e.energy, 0, 100);
      if (e.hp) d.hp = clamp(d.hp + e.hp * m, 0, 100);
      if (e.bleed) d.bleed = 0;
      if (e.infection) { d.infection = 0; this.ui.toast('Infeksi sembuh! Serum bekerja ✨', 'good'); }
      this.snd.play(def.cat === 'minuman' ? 'drink' : def.cat === 'medis' ? 'craft' : 'eat');
      this.take(it.id, 1); if (def.leaves) this.give(def.leaves, 1);
      this.ui.toast(`${def.n} dipakai`, 'good');
    } else if (def.comfort) {
      const now = Date.now(); if ((d.cd.comfort || 0) > now) { this.ui.toast('Kamu baru saja memeluknya. Nanti lagi ya.', ''); return; }
      d.cd.comfort = now + 90000; d.mood = clamp(d.mood + def.comfort, 0, 100); this.hearts(this.me.x, this.me.z, 3); this.snd.play('hug'); this.ui.toast('Memeluk boneka… sedikit lebih tenang.', 'love');
    } else if (def.book) {
      const sk = def.book, s = d.skills[sk];
      if (s.l >= 10) { this.ui.toast('Skill ini sudah maksimal', ''); return; }
      this.ui.closeSheet();
      this.startAction(3.5, 'Membaca…', () => { if (!this.take(it.id, 1)) return; s.l++; s.x = 0; this.snd.play('level'); this.mission('read'); this.ui.toast(`Selesai membaca! ${SKILLS[sk]} naik ke level ${s.l} 📖`, 'good'); });
    } else if (def.trap) { this.ui.closeSheet(); this.placeTrap(); }
    else if (def.wpn || def.throwable || it.id === 'senter') this.equip(idx);
  }
  equip(idx) {
    const d = this.me.d, it = d.inv[idx]; if (!it) return;
    if (it.id === 'senter') { d.lightOn = !d.lightOn; this.ui.toast(d.lightOn ? 'Senter: otomatis saat gelap' : 'Senter dimatikan', ''); return; }
    const one = { ...it, n: 1 }; it.n--; if (it.n <= 0) d.inv.splice(idx, 1);
    if (d.hand) addItem(d.inv, d.hand.id, 1, d.hand.dur);
    d.hand = one; this.me.setHeld(one.id); this.snd.play('ui');
  }
  unequip() { const d = this.me.d; if (!d.hand) return; addItem(d.inv, d.hand.id, 1, d.hand.dur); d.hand = null; this.me.setHeld(null); }
  craft(r) {
    for (const [id, n] of Object.entries(r.need)) if (this.count(id) < n) return false;
    for (const [id, n] of Object.entries(r.need)) this.take(id, n);
    this.give(r.out, r.n); if (r.leaves) for (const [id, n] of Object.entries(r.leaves)) this.give(id, n);
    this.snd.play('craft'); if (r.at === 'stove') this.xp('masak', 22); else this.xp('tukang', 6); this.mission('craft');
    this.ui.toast(`Berhasil membuat ${ITEMS[r.out].n}`, 'good');
    return true;
  }

  // ---------- fitur couple ----------
  partnerNear(d = 2.2) { const P = this.partner; return P && !P.offline && !P.downed && !this.me.downed && D2(P, this.me) < d; }
  hug() {
    if (!this.partnerNear(2.2)) { this.ui.toast('Dekati pasanganmu dulu untuk memeluk', ''); return; }
    if (this.partner.kind === 'bot') { this.doHug(); return; }
    this.send({ t: 'hugReq', s: this.slot }); this.ui.toast(`Menunggu ${this.partner.d.name} memeluk balik…`, 'love');
  }
  doHug(remoteStarted) {
    const me = this.me, P = this.partner, d = me.d, tier = bondTier(this.bond);
    me.hugT = 3; P.hugT = 3; this.cancelAction();
    d.mood = clamp(d.mood + 30, 0, 100); d.hp = clamp(d.hp + (tier >= 3 ? 16 : 8), 0, 100);
    this.snd.play('hug'); this.hearts((me.x + P.x) / 2, (me.z + P.z) / 2, 10);
    const now = Date.now();
    if (!remoteStarted && (d.cd.hugBond || 0) < now) { d.cd.hugBond = now + 60000; this.bondAdd(4, 'hug'); }
    this.mission('hug');
    this.ui.toast('Pelukan hangat. Rasa takut berkurang ❤', 'love');
  }
  jurusCinta() {
    if (bondTier(this.bond) < 4 || !this.partnerNear(6)) return;
    const now = Date.now(), d = this.me.d; if ((d.cd.jurus || 0) > now) { this.ui.toast('Jurus Cinta belum siap', ''); return; }
    d.cd.jurus = now + 60000;
    const cx = (this.me.x + this.partner.x) / 2, cz = (this.me.z + this.partner.z) / 2;
    this.ring(cx, cz, 7, 0xff9fc6); this.hearts(cx, cz, 18); this.snd.play('hug');
    for (const z of this.zombies.values()) { if (z.dead) continue; const dx = z.x - cx, dz = z.z - cz, dd = Math.hypot(dx, dz); if (dd < 7) this.hitZombie(z, 45, dx / dd * 5, dz / dd * 5, true); }
    this.sendFx({ k: 'jurus', x: cx, z: cz });
  }
  giveTo(idx) {
    const d = this.me.d, it = d.inv[idx]; if (!it || !this.partnerNear(3)) { this.ui.toast('Pasanganmu harus dekat (≤3 m)', ''); return; }
    const one = { ...it, n: 1 }; it.n--; if (it.n <= 0) d.inv.splice(idx, 1);
    const def = ITEMS[one.id]; this.hearts(this.partner.x, this.partner.z, def.gift ? 10 : 3);
    if (this.partner.kind === 'bot') { addItem(this.partner.d.inv, one.id, 1, one.dur); this.partner.d.mood = 100; }
    else this.send({ t: 'give', to: this.partner.slot, it: one, from: d.name });
    if (def.gift) this.bondAdd(def.gift, 'gift'); else if (def.eat) this.bondAdd(1.5, 'feed');
    this.mission('gift');
    this.ui.toast(`Memberi ${def.n} ke ${this.partner.d.name}`, 'love'); this.snd.play('pickup');
  }
  emote(k) {
    const me = this.me, txt = { hati: '❤', sini: 'Sini!', bahaya: 'Awas zombie!', lapar: 'Laper…', makasih: 'Makasih sayang', ayo: 'Ayo pergi!' }[k];
    this.bubble(me, txt); if (k === 'hati') { this.hearts(me.x, me.z, 4); if (this.partnerNear(8)) this.bondAdd(.3, 'emote'); }
    this.send({ t: 'emote', s: this.slot, k });
    if (k === 'sini' || k === 'bahaya') this.ui.ping(me.x, me.z, k === 'bahaya');
    if (this.partner?.kind === 'bot' && k === 'hati') setTimeout(() => { this.bubble(this.partner, '❤'); this.hearts(this.partner.x, this.partner.z, 4); }, 700);
  }
  bondAdd(dv) {
    if (this.isHost) { const before = bondTier(this.bond); this.bond = clamp(this.bond + dv, 0, 100); const after = bondTier(this.bond); if (after > before) this.tierUp(after); }
    else this.send({ t: 'bond', d: dv });
  }
  tierUp(t) {
    const perks = ['', 'Menolong pasangan lebih cepat', 'Bertarung berdekatan: +15% damage', 'Pelukan menyembuhkan 2x, mood stabil', 'Jurus Cinta terbuka! (gelombang kejut saat berdua)'];
    this.ui.banner(`Ikatan naik: ${BOND_TIERS[t].n}`, perks[t]); this.snd.play('level');
    if (this.isHost) this.send({ t: 'tier', v: t });
  }
  sleepAt(f) {
    if (this.nearChasers) { this.ui.toast('Tidak bisa tidur, ada zombie mengejar!', 'bad'); return; }
    const me = this.me, sp = this.bedSpot(f, me.slot); me.sleep = true; me.bed = f; me.x = sp.x; me.z = sp.z; me.yaw = sp.yaw;
    this.ui.toast(this.partner && this.partner.kind === 'remote' && !this.partner.offline && !this.partner.sleep ? `Menunggu ${this.partner.d.name} ikut tidur… (waktu jalan normal)` : 'Zzz… waktu dipercepat sampai pagi', 'love');
    this.sendState(true);
  }
  wake() { const me = this.me; if (!me.sleep) return; me.sleep = false; me.bed = null; this.world.collide(me, .3); this.sendState(true); }
  // posisi tiap orang di kasur: p1 kiri, p2 kanan, kepala di bantal
  bedSpot(f, slot) {
    const side = slot === 'p1' ? -1 : 1, md = f.md || 2, lx = side * .29, lz = md / 2 - .57, r = f.rot || 0, c = Math.cos(r), s = Math.sin(r);
    return { x: f.x + lx * c + lz * s, z: f.z - lx * s + lz * c, yaw: r };
  }
  nearestBed(p) { let best = null, bd = 1.6; for (const f of this.world.furn) if (f.act === 'sleep') { const d = D2(f, p); if (d < bd) { bd = d; best = f; } } return best; }
  sleepMate(p) { for (const q of this.players) if (q !== p && q.sleep && !q.offline && q.bed && q.bed === p.bed) return q; return null; }
  updSleep(dt) {
    const used = new Set();
    for (const p of this.players) if (p.sleep && !p.offline && p.bed) used.add(p.bed);
    for (const f of this.world.furn) {
      if (f.act !== 'sleep') continue;
      const on = used.has(f);
      if (on && !f.blanket) { // selimut menutupi dari kaki sampai dada
        const md = f.md || 2, mw = f.mw || 1.5, chest = md / 2 - .57 - .7, len = md / 2 - chest, cz = (chest + md / 2) / 2, r = f.rot || 0;
        const b = bakeNode(Mdl.makeBlanket(mw - .02, len)); b.rotation.y = r;
        b.position.set(f.x + cz * Math.sin(r), .75, f.z + cz * Math.cos(r)); this.scene.add(b); f.blanket = b;
      }
      if (f.blanket) f.blanket.visible = on;
    }
    const me = this.me;
    if (me.sleep) {
      this.zzzT = (this.zzzT || 0) - dt;
      if (this.zzzT <= 0) {
        const mate = this.sleepMate(me); this.zzzT = mate ? 2.2 : 3;
        if (mate) this.hearts((me.x + mate.x) / 2, (me.z + mate.z) / 2, 1);
        this.floatText(me.x, 1.3, me.z, 'z z z', '#f3edff');
      }
    }
  }
  wakeAll() {
    this.timeScale = 1;
    const together = this.partner && (this.partner.sleep || this.partner.kind === 'bot');
    if (together && this.sleptDay !== this.day) { this.sleptDay = this.day; this.bondAdd(6, 'sleep'); }
    this.wake(); this.send({ t: 'wake' });
    this.ui.banner('Selamat pagi', together ? 'Kalian bangun bersama. Energi pulih, progres tersimpan.' : 'Energi pulih. Progres tersimpan.');
    this.save();
  }

  // ---------- jaringan ----------
  send(m) { if (this.net && this.mode === 'play') this.net.send(m); }
  sendFx(m) { this.send({ t: 'fx', ...m }); }
  sendState(force) {
    if (!this.net) return; const me = this.me, d = me.d;
    const f = (me.run ? 1 : 0) | (me.sneak ? 2 : 0) | (me.light ? 4 : 0) | (me.downed ? 8 : 0) | (me.sleep ? 16 : 0) | (me.hugT > 0 ? 32 : 0);
    this.send({ t: 'p', s: this.slot, x: +me.x.toFixed(2), z: +me.z.toFixed(2), y: +me.yaw.toFixed(2), v: +me.spd.toFixed(1), f, hp: Math.round(d.hp), h: d.hand?.id || null, n: d.name, l: force || Math.random() < .05 ? d.look : undefined });
  }
  netTick(dt) {
    this.netT -= dt; if (this.netT <= 0) { this.netT = 1 / 6; this.sendState(); }
    if (this.isHost) {
      this.zNetT -= dt;
      if (this.zNetT <= 0) {
        this.zNetT = .2; const zs = [];
        for (const z of this.zombies.values()) zs.push([z.id, ZT.indexOf(z.type), Math.round(z.x * 10), Math.round(z.z * 10), Math.round(z.yaw * 100), z.dead ? 9 : z.state === 'chase' ? 2 : 0, Math.round(z.hp)]);
        this.send({ t: 'z', tm: Math.round(this.time), d: this.day, ts: this.timeScale, z: zs, c: this.catNet(), r: this.rainTarget });
      }
      this.wsT -= dt; if (this.wsT <= 0) { this.wsT = 10; this.send({ t: 'ws', w: this.worldSave(), b: this.bond }); }
    }
  }
  onMsg(m) {
    if (this.mode !== 'play') return;
    const W = this.world, P = this.partner;
    switch (m.t) {
      case 'p': {
        if (!P || m.s === this.slot) return;
        P.tx = m.x; P.tz = m.z; P.tyaw = m.y; P.rspd = m.v; P.d.hp = m.hp; P.d.name = m.n || P.d.name;
        if (P.offline) { P.offline = false; P.mesh.visible = true; P.x = m.x; P.z = m.z; }
        P.run = !!(m.f & 1); P.sneak = !!(m.f & 2); P.light = !!(m.f & 4); P.downed = !!(m.f & 8); P.sleep = !!(m.f & 16);
        if (m.f & 32 && P.hugT <= 0) P.hugT = 3;
        P.setHeld(m.h);
        if (m.l && JSON.stringify(m.l) !== JSON.stringify(P.d.look)) { const was = { x: P.x, z: P.z }; P.dispose(); const np = new Pl(this, { ...P.d, look: m.l, x: was.x, z: was.z }, 'remote'); Object.assign(np, { tx: P.tx, tz: P.tz, offline: false }); this.players[this.players.indexOf(P)] = np; this.partner = np; }
        break;
      }
      case 'z': {
        if (this.isHost) return;
        this.time = m.tm; this.day = m.d; this.timeScale = m.ts || 1; this.rainTarget = m.r || 0; if (m.c) this.catFromNet(m.c);
        const seen = new Set();
        for (const [id, ti, x, z, y, st, hp] of m.z) {
          seen.add(id);
          let zb = this.zombies.get(id);
          if (!zb) { if (st === 9) continue; zb = this.spawnZombie(ZT[ti], x / 10, z / 10, hp, id); }
          zb.tx = x / 10; zb.tz = z / 10; zb.tyaw = y / 100; zb.hp = hp; zb.state = st === 2 ? 'chase' : 'wander';
          if (st === 9 && !zb.dead) { zb.dead = true; zb.deadT = 0; this.snd.play('squish', zb.x, zb.z); this.gooBurst(zb.x, zb.z, 12); this.addSplat(zb.x, zb.z, 1.3); }
        }
        for (const [id, zb] of this.zombies) if (!seen.has(id) && !zb.dead) { zb.dispose(); this.zombies.delete(id); }
        break;
      }
      case 'hit': { if (!this.isHost) return; const z = this.zombies.get(m.id); if (z) { this.applyZHit(z, m.d, m.kx, m.kz, m.s, m.sh); z.flash = .15; this.gooBurst(z.x, z.z, 4); } break; }
      case 'zd': if (m.k === this.slot) { this.me.d.kills++; this.mission('kill'); } break;
      case 'dmg': if (m.s === this.slot) this.damagePlayer(this.me, m.a, !!m.b, null); break;
      case 'op': { const [id, open, hp, broken, bar, bhp] = m.o; const o = W.openings[id]; if (!o) return; const wasBroken = o.broken; Object.assign(o, { open: !!open, hp, broken: !!broken, barricade: bar, bhp }); W.refreshOpening(o); if (!wasBroken && o.broken) this.snd.play('glass', o.x, o.z); break; }
      case 'ct': {
        let c = W.containers[m.id];
        if (!c && m.k === 'pile') { if (m.it.length) c = W.addPile(m.x, m.z, m.it, m.id); this.ui.refreshCont(); return; }
        if (!c && m.k === 'airdrop') { if (m.it.length) W.addDrop(m.x, m.z, m.it, m.id, false); this.ui.refreshCont(); return; }
        if (!c) return; c.items = m.it; if (c.kind === 'pile') W.refreshPile(c); if (c.kind === 'airdrop') W.refreshDrop(c); this.ui.refreshCont(); break;
      }
      case 'nz': if (this.isHost) this.noises.push({ x: m.x, z: m.z, r: m.r }); if (m.r >= 15) this.ring(m.x, m.z, m.r); break;
      case 'fx': this.remoteFx(m); break;
      case 'molo': this.fireAt(m.x, m.z, false); if (this.isHost) this.noises.push({ x: m.x, z: m.z, r: 20 }); break;
      case 'lure': this.lureAt(m.x, m.z, false); if (this.isHost) this.noises.push({ x: m.x, z: m.z, r: 24 }); break;
      case 'trap': {
        if (m.a === 'add') { if (!W.traps[m.id]) W.addTrap(m.x, m.z, m.hp, m.id); }
        else { const t = W.traps[m.id]; this.snd.play('snap', m.x, m.z); this.gooBurst(m.x, m.z, 5); if (t) { t.hp = m.hp; if (t.hp <= 0) W.removeTrap(m.id); } }
        break;
      }
      case 'plot': { const Pl2 = W.plots[m.id]; if (Pl2) { Pl2.crop = m.c; Pl2.t = m.tt; Pl2.wet = m.w; W.refreshPlot(Pl2, this.absNow()); } break; }
      case 'bar': { const b = W.barrels[m.id]; if (b) b.lvl = m.l; break; }
      case 'drop': if (!W.drops[m.id]) { const c = W.addDrop(m.x, m.z, null, m.id, true); this.announceDrop(c); } break;
      case 'cat': if (m.a === 'adopt' && this.cat && !this.cat.adopted) { this.cat.adopted = true; this.hearts(this.cat.x, this.cat.z, 8); this.snd.play('meow', this.cat.x, this.cat.z); this.ui.toast('Mochi sekarang ikut kalian! 🐱', 'love'); } break;
      case 'hugReq': if (this.partnerNear(2.6)) this.ui.askHug(P.d.name, () => { this.send({ t: 'hugOk', s: this.slot }); this.doHug(true); }); break;
      case 'hugOk': if (this.partnerNear(3)) this.doHug(false); break;
      case 'give': if (m.to === this.slot) { addItem(this.me.d.inv, m.it.id, 1, m.it.dur); this.ui.toast(`${m.from} memberimu ${ITEMS[m.it.id].n} ❤`, 'love'); this.hearts(this.me.x, this.me.z, ITEMS[m.it.id].gift ? 12 : 4); this.snd.play('hug'); this.ui.refreshInv(); } break;
      case 'emote': if (P) { this.bubble(P, { hati: '❤', sini: 'Sini!', bahaya: 'Awas zombie!', lapar: 'Laper…', makasih: 'Makasih sayang', ayo: 'Ayo pergi!' }[m.k]); if (m.k === 'hati') this.hearts(P.x, P.z, 4); if (m.k === 'sini' || m.k === 'bahaya') this.ui.ping(P.x, P.z, m.k === 'bahaya'); } break;
      case 'bond': if (this.isHost) this.bondAdd(m.d); break;
      case 'tier': if (!this.isHost) this.tierUp(m.v); break;
      case 'revive': if (m.to === this.slot && this.me.downed) this.revive(this.me, m.by); break;
      case 'wake': this.wake(); if (!this.isHost) this.ui.banner('Selamat pagi', 'Kalian bangun bersama.'); break;
      case 'banner': if (m.d) { this.day = m.d; this.missionsCheck(); this.ui.banner('Hari ' + m.d, m.d % 3 === 0 ? 'Malam ini Bulan Pink. Barikade rumah!' : 'Kalian masih bersama.'); } if (m.h) this.ui.banner('Bulan Pink!', `${m.h} zombie bergerak ke arah kalian!`); break;
      case 'ws': if (!this.isHost) {
        this.bond = m.b; this.guestWorld = m.w; if (m.w?.dormant) this.dormant = m.w.dormant;
        if (!this.gotWs && m.w?.objs) { this.gotWs = true; W.load(m.w.objs); this.time = m.w.time; this.day = m.w.day; this.stats = m.w.stats || this.stats; }
      } break;
      case 'hello': if (this.isHost) { this.send({ t: 'ws', w: this.worldSave(), b: this.bond }); this.sendState(true); } break;
    }
  }
  onPresence(online) {
    this.online = online;
    const pSlot = this.slot === 'p1' ? 'p2' : 'p1';
    const wasHost = this.isHost;
    const mine = online[this.slot] || Infinity, theirs = online[pSlot];
    this.isHost = !theirs || mine < theirs || (mine === theirs && this.slot === 'p1');
    if (this.partner && this.partner.kind === 'remote') {
      const on = !!online[pSlot];
      if (!on && !this.partner.offline) { this.partner.offline = true; this.partner.mesh.visible = false; this.ui.toast(`${this.partner.d.name} offline`, ''); }
      if (on && this.partner.offline) { this.ui.toast(`${this.partner.d.name} masuk ke kota ❤`, 'love'); this.sendState(true); if (this.isHost) this.send({ t: 'ws', w: this.worldSave(), b: this.bond }); }
    }
    if (!wasHost && this.isHost) { // ambil alih simulasi
      for (const z of this.zombies.values()) { z.state = 'wander'; z.x = z.tx; z.z = z.tz; }
      if (this.guestWorld) { this.dormant = this.guestWorld.dormant || this.dormant; this.zid = Math.max(this.zid, this.guestWorld.zid || 0) + 1000; }
      this.ui.toast('Kamu sekarang host dunia ini', '');
    }
  }
  remoteFx(m) {
    const P = this.partner;
    if (m.k === 'swing' && P) P.swing = 1;
    if (m.k === 'shot') { this.tracer(m.x, m.z, m.ex, m.ez); this.snd.play('shot', m.x, m.z); }
    if (m.k === 'scream') this.snd.play('scream', m.x, m.z, 1.2);
    if (m.k === 'carousel') { this.carouselT = 8; this.snd.play('carousel', this.world.park.x, this.world.park.z); }
    if (m.k === 'jurus') { this.ring(m.x, m.z, 7, 0xff9fc6); this.hearts(m.x, m.z, 18); }
    if (m.k === 'pet' && this.cat) { this.snd.play('purr', this.cat.x, this.cat.z); this.hearts(this.cat.x, this.cat.z, 4); }
  }

  // ---------- simpan ----------
  worldSave() {
    const dormant = this.dormant.slice();
    for (const z of this.zombies.values()) if (!z.dead) dormant.push([z.type, +z.x.toFixed(1), +z.z.toFixed(1), z.hp < z.T.hp ? Math.round(z.hp) : null]);
    return { v: WORLD_VER, ...this.featSave(), seed: this.seed, day: this.day, time: Math.round(this.time), bond: +this.bond.toFixed(2), objs: this.world.state(), dormant, zid: this.zid, stats: this.stats, sleptDay: this.sleptDay, saved: Date.now() };
  }
  playerSave() { const d = this.me.d; d.x = this.me.x; d.z = this.me.z; d.hp = Math.max(d.hp, this.me.downed ? 30 : d.hp); return JSON.parse(JSON.stringify(d)); }
  async save(manual) {
    if (this.mode !== 'play') return;
    try {
      if (this.solo) {
        localStorage.setItem('tu_solo', JSON.stringify({ world: this.worldSave(), me: this.playerSave(), bot: this.partner ? JSON.parse(JSON.stringify(this.partner.d)) : null, seed: this.seed }));
        this.ui.saved('Tersimpan di perangkat ini');
      } else if (this.net) {
        const jobs = [this.net.savePlayer(this.playerSave())];
        if (this.isHost) jobs.push(this.net.saveWorld(this.worldSave()));
        await Promise.all(jobs); this.ui.saved('Tersimpan ke Supabase');
      }
    } catch (e) { this.ui.toast('Gagal menyimpan: ' + e.message, 'bad'); }
  }

  // ---------- kamera, cahaya, cutaway ----------
  camera(dt, zoom) {
    if (this.me) { const k = Math.min(1, dt * 6); this.camT.x += (this.me.x - this.camT.x) * k; this.camT.z += (this.me.z - this.camT.z) * k; }
    this.cam.position.copy(this.camOff).multiplyScalar(zoom).add(this.camT); this.cam.lookAt(this.camT.x, .8, this.camT.z);
    this.sun.position.set(this.camT.x - 20, 40, this.camT.z - 10); this.sun.target.position.copy(this.camT);
  }
  cutaway(dt) {
    const W = this.world, bi = this.me ? W.buildingAt(this.me.x, this.me.z) : -1;
    for (const B of W.buildings) {
      let t = B.i === bi ? 1 : 0;
      if (!t && this.me) { const x0 = B.x0 * CS, x1 = B.x1 * CS, z0 = B.z0 * CS, z1 = B.z1 * CS, px = this.me.x, pz = this.me.z; if (px > x0 - 5 && px < x1 + .3 && pz > z0 - 5 && pz < z1 + .3 && (px < x0 + 1 || pz < z0 + 1)) t = .7; }
      B.cut = lerp(B.cut, t, Math.min(1, dt * 7));
      if (B.roofMesh) B.roofMesh.visible = B.cut < .35;
      if (B.sign) B.sign.visible = B.cut < .35;
      for (const w of B.walls) if (w.side === 'S' || w.side === 'E' || w.side === 'I') w.g.scale.y = 1 - B.cut * .78;
      if (B.siren) B.siren.material.color.setHSL(performance.now() / 2000 % 1 > .5 ? .6 : .95, .8, .75);
    }
  }
  lighting(dt) {
    const n = this.night = nightF(this.time);
    const dusk = Math.max(0, 1 - Math.abs(n - .5) * 2.4);
    const pinkMoon = this.mode === 'play' && this.day % 3 === 0 && n > .5 ? 1 : 0;
    const sky = this.skyC || (this.skyC = new THREE.Color());
    sky.copy(SKY_DAY).lerp(pinkMoon ? SKY_PINK : SKY_NIGHT, n).lerp(SKY_DUSK, dusk * .6);
    const rn = this.mode === 'play' ? (this.rain || 0) : 0;
    if (rn > 0) sky.lerp(SKY_RAIN, rn * (1 - n * .6) * .55);
    this.scene.background = sky; this.scene.fog.color.copy(sky);
    this.scene.fog.near = lerp(32, 9, n) * (1 - .35 * rn); this.scene.fog.far = lerp(80, 34, n) * (1 - .25 * rn);
    this.hemi.intensity = lerp(1.55, .72, n) * (1 - .18 * rn); this.hemi.color.set(n > .5 ? (pinkMoon ? 0xe9a6d6 : 0xb7a6ea) : 0xfff4fb);
    this.sun.intensity = lerp(1.3, .3, n) * (1 - .5 * rn); this.sun.color.set(n > .5 ? 0x9fb6ff : 0xfff1d6);
    if (this.world.glowMat) this.world.glowMat.opacity = n * .9;
    for (const l of this.world.lamps) l.glow.visible = n > .03;
    const ps = this.players;
    this.flash.forEach((s, i) => {
      const p = ps[i];
      if (p && p.light && !p.sleep && !(p.offline)) { s.intensity = 40 * n; s.position.set(p.x, 1.6, p.z); s.target.position.set(p.x + Math.sin(p.yaw) * 6, 0, p.z + Math.cos(p.yaw) * 6); }
      else s.intensity = 0;
    });
  }

  // ---------- efek ----------
  particle(x, y, z, color, o = {}) {
    if (this.fx.length > 260) return;
    const pool = this.spritePool || (this.spritePool = []);
    const m = pool.pop() || new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
    m.material.map = o.tex || this.puff; m.material.color.setHex(color); m.material.opacity = 1;
    m.position.set(x, y, z); m.scale.setScalar(o.size || .2); this.scene.add(m);
    this.fx.push({ pooled: true, m, vx: o.vx ?? (Math.random() - .5) * 2, vy: o.vy ?? 2 + Math.random() * 2, vz: o.vz ?? (Math.random() - .5) * 2, g: o.g ?? 6, life: o.life || .7, max: o.life || .7, kind: 'p', grow: o.grow || 0 });
  }
  gooBurst(x, z, n) { for (let i = 0; i < n; i++) this.particle(x, .9, z, [0xb0306f, 0xd04f8c, 0x8fcf9f][i % 3], { size: .12 + Math.random() * .1, life: .6 }); }
  puffs(x, z, c, n) { for (let i = 0; i < n; i++) this.particle(x, .6, z, c, { size: .6, vy: .8, g: 0, life: 1.4, grow: 1.2 }); }
  hearts(x, z, n) { for (let i = 0; i < n; i++) this.particle(x + (Math.random() - .5), 1.5, z + (Math.random() - .5), 0xffffff, { tex: this.heartTex, size: .3 + Math.random() * .15, vy: 1.2 + Math.random(), g: 0, life: 1.6, vx: (Math.random() - .5) * .6, vz: (Math.random() - .5) * .6 }); }
  ring(x, z, r, color = 0xffffff) {
    const m = new THREE.Mesh(new THREE.RingGeometry(.9, 1, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .7, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, .1, z); this.scene.add(m);
    this.fx.push({ m, kind: 'ring', r, life: 1, max: 1 });
  }
  tracer(x0, z0, x1, z1) {
    const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x0, 1, z0), new THREE.Vector3(x1, 1, z1)]);
    const m = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xfff0a0, transparent: true })); this.scene.add(m);
    this.fx.push({ m, kind: 'line', life: .12, max: .12 });
    this.particle(x0, 1, z0, 0xffe3a0, { size: .5, g: 0, vy: 0, life: .1 });
  }
  addSplat(x, z, s) {
    const m = new THREE.Mesh(this.splatGeo || (this.splatGeo = new THREE.PlaneGeometry(1, 1)), this.splatMat || (this.splatMat = new THREE.MeshBasicMaterial({ map: this.splat, transparent: true, depthWrite: false, opacity: .85 })));
    m.scale.set(s, s, 1); m.rotation.set(-Math.PI / 2, 0, Math.random() * 6); m.position.set(x, .015 + this.splats.length * .0003, z); this.scene.add(m);
    this.splats.push(m); if (this.splats.length > 45) this.scene.remove(this.splats.shift());
  }
  updFx(dt) {
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i]; f.life -= dt; const k = 1 - f.life / f.max;
      if (f.kind === 'p') { f.vy -= f.g * dt; f.m.position.x += f.vx * dt; f.m.position.y = Math.max(.05, f.m.position.y + f.vy * dt); f.m.position.z += f.vz * dt; f.m.material.opacity = Math.min(1, f.life / f.max * 1.5); if (f.grow) f.m.scale.addScalar(f.grow * dt); }
      else if (f.kind === 'ring') { f.m.scale.setScalar(f.r * k + .1); f.m.material.opacity = .7 * (1 - k); }
      else if (f.kind === 'line') f.m.material.opacity = f.life / f.max;
      else if (f.kind === 'proj') { f.m.position.set(lerp(f.sx, f.tx, k), 1.2 + Math.sin(k * Math.PI) * 2, lerp(f.sz, f.tz, k)); f.m.rotation.x += dt * 12; }
      if (f.life <= 0) { this.scene.remove(f.m); if (f.pooled) { if (this.spritePool.length < 300) this.spritePool.push(f.m); } else if (f.m.material && f.kind !== 'proj') { f.m.material.dispose?.(); f.m.geometry?.dispose?.(); } this.fx.splice(i, 1); f.done?.(); }
    }
  }
  floatText(x, y, z, text, color) {
    const el = document.createElement('div'); el.className = 'ft'; el.textContent = text; el.style.color = color;
    this.ui.floatLayer.appendChild(el); this.floats.push({ el, x, y, z, life: 1, max: 1 });
  }
  bubble(p, text) {
    if (p.bub) { p.bub.el.remove(); this.floats.splice(this.floats.indexOf(p.bub), 1); }
    const el = document.createElement('div'); el.className = 'bub'; el.textContent = text; this.ui.floatLayer.appendChild(el);
    const b = { el, ent: p, y: 2.1, life: 3, max: 3, bub: true }; p.bub = b; this.floats.push(b);
  }
  updFloats() {
    if (!this.floats.length) return;
    const v = this._fv || (this._fv = new THREE.Vector3()), dt = 1 / 60;
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i]; f.life -= dt;
      if (f.ent) v.set(f.ent.x, f.y, f.ent.z); else { f.y += dt * 1.2; v.set(f.x, f.y, f.z); }
      v.project(this.cam);
      f.el.style.transform = `translate(${(v.x * .5 + .5) * innerWidth}px,${(-v.y * .5 + .5) * innerHeight}px) translate(-50%,-50%)`;
      f.el.style.opacity = Math.min(1, f.life / f.max * 3);
      if (f.life <= 0) { f.el.remove(); if (f.ent) f.ent.bub = null; this.floats.splice(i, 1); }
    }
  }
  updPartnerArrow() {
    const P = this.partner, el = this.ui.partnerArrow;
    if (!P || P.offline) { el.style.display = 'none'; return; }
    const v = new THREE.Vector3(P.x, 1, P.z).project(this.cam);
    const on = Math.abs(v.x) < .92 && Math.abs(v.y) < .9 && v.z < 1;
    if (on) { el.style.display = 'none'; return; }
    el.style.display = 'block';
    const a = Math.atan2(-v.y, v.x), cx = innerWidth / 2, cy = innerHeight / 2, rx = cx - 40, ry = cy - 70;
    const k = Math.min(rx / Math.abs(Math.cos(a) || 1e-3), ry / Math.abs(Math.sin(a) || 1e-3));
    el.style.transform = `translate(${cx + Math.cos(a) * k}px,${cy + Math.sin(a) * k}px) translate(-50%,-50%)`;
    el.querySelector('i').style.transform = `rotate(${a}rad)`;
    el.querySelector('b').textContent = Math.round(D2(P, this.me)) + ' m';
  }
  screenToGround(sx, sy) {
    this.raycaster.setFromCamera(new THREE.Vector2(sx / innerWidth * 2 - 1, -(sy / innerHeight) * 2 + 1), this.cam);
    const p = new THREE.Vector3(); return this.raycaster.ray.intersectPlane(this.groundPlane, p) ? p : null;
  }
}

export function nightF(t) {
  const h = t / 60;
  if (h >= 7 && h < 18) return 0;
  if (h >= 18 && h < 20.5) return (h - 18) / 2.5;
  if (h >= 5 && h < 7) return 1 - (h - 5) / 2;
  return 1;
}
function heartTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  x.fillStyle = '#ff8fb8'; x.beginPath(); x.moveTo(32, 54); x.bezierCurveTo(4, 34, 8, 8, 32, 20); x.bezierCurveTo(56, 8, 60, 34, 32, 54); x.fill();
  x.fillStyle = 'rgba(255,255,255,.7)'; x.beginPath(); x.arc(22, 24, 5, 0, 7); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

installFeatures(Game);
