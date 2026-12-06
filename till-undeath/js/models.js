// ===== Model 3D kartun prosedural (tanpa aset eksternal) =====
import * as THREE from './lib/three.module.min.js';
import { PAL } from './config.js?v=20261206g';

let gradTex;
export function gradientMap() {
  if (gradTex) return gradTex;
  const d = new Uint8Array([120, 120, 120, 255, 195, 195, 195, 255, 255, 255, 255, 255]);
  gradTex = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat);
  gradTex.minFilter = gradTex.magFilter = THREE.NearestFilter;
  gradTex.needsUpdate = true;
  return gradTex;
}
const mats = new Map();
export function toon(color, o = {}) {
  const k = 't' + color + JSON.stringify(o);
  if (!mats.has(k)) mats.set(k, new THREE.MeshToonMaterial({ color, gradientMap: gradientMap(), ...o }));
  return mats.get(k);
}
export function basic(color, o = {}) {
  const k = 'b' + color + JSON.stringify(o);
  if (!mats.has(k)) mats.set(k, new THREE.MeshBasicMaterial({ color, ...o }));
  return mats.get(k);
}
export const OUTLINE = new THREE.MeshBasicMaterial({ color: PAL.ink, side: THREE.BackSide });
export const XRAY = new THREE.MeshBasicMaterial({ color: 0xb9a3ea, depthFunc: THREE.GreaterDepth, depthWrite: false });

