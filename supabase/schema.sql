-- LordDasCartas — schema Supabase
-- Lobby fica no Postgres (fonte de verdade pra criar/entrar em sala).
-- O motor da partida (draft/combate/timers) roda no navegador do host e
-- transmite eventos via Realtime Broadcast no canal `room:<code>`.

create extension if not exists pgcrypto;

create table if not exists rooms (
  code text primary key,
  host_id uuid not null,
  phase text not null default 'lobby',
  round int not null default 0,
  started boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists players (
  id uuid primary key default gen_random_uuid(),
  room_code text not null references rooms(code) on delete cascade,
  name text not null,
  client_id text,
  created_at timestamptz not null default now()
);

alter table players add column if not exists client_id text;

-- Um mesmo navegador (client_id) só pode ocupar uma vaga por sala — impede
-- duplo-clique ou refresh de criar um segundo jogador fantasma.
create unique index if not exists players_room_client_unique
  on players(room_code, client_id) where client_id is not null;

alter table rooms enable row level security;
alter table players enable row level security;

drop policy if exists "rooms select" on rooms;
create policy "rooms select" on rooms for select using (true);

drop policy if exists "players select" on players;
create policy "players select" on players for select using (true);

-- Sem policy de insert/update/delete pro anon: toda escrita passa pelas
-- funções abaixo (security definer), que aplicam as regras (MAX_PLAYERS,
-- started, dedupe por client_id, etc.) atomicamente.

drop function if exists create_room(text);
drop function if exists join_room(text, text);

create or replace function create_room(p_name text, p_client_id text)
returns table(code text, player_id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
  v_chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_player_id uuid;
  v_exists boolean;
  i int;
begin
  loop
    v_code := '';
    for i in 1..6 loop
      v_code := v_code || substr(v_chars, floor(random() * length(v_chars) + 1)::int, 1);
    end loop;
    select exists(select 1 from rooms r where r.code = v_code) into v_exists;
    exit when not v_exists;
  end loop;

  v_player_id := gen_random_uuid();
  insert into rooms (code, host_id) values (v_code, v_player_id);
  insert into players (id, room_code, name, client_id) values (v_player_id, v_code, p_name, p_client_id);

  return query select v_code, v_player_id;
end;
$$;

create or replace function join_room(p_code text, p_name text, p_client_id text)
returns table(player_id uuid, host_id uuid)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room rooms%rowtype;
  v_count int;
  v_player_id uuid;
  v_existing uuid;
begin
  select * into v_room from rooms where code = p_code for update;
  if not found then
    raise exception 'Código não encontrado.';
  end if;

  -- rejoin: mesmo client_id já tem vaga nessa sala, devolve o mesmo player_id
  -- em vez de criar um jogador duplicado (double-click, refresh, reconexão).
  select id into v_existing from players where room_code = p_code and client_id = p_client_id;
  if v_existing is not null then
    return query select v_existing, v_room.host_id;
    return;
  end if;

  if v_room.started then
    raise exception 'Partida já começou.';
  end if;

  select count(*) into v_count from players where room_code = p_code;
  if v_count >= 8 then
    raise exception 'Sala cheia.';
  end if;

  v_player_id := gen_random_uuid();
  insert into players (id, room_code, name, client_id) values (v_player_id, p_code, p_name, p_client_id);

  return query select v_player_id, v_room.host_id;
end;
$$;

create or replace function mark_room_started(p_code text)
returns void
language sql
security definer
set search_path = public
as $$
  update rooms set started = true where code = p_code;
$$;

grant execute on function create_room(text, text) to anon, authenticated;
grant execute on function join_room(text, text, text) to anon, authenticated;
grant execute on function mark_room_started(text) to anon, authenticated;

-- Realtime: no dashboard, habilitar Broadcast (Settings > Realtime) e
-- adicionar a tabela `players` à publication supabase_realtime (Database >
-- Replication) pra habilitar postgres_changes usado na detecção de novos
-- jogadores.
alter publication supabase_realtime add table players;
