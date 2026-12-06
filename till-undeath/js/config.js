// ===== Till Undeath — data game (palet, item, resep, zombie, loot) =====

export const PAL = {
  lavender: 0xc8b6e8, lilac: 0xa996d1, mint: 0xb7e4cf, mintDeep: 0x8fcdb3,
  peach: 0xffcdb2, pink: 0xf7b2c9, rose: 0xe98aa9, butter: 0xfbe6a2,
  sky: 0xa8d2f0, cream: 0xfff3e4, plum: 0x5d4277, ink: 0x2f2440,
  goo: 0xb0306f, gooDark: 0x6e1f4a, glow: 0xd9ffef, wood: 0xe2b38f,
  road: 0x9a91ab, steel: 0xb9c3d6,
};

export const PLAYER_COLORS = [
  { id: 'lavender', hex: 0xb9a3ea, name: 'Lavender' },
  { id: 'peach', hex: 0xffb48f, name: 'Persik' },
  { id: 'mint', hex: 0x8fd9bb, name: 'Mint' },
  { id: 'pink', hex: 0xf59ab8, name: 'Pink' },
  { id: 'sky', hex: 0x8cc4f0, name: 'Langit' },
  { id: 'butter', hex: 0xf7d877, name: 'Mentega' },
];
export const HAIR_COLORS = [0x4a3448, 0x8a5a44, 0xe6c27a, 0xd88fb0, 0x6e8fd6, 0xf3efe8];
export const ACCESSORIES = [
  { id: 'pita', name: 'Pita' }, { id: 'kupluk', name: 'Kupluk' },
  { id: 'topi', name: 'Topi' }, { id: 'bunga', name: 'Bunga' }, { id: 'none', name: 'Polos' },
];