const geos = new Map();
function cg(k, f) { if (!geos.has(k)) geos.set(k, f()); return geos.get(k); }
export const G = {
  box: (w, h, d) => cg(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)),
  sph: (r, s = 12) => cg(`s${r},${s}`, () => new THREE.SphereGeometry(r, s, Math.max(6, s * .7 | 0))),
  cyl: (rt, rb, h, s = 14) => cg(`c${rt},${rb},${h},${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s)),
  cap: (r, l, s = 10) => cg(`p${r},${l}`, () => new THREE.CapsuleGeometry(r, l, 4, s)),
  cone: (r, h, s = 12) => cg(`k${r},${h},${s}`, () => new THREE.ConeGeometry(r, h, s)),
  tor: (r, t) => cg(`o${r},${t}`, () => new THREE.TorusGeometry(r, t, 8, 18)),
  hemi: (r) => cg(`h${r}`, () => new THREE.SphereGeometry(r, 16, 10, 0, Math.PI * 2, 0, Math.PI * .56)),
};

export function M(geo, mat, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (parent) parent.add(m);
  return m;
}
export function outline(mesh, s = 1.07) {
  const o = new THREE.Mesh(mesh.geometry, OUTLINE);
  o.scale.setScalar(s); o.raycast = () => {};
  mesh.add(o); return mesh;
}

// ---------- manusia chibi ----------
export function makeHuman(look) {
  const g = new THREE.Group();
  const skin = look.skin ?? 0xffe1cf, cloth = look.color ?? PAL.lavender, hair = look.hair ?? 0x4a3448;
  const p = {};
  const pants = toon(0x6d5a8e);
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(s * .1, .34, 0); g.add(hip);
    M(G.cap(.085, .2), pants, 0, -.14, 0, hip);
    M(G.sph(.1), toon(0xfff6ee), 0, -.3, .03, hip).scale.set(1, .7, 1.3);
    p[s < 0 ? 'legL' : 'legR'] = hip;
  }
  const body = outline(M(G.cap(.2, .2), toon(cloth), 0, .6, 0, g));
  body.scale.set(1, 1, .85);
  M(G.sph(.15), toon(cloth), 0, .78, -.13, g); // hood
  M(G.box(.2, .07, .02), toon(0xffffff, { transparent: true, opacity: .7 }), 0, .52, .17, g); // kantong
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(s * .25, .74, 0); g.add(sh);
    M(G.cap(.07, .18), toon(cloth), 0, -.13, 0, sh);
    const hand = M(G.sph(.075), toon(skin), 0, -.29, 0, sh);
    p[s < 0 ? 'armL' : 'armR'] = sh;
    if (s > 0) { const holder = new THREE.Group(); holder.position.set(0, -.3, .03); sh.add(holder); p.holder = holder; }
    hand.castShadow = false;
  }
  const head = new THREE.Group(); head.position.y = .86; g.add(head); p.head = head;
  outline(M(G.sph(.31, 18), toon(skin), 0, .27, 0, head));
  const hairMat = toon(hair);
  const cap = M(G.hemi(.33), hairMat, 0, .29, -.02, head); cap.rotation.x = -.35;
  for (let i = -2; i <= 2; i++) M(G.sph(.09), hairMat, i * .09, .47 - Math.abs(i) * .03, .22, head).scale.set(1, .8, .7);
  M(G.sph(.12), hairMat, 0, .2, -.22, head);
  for (const s of [-1, 1]) {
    const e = M(G.sph(.05), basic(PAL.ink), s * .11, .25, .275, head); e.scale.set(1, 1.25, .6);
    const hl = M(G.sph(.017), basic(0xffffff), s * .11 + .015, .275, .3, head);
    (p.eyes = p.eyes || []).push(e, hl);
    const b = M(G.sph(.05), basic(0xff9fbf, { transparent: true, opacity: .6 }), s * .19, .17, .25, head); b.scale.set(1, .55, .3);
  }
  p.mouth = M(G.sph(.03), basic(0x8b3a5c), 0, .14, .3, head); p.mouth.scale.set(1.3, .6, .5);
  addAccessory(head, look.acc, cloth);
  // x-ray siluet saat tertutup dinding
  const xr = new THREE.Group(); g.add(xr);
  M(G.cap(.2, .2), XRAY, 0, .6, 0, xr); M(G.sph(.31), XRAY, 0, 1.13, 0, xr);
  p.xray = xr;
  g.traverse(o => { if (o.isMesh) o.renderOrder = 2; });
  xr.traverse(o => { if (o.isMesh) o.renderOrder = 1; });
  g.userData.parts = p;
  return g;
}
function addAccessory(head, acc, cloth) {
  if (acc === 'pita') {
    const m = toon(0xff8fb8);
    M(G.cone(.08, .14, 8), m, -.08, .55, .05, head).rotation.z = Math.PI / 2;
    M(G.cone(.08, .14, 8), m, .08, .55, .05, head).rotation.z = -Math.PI / 2;
    M(G.sph(.05), m, 0, .55, .05, head);
  } else if (acc === 'kupluk') {
    const m = toon(cloth);
    const k = M(G.hemi(.34), m, 0, .33, -.02, head); k.scale.y = 1.05;
    M(G.sph(.08), toon(0xffffff), 0, .68, -.02, head);
  } else if (acc === 'topi') {
    const m = toon(0xfbe6a2);
    M(G.hemi(.335), m, 0, .32, 0, head);
    const v = M(G.cyl(.22, .22, .03, 16), m, 0, .43, .2, head); v.scale.z = .7;
  } else if (acc === 'bunga') {
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; M(G.sph(.045), toon(0xfff3a0), .2 + Math.cos(a) * .05, .48 + Math.sin(a) * .05, .14, head); }
    M(G.sph(.035), toon(0xff8fb8), .2, .48, .17, head);
  }
}

// ---------- zombie ----------
const ZSKIN = [0xb9d9b0, 0xc9dcc0, 0xcfc2e3, 0xb7d1cc, 0xd8d0b8];
const ZCLOTH = [0xd9a3b7, 0x9fb7d6, 0xc5b3de, 0xe5c79a, 0xa7c9b4, 0xe3b5a4];
export function makeZombie(type, rnd = Math.random) {
  const g = new THREE.Group(); const p = {};
  const skin = toon(ZSKIN[rnd() * ZSKIN.length | 0]);
  const cloth = toon(type === 'screamer' ? 0xf4eef7 : ZCLOTH[rnd() * ZCLOTH.length | 0]);
  const fat = type === 'fatty', thin = type === 'runner';
  const bodyR = fat ? .42 : thin ? .16 : .2;
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(s * (fat ? .2 : .1), .34, 0); g.add(hip);
    M(G.cap(fat ? .12 : .08, .2), toon(0x5e5470), 0, -.14, 0, hip);
    p[s < 0 ? 'legL' : 'legR'] = hip;
  }
  let body;
  if (type === 'screamer') { body = outline(M(G.cone(.32, .75, 12), cloth, 0, .55, 0, g)); }
  else if (fat) { body = outline(M(G.sph(bodyR, 16), cloth, 0, .66, 0, g)); body.scale.set(1, .95, .9); }
  else { body = outline(M(G.cap(bodyR, thin ? .32 : .22), cloth, 0, .6, 0, g)); }
  // noda goo
  for (let i = 0; i < 3; i++) {
    const a = rnd() * 2 - 1;
    M(G.sph(.06 + rnd() * .04), toon(PAL.goo), Math.sin(a) * bodyR * .9, .5 + rnd() * .3, Math.cos(a) * bodyR * .85, g).scale.set(1, 1, .3);
  }
  const shY = fat ? .88 : thin ? .82 : .74;
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(s * (bodyR + .05), shY, 0); g.add(sh);
    M(G.cap(.065, .22), skin, 0, -.15, 0, sh);
    M(G.sph(.075), skin, 0, -.32, 0, sh);
    sh.rotation.x = -1.25 + rnd() * .3;
    p[s < 0 ? 'armL' : 'armR'] = sh;
  }
  const head = new THREE.Group(); head.position.y = fat ? 1.02 : thin ? 1.0 : .88; g.add(head); p.head = head;
  if (type === 'screamer') { M(G.cyl(.06, .07, .3), skin, 0, .05, 0, head); head.position.y += .2; }
  outline(M(G.sph(.29, 16), skin, 0, .26, 0, head));
  // mata besar + mata X
  M(G.sph(.1), basic(0xfaf7ff), -.1, .29, .22, head).scale.set(1, 1, .5);
  M(G.sph(.03), basic(0x1a1024), -.1, .27, .27, head);
  const xm = basic(PAL.ink);
  for (const r of [.8, -.8]) { const b = M(G.box(.11, .022, .02), xm, .12, .3, .27, head); b.rotation.z = r; }
  M(G.sph(.07), basic(0x3b1530), .02, .13, .26, head).scale.set(1.2, .7, .4);
  M(G.box(.03, .04, .02), basic(0xfffbe8), .05, .155, .285, head);
  if (type === 'screamer') {
    const hm = toon(0x2b2233);
    M(G.hemi(.31), hm, 0, .28, -.03, head);
    M(G.box(.5, .6, .1), hm, 0, -.05, -.2, head);
  } else if (rnd() < .5) {
    for (let i = 0; i < 3; i++) M(G.sph(.07), toon(0x7d6a8c), (i - 1) * .12, .5, -.05, head);
  }
  if (type === 'crawler') { g.userData.crawl = true; }
  if (type === 'fatty') g.scale.setScalar(1.15);
  if (type === 'runner') g.scale.set(.95, 1.08, .95);
  g.userData.parts = p;
  return g;
}

// ---------- selimut tidur berdua ----------
export function makeBlanket(w, len) {
  const g = new THREE.Group();
  const top = outline(M(G.box(w, .36, len), toon(0xf6c9da), 0, 0, 0, g), 1.02);
  M(G.box(w + .02, .1, .2), toon(0xfff6fb), 0, .15, -len / 2 + .1, g); // lipatan di dada
  for (const [x, z] of [[-.35, .1], [.3, .35], [-.1, .55], [.38, -.15]]) { // motif hati kecil
    const h = new THREE.Group(); h.position.set(x * w, .185, z * len * .9); g.add(h);
    M(G.sph(.05), toon(0xe98aa9), -.035, 0, 0, h).scale.set(1, .3, 1); M(G.sph(.05), toon(0xe98aa9), .035, 0, 0, h).scale.set(1, .3, 1);
    const c = M(G.cone(.07, .09, 4), toon(0xe98aa9), 0, 0, .05, h); c.rotation.x = Math.PI / 2; c.scale.y = .3;
  }
  top.scale.y = 1;
  return g;
}

// ---------- canvas label ----------
export function textSign(text, bg = '#fff3e4', fg = '#5d4277', w = 3, h = .7) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 120;
  const x = c.getContext('2d');
  x.fillStyle = bg; x.beginPath(); x.roundRect(4, 4, 504, 112, 28); x.fill();
  x.strokeStyle = fg; x.lineWidth = 6; x.stroke();
  x.fillStyle = fg; x.font = '800 64px "Baloo 2", "Trebuchet MS", sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 256, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
  return m;
}

// ---------- furnitur ----------
// semua model menghadap +z, origin di lantai tengah, ukuran sesuai sel (w x d meter)
export function makeFurniture(kind, w, d, rnd = Math.random) {
  const g = new THREE.Group();
  const H = (h, c, y0 = 0, inset = 0) => outline(M(G.box(w - inset, h, d - inset), toon(c), 0, y0 + h / 2, 0, g), 1.02);
  switch (kind) {
    case 'fridge': { H(1.7, 0xdff3ee); M(G.box(.04, .5, .04), toon(PAL.lilac), w * .3, 1.1, d / 2 + .02, g); M(G.box(w - .05, .02, .02), toon(0xb8d8d0), 0, 1.05, d / 2 + .01, g); break; }
    case 'kitchen': { H(.85, 0xffd8c2); M(G.box(w, .06, d + .04), toon(0xfff3e4), 0, .88, 0, g); for (let i = -1; i <= 1; i += 2) M(G.box(.04, .04, .03), toon(PAL.plum), i * w * .2, .6, d / 2 + .02, g); break; }
    case 'stove': { H(.85, 0xf1f1f6); for (const [a, b] of [[-.15, -.1], [.15, -.1], [-.15, .12], [.15, .12]]) M(G.cyl(.09, .09, .03), toon(0x3d3448), a * w * 2, .87, b, g); break; }
    case 'sink': { H(.85, 0xd7ecf7); M(G.box(w * .6, .05, d * .6), toon(0x9cc6e0), 0, .87, 0, g); M(G.cyl(.02, .02, .25), toon(0xc0c8d8), 0, 1, -d * .3, g); break; }
    case 'wardrobe': { H(1.8, 0xf2c7a6); M(G.box(.02, 1.6, .02), toon(0xb98b6f), 0, .95, d / 2 + .01, g); for (const s of [-1, 1]) M(G.sph(.035), toon(PAL.butter), s * .08, 1, d / 2 + .02, g); break; }
    case 'bed': {
      const col = [PAL.pink, PAL.lavender, PAL.mint, PAL.butter][rnd() * 4 | 0];
      outline(M(G.box(w, .35, d), toon(0xd9a98c), 0, .175, 0, g), 1.02);
      M(G.box(w - .08, .15, d - .1), toon(0xffffff), 0, .42, 0, g);
      M(G.box(w - .05, .08, d * .62), toon(col), 0, .52, d * .17, g);
      M(G.box(w * .7, .12, .3), toon(0xfff6fb), 0, .55, -d / 2 + .25, g);
      M(G.box(w, .8, .1), toon(0xd9a98c), 0, .4, -d / 2 + .05, g);
      break;
    }
    case 'sofa': { const c = [PAL.rose, PAL.lilac, PAL.mintDeep][rnd() * 3 | 0]; outline(M(G.box(w, .45, d), toon(c), 0, .22, 0, g), 1.02); M(G.box(w, .5, .2), toon(c), 0, .55, -d / 2 + .1, g); break; }
    case 'tv': { H(.5, 0xc9a08a); M(G.box(w * .8, .55, .06), toon(0x2b2438), 0, .82, 0, g); M(G.box(w * .7, .45, .02), basic(0x6f88a8), 0, .82, .035, g); break; }
    case 'table': { M(G.box(w, .06, d), toon(0xf4d6b8), 0, .72, 0, g); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) M(G.box(.06, .72, .06), toon(0xd5aa8a), a * (w / 2 - .06), .36, b * (d / 2 - .06), g); M(G.cyl(.06, .05, .1), toon(PAL.pink), 0, .8, 0, g); break; }
    case 'desk': { H(.75, 0xc9b3a0); M(G.box(.3, .02, .22), toon(0xffffff), -.1, .76, 0, g); M(G.cyl(.04, .04, .1), toon(PAL.mint), .3, .8, 0, g); break; }
    case 'shelfFood': case 'shelfMisc': case 'cafe': {
      const base = kind === 'cafe' ? 0xfff0f5 : 0xe9e2f2;
      for (const y of [.05, .55, 1.05, 1.5]) M(G.box(w, .05, d), toon(base), 0, y, 0, g);
      for (const s of [-1, 1]) M(G.box(.05, 1.55, d), toon(0xcfc2e0), s * w / 2, .77, 0, g);
      const cols = [PAL.pink, PAL.butter, PAL.mint, PAL.sky, PAL.peach, PAL.lavender];
      for (const y of [.08, .58, 1.08]) for (let x = -w / 2 + .15; x < w / 2 - .1; x += .22) {
        if (rnd() < .3) continue;
        const h = .15 + rnd() * .2;
        M(kind === 'cafe' ? G.cyl(.08, .09, .12) : G.box(.16, h, d * .6), toon(cols[rnd() * cols.length | 0]), x + .08, y + (kind === 'cafe' ? .06 : h / 2), 0, g);
      }
      break;
    }
    case 'medcab': { H(1.7, 0xffffff); M(G.box(.3, .08, .02), toon(PAL.rose), 0, 1.2, d / 2 + .01, g); M(G.box(.08, .3, .02), toon(PAL.rose), 0, 1.2, d / 2 + .015, g); break; }
    case 'locker': { H(1.8, 0x9fb3cf); for (let i = -1; i <= 1; i++) { M(G.box(.02, 1.6, .02), toon(0x6b7f9e), i * w / 3, .9, d / 2 + .01, g); } for (let i = 0; i < 3; i++) M(G.box(.12, .03, .02), toon(0x5a6c8a), -w / 3 + i * w / 3, 1.5, d / 2 + .015, g); break; }
    case 'tools': { H(.9, 0xff9f9f); M(G.box(w * .8, .1, d * .6), toon(0xbfc6d4), 0, .95, 0, g); M(G.cyl(.04, .04, .4), toon(PAL.wood), .2, 1.02, 0, g).rotation.z = Math.PI / 2; break; }
    case 'crate': { H(.7, 0xe2b38f); for (const y of [.2, .5]) M(G.box(w + .02, .06, d + .02), toon(0xc8946e), 0, y, 0, g); break; }
    case 'counter': { H(1, 0xc5b3de); M(G.box(w + .05, .06, d + .05), toon(0xfff3e4), 0, 1.02, 0, g); M(G.box(.35, .25, .3), toon(0x8d7aa8), w * .25, 1.17, 0, g); break; }
    case 'trash': { outline(M(G.cyl(.25, .22, .7), toon(0x9fd3c0), 0, .35, 0, g)); M(G.cyl(.27, .27, .06), toon(0x7bbaa6), 0, .73, 0, g); break; }
    case 'dumpster': { H(1.1, 0x8fb8a6); M(G.box(w + .05, .08, d + .05), toon(0x6c9886), 0, 1.15, 0, g); break; }
    case 'bookshelf': { H(1.8, 0xd8b89e); const cols = [PAL.rose, PAL.sky, PAL.butter, PAL.mint, PAL.lilac]; for (const y of [.3, .8, 1.3]) for (let x = -w / 2 + .12; x < w / 2 - .1; x += .09) M(G.box(.07, .32, d * .7), toon(cols[rnd() * 5 | 0]), x, y + .17, .05, g); break; }
    case 'plant': { outline(M(G.cyl(.18, .14, .35), toon(0xf7b2a0), 0, .17, 0, g)); M(G.sph(.3), toon(0x9fd8b0), 0, .6, 0, g); break; }
    case 'hbed': { // ranjang rumah sakit
      M(G.box(w, .1, d), toon(0xd7e2f2), 0, .5, 0, g);
      outline(M(G.box(w - .06, .14, d - .06), toon(0xffffff), 0, .62, 0, g), 1.02);
      M(G.box(w * .7, .1, .28), toon(0xdff3ee), 0, .72, -d / 2 + .25, g);
      M(G.box(w - .04, .06, d * .55), toon(0xa8d2f0), 0, .7, d * .18, g);
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) M(G.cyl(.03, .03, .5, 6), toon(0xb9c3d6), a * (w / 2 - .06), .25, b * (d / 2 - .06), g);
      M(G.box(w, .5, .05), toon(0xb9c3d6), 0, .75, -d / 2 + .02, g);
      break;
    }
    case 'pump': { // pompa bensin pastel
      outline(M(G.box(w * .8, 1.5, d * .7), toon(0xf6c9da), 0, .75, 0, g), 1.03);
      M(G.box(w * .6, .35, .03), basic(0x6f88a8), 0, 1.15, d * .35 + .01, g);
      M(G.box(w * .82, .2, d * .72), toon(0xfff3e4), 0, 1.55, 0, g);
      M(G.cyl(.04, .04, .5, 6), toon(0x3d3448), w * .45, .8, 0, g);
      M(G.box(.1, .18, .1), toon(0xf59ab8), w * .45, .5, 0, g);
      break;
    }
    case 'rack': { // gantungan baju
      for (const s2 of [-1, 1]) M(G.cyl(.03, .03, 1.5, 6), toon(0xb9c3d6), s2 * w * .45, .75, 0, g);
      M(G.cyl(.025, .025, w * .95, 6), toon(0xb9c3d6), 0, 1.45, 0, g).rotation.z = Math.PI / 2;
      const cols = [PAL.pink, PAL.mint, PAL.lavender, PAL.butter, PAL.sky, PAL.peach];
      for (let x = -w * .4; x <= w * .4; x += .22) M(G.box(.06, .7, .42), toon(cols[rnd() * cols.length | 0]), x, 1.05, 0, g);
      break;
    }
    case 'sandbag': {
      const c = toon(0xd8c9a8);
      for (let x = -w / 2 + .3; x < w / 2; x += .55) { outline(M(G.cap(.18, .32), c, x, .2, 0, g), 1.04).rotation.z = Math.PI / 2; M(G.cap(.18, .32), c, x + .27, .52, 0, g).rotation.z = Math.PI / 2; }
      break;
    }
    case 'barrel': { // tong air hujan
      outline(M(G.cyl(.38, .34, .9, 14), toon(0x8fc4e8), 0, .45, 0, g), 1.03);
      for (const y of [.2, .7]) M(G.cyl(.395, .395, .05, 14), toon(0x6fa8d0), 0, y, 0, g);
      M(G.cyl(.34, .34, .02, 14), basic(0xbfe3ff), 0, .86, 0, g);
      break;
    }
    case 'plot': { // petak kebun (tanah gembur + bingkai kayu)
      M(G.box(w, .12, d), toon(0x9a6f5e), 0, .06, 0, g);
      for (const s2 of [-1, 1]) { M(G.box(w + .1, .2, .08), toon(0xe2b38f), 0, .1, s2 * d / 2, g); M(G.box(.08, .2, d), toon(0xe2b38f), s2 * w / 2, .1, 0, g); }
      for (let x = -w / 2 + .2; x < w / 2; x += .3) M(G.box(.05, .02, d - .2), toon(0x7d5648), x, .13, 0, g);
      break;
    }
    case 'blackboard': { H(.1, 0xe2b38f); M(G.box(w, 1, .06), toon(0x5f8f78), 0, 1.4, 0, g); M(G.box(w + .1, .08, .1), toon(0xe2b38f), 0, .88, .02, g); M(G.box(.4, .03, .01), basic(0xffffff), -.3, 1.5, .035, g); M(G.box(.25, .03, .01), basic(0xffffff), .2, 1.3, .035, g); break; }
    case 'schooldesk': { M(G.box(w, .05, d * .7), toon(0xf4d6b8), 0, .62, -d * .1, g); for (const a of [-1, 1]) M(G.box(.05, .62, .05), toon(0xb9c3d6), a * (w / 2 - .06), .31, -d * .1, g); M(G.box(w * .5, .05, .3), toon(0xa8d2f0), 0, .4, d * .32, g); break; }
    case 'shedbox': { H(1.2, 0x9fd8b0); M(G.box(w + .04, .06, d + .04), toon(0xfff3e4), 0, 1.22, 0, g); M(G.box(.02, 1, .02), toon(0x5f8f78), 0, .6, d / 2 + .01, g); break; }
    default: H(.8, 0xdddddd);
  }
  return g;
}

// ---------- kebun: tanaman per tahap ----------
export function makeCrop(kind, stage) {
  const g = new THREE.Group(), leaf = toon(0x8fcf9f);
  if (stage === 0) { for (const x of [-.06, .06]) M(G.sph(.05, 6), leaf, x, .17, 0, g).scale.set(1, .4, 1.6); return g; }
  const h = stage === 1 ? .25 : .45;
  M(G.cyl(.02, .025, h, 5), toon(0x6fae7f), 0, .12 + h / 2, 0, g);
  for (let i = 0; i < 3; i++) { const a = i * 2.1; M(G.sph(.09, 6), leaf, Math.cos(a) * .1, .12 + h * .7, Math.sin(a) * .1, g).scale.set(1.2, .4, .7); }
  if (stage >= 2) {
    if (kind === 'tomat') for (let i = 0; i < 4; i++) { const a = i * 1.6; M(G.sph(.06, 8), toon(0xf06a7a), Math.cos(a) * .12, .2 + h * .55 + (i % 2) * .07, Math.sin(a) * .12, g); }
    else for (let i = 0; i < 3; i++) { const c = M(G.cone(.05, .2, 6), toon(0xffa45c), (i - 1) * .1, .1, 0, g); c.rotation.x = Math.PI; }
  }
  return g;
}

// ---------- jebakan paku ----------
export function makeTrap() {
  const g = new THREE.Group();
  outline(M(G.box(.7, .06, .7), toon(0xe2b38f), 0, .03, 0, g), 1.04);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) M(G.cone(.04, .16, 4), toon(0xdde3ee), a * .22, .13, b * .22, g);
  return g;
}

// ---------- kiriman udara (peti + parasut) ----------
export function makeDrop() {
  const g = new THREE.Group(), box = new THREE.Group(); g.add(box);
  outline(M(G.box(.9, .7, .9), toon(0xc8b6e8), 0, .35, 0, box), 1.03);
  for (const y of [.12, .58]) M(G.box(.94, .08, .94), toon(0xfbe6a2), 0, y, 0, box);
  M(G.box(.3, .3, .02), toon(0xf59ab8), 0, .35, .46, box); M(G.box(.1, .3, .025), toon(0xffffff), 0, .35, .465, box); M(G.box(.3, .1, .025), toon(0xffffff), 0, .35, .465, box);
  const chute = new THREE.Group(); chute.position.y = 2.6; g.add(chute);
  const cm = M(G.hemi(1.3), toon(0xf7b2c9), 0, 0, 0, chute); cm.scale.y = .6;
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const l = M(G.cyl(.01, .01, 2.3, 4), basic(0xffffff), a * .5, -1.1, b * .5, chute); l.rotation.set(b * -.25, 0, a * .25); }
  const beacon = M(G.sph(.08, 8), basic(0xff7fb0), 0, .75, 0, box);
  g.userData = { box, chute, beacon };
  return g;
}

// ---------- kucing oren "Mochi" ----------
export function makeCat() {
  const g = new THREE.Group(), p = {};
  const fur = toon(0xffb070), white = toon(0xfff3e4), ink = basic(PAL.ink);
  const body = new THREE.Group(); body.position.y = .22; g.add(body); p.body = body;
  outline(M(G.cap(.11, .24, 8), fur, 0, 0, 0, body), 1.06).rotation.x = Math.PI / 2;
  M(G.sph(.09, 8), white, 0, -.05, .1, body).scale.set(1, .7, 1.3);
  const head = new THREE.Group(); head.position.set(0, .12, .2); body.add(head); p.head = head;
  outline(M(G.sph(.13, 12), fur, 0, 0, 0, head), 1.06);
  M(G.sph(.07, 8), white, 0, -.04, .08, head).scale.set(1.3, .8, .8);
  for (const s of [-1, 1]) {
    const e = M(G.cone(.05, .1, 4), fur, s * .07, .12, 0, head); e.rotation.z = -s * .3;
    M(G.sph(.022, 6), ink, s * .05, .02, .115, head).scale.y = 1.4;
  }
  M(G.sph(.015, 6), toon(0xf59ab8), 0, -.02, .13, head);
  for (const [x, z, k] of [[-.06, .13, 'fl'], [.06, .13, 'fr'], [-.06, -.13, 'bl'], [.06, -.13, 'br']]) { const l = new THREE.Group(); l.position.set(x, -.08, z); body.add(l); M(G.cyl(.03, .03, .14, 6), fur, 0, -.07, 0, l); p[k] = l; }
  const tail = new THREE.Group(); tail.position.set(0, .03, -.17); body.add(tail); p.tail = tail;
  const t1 = M(G.cyl(.025, .02, .28, 6), fur, 0, .12, -.04, tail); t1.rotation.x = -.4;
  M(G.sph(.03, 6), white, 0, .25, -.1, tail);
  g.userData.parts = p;
  return g;
}

// ---------- luar ruangan ----------
export function makeTree(rnd = Math.random, spooky = false) {
  const g = new THREE.Group();
  const trunk = toon(0xb98f8a);
  outline(M(G.cyl(.14, .22, 1.6, 8), trunk, 0, .8, 0, g));
  if (spooky) {
    for (let i = 0; i < 4; i++) {
      const b = M(G.cyl(.04, .08, .9, 6), trunk, 0, 1.4 + i * .15, 0, g);
      b.rotation.set(rnd() - .5, rnd() * 6, .9 + rnd() * .4); b.position.x += Math.sin(i * 2) * .2;
    }
    return g;
  }
  const cols = [0xf6b8d0, 0xb7e4cf, 0xd4c4f0, 0xfbd7b8];
  const c = cols[rnd() * cols.length | 0];
  const n = 3 + (rnd() * 2 | 0);
  for (let i = 0; i < n; i++) {
    const r = .55 + rnd() * .35;
    outline(M(G.sph(r, 9), toon(c), (rnd() - .5) * .7, 1.8 + i * .35 + rnd() * .2, (rnd() - .5) * .7, g), 1.04);
  }
  return g;
}
export function makeBush(rnd = Math.random) {
  const g = new THREE.Group(); const c = toon([0xa9dcc0, 0xc5e8b6, 0xd7c6ee][rnd() * 3 | 0]);
  for (let i = 0; i < 3; i++) outline(M(G.sph(.35 + rnd() * .15, 8), c, (i - 1) * .3, .3, (rnd() - .5) * .2, g), 1.05);
  return g;
}
export function makeLamp() {
  const g = new THREE.Group();
  const m = toon(PAL.plum);
  outline(M(G.cyl(.06, .09, 3.2, 8), m, 0, 1.6, 0, g));
  const arm = M(G.box(.06, .06, .7), m, 0, 3.2, .3, g);
  M(G.cone(.22, .2, 10), m, 0, 3.12, .6, g);
  const bulb = M(G.sph(.12), new THREE.MeshBasicMaterial({ color: 0xfff1b0 }), 0, 3.0, .6, g);
  g.userData.bulb = bulb; arm.castShadow = false;
  return g;
}
export function makeCar(rnd = Math.random) {
  const g = new THREE.Group();
  const c = [0xf4a6c0, 0xa9d0ef, 0xc4b2ea, 0xa8dcc4, 0xf7d98d, 0xffc2a3][rnd() * 6 | 0];
  outline(M(G.box(1.8, .6, 3.6), toon(c), 0, .55, 0, g), 1.03);
  outline(M(G.box(1.6, .55, 1.9), toon(c), 0, 1.12, -.2, g), 1.03);
  const glass = toon(0xd7ecfa);
  M(G.box(1.62, .4, .05), glass, 0, 1.13, .76, g); M(G.box(1.62, .4, .05), glass, 0, 1.13, -1.16, g);
  for (const s of [-1, 1]) M(G.box(.05, .38, 1.6), glass, s * .81, 1.13, -.2, g);
  const wm = toon(0x3b3148);
  for (const [x, z] of [[-.9, 1.1], [.9, 1.1], [-.9, -1.1], [.9, -1.1]]) { const w = M(G.cyl(.32, .32, .25, 12), wm, x, .32, z, g); w.rotation.z = Math.PI / 2; }
  for (const s of [-1, 1]) M(G.sph(.1), basic(0xfff3c4), s * .6, .62, 1.8, g);
  if (rnd() < .5) { const k = M(G.sph(.2), toon(PAL.goo), (rnd() - .5) * 1.2, .86, (rnd() - .5) * 2.5, g); k.scale.y = .2; }
  return g;
}
export function makeBench() {
  const g = new THREE.Group(); const w = toon(0xf0bfa8), m = toon(PAL.plum);
  outline(M(G.box(1.6, .08, .45), w, 0, .45, 0, g), 1.03); M(G.box(1.6, .35, .06), w, 0, .7, -.2, g);
  for (const s of [-1, 1]) M(G.box(.06, .45, .4), m, s * .7, .22, 0, g);
  return g;
}
export function makeHedge(len) {
  const g = new THREE.Group();
  outline(M(G.box(len, .8, .45), toon(0xa8d8bd), 0, .4, 0, g), 1.03);
  for (let x = -len / 2 + .3; x < len / 2; x += .6) M(G.sph(.28, 8), toon(0xb9e2c9), x, .8, 0, g);
  return g;
}
export function makeCarousel() {
  const g = new THREE.Group();
  outline(M(G.cyl(2.1, 2.2, .35, 24), toon(0xf6c9da), 0, .17, 0, g), 1.02);
  M(G.cyl(.15, .15, 3.4, 10), toon(PAL.butter), 0, 1.9, 0, g);
  outline(M(G.cone(2.5, 1.2, 16), toon(0xc8b6e8), 0, 3.9, 0, g), 1.02);
  M(G.sph(.2), toon(PAL.rose), 0, 4.6, 0, g);
  const horses = new THREE.Group(); g.add(horses); g.userData.spin = horses;
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2, h = new THREE.Group();
    h.position.set(Math.cos(a) * 1.5, 0, Math.sin(a) * 1.5); h.rotation.y = -a; horses.add(h);
    M(G.cyl(.03, .03, 3.2), toon(0xfff3e4), 0, 1.9, 0, h);
    const c = [PAL.pink, PAL.mint, PAL.sky, PAL.butter, PAL.lavender, PAL.peach][i];
    const body = outline(M(G.cap(.18, .5), toon(c), 0, 1.05, 0, h)); body.rotation.x = Math.PI / 2;
    M(G.sph(.17), toon(c), 0, 1.3, .38, h);
    M(G.sph(.04), basic(PAL.ink), .09, 1.35, .5, h); // mata kosong
  }
  return g;
}
export function makeSwing() {
  const g = new THREE.Group(); const m = toon(0xa996d1);
  for (const s of [-1, 1]) { const a = M(G.cyl(.05, .05, 2.4), m, s * 1.2, 1.1, .4, g); a.rotation.x = .3; const b = M(G.cyl(.05, .05, 2.4), m, s * 1.2, 1.1, -.4, g); b.rotation.x = -.3; }
  M(G.cyl(.05, .05, 2.5), m, 0, 2.2, 0, g).rotation.z = Math.PI / 2;
  const seats = [];
  for (const s of [-.5, .5]) { const sw = new THREE.Group(); sw.position.set(s, 2.2, 0); g.add(sw); M(G.cyl(.01, .01, 1.6), toon(0xffffff), -.15, -.8, 0, sw); M(G.cyl(.01, .01, 1.6), toon(0xffffff), .15, -.8, 0, sw); M(G.box(.4, .05, .2), toon(PAL.pink), 0, -1.6, 0, sw); seats.push(sw); }
  g.userData.seats = seats;
  return g;
}
export function makeMailbox() {
  const g = new THREE.Group();
  M(G.cyl(.04, .04, .9), toon(0x8a7a9a), 0, .45, 0, g);
  outline(M(G.box(.3, .3, .45), toon(0xf4a6c0), 0, 1, 0, g), 1.04);
  return g;
}

// ---------- item (ikon + tumpukan di tanah) ----------
export function makeItem(id) {
  const g = new THREE.Group();
  const t = toon;
  switch (id) {
    case 'roti': M(G.cap(.12, .18), t(0xf3c48b), 0, 0, 0, g).rotation.z = Math.PI / 2; break;
    case 'kue': M(G.cyl(.18, .18, .14, 16), t(0xfff3e4), 0, 0, 0, g); M(G.cyl(.185, .185, .05, 16), t(0xf7a3c0), 0, .08, 0, g); M(G.sph(.05), t(0xe0405e), 0, .14, 0, g); break;
    case 'apel': M(G.sph(.15), t(0xf59ab8), 0, 0, 0, g); M(G.cyl(.01, .01, .08), t(0x8a5a44), 0, .16, 0, g); M(G.sph(.05), t(0x9fd8b0), .05, .17, 0, g).scale.set(1, .4, .6); break;
    case 'mie': case 'mie_masak': M(G.cyl(.15, .11, .22, 14), t(id === 'mie' ? 0xfbe6a2 : 0xffffff), 0, 0, 0, g); M(G.cyl(.155, .155, .03, 14), t(id === 'mie' ? 0xf58f6f : 0xffd27a), 0, .12, 0, g); if (id === 'mie_masak') for (let i = 0; i < 3; i++) M(G.sph(.03), basic(0xffffff, { transparent: true, opacity: .7 }), (i - 1) * .06, .22 + i * .04, 0, g); break;
    case 'kaleng': case 'sup': M(G.cyl(.12, .12, .2, 14), t(id === 'sup' ? 0xffd8a8 : 0xc8d2e0), 0, 0, 0, g); M(G.cyl(.125, .125, .1, 14), t(id === 'sup' ? 0xf7a3c0 : 0xa9d0ef), 0, 0, 0, g); break;
    case 'permen': M(G.sph(.14), t(0xffc2e0), 0, .05, 0, g); M(G.cyl(.012, .012, .3), t(0xffffff), 0, -.15, 0, g); break;
    case 'coklat': M(G.box(.3, .05, .16), t(0x8a5a44), 0, 0, 0, g); M(G.box(.18, .055, .165), t(0xf4a6c0), .07, 0, 0, g); break;
    case 'air': case 'botol': M(G.cyl(.08, .08, .32, 12), t(id === 'air' ? 0xa8d2f0 : 0xe8f0f8, { transparent: true, opacity: .85 }), 0, 0, 0, g); M(G.cyl(.04, .04, .06), t(0x7fb5e0), 0, .19, 0, g); break;
    case 'susu': M(G.box(.16, .24, .12), t(0xffc8dc), 0, 0, 0, g); M(G.box(.1, .08, .01), t(0xffffff), 0, 0, .065, g); break;
    case 'kopi': M(G.cyl(.08, .08, .22, 12), t(0xc49a7a), 0, 0, 0, g); M(G.cyl(.082, .082, .08, 12), t(0xfff3e4), 0, 0, 0, g); break;
    case 'perban': M(G.cyl(.12, .12, .12, 14), t(0xffffff), 0, 0, 0, g).rotation.x = Math.PI / 2; M(G.cyl(.04, .04, .125), t(0xf0dce4), 0, 0, 0, g).rotation.x = Math.PI / 2; break;
    case 'medkit': M(G.box(.34, .24, .14), t(0xffffff), 0, 0, 0, g); M(G.box(.14, .04, .01), t(PAL.rose), 0, 0, .075, g); M(G.box(.04, .14, .01), t(PAL.rose), 0, 0, .076, g); break;
    case 'vitamin': M(G.cyl(.08, .08, .18, 12), t(0xfbe6a2), 0, 0, 0, g); M(G.cyl(.085, .085, .05, 12), t(0xf59ab8), 0, .1, 0, g); break;
    case 'serum': M(G.cyl(.05, .05, .26, 12), basic(0xc6ffe6), 0, 0, 0, g); M(G.cyl(.055, .055, .06, 12), t(0xb9a3ea), 0, .15, 0, g); M(G.cyl(.01, .01, .12), t(0xffffff), 0, -.18, 0, g); break;
    case 'wajan': M(G.cyl(.2, .16, .06, 16), t(0x5a5068), 0, 0, 0, g); M(G.box(.06, .04, .3), t(0x3d3448), 0, 0, -.33, g); break;
    case 'tongkat': M(G.cyl(.05, .025, .8, 10), t(0xf0c9a0), 0, 0, 0, g); M(G.cyl(.03, .03, .12, 10), t(0xf59ab8), 0, -.34, 0, g); break;
    case 'kapak': M(G.cyl(.025, .025, .8, 8), t(0xc98f6f), 0, 0, 0, g); M(G.box(.06, .2, .26), t(0xf07a8c), 0, .3, .1, g); break;
    case 'linggis': M(G.cyl(.022, .022, .8, 8), t(0xb07ad8), 0, 0, 0, g); M(G.cyl(.022, .022, .16, 8), t(0xb07ad8), 0, .42, .06, g).rotation.x = 1; break;
    case 'pisau': M(G.box(.03, .3, .06), t(0xe9edf5), 0, .1, 0, g); M(G.box(.04, .14, .05), t(0xf59ab8), 0, -.12, 0, g); break;
    case 'tombak': M(G.cyl(.025, .025, 1.1, 8), t(0xe2b38f), 0, 0, 0, g); M(G.cone(.05, .22, 6), t(0xe9edf5), 0, .64, 0, g); break;
    case 'palu': M(G.cyl(.025, .025, .45, 8), t(0xe2b38f), 0, 0, 0, g); M(G.box(.22, .08, .08), t(0x8a90a8), 0, .23, 0, g); break;
    case 'pistol': M(G.box(.06, .1, .3), t(0x6c6a84), 0, .05, .05, g); M(G.box(.05, .16, .08), t(0x4d4a62), 0, -.06, -.07, g); M(G.sph(.03), t(0xf59ab8), 0, .1, .2, g); break;
    case 'peluru': for (let i = 0; i < 3; i++) { M(G.cyl(.025, .025, .1, 8), t(0xf2d27a), (i - 1) * .07, 0, 0, g); M(G.cone(.025, .05, 8), t(0xd9a14a), (i - 1) * .07, .075, 0, g); } break;
    case 'molotov': M(G.cyl(.08, .08, .26, 12), t(0xbfe8d0, { transparent: true, opacity: .85 }), 0, 0, 0, g); M(G.cone(.05, .14, 8), t(0xffd8a8), 0, .2, 0, g); break;
    case 'senter': M(G.cyl(.05, .05, .3, 10), t(0x9fb3cf), 0, 0, 0, g).rotation.x = Math.PI / 2; M(G.cyl(.075, .05, .08, 10), t(0xfbe6a2), 0, 0, .18, g).rotation.x = Math.PI / 2; break;
    case 'papan': M(G.box(.8, .05, .16), t(0xe8bf96), 0, 0, 0, g); break;
    case 'paku': for (let i = 0; i < 4; i++) { const n = M(G.cyl(.01, .01, .18, 6), t(0xb9c3d6), (i - 1.5) * .05, 0, 0, g); n.rotation.z = (i - 1.5) * .3; } break;
    case 'kain': M(G.box(.3, .06, .24), t(0xf7c8dd), 0, 0, 0, g); M(G.box(.3, .06, .12), t(0xc8b6e8), 0, .05, 0, g); break;
    case 'bensin': M(G.box(.3, .34, .14), t(0xf38b8b), 0, 0, 0, g); M(G.cyl(.03, .03, .1), t(0x3d3448), .1, .2, 0, g); break;
    case 'korek': M(G.box(.08, .14, .04), t(0xa8d2f0), 0, 0, 0, g); M(G.cone(.03, .06, 6), basic(0xffb04a), 0, .1, 0, g); break;
    case 'tas': M(G.sph(.22, 12), t(0xf7c8dd), 0, 0, 0, g).scale.set(1, 1.1, .7); for (const s of [-1, 1]) M(G.cap(.04, .2), t(0xf7c8dd), s * .1, .25, 0, g); break;
    case 'boneka': M(G.sph(.14), t(0xfff3e4), 0, -.05, 0, g); M(G.sph(.11), t(0xfff3e4), 0, .15, 0, g); for (const s of [-1, 1]) M(G.cap(.03, .14), t(0xffd3e3), s * .05, .32, 0, g); for (const s of [-1, 1]) M(G.sph(.015), basic(PAL.ink), s * .04, .17, .1, g); break;
    case 'bunga': M(G.cyl(.01, .01, .3), t(0x8fcdb3), 0, -.1, 0, g); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; M(G.sph(.05), t(0xf59ab8), Math.cos(a) * .06, .08 + Math.sin(a) * .06, 0, g); } M(G.sph(.04), t(0xfbe6a2), 0, .08, .02, g); break;
    case 'gelang': M(G.tor(.12, .025), t(0xf59ab8), 0, 0, 0, g); M(G.sph(.04), t(0xb9a3ea), 0, .12, 0, g); break;
    case 'benih': M(G.box(.18, .24, .03), t(0xb7e4cf), 0, 0, 0, g); M(G.sph(.05, 8), t(0xf06a7a), 0, .03, .02, g); M(G.box(.12, .04, .01), t(0xffffff), 0, -.07, .02, g); break;
    case 'tomat': M(G.sph(.12, 10), t(0xf06a7a), 0, 0, 0, g); M(G.cone(.05, .05, 5), t(0x8fcf9f), 0, .12, 0, g); break;
    case 'wortel': M(G.cone(.07, .32, 8), t(0xffa45c), 0, 0, 0, g).rotation.x = Math.PI; for (const a of [-.3, 0, .3]) M(G.sph(.04, 6), t(0x8fcf9f), a * .1, .2, 0, g).scale.set(.6, 1.6, .6); break;
    case 'sup_tomat': M(G.cyl(.16, .12, .14, 14), t(0xffffff), 0, 0, 0, g); M(G.cyl(.15, .15, .02, 14), t(0xf06a7a), 0, .07, 0, g); M(G.sph(.03), t(0xffffff), .05, .08, 0, g); break;
    case 'jus': M(G.cyl(.08, .07, .26, 12), t(0xffa45c), 0, 0, 0, g); M(G.cyl(.01, .01, .14), t(0xf59ab8), .03, .18, 0, g); break;
    case 'ikan': M(G.cyl(.13, .13, .08, 14), t(0xa8d2f0), 0, 0, 0, g); M(G.sph(.06, 8), t(0xffb070), 0, .05, 0, g).scale.set(1.6, .4, .8); break;
    case 'buku_tarung': case 'buku_tukang': case 'buku_masak': case 'buku_bugar': {
      const c = { buku_tarung: 0xf59ab8, buku_tukang: 0xfbe6a2, buku_masak: 0xb7e4cf, buku_bugar: 0xa8d2f0 }[id];
      M(G.box(.26, .06, .34), t(c), 0, 0, 0, g); M(G.box(.24, .05, .32), t(0xfff8f0), .015, 0, 0, g); M(G.box(.12, .005, .08), t(0xffffff), 0, .033, .05, g); break;
    }
    case 'jaket': M(G.box(.36, .4, .14), t(0xa996d1), 0, 0, 0, g); for (const s2 of [-1, 1]) M(G.cap(.06, .25), t(0xa996d1), s2 * .23, 0, 0, g); M(G.box(.02, .38, .01), t(0xfbe6a2), 0, 0, .075, g); break;
    case 'petasan': for (let i = 0; i < 3; i++) { M(G.cyl(.035, .035, .22, 8), t([0xf06a7a, 0xfbe6a2, 0xf59ab8][i]), (i - 1) * .08, 0, 0, g); } M(G.cyl(.005, .005, .1), t(0x3d3448), 0, .15, 0, g); break;
    case 'jebakan': M(G.box(.34, .04, .34), t(0xe2b38f), 0, 0, 0, g); for (let a = -1; a <= 1; a += 2) for (let b = -1; b <= 1; b += 2) M(G.cone(.03, .1, 4), t(0xdde3ee), a * .1, .07, b * .1, g); break;
    default: M(G.box(.2, .2, .2), t(0xdddddd), 0, 0, 0, g);
  }
  return g;
}

// ---------- tekstur bulat lembut (glow, bayangan, goo) ----------
export function radialTex(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)', size = 128) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'); const gr = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, inner); gr.addColorStop(1, outer); x.fillStyle = gr; x.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function splatTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'); x.fillStyle = '#b0306f';
  x.beginPath(); x.arc(64, 64, 34, 0, 7); x.fill();
  for (let i = 0; i < 9; i++) { const a = Math.random() * 7, r = 36 + Math.random() * 20; x.beginPath(); x.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 5 + Math.random() * 9, 0, 7); x.fill(); }
  x.fillStyle = 'rgba(255,255,255,.35)'; x.beginPath(); x.arc(52, 52, 10, 0, 7); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
