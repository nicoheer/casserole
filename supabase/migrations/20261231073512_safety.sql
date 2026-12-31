-- Nur ansehen oder bearbeiten, frühere Fassungen, Konten nur mit Einladung, Konto löschen, vegan von Hand, Fehlerprotokoll.
-- Bestehende Freigaben bleiben, wie sie sind: Wer schon dabei ist, darf weiterhin bearbeiten.

-- ---------------------------------------------------------------- Vegan
-- Von Hand. null: aus den Zutaten abgeleitet
alter table public.recipes add column vegan boolean;
grant insert (vegan), update (vegan) on public.recipes to authenticated;

-- ---------------------------------------------------------------- Nur ansehen oder bearbeiten

alter table public.collection_shares add column can_edit boolean not null default true;
alter table public.recipe_shares add column can_edit boolean not null default true;
alter table public.share_links add column can_edit boolean not null default true;
alter table public.cookbook_members drop constraint cookbook_members_role_check;
alter table public.cookbook_members add constraint cookbook_members_role_check check (role in ('owner', 'editor', 'viewer'));

grant insert (can_edit) on public.share_links to authenticated;
grant update (can_edit) on public.collection_shares, public.recipe_shares to authenticated;
grant update (role) on public.cookbook_members to authenticated;

create policy "Recht an der eigenen Sammlung ändern" on public.collection_shares for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "Recht am eigenen Rezept ändern" on public.recipe_shares for update to authenticated
  using (private.i_own_recipe(recipe_id)) with check (private.i_own_recipe(recipe_id));
create policy "Recht im eigenen Kochbuch ändern" on public.cookbook_members for update to authenticated
  using (role <> 'owner' and private.i_own_cookbook(cookbook_id))
  with check (role in ('editor', 'viewer') and private.i_own_cookbook(cookbook_id));

create function private.my_editable_cookbook_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select cookbook_id from public.cookbook_members where user_id = (select auth.uid()) and role in ('owner', 'editor')
$$;

-- Alle Rezepte, die ich bearbeiten darf. Über den gemeinsamen Wochenplan sieht man Rezepte nur.
create function private.my_editable_recipe_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select id from public.recipes where owner_id = (select auth.uid())
  union
  select r.id from public.recipes r join public.collection_shares s on s.owner_id = r.owner_id
  where s.member_id = (select auth.uid()) and s.can_edit
  union
  select recipe_id from public.recipe_shares where user_id = (select auth.uid()) and can_edit
  union
  select recipe_id from public.cookbook_recipes where cookbook_id in (select private.my_editable_cookbook_ids())
$$;

drop policy "Eigene und geteilte Rezepte bearbeiten" on public.recipes;
create policy "Rezepte mit Recht bearbeiten" on public.recipes for update to authenticated
  using (id in (select private.my_editable_recipe_ids())) with check (id in (select private.my_editable_recipe_ids()));

drop policy "Eigenes Rezept ins Kochbuch legen" on public.cookbook_recipes;
create policy "Eigenes Rezept ins Kochbuch legen" on public.cookbook_recipes for insert to authenticated
  with check (cookbook_id in (select private.my_editable_cookbook_ids()) and private.i_own_recipe(recipe_id));
-- Das eigene Rezept darf man immer zurückziehen
drop policy "Rezept aus Kochbuch nehmen" on public.cookbook_recipes;
create policy "Rezept aus Kochbuch nehmen" on public.cookbook_recipes for delete to authenticated
  using (cookbook_id in (select private.my_editable_cookbook_ids())
    or (cookbook_id in (select private.my_cookbook_ids()) and private.i_own_recipe(recipe_id)));

-- Hochladen darf weiterhin, wer das Rezept sieht: für Fotos zu Bemerkungen. Löschen nur mit Recht oder das selbst Hochgeladene.
drop policy "Bilder sichtbarer Rezepte löschen" on storage.objects;
create policy "Bilder mit Recht oder eigene löschen" on storage.objects for delete to authenticated
  using (bucket_id = 'recipe-images' and (
    private.recipe_id_from_path(name) in (select private.my_editable_recipe_ids())
    or (owner_id = (select auth.uid())::text and private.recipe_id_from_path(name) in (select private.my_recipe_ids()))
  ));