// cat: makanan | minuman | medis | senjata | bahan | alat | spesial
export const ITEMS = {
  roti:      { n: 'Roti Lembut', cat: 'makanan', w: .3, eat: { food: 22, mood: 2 }, d: 'Masih empuk. Ajaib.' },
  kue:       { n: 'Kue Stroberi', cat: 'makanan', w: .3, eat: { food: 18, mood: 18 }, d: 'Manis banget, bikin lupa dunia kiamat.' },
  apel:      { n: 'Apel Pink', cat: 'makanan', w: .2, eat: { food: 10, water: 6, mood: 3 } },
  mie:       { n: 'Mie Instan', cat: 'makanan', w: .2, eat: { food: 9, water: -6, mood: -4 }, d: 'Lebih enak dimasak di kompor.' },
  mie_masak: { n: 'Mie Kuah Hangat', cat: 'makanan', w: .4, eat: { food: 36, water: 10, mood: 14 } },
  kaleng:    { n: 'Sup Kaleng', cat: 'makanan', w: .5, eat: { food: 26, water: 4 } },
  sup:       { n: 'Sup Sayur Hangat', cat: 'makanan', w: .5, eat: { food: 42, water: 14, mood: 16, hp: 6 } },
  permen:    { n: 'Permen Kapas', cat: 'makanan', w: .05, eat: { food: 4, mood: 12 } },
  coklat:    { n: 'Coklat Batang', cat: 'makanan', w: .1, eat: { food: 9, mood: 15 } },
  air:       { n: 'Botol Air', cat: 'minuman', w: .5, eat: { water: 42 }, leaves: 'botol' },
  susu:      { n: 'Susu Stroberi', cat: 'minuman', w: .3, eat: { water: 22, food: 8, mood: 8 } },
  kopi:      { n: 'Kopi Kaleng', cat: 'minuman', w: .3, eat: { water: 12, energy: 28, mood: 3 } },
  perban:    { n: 'Perban', cat: 'medis', w: .1, med: { hp: 12, bleed: 1 } },
  medkit:    { n: 'Kotak P3K', cat: 'medis', w: .6, med: { hp: 45, bleed: 1 } },
  vitamin:   { n: 'Vitamin Gummy', cat: 'medis', w: .1, med: { hp: 6, energy: 12, mood: 6 } },
  serum:     { n: 'Serum Lembayung', cat: 'medis', w: .1, med: { infection: -100, hp: 10 }, d: 'Menyembuhkan infeksi gigitan. Langka!' },
  wajan:     { n: 'Wajan', cat: 'senjata', w: 1.2, wpn: { dmg: 20, rng: 1.5, cd: .62, dur: 45, kb: 2.4, snd: 'bonk' } },
  tongkat:   { n: 'Tongkat Bisbol', cat: 'senjata', w: 1, wpn: { dmg: 27, rng: 1.7, cd: .7, dur: 55, kb: 2.8 } },
  kapak:     { n: 'Kapak Pemadam', cat: 'senjata', w: 2, wpn: { dmg: 44, rng: 1.6, cd: .95, dur: 70, kb: 1.8 } },
  linggis:   { n: 'Linggis', cat: 'senjata', w: 1.6, wpn: { dmg: 31, rng: 1.6, cd: .8, dur: 110, kb: 2.1 } },
  pisau:     { n: 'Pisau Dapur', cat: 'senjata', w: .3, wpn: { dmg: 16, rng: 1.15, cd: .36, dur: 35, kb: .7 } },
  tombak:    { n: 'Tombak Rakitan', cat: 'senjata', w: 1.4, wpn: { dmg: 25, rng: 2.3, cd: .72, dur: 40, kb: 1.5 } },
  palu:      { n: 'Palu', cat: 'alat', w: .8, wpn: { dmg: 15, rng: 1.3, cd: .55, dur: 80, kb: 1.4 }, d: 'Wajib untuk membarikade.' },
  pistol:    { n: 'Pistol', cat: 'senjata', w: .9, wpn: { dmg: 58, rng: 15, cd: .42, ranged: 1, ammo: 'peluru', noise: 30 }, d: 'Berisik! Zombie dari jauh akan datang.' },
  peluru:    { n: 'Peluru', cat: 'bahan', w: .02 },
  molotov:   { n: 'Bom Molotov', cat: 'senjata', w: .6, throwable: { dmg: 70, r: 3.2, noise: 20 }, d: 'Lempar ke gerombolan!' },
  senter:    { n: 'Senter', cat: 'alat', w: .4, d: 'Otomatis menyala saat gelap (tekan F).' },
  papan:     { n: 'Papan Kayu', cat: 'bahan', w: 1 },
  paku:      { n: 'Paku', cat: 'bahan', w: .02 },
  kain:      { n: 'Kain Perca', cat: 'bahan', w: .1 },
  botol:     { n: 'Botol Kosong', cat: 'bahan', w: .1, d: 'Isi ulang di wastafel.' },
  bensin:    { n: 'Jeriken Bensin', cat: 'bahan', w: 1.5 },
  korek:     { n: 'Korek Api', cat: 'alat', w: .05 },
  tas:       { n: 'Ransel Kelinci', cat: 'alat', w: .5, bag: 12, d: 'Kapasitas +12 kg (otomatis dipakai).' },
  boneka:    { n: 'Boneka Kelinci', cat: 'spesial', w: .3, comfort: 22, d: 'Peluk saat stres. Bisa dipakai berulang.' },
  bunga:     { n: 'Bunga Plastik', cat: 'spesial', w: .05, gift: 10, d: 'Berikan ke pasanganmu.' },
  gelang:    { n: 'Gelang Couple', cat: 'spesial', w: .02, gift: 16, d: 'Rakitan tangan. Berikan ke pasanganmu.' },
  // --- baru: kebun, buku, perlengkapan ---
  benih:     { n: 'Benih Sayur', cat: 'bahan', w: .02, d: 'Tanam di petak kebun (rumah / Kebun Komunitas).' },
  tomat:     { n: 'Tomat Ceri', cat: 'makanan', w: .15, eat: { food: 8, water: 8, mood: 4 } },
  wortel:    { n: 'Wortel Manis', cat: 'makanan', w: .15, eat: { food: 11, water: 3, mood: 2 } },
  sup_tomat: { n: 'Sup Tomat Cinta', cat: 'makanan', w: .5, eat: { food: 40, water: 18, mood: 20, hp: 8 } },
  jus:       { n: 'Jus Wortel', cat: 'minuman', w: .4, eat: { water: 34, food: 10, mood: 8, energy: 6 } },
  ikan:      { n: 'Ikan Kaleng', cat: 'makanan', w: .3, eat: { food: 18, mood: 2 }, d: 'Kucing sangat suka ini.' },
  buku_tarung: { n: 'Buku: Bela Diri Imut', cat: 'spesial', w: .4, book: 'tarung', d: 'Baca untuk naik level Bertarung.' },
  buku_tukang: { n: 'Buku: Tukang Rapi', cat: 'spesial', w: .4, book: 'tukang', d: 'Baca untuk naik level Pertukangan.' },
  buku_masak: { n: 'Buku: Resep Nenek', cat: 'spesial', w: .4, book: 'masak', d: 'Baca untuk naik level Memasak.' },
  buku_bugar: { n: 'Buku: Lari Pagi', cat: 'spesial', w: .4, book: 'bugar', d: 'Baca untuk naik level Kebugaran.' },
  jaket:     { n: 'Jaket Tebal', cat: 'alat', w: 1, armor: .3, d: 'Otomatis dipakai: luka -30%, gigitan sering meleset.' },
  petasan:   { n: 'Petasan', cat: 'senjata', w: .15, throwable: { lure: 1, noise: 24 }, d: 'Lempar jauh untuk memancing zombie pergi.' },
  jebakan:   { n: 'Jebakan Paku', cat: 'alat', w: 1.4, trap: 4, d: 'Pasang di tanah. Melukai & menahan zombie (4x).' },
};

