-- Casserole: Schema, Zugriffsregeln und Teilen
--
-- Grundidee: Ein Rezept gehört genau einer Person (owner_id). Andere sehen es über
--   1. ein gemeinsames Kochbuch, 2. eine geteilte Sammlung oder 3. eine Einzelfreigabe.
-- Es gibt keine Kopien. Alle arbeiten auf derselben Zeile und sind dadurch immer aktuell.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------- Tabellen

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 60),
  created_at timestamptz not null default now()
);

create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  description text check (char_length(description) <= 4000),
  categories text[] not null default '{}' check (
    categories <@ array['apero','vorspeise','suppe','salat','hauptgang','beilage','dessert',
                        'gebaeck','fruehstueck','sauce','getraenk','vorrat']::text[]
  ),
  servings numeric(7, 2) check (servings > 0),
  servings_unit text check (char_length(servings_unit) <= 40),
  prep_minutes integer check (prep_minutes between 0 and 100000),
  total_minutes integer check (total_minutes between 0 and 100000),
  ingredients jsonb not null default '[]' check (jsonb_typeof(ingredients) = 'array'),
  steps jsonb not null default '[]' check (jsonb_typeof(steps) = 'array'),
  notes text check (char_length(notes) <= 8000),
  source_type text not null default 'manual' check (source_type in ('photo', 'link', 'manual')),
  source_url text check (source_url ~* '^https?://' and char_length(source_url) <= 2000),
  source_name text check (char_length(source_name) <= 200),
  image_path text check (image_path like id::text || '/%'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);
create index recipes_owner_idx on public.recipes (owner_id);
create index recipes_updated_by_idx on public.recipes (updated_by);

create table public.cookbooks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  created_at timestamptz not null default now()
);
create index cookbooks_owner_idx on public.cookbooks (owner_id);

create table public.cookbook_members (
  cookbook_id uuid not null references public.cookbooks (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'editor' check (role in ('owner', 'editor')),
  joined_at timestamptz not null default now(),
  primary key (cookbook_id, user_id)
);
create index cookbook_members_user_idx on public.cookbook_members (user_id);

create table public.cookbook_recipes (
  cookbook_id uuid not null references public.cookbooks (id) on delete cascade,
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (cookbook_id, recipe_id)
);
create index cookbook_recipes_recipe_idx on public.cookbook_recipes (recipe_id);

-- Ganze Sammlung: member_id sieht alle Rezepte von owner_id, auch künftige.
create table public.collection_shares (
  owner_id uuid not null references public.profiles (id) on delete cascade,
  member_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner_id, member_id),
  check (owner_id <> member_id)
);
create index collection_shares_member_idx on public.collection_shares (member_id);

-- Einzelnes Rezept
create table public.recipe_shares (
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (recipe_id, user_id)
);
create index recipe_shares_user_idx on public.recipe_shares (user_id);

-- Einladungslinks. Wer den Link hat, kann beitreten, bis er abläuft oder gelöscht wird.
create table public.share_links (
  token text primary key default encode(extensions.gen_random_bytes(18), 'hex'),
  kind text not null check (kind in ('cookbook', 'collection', 'recipe')),
  cookbook_id uuid references public.cookbooks (id) on delete cascade,
  recipe_id uuid references public.recipes (id) on delete cascade,
  created_by uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  check ((kind = 'cookbook') = (cookbook_id is not null)),
  check ((kind = 'recipe') = (recipe_id is not null))
);
create index share_links_created_by_idx on public.share_links (created_by);
create index share_links_cookbook_idx on public.share_links (cookbook_id);
create index share_links_recipe_idx on public.share_links (recipe_id);

-- 1 bis 10, angezeigt als halbe Sterne. Eine Bewertung pro Person und Rezept.
create table public.ratings (
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  value smallint not null check (value between 1 and 10),
  updated_at timestamptz not null default now(),
  primary key (recipe_id, user_id)
);
create index ratings_user_idx on public.ratings (user_id);

-- Wann habe ich dieses Rezept zuletzt geöffnet? Privat pro Person.
create table public.recipe_opens (
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  last_opened_at timestamptz not null default now(),
  primary key (recipe_id, user_id)
);
create index recipe_opens_user_idx on public.recipe_opens (user_id);

-- Zähler für den Import, damit niemand das Gemini-Kontingent leert.
create table private.import_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  created_at timestamptz not null default now()
);
create index import_events_user_idx on private.import_events (user_id, kind, created_at);

