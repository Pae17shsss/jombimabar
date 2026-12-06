// ===== Penggabung mesh: ribuan bagian kecil → sedikit draw call =====
// Mesh toon/basic polos digabung dengan warna per-vertex. Mesh bertekstur / transparan dibiarkan.
import * as THREE from './lib/three.module.min.js';
import { gradientMap } from './models.js?v=20261206f';

const shared = new Map();
function sharedMat(kind) {
  if (shared.has(kind)) return shared.get(kind);
  let m;
  if (kind === 'toon') m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gradientMap() });
  else m = new THREE.MeshBasicMaterial({ vertexColors: true, side: +kind.slice(5) });
  shared.set(kind, m); return m;
}
function classify(o) {
  if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return null;
  const m = o.material;
  if (!m || Array.isArray(m) || m.transparent || m.map || m.vertexColors || !o.geometry?.attributes?.normal) return null;
  if (m.isMeshToonMaterial && m.side === THREE.FrontSide && m.gradientMap === gradientMap() && m.emissive.r + m.emissive.g + m.emissive.b === 0) return 'toon';
  if (m.isMeshBasicMaterial && m.depthFunc === THREE.LessEqualDepth && m.depthWrite && m.depthTest) return 'basic' + m.side;
  return 'm' + m.uuid;
}

const _inv = new THREE.Matrix4(), _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _v = new THREE.Vector3();

// Kumpulkan mesh di bawah `root`. mode 'flat': semua turunan digabung ke root.
// mode 'node': hanya mesh anak langsung (beserta mesh turunannya) — grup anak diproses sendiri.
function collect(root, mode, skipDyn, out, groups) {
  const walk = (o, viaMesh) => {
    for (const c of o.children) {
      if (c.userData.noBake || !c.visible || (skipDyn && c.userData.dyn)) continue;
      if (c.isMesh) { if (classify(c)) out.push(c); walk(c, true); }
      else if (mode === 'node' && !viaMesh) groups.push(c);
      else walk(c, viaMesh);
    }
  };
  walk(root, false);
}

function mergeInto(root, meshes, chunk) {
  if (!meshes.length) return 0;
  root.updateMatrixWorld(true);
  _inv.copy(root.matrixWorld).invert();
  const buckets = new Map();
  for (const o of meshes) {
    const kind = classify(o);
    _m.multiplyMatrices(_inv, o.matrixWorld);
    let key = kind + '|' + o.renderOrder;
    if (chunk) { _v.setFromMatrixPosition(_m); key += '|' + Math.floor(_v.x / chunk) + ',' + Math.floor(_v.z / chunk); }
    let b = buckets.get(key);
    if (!b) buckets.set(key, b = { kind, mat: o.material, ro: o.renderOrder, items: [], nv: 0, ni: 0 });
    const g = o.geometry, nv = g.attributes.position.count;
    b.items.push({ o, g, mat: _m.clone() });
    b.nv += nv; b.ni += g.index ? g.index.count : nv;
  }
  let made = 0;
  for (const b of buckets.values()) {
    if (b.items.length < 2 && b.kind[0] === 'm') { b.items.length = 0; continue; } // tak ada untungnya
    const pos = new Float32Array(b.nv * 3), nor = new Float32Array(b.nv * 3);
    const col = b.kind[0] !== 'm' ? new Float32Array(b.nv * 3) : null;
    const idx = b.nv > 65535 ? new Uint32Array(b.ni) : new Uint16Array(b.ni);
    let vo = 0, io = 0;
    for (const it of b.items) {
      const g = it.g, P = g.attributes.position, N = g.attributes.normal, n = P.count;
      _n.getNormalMatrix(it.mat);
      const e = it.mat.elements, ne = _n.elements, flip = it.mat.determinant() < 0;
      const c = it.o.material.color;
      for (let k = 0; k < n; k++) {
        const x = P.getX(k), y = P.getY(k), z = P.getZ(k), w = (vo + k) * 3;
        pos[w] = e[0] * x + e[4] * y + e[8] * z + e[12];
        pos[w + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
        pos[w + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        const a = N.getX(k), bb = N.getY(k), cc = N.getZ(k);
        let nx = ne[0] * a + ne[3] * bb + ne[6] * cc, ny = ne[1] * a + ne[4] * bb + ne[7] * cc, nz = ne[2] * a + ne[5] * bb + ne[8] * cc;
        const l = Math.hypot(nx, ny, nz) || 1; nor[w] = nx / l; nor[w + 1] = ny / l; nor[w + 2] = nz / l;
        if (col) { col[w] = c.r; col[w + 1] = c.g; col[w + 2] = c.b; }
      }
      const I = g.index, m = I ? I.count : n;
      for (let k = 0; k < m; k += 3) {
        const a = I ? I.getX(k) : k, bb = I ? I.getX(k + 1) : k + 1, cc = I ? I.getX(k + 2) : k + 2;
        idx[io++] = vo + a;
        if (flip) { idx[io++] = vo + cc; idx[io++] = vo + bb; } else { idx[io++] = vo + bb; idx[io++] = vo + cc; }
      }
      vo += n;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    if (col) geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere(); geo.computeBoundingBox();
    const mesh = new THREE.Mesh(geo, col ? sharedMat(b.kind) : b.mat);
    mesh.renderOrder = b.ro; mesh.userData.baked = true; mesh.raycast = () => {};
    mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    root.add(mesh); made++;
  }
  // buang mesh asli (anak yang tidak ikut digabung dipindah ke induknya, posisi dunia tetap)
  const gone = new Set(); for (const b of buckets.values()) for (const it of b.items) gone.add(it.o);
  const list = [...gone].reverse();
  for (const o of list) {
    for (const c of [...o.children]) if (!gone.has(c)) o.parent.attach(c);
  }
  for (const o of list) o.removeFromParent();
  return made;
}

// karakter: tiap grup (kaki, lengan, kepala) tetap bisa dianimasikan
export function bakeNode(node) {
  const meshes = [], groups = [];
  collect(node, 'node', false, meshes, groups);
  mergeInto(node, meshes, 0);
  for (const g of groups) bakeNode(g);
  return node;
}
// satu objek utuh (pintu, atap, dll) jadi beberapa mesh saja
export function bakeFlat(node) {
  const meshes = [];
  collect(node, 'flat', false, meshes, null);
  mergeInto(node, meshes, 0);
  return node;
}
// seluruh dunia statis, dibagi per petak agar tetap bisa di-cull kamera
export function bakeWorld(root, chunk = 20) {
  const meshes = [];
  collect(root, 'flat', true, meshes, null);
  const n = mergeInto(root, meshes, chunk);
  prune(root);
  return n;
}
function prune(o) {
  for (const c of [...o.children]) {
    if (c.userData.dyn || c.isMesh || c.isSprite || c.isLight) continue;
    prune(c);
    if (!c.children.length) c.removeFromParent();
  }
}
export function disposeBaked(root) {
  root.traverse(o => { if (o.userData.baked) o.geometry.dispose(); });
}