export const RECIPES = [
  { id: 'perban', out: 'perban', n: 2, need: { kain: 2 } },
  { id: 'tombak', out: 'tombak', n: 1, need: { papan: 1, pisau: 1 } },
  { id: 'molotov', out: 'molotov', n: 1, need: { botol: 1, bensin: 1, kain: 1 } },
  { id: 'gelang', out: 'gelang', n: 1, need: { kain: 1, paku: 2 } },
  { id: 'medkit', out: 'medkit', n: 1, need: { perban: 2, vitamin: 1 } },
  { id: 'mie_masak', out: 'mie_masak', n: 1, need: { mie: 1, air: 1 }, at: 'stove', leaves: { botol: 1 } },
  { id: 'sup', out: 'sup', n: 1, need: { kaleng: 1, apel: 1 }, at: 'stove' },
  { id: 'jebakan', out: 'jebakan', n: 1, need: { papan: 1, paku: 6 } },
  { id: 'petasan', out: 'petasan', n: 2, need: { kain: 1, bensin: 1 } },
  { id: 'sup_tomat', out: 'sup_tomat', n: 1, need: { tomat: 2, air: 1 }, at: 'stove', leaves: { botol: 1 } },
  { id: 'jus', out: 'jus', n: 1, need: { wortel: 2, air: 1 } },
];