-- ---------------------------------------------------------------- Hilfsfunktionen
-- security definer, damit die Regeln der Tabellen sich nicht gegenseitig aufrufen.
-- Sie liegen in "private" und sind über die API nicht erreichbar.

create function private.my_cookbook_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select cookbook_id from public.cookbook_members where user_id = (select auth.uid())
$$;

create function private.my_collection_owner_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select owner_id from public.collection_shares where member_id = (select auth.uid())
$$;

create function private.my_directly_shared_recipe_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select recipe_id from public.recipe_shares where user_id = (select auth.uid())
  union
  select cr.recipe_id
  from public.cookbook_recipes cr
  join public.cookbook_members cm on cm.cookbook_id = cr.cookbook_id
  where cm.user_id = (select auth.uid())
$$;

-- Alle Rezepte, die ich sehen darf
create function private.my_recipe_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select id from public.recipes where owner_id = (select auth.uid())
  union
  select r.id from public.recipes r
  where r.owner_id in (select private.my_collection_owner_ids())
  union
  select private.my_directly_shared_recipe_ids()
$$;

create function private.i_own_recipe(rid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.recipes where id = rid and owner_id = (select auth.uid()))
$$;

create function private.i_own_cookbook(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cookbooks where id = cid and owner_id = (select auth.uid()))
$$;

-- Personen, deren Namen ich sehen darf: alle, mit denen ich etwas teile
create function private.my_people_ids() returns setof uuid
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
$$;

-- Bildpfad "<recipe_id>/<datei>.jpg" -> recipe_id, sonst null
create function private.recipe_id_from_path(path text) returns uuid
language sql immutable set search_path = '' as $$
  select case
    when path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[^/]+$'
    then split_part(path, '/', 1)::uuid
  end
$$;

-- ---------------------------------------------------------------- Trigger

create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Ohne Namen'
    ), 60)
  );
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

create function private.touch_recipe() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  new.updated_by := auth.uid();
  return new;
end $$;
create trigger recipes_touch before insert or update on public.recipes
  for each row execute function private.touch_recipe();

create function private.add_cookbook_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.cookbook_members (cookbook_id, user_id, role)
  values (new.id, new.owner_id, 'owner');
  return new;
end $$;
create trigger cookbooks_add_owner after insert on public.cookbooks
  for each row execute function private.add_cookbook_owner();

-- ---------------------------------------------------------------- Rechte und Regeln

alter table public.profiles enable row level security;
alter table public.recipes enable row level security;
alter table public.cookbooks enable row level security;
alter table public.cookbook_members enable row level security;
alter table public.cookbook_recipes enable row level security;
alter table public.collection_shares enable row level security;
alter table public.recipe_shares enable row level security;
alter table public.share_links enable row level security;
alter table public.ratings enable row level security;
alter table public.recipe_opens enable row level security;
alter table private.import_events enable row level security;

-- Ohne Login geht gar nichts. Mit Login nur das, was die App braucht.
revoke all on all tables in schema public from anon, authenticated;

grant select on public.profiles, public.recipes, public.cookbooks, public.cookbook_members,
  public.cookbook_recipes, public.collection_shares, public.recipe_shares, public.share_links,
  public.ratings, public.recipe_opens to authenticated;

grant update (display_name) on public.profiles to authenticated;
grant insert (id, title, description, categories, servings, servings_unit, prep_minutes, total_minutes,
  ingredients, steps, notes, source_type, source_url, source_name, image_path) on public.recipes to authenticated;
grant update (title, description, categories, servings, servings_unit, prep_minutes, total_minutes,
  ingredients, steps, notes, source_url, source_name, image_path) on public.recipes to authenticated;
grant delete on public.recipes to authenticated;
grant insert (id, name), update (name), delete on public.cookbooks to authenticated;
grant delete on public.cookbook_members to authenticated;
grant insert (cookbook_id, recipe_id), delete on public.cookbook_recipes to authenticated;
grant delete on public.collection_shares, public.recipe_shares to authenticated;
grant insert (kind, cookbook_id, recipe_id), delete on public.share_links to authenticated;
grant insert (recipe_id, user_id, value, updated_at), update (recipe_id, user_id, value, updated_at), delete
  on public.ratings to authenticated;
grant insert (recipe_id, user_id, last_opened_at), update (recipe_id, user_id, last_opened_at)
  on public.recipe_opens to authenticated;

-- Profile
create policy "Eigene Kontakte sehen" on public.profiles for select to authenticated
  using (id in (select private.my_people_ids()));