create or replace function private.peek_share_link(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'kind', l.kind,
    'inviter', p.display_name,
    'name', coalesce(c.name, r.title),
    'own', l.created_by = (select auth.uid()),
    'can_edit', l.can_edit
  )
  from public.share_links l
  join public.profiles p on p.id = l.created_by
  left join public.cookbooks c on c.id = l.cookbook_id
  left join public.recipes r on r.id = l.recipe_id
  where l.token = p_token and l.expires_at > now() and (select auth.uid()) is not null
$$;

create or replace function private.accept_share_link(p_token text, p_share_back boolean) returns jsonb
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
  -- Wer schon dabei ist, behält sein Recht. Sonst höbe ein alter Link eine Einschränkung wieder auf.
  if l.created_by <> me then
    if l.kind = 'cookbook' then
      insert into public.cookbook_members (cookbook_id, user_id, role)
      values (l.cookbook_id, me, case when l.can_edit then 'editor' else 'viewer' end)
      on conflict do nothing;
    elsif l.kind = 'recipe' then
      insert into public.recipe_shares (recipe_id, user_id, can_edit) values (l.recipe_id, me, l.can_edit)
      on conflict do nothing;
    elsif l.kind = 'plan' then
      perform private.join_plan(l.plan_id);
    else
      insert into public.collection_shares (owner_id, member_id, can_edit) values (l.created_by, me, l.can_edit)
      on conflict do nothing;
      if p_share_back then
        insert into public.collection_shares (owner_id, member_id, can_edit) values (me, l.created_by, l.can_edit)
        on conflict do nothing;
      end if;
    end if;
  end if;
  return jsonb_build_object('kind', l.kind, 'cookbook_id', l.cookbook_id, 'recipe_id', l.recipe_id);
end $$;

-- ---------------------------------------------------------------- Frühere Fassungen
-- Bei jeder inhaltlichen Änderung bleibt die alte Fassung erhalten, höchstens 20 pro Rezept. Ohne Bild.

create table public.recipe_versions (
  id bigint generated always as identity primary key,
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  saved_by uuid references public.profiles (id) on delete set null,
  saved_at timestamptz not null,
  data jsonb not null
);
create index recipe_versions_recipe_idx on public.recipe_versions (recipe_id, id);
create index recipe_versions_saved_by_idx on public.recipe_versions (saved_by);
alter table public.recipe_versions enable row level security;
revoke all on public.recipe_versions from anon, authenticated;
grant select on public.recipe_versions to authenticated;
create policy "Frühere Fassungen mit Recht sehen" on public.recipe_versions for select to authenticated
  using (recipe_id in (select private.my_editable_recipe_ids()));

create function private.keep_version() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  content constant text[] := array['title', 'description', 'categories', 'seasons', 'vegetarian', 'vegan', 'servings',
    'servings_unit', 'prep_minutes', 'total_minutes', 'ingredients', 'steps', 'notes', 'source_url', 'source_name'];
  before jsonb;
  after jsonb;
begin
  select jsonb_object_agg(key, value) into before from jsonb_each(to_jsonb(old)) where key = any (content);
  select jsonb_object_agg(key, value) into after from jsonb_each(to_jsonb(new)) where key = any (content);
  if before is distinct from after then
    insert into public.recipe_versions (recipe_id, saved_by, saved_at, data) values (old.id, old.updated_by, old.updated_at, before);
    delete from public.recipe_versions where recipe_id = old.id and id not in (
      select id from public.recipe_versions where recipe_id = old.id order by id desc limit 20);
  end if;
  return null;
end $$;
create trigger recipes_keep_version after update on public.recipes
  for each row execute function private.keep_version();

-- ---------------------------------------------------------------- Konten nur mit Einladung
-- Jeder gültige Einladungslink gilt. Das allererste Konto geht ohne.

create function private.signup_open(p_token text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from auth.users)
    or exists (select 1 from public.share_links where token = p_token and expires_at > now())