// weighted loot tables: [item, weight, min, max]
export const LOOT = {
  fridge: [['roti', 4, 1, 2], ['apel', 4, 1, 3], ['susu', 4, 1, 2], ['air', 4, 1, 2], ['kue', 2, 1, 1], ['coklat', 2, 1, 1]],
  kitchen: [['mie', 5, 1, 3], ['kaleng', 4, 1, 2], ['wajan', 2, 1, 1], ['pisau', 2, 1, 1], ['korek', 2, 1, 1], ['botol', 3, 1, 2], ['air', 2, 1, 1]],
  wardrobe: [['jaket', 1, 1, 1], ['kain', 5, 1, 3], ['tas', 1, 1, 1], ['boneka', 1, 1, 1], ['perban', 2, 1, 2], ['bunga', 1, 1, 1]],
  shelfFood: [['ikan', 2, 1, 2], ['benih', 1, 1, 2], ['roti', 4, 1, 3], ['mie', 4, 1, 4], ['kaleng', 4, 1, 3], ['permen', 3, 1, 3], ['coklat', 3, 1, 2], ['air', 4, 1, 3], ['kopi', 3, 1, 2], ['susu', 3, 1, 2]],
  shelfMisc: [['petasan', 2, 1, 2], ['senter', 2, 1, 1], ['korek', 3, 1, 1], ['kain', 3, 1, 2], ['paku', 3, 3, 8], ['botol', 3, 1, 2], ['palu', 1, 1, 1], ['tas', 1, 1, 1]],
  medcab: [['perban', 5, 1, 3], ['medkit', 2, 1, 1], ['vitamin', 4, 1, 2], ['serum', 1, 1, 1], ['kain', 2, 1, 2]],
  locker: [['pistol', 2, 1, 1], ['peluru', 4, 4, 10], ['tongkat', 3, 1, 1], ['senter', 3, 1, 1], ['medkit', 2, 1, 1], ['linggis', 2, 1, 1]],
  desk: [['peluru', 1, 2, 5], ['korek', 2, 1, 1], ['permen', 3, 1, 2], ['bunga', 2, 1, 1], ['kopi', 2, 1, 1], ['vitamin', 1, 1, 1]],
  tools: [['palu', 3, 1, 1], ['paku', 5, 4, 12], ['papan', 5, 1, 3], ['linggis', 2, 1, 1], ['kapak', 2, 1, 1], ['bensin', 3, 1, 1]],
  crate: [['papan', 5, 1, 3], ['paku', 4, 3, 8], ['botol', 3, 1, 2], ['kain', 3, 1, 2], ['bensin', 1, 1, 1]],
  car: [['ikan', 2, 1, 1], ['air', 3, 1, 2], ['bensin', 3, 1, 1], ['tongkat', 2, 1, 1], ['senter', 2, 1, 1], ['papan', 2, 1, 2], ['coklat', 2, 1, 1]],
  trash: [['botol', 4, 1, 2], ['kain', 3, 1, 1], ['permen', 2, 1, 1], ['paku', 2, 1, 3]],
  books: [['buku_tarung', 2, 1, 1], ['buku_tukang', 2, 1, 1], ['buku_masak', 2, 1, 1], ['buku_bugar', 2, 1, 1], ['permen', 3, 1, 2], ['kain', 2, 1, 1]],
  hospital: [['medkit', 4, 1, 1], ['perban', 5, 2, 4], ['vitamin', 4, 1, 3], ['serum', 2, 1, 1], ['air', 2, 1, 2]],
  army: [['pistol', 3, 1, 1], ['peluru', 6, 6, 14], ['kapak', 2, 1, 1], ['jaket', 3, 1, 1], ['medkit', 2, 1, 1], ['molotov', 2, 1, 2]],
  clothes: [['kain', 6, 2, 4], ['jaket', 3, 1, 1], ['tas', 2, 1, 1], ['bunga', 2, 1, 1], ['boneka', 1, 1, 1]],
  pump: [['bensin', 6, 1, 2]],
  shed: [['benih', 7, 2, 4], ['palu', 2, 1, 1], ['papan', 3, 1, 2], ['air', 2, 1, 1], ['wortel', 2, 1, 2]],
  airdrop: [['medkit', 4, 1, 2], ['serum', 3, 1, 1], ['pistol', 2, 1, 1], ['peluru', 4, 6, 12], ['molotov', 3, 1, 2], ['kue', 3, 1, 2], ['jaket', 2, 1, 1], ['benih', 3, 2, 4], ['tas', 1, 1, 1], ['buku_tarung', 1, 1, 1], ['ikan', 3, 1, 2], ['kopi', 3, 1, 2]],
  cafe: [['kue', 5, 1, 2], ['roti', 4, 1, 2], ['kopi', 4, 1, 2], ['coklat', 3, 1, 2], ['susu', 3, 1, 2], ['permen', 2, 1, 2]],
};

