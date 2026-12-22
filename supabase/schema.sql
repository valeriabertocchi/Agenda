-- Agenda — spazio dati su Supabase
-- Si può eseguire anche più volte: non cancella niente.

-- Una riga per ogni voce (appuntamento o cosa da fare)
create table if not exists public.voci (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  dati       jsonb       not null default '{}'::jsonb,
  eliminata  boolean     not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists voci_user_updated on public.voci (user_id, updated_at);

-- l'ora dell'ultima modifica la mette sempre il database: stesso orologio per iPad e iPhone
create or replace function public.voci_ora() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end $$;
drop trigger if exists voci_ora on public.voci;
create trigger voci_ora before insert or update on public.voci
  for each row execute function public.voci_ora();

-- Ognuno vede e modifica solo le proprie voci
revoke all on public.voci from anon;
grant select, insert, update, delete on public.voci to authenticated;
alter table public.voci enable row level security;
drop policy if exists "voci_solo_mie" on public.voci;
create policy "voci_solo_mie" on public.voci for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Aggiornamenti in tempo reale tra iPad e iPhone
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'voci'
  ) then
    alter publication supabase_realtime add table public.voci;
  end if;
end $$;