$$;

create function private.require_invite() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- invited_at: im Supabase-Dashboard eingeladen
  if new.invited_at is null and not private.signup_open(new.raw_user_meta_data ->> 'invite') then
    raise exception 'invite_required' using errcode = '42501';
  end if;
  new.raw_user_meta_data := new.raw_user_meta_data - 'invite';
  return new;
end $$;
create trigger on_auth_user_invited before insert on auth.users
  for each row execute function private.require_invite();

create function public.signup_open(p_token text default null) returns boolean
language sql stable security invoker set search_path = '' as $$ select private.signup_open(p_token) $$;

-- Tageslimit: pro Person und neu auch für alle zusammen
create or replace function private.use_import_quota(p_kind text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  max_per_day int := case p_kind when 'photo' then 40 when 'link' then 150 when 'image' then 300 end;
  max_together int := case p_kind when 'photo' then 120 when 'link' then 450 when 'image' then 900 end;
begin
  if me is null or max_per_day is null then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('import' || p_kind, 0));
  if (select count(*) filter (where user_id = me) >= max_per_day or count(*) >= max_together
      from private.import_events where kind = p_kind and created_at > now() - interval '24 hours') then
    return false;
  end if;
  delete from private.import_events where created_at < now() - interval '2 days';
  insert into private.import_events (user_id, kind) values (me, p_kind);
  return true;
end $$;

-- ---------------------------------------------------------------- Konto löschen
-- Die Bilder löscht die App vorher über die Speicher-Schnittstelle.

create function private.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  perform private.leave_plan(null); -- ein gemeinsamer Wochenplan bleibt den anderen
  delete from auth.users where id = me;
end $$;
create function public.delete_account() returns void
language sql volatile security invoker set search_path = '' as $$ select private.delete_account() $$;

-- ---------------------------------------------------------------- Fehlerprotokoll
-- Nur Fehlertext, Seite und Browser. Keine Rezepte, keine Eingaben.

create table private.app_errors (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles (id) on delete cascade,
  message text not null,
  place text,
  version text,
  agent text,
  created_at timestamptz not null default now()
);
create index app_errors_user_idx on private.app_errors (user_id, created_at);
alter table private.app_errors enable row level security;

create function private.report_error(p_message text, p_place text, p_version text, p_agent text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or coalesce(p_message, '') = '' then return; end if;
  if (select count(*) from private.app_errors where user_id = auth.uid() and created_at > now() - interval '24 hours') >= 20 then return; end if;
  delete from private.app_errors where created_at < now() - interval '60 days';
  insert into private.app_errors (user_id, message, place, version, agent)
  values (auth.uid(), left(p_message, 1000), left(p_place, 100), left(p_version, 60), left(p_agent, 300));
end $$;
create function public.report_error(p_message text, p_place text default null, p_version text default null, p_agent text default null) returns void
language sql volatile security invoker set search_path = '' as $$ select private.report_error(p_message, p_place, p_version, p_agent) $$;

-- Für die tägliche Prüfung bei GitHub: nur Zahlen
create function private.health() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('errors', (select count(*) from private.app_errors where created_at > now() - interval '24 hours'))
$$;
create function public.health() returns jsonb
language sql stable security invoker set search_path = '' as $$ select private.health() $$;

-- ---------------------------------------------------------------- Rechte

revoke execute on function public.signup_open(text), public.delete_account(), public.report_error(text, text, text, text), public.health(),
  private.my_editable_cookbook_ids(), private.my_editable_recipe_ids(), private.keep_version(), private.signup_open(text),
  private.require_invite(), private.delete_account(), private.report_error(text, text, text, text), private.health()
  from public, anon, authenticated;
grant execute on function public.delete_account(), public.report_error(text, text, text, text),
  private.my_editable_cookbook_ids(), private.my_editable_recipe_ids(), private.delete_account(),
  private.report_error(text, text, text, text) to authenticated;
grant usage on schema private to anon;
grant execute on function public.signup_open(text), public.health(), private.signup_open(text), private.health() to anon, authenticated;
