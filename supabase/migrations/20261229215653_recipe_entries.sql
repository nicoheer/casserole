-- Eigene Fotos und Bemerkungen zu einem Rezept, wie ein gemeinsames Kochtagebuch.
-- Alle mit Zugriff auf das Rezept sehen die Einträge. Ändern und löschen darf nur, wer sie geschrieben hat.

create table public.recipe_entries (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text check (char_length(body) between 1 and 4000),
  photos text[] not null default '{}' check (cardinality(photos) <= 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (body is not null or cardinality(photos) > 0)
);
create index recipe_entries_recipe_idx on public.recipe_entries (recipe_id);
create index recipe_entries_user_idx on public.recipe_entries (user_id);

alter table public.recipe_entries enable row level security;
revoke all on public.recipe_entries from anon, authenticated;
grant select, delete on public.recipe_entries to authenticated;
grant insert (id, recipe_id, body, photos), update (body, photos, updated_at) on public.recipe_entries to authenticated;

create policy "Einträge sichtbarer Rezepte sehen" on public.recipe_entries for select to authenticated
  using (recipe_id in (select private.my_recipe_ids()));
create policy "Eigenen Eintrag schreiben" on public.recipe_entries for insert to authenticated
  with check (user_id = (select auth.uid()) and recipe_id in (select private.my_recipe_ids()));
create policy "Eigenen Eintrag ändern" on public.recipe_entries for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and recipe_id in (select private.my_recipe_ids()));
create policy "Eigenen Eintrag löschen" on public.recipe_entries for delete to authenticated
  using (user_id = (select auth.uid()));

-- Namen auch von Personen zeigen, die einen Eintrag geschrieben haben
create or replace function private.my_people_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select (select auth.uid())
  union
  select user_id from public.cookbook_members
  where cookbook_id in (select private.my_cookbook_ids())
  union
  select member_id from public.collection_shares
  where owner_id = (select auth.uid()) or owner_id in (select private.my_collection_owner_ids())
  union
  select owner_id from public.recipes where id in (select private.my_recipe_ids())
  union
  select owner_id from public.collection_shares where member_id = (select auth.uid())
  union
  select user_id from public.recipe_shares where recipe_id in (select private.my_recipe_ids())
  union
  select user_id from public.ratings where recipe_id in (select private.my_recipe_ids())
  union
  select user_id from public.recipe_entries where recipe_id in (select private.my_recipe_ids())
$$;

alter publication supabase_realtime add table public.recipe_entries;
