-- ===== Till Undeath: skema Supabase =====
-- Jalankan sekali di Supabase → SQL Editor. Aman dijalankan ulang.
-- Model keamanan: tabel tertutup total (RLS tanpa policy). Semua akses lewat fungsi
-- SECURITY DEFINER yang memverifikasi kode ruangan + kata sandi (bcrypt).

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.tu_rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (char_length(code) between 4 and 24),
  pass_hash text not null,
  world jsonb not null default '{}'::jsonb,
  day int generated always as (coalesce((world->>'day')::int, 1)) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tu_members (
  room_id uuid not null references public.tu_rooms(id) on delete cascade,
  slot text not null check (slot in ('p1','p2')),
  nickname text not null default '',
  player jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (room_id, slot)
);

-- cadangan otomatis: satu snapshot per hari game, disimpan 10 terakhir
create table if not exists public.tu_backups (
  id bigserial primary key,
  room_id uuid not null references public.tu_rooms(id) on delete cascade,
  day int not null,
  world jsonb not null,
  players jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists tu_backups_room_idx on public.tu_backups(room_id, created_at desc);

alter table public.tu_rooms enable row level security;
alter table public.tu_members enable row level security;
alter table public.tu_backups enable row level security;
revoke all on public.tu_rooms, public.tu_members, public.tu_backups from anon, authenticated;

create or replace function public.tu_check(p_code text, p_pass text)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare r public.tu_rooms;
begin
  select * into r from public.tu_rooms where code = upper(p_code);
  if r.id is null or r.pass_hash <> crypt(p_pass, r.pass_hash) then
    raise exception 'wrong_pass';
  end if;
  return r.id;
end $$;

create or replace function public.tu_create_room(p_code text, p_pass text, p_nickname text, p_player jsonb, p_world jsonb)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare rid uuid;
begin
  if char_length(p_pass) < 4 then raise exception 'Kata sandi minimal 4 karakter'; end if;
  if exists (select 1 from public.tu_rooms where code = upper(p_code)) then raise exception 'code_taken'; end if;
  insert into public.tu_rooms(code, pass_hash, world)
    values (upper(p_code), crypt(p_pass, gen_salt('bf', 8)), coalesce(p_world, '{}'::jsonb))
    returning id into rid;
  insert into public.tu_members(room_id, slot, nickname, player) values (rid, 'p1', left(p_nickname, 24), coalesce(p_player, '{}'::jsonb));
  return rid;
end $$;

create or replace function public.tu_join_room(p_code text, p_pass text, p_slot text, p_nickname text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare rid uuid; w jsonb; m jsonb;
begin
  rid := public.tu_check(p_code, p_pass);
  insert into public.tu_members(room_id, slot, nickname) values (rid, p_slot, left(p_nickname, 24))
    on conflict (room_id, slot) do update set nickname = case when excluded.nickname <> '' then excluded.nickname else tu_members.nickname end;
  select world into w from public.tu_rooms where id = rid;
  select coalesce(jsonb_agg(jsonb_build_object('slot', slot, 'nickname', nickname, 'player', player)), '[]'::jsonb)
    into m from public.tu_members where room_id = rid;
  return jsonb_build_object('room_id', rid, 'world', w, 'members', m);
end $$;

create or replace function public.tu_save_world(p_code text, p_pass text, p_world jsonb)
returns timestamptz language plpgsql security definer set search_path = public, extensions as $$
declare rid uuid; old_day int; new_day int;
begin
  rid := public.tu_check(p_code, p_pass);
  if octet_length(p_world::text) > 900000 then raise exception 'Data dunia terlalu besar'; end if;
  select day into old_day from public.tu_rooms where id = rid;
  update public.tu_rooms set world = p_world, updated_at = now() where id = rid;
  new_day := coalesce((p_world->>'day')::int, 1);
  if new_day is distinct from old_day then
    insert into public.tu_backups(room_id, day, world, players)
      select rid, new_day, p_world, coalesce(jsonb_agg(jsonb_build_object('slot', slot, 'player', player)), '[]'::jsonb)
      from public.tu_members where room_id = rid;
    delete from public.tu_backups where room_id = rid and id not in
      (select id from public.tu_backups where room_id = rid order by created_at desc limit 10);
  end if;
  return now();
end $$;

create or replace function public.tu_save_player(p_code text, p_pass text, p_slot text, p_player jsonb)
returns timestamptz language plpgsql security definer set search_path = public, extensions as $$
declare rid uuid;
begin
  rid := public.tu_check(p_code, p_pass);
  if octet_length(p_player::text) > 200000 then raise exception 'Data pemain terlalu besar'; end if;
  update public.tu_members set player = p_player, updated_at = now() where room_id = rid and slot = p_slot;
  return now();
end $$;

-- pulihkan dari cadangan (mis. kalau ada yang salah): select tu_restore('KODE','sandi', <id backup>);
create or replace function public.tu_restore(p_code text, p_pass text, p_backup bigint)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare rid uuid; b public.tu_backups;
begin
  rid := public.tu_check(p_code, p_pass);
  select * into b from public.tu_backups where id = p_backup and room_id = rid;
  if b.id is null then return false; end if;
  update public.tu_rooms set world = b.world, updated_at = now() where id = rid;
  update public.tu_members m set player = x.player from jsonb_to_recordset(b.players) as x(slot text, player jsonb)
    where m.room_id = rid and m.slot = x.slot;
  return true;
end $$;

create or replace function public.tu_list_backups(p_code text, p_pass text)
returns table(id bigint, day int, created_at timestamptz) language plpgsql security definer set search_path = public, extensions as $$
declare rid uuid;
begin
  rid := public.tu_check(p_code, p_pass);
  return query select b.id, b.day, b.created_at from public.tu_backups b where b.room_id = rid order by b.created_at desc;
end $$;

revoke all on function public.tu_check(text, text) from public, anon, authenticated;
revoke all on function public.tu_create_room(text, text, text, jsonb, jsonb) from public;
revoke all on function public.tu_join_room(text, text, text, text) from public;
revoke all on function public.tu_save_world(text, text, jsonb) from public;
revoke all on function public.tu_save_player(text, text, text, jsonb) from public;
revoke all on function public.tu_restore(text, text, bigint) from public;
revoke all on function public.tu_list_backups(text, text) from public;
grant execute on function public.tu_create_room(text, text, text, jsonb, jsonb) to anon, authenticated;
grant execute on function public.tu_join_room(text, text, text, text) to anon, authenticated;
grant execute on function public.tu_save_world(text, text, jsonb) to anon, authenticated;
grant execute on function public.tu_save_player(text, text, text, jsonb) to anon, authenticated;
grant execute on function public.tu_restore(text, text, bigint) to anon, authenticated;
grant execute on function public.tu_list_backups(text, text) to anon, authenticated;
