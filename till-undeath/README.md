# Till Undeath — bertahan hidup berdua di Kota Lembayung

Game survival zombie 3D kartun (pastel tapi creepy) untuk dimainkan berdua. Terinspirasi gaya
survival sandbox: geledah rumah, barikade jendela, kelola lapar/haus/energi/mood, dan zombie yang
tertarik oleh suara. Ditambah fitur pasangan: peluk, hadiah, tidur bareng, menolong saat pingsan,
level Ikatan sampai "Jurus Cinta".

Teknologi: HTML + JavaScript (ES modules) + Three.js (sudah disertakan di `js/lib`), audio
sintetis WebAudio, Supabase untuk simpanan & realtime co-op. Tidak perlu build.

## Struktur
```
index.html, style.css      UI & HUD (responsif HP portrait/landscape + desktop)
js/main.js                 alur menu (solo / ruangan online)
js/game.js                 inti game: pemain, AI zombie, combat, kebutuhan, fitur couple, sinkronisasi
js/world.js                generator kota, collision grid, pathfinding (flow field), barikade, loot
js/models.js               semua model 3D kartun prosedural (karakter, zombie, furnitur, item)
js/audio.js                musik kotak-musik + SFX prosedural
js/ui.js                   HUD, joystick, tas, racik, emote, ikon item 3D
js/net.js                  Supabase (RPC + Realtime broadcast/presence)
js/supabase-config.js      isi URL & publishable key di sini (atau lewat menu Pengaturan)
supabase/schema.sql        tabel + fungsi aman berpassword + cadangan otomatis
```

## Supabase
Sudah terhubung ke project `till-undeath` (Singapura) — `js/supabase-config.js` sudah terisi, skema sudah terpasang.
Langkah di bawah hanya kalau ingin memindahkan ke project lain.

## Setup Supabase (sekali saja)
1. Buat project di supabase.com (gratis cukup).
2. Buka **SQL Editor** → tempel isi `supabase/schema.sql` → Run.
3. Buka **Project Settings → API**, salin *Project URL* dan *publishable key* (atau *anon key*).
4. Tempel ke `js/supabase-config.js`, atau isi lewat **Pengaturan** di layar judul game.

Keamanan: tabel tertutup total (RLS tanpa policy). Semua baca/tulis lewat fungsi yang mengecek
kode ruangan + kata sandi (bcrypt). Setiap pergantian hari game, dunia & kedua pemain dicadangkan
(10 terakhir disimpan). Pulihkan dengan `select * from tu_list_backups('KODE','sandi');` lalu
`select tu_restore('KODE','sandi', <id>);`.

## Menjalankan
Harus lewat server (bukan buka file langsung) karena memakai ES modules:
```
cd till-undeath && python3 -m http.server 8080   # lalu buka http://localhost:8080
```
Untuk dimainkan berdua dari HP masing-masing, upload folder ini ke hosting statis gratis
(Netlify drop, Vercel, Cloudflare Pages, atau GitHub Pages). Tidak ada langkah build.

## Cara main berdua
1. Kamu: **Main Berdua → Buat baru** (Pemain 1). Catat kode & sandi.
2. Pasangan: **Main Berdua → Gabung / Lanjut**, pilih **Pemain 2**, masukkan kode & sandi.
3. Lain kali, keduanya cukup **Gabung / Lanjut** dengan kode yang sama; progres lanjut dari HP mana pun.
Siapa yang masuk duluan menjadi host simulasi zombie; kalau dia keluar, yang lain otomatis mengambil alih.

## Kuota Realtime
Saat berdua online, game mengirim ~17 pesan/detik (posisi pemain 6/dtk, zombie 5/dtk).
Kuota gratis Supabase (2 juta pesan/bulan) cukup untuk sekitar 30 jam main berdua per bulan.

## Ide pengembangan berikutnya
Kendaraan yang bisa dikendarai, generator listrik, berkebun, cuaca hujan, peta lebih luas
(rumah sakit, sekolah), musik latar per area, dan karakter yang bisa ganti baju dari loot.