export const CONTAINERS = {
  fridge: { n: 'Kulkas', loot: 'fridge', rolls: [1, 3] },
  kitchen: { n: 'Lemari Dapur', loot: 'kitchen', rolls: [1, 3] },
  wardrobe: { n: 'Lemari Baju', loot: 'wardrobe', rolls: [1, 3] },
  shelfFood: { n: 'Rak Makanan', loot: 'shelfFood', rolls: [2, 4] },
  shelfMisc: { n: 'Rak Barang', loot: 'shelfMisc', rolls: [1, 3] },
  medcab: { n: 'Lemari Obat', loot: 'medcab', rolls: [1, 3] },
  locker: { n: 'Loker Polisi', loot: 'locker', rolls: [1, 3] },
  desk: { n: 'Meja', loot: 'desk', rolls: [0, 2] },
  tools: { n: 'Kotak Perkakas', loot: 'tools', rolls: [1, 3] },
  crate: { n: 'Peti Kayu', loot: 'crate', rolls: [1, 3] },
  car: { n: 'Bagasi Mobil', loot: 'car', rolls: [0, 2] },
  trash: { n: 'Tong Sampah', loot: 'trash', rolls: [0, 2] },
  cafe: { n: 'Etalase Kue', loot: 'cafe', rolls: [2, 4] },
  pile: { n: 'Barang di Tanah', loot: null, rolls: [0, 0] },
  books: { n: 'Rak Buku', loot: 'books', rolls: [1, 2] },
  hospital: { n: 'Lemari Rumah Sakit', loot: 'hospital', rolls: [1, 3] },
  army: { n: 'Peti Tentara', loot: 'army', rolls: [1, 3] },
  clothes: { n: 'Gantungan Baju', loot: 'clothes', rolls: [1, 3] },
  pump: { n: 'Pompa Bensin', loot: 'pump', rolls: [1, 1] },
  shed: { n: 'Lemari Kebun', loot: 'shed', rolls: [1, 3] },
  airdrop: { n: 'Kiriman Udara', loot: 'airdrop', rolls: [4, 6] },
};

// misi harian: [kunci, teks, target min, target max]
export const MISSIONS = [
  ['kill', 'Kalahkan {n} zombie', 5, 12],
  ['loot', 'Geledah {n} wadah', 5, 10],
  ['craft', 'Racik atau masak {n} kali', 2, 4],
  ['barricade', 'Pasang {n} papan barikade', 2, 4],
  ['hug', 'Peluk pasangan {n} kali', 2, 3],
  ['plant', 'Tanam {n} benih', 2, 4],
  ['harvest', 'Panen {n} kali', 1, 3],
  ['gift', 'Beri hadiah/makanan ke pasangan {n} kali', 1, 2],
  ['visit:rumah_sakit', 'Jelajahi Rumah Sakit', 1, 1],
  ['visit:sekolah', 'Jelajahi Sekolah', 1, 1],
  ['visit:gudang', 'Jelajahi Gudang', 1, 1],
  ['visit:pos_tentara', 'Jelajahi Pos Tentara', 1, 1],
  ['visit:spbu', 'Mampir ke SPBU', 1, 1],
  ['trap', 'Jebak {n} zombie dengan jebakan paku', 2, 4],
  ['pet', 'Elus Mochi si kucing {n} kali', 1, 3],
  ['read', 'Baca {n} buku', 1, 1],
];
export const MISSION_REWARDS = ['medkit', 'kue', 'molotov', 'benih', 'jaket', 'peluru', 'ikan', 'coklat', 'perban', 'petasan', 'jebakan', 'kopi'];

export const ZTYPES = {
  walker:   { n: 'Si Lunglai', hp: 60, walk: .8, run: 1.7, dmg: 10, bite: .10, sight: 11, w: 10 },
  runner:   { n: 'Si Gesit', hp: 40, walk: 1.1, run: 4.1, dmg: 8, bite: .08, sight: 13, w: 3 },
  fatty:    { n: 'Si Gembul', hp: 170, walk: .6, run: 1.3, dmg: 17, bite: .12, sight: 9, w: 2 },
  screamer: { n: 'Si Penjerit', hp: 45, walk: .9, run: 2.3, dmg: 6, bite: .05, sight: 15, w: 1.2 },
  crawler:  { n: 'Si Merayap', hp: 30, walk: .45, run: .9, dmg: 7, bite: .12, sight: 7, w: 1.5 },
};

export const BOND_TIERS = [
  { at: 0, n: 'Baru Kenal' }, { at: 20, n: 'Gebetan' }, { at: 45, n: 'Pacaran' },
  { at: 70, n: 'Bucin Akut' }, { at: 92, n: 'Soulmate' },
];
export const SKILLS = { tarung: 'Bertarung', tukang: 'Pertukangan', masak: 'Memasak', bugar: 'Kebugaran' };

export const GAME = {
  minutesPerSec: 1.5,     // 1 detik nyata = 1.5 menit game → 1 hari = 16 menit
  dayStart: 6 * 60, nightStart: 20 * 60,
  baseCarry: 14,
  saveEvery: 40,
};