create policy "Eigenen Namen ändern" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Rezepte: wer es sieht, darf es bearbeiten. Löschen darf nur, wem es gehört.
create policy "Eigene und geteilte Rezepte sehen" on public.recipes for select to authenticated
  using (
    owner_id = (select auth.uid())
    or owner_id in (select private.my_collection_owner_ids())
    or id in (select private.my_directly_shared_recipe_ids())
  );
create policy "Eigene Rezepte erfassen" on public.recipes for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "Eigene und geteilte Rezepte bearbeiten" on public.recipes for update to authenticated
  using (
    owner_id = (select auth.uid())
    or owner_id in (select private.my_collection_owner_ids())
    or id in (select private.my_directly_shared_recipe_ids())
  );
create policy "Eigene Rezepte löschen" on public.recipes for delete to authenticated
  using (owner_id = (select auth.uid()));

-- Kochbücher
create policy "Eigene und geteilte Kochbücher sehen" on public.cookbooks for select to authenticated
  using (owner_id = (select auth.uid()) or id in (select private.my_cookbook_ids()));
create policy "Kochbuch anlegen" on public.cookbooks for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy "Eigenes Kochbuch umbenennen" on public.cookbooks for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "Eigenes Kochbuch löschen" on public.cookbooks for delete to authenticated
  using (owner_id = (select auth.uid()));

create policy "Mitglieder sehen" on public.cookbook_members for select to authenticated
  using (cookbook_id in (select private.my_cookbook_ids()));
create policy "Austreten oder Mitglied entfernen" on public.cookbook_members for delete to authenticated
  using (role <> 'owner' and (user_id = (select auth.uid()) or private.i_own_cookbook(cookbook_id)));

-- In ein Kochbuch legen darf man nur eigene Rezepte, damit niemand fremde weiterverteilt.
create policy "Kochbuchinhalt sehen" on public.cookbook_recipes for select to authenticated
  using (cookbook_id in (select private.my_cookbook_ids()));
create policy "Eigenes Rezept ins Kochbuch legen" on public.cookbook_recipes for insert to authenticated
  with check (cookbook_id in (select private.my_cookbook_ids()) and private.i_own_recipe(recipe_id));
create policy "Rezept aus Kochbuch nehmen" on public.cookbook_recipes for delete to authenticated
  using (cookbook_id in (select private.my_cookbook_ids()));

-- Freigaben entstehen nur über Einladungslinks. Beide Seiten können sie beenden.
create policy "Eigene Sammlungsfreigaben sehen" on public.collection_shares for select to authenticated
  using (owner_id = (select auth.uid()) or member_id = (select auth.uid()));
create policy "Sammlungsfreigabe beenden" on public.collection_shares for delete to authenticated
  using (owner_id = (select auth.uid()) or member_id = (select auth.uid()));

create policy "Einzelfreigaben sehen" on public.recipe_shares for select to authenticated
  using (user_id = (select auth.uid()) or private.i_own_recipe(recipe_id));
create policy "Einzelfreigabe beenden" on public.recipe_shares for delete to authenticated
  using (user_id = (select auth.uid()) or private.i_own_recipe(recipe_id));

create policy "Eigene Einladungslinks sehen" on public.share_links for select to authenticated
  using (created_by = (select auth.uid()));
create policy "Einladungslink für Eigenes erstellen" on public.share_links for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and case kind
      when 'cookbook' then private.i_own_cookbook(cookbook_id)
      when 'recipe' then private.i_own_recipe(recipe_id)
      else true
    end
  );
create policy "Eigenen Einladungslink löschen" on public.share_links for delete to authenticated
  using (created_by = (select auth.uid()));

-- Bewertungen: alle sehen alle Bewertungen, jede Person ändert nur die eigene.
create policy "Bewertungen sichtbarer Rezepte sehen" on public.ratings for select to authenticated
  using (recipe_id in (select private.my_recipe_ids()));
create policy "Selbst bewerten" on public.ratings for insert to authenticated
  with check (user_id = (select auth.uid()) and recipe_id in (select private.my_recipe_ids()));
create policy "Eigene Bewertung ändern" on public.ratings for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and recipe_id in (select private.my_recipe_ids()));
create policy "Eigene Bewertung löschen" on public.ratings for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "Eigenen Verlauf sehen" on public.recipe_opens for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Eigenen Verlauf schreiben" on public.recipe_opens for insert to authenticated
  with check (user_id = (select auth.uid()) and recipe_id in (select private.my_recipe_ids()));
create policy "Eigenen Verlauf aktualisieren" on public.recipe_opens for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and recipe_id in (select private.my_recipe_ids()));

-- ---------------------------------------------------------------- Einladungen einlösen

create function private.peek_share_link(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'kind', l.kind,
    'inviter', p.display_name,
    'name', coalesce(c.name, r.title),
    'own', l.created_by = (select auth.uid())
  )
  from public.share_links l
  join public.profiles p on p.id = l.created_by
  left join public.cookbooks c on c.id = l.cookbook_id
  left join public.recipes r on r.id = l.recipe_id
  where l.token = p_token and l.expires_at > now() and (select auth.uid()) is not null
$$;

-- p_share_back: bei einer geteilten Sammlung im Gegenzug auch die eigene teilen
create function private.accept_share_link(p_token text, p_share_back boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  l public.share_links;
begin
  if me is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select * into l from public.share_links where token = p_token and expires_at > now();
  if not found then
    raise exception 'invite_invalid' using errcode = 'P0002';
  end if;
  if l.created_by <> me then
    if l.kind = 'cookbook' then
      insert into public.cookbook_members (cookbook_id, user_id) values (l.cookbook_id, me)
      on conflict do nothing;
    elsif l.kind = 'recipe' then
      insert into public.recipe_shares (recipe_id, user_id) values (l.recipe_id, me)
      on conflict do nothing;
    else
      insert into public.collection_shares (owner_id, member_id) values (l.created_by, me)
      on conflict do nothing;
      if p_share_back then
        insert into public.collection_shares (owner_id, member_id) values (me, l.created_by)
        on conflict do nothing;
      end if;
    end if;
  end if;
  return jsonb_build_object('kind', l.kind, 'cookbook_id', l.cookbook_id, 'recipe_id', l.recipe_id);
end $$;

-- Tageslimit pro Person und Importart. true = erlaubt und gezählt.
create function private.use_import_quota(p_kind text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  max_per_day int := case p_kind when 'photo' then 40 when 'link' then 150 when 'image' then 300 end;
begin
  if me is null or max_per_day is null then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 0));
  if (select count(*) from private.import_events
      where user_id = me and kind = p_kind and created_at > now() - interval '24 hours') >= max_per_day then
    return false;
  end if;
  delete from private.import_events where user_id = me and created_at < now() - interval '2 days';
  insert into private.import_events (user_id, kind) values (me, p_kind);
  return true;
end $$;

-- Dünne öffentliche Hüllen, ohne eigene Sonderrechte
create function public.peek_share_link(p_token text) returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.peek_share_link(p_token) $$;
create function public.accept_share_link(p_token text, p_share_back boolean default false) returns jsonb
language sql volatile security invoker set search_path = '' as $$ select private.accept_share_link(p_token, p_share_back) $$;
create function public.use_import_quota(p_kind text) returns boolean
language sql volatile security invoker set search_path = '' as $$ select private.use_import_quota(p_kind) $$;

revoke execute on all functions in schema public from public, anon;
revoke execute on all functions in schema private from public, anon;
grant execute on function public.peek_share_link(text), public.accept_share_link(text, boolean),
  public.use_import_quota(text) to authenticated;
grant execute on function private.my_cookbook_ids(), private.my_collection_owner_ids(),
  private.my_directly_shared_recipe_ids(), private.my_recipe_ids(), private.i_own_recipe(uuid),
  private.i_own_cookbook(uuid), private.my_people_ids(), private.recipe_id_from_path(text),
  private.peek_share_link(text), private.accept_share_link(text, boolean), private.use_import_quota(text)
  to authenticated;

-- ---------------------------------------------------------------- Bilder

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recipe-images', 'recipe-images', false, 5242880, array['image/jpeg', 'image/webp', 'image/png']);

create policy "Bilder sichtbarer Rezepte sehen" on storage.objects for select to authenticated
  using (bucket_id = 'recipe-images' and private.recipe_id_from_path(name) in (select private.my_recipe_ids()));
create policy "Bilder zu sichtbaren Rezepten hochladen" on storage.objects for insert to authenticated
  with check (bucket_id = 'recipe-images' and private.recipe_id_from_path(name) in (select private.my_recipe_ids()));
create policy "Bilder sichtbarer Rezepte löschen" on storage.objects for delete to authenticated
  using (bucket_id = 'recipe-images' and private.recipe_id_from_path(name) in (select private.my_recipe_ids()));

-- ---------------------------------------------------------------- Live-Abgleich

alter publication supabase_realtime add table
  public.recipes, public.ratings, public.cookbooks, public.cookbook_members,
  public.cookbook_recipes, public.collection_shares, public.recipe_shares;
