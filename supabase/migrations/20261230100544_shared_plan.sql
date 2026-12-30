-- Gemeinsamer Wochenplan mit Einkaufsliste.
--
-- Jede Person ist in genau einem Plan. Wer eine Einladung annimmt, wechselt in den Plan der anderen Person.
-- Alle darin planen, ändern und haken gleichberechtigt ab. Einladen und entfernen darf, wem der Plan gehört.
--
-- Geplante Rezepte werden für alle im Plan sichtbar, aber nur Rezepte, die jemandem im Plan gehören.
-- Rezepte von Dritten gibt niemand über den Plan weiter.
--
-- Geschrieben wird nur über change_plan(), leave_plan() und accept_share_link().

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  shopping_week jsonb check (jsonb_typeof(shopping_week) = 'object' and pg_column_size(shopping_week) < 20000),
  updated_at timestamptz not null default clock_timestamp()
);
create index plans_owner_idx on public.plans (owner_id);

create table public.plan_members (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  plan_id uuid not null references public.plans (id) on delete cascade,
  joined_at timestamptz not null default clock_timestamp()
);
create index plan_members_plan_idx on public.plan_members (plan_id);

create table private.plan_days (
  plan_id uuid not null references public.plans (id) on delete cascade,
  day date not null check (day between '2020-01-01' and '2100-01-01'),
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  primary key (plan_id, day)
);
create index plan_days_recipe_idx on private.plan_days (recipe_id);

create table private.shopping_recipes (
  plan_id uuid not null references public.plans (id) on delete cascade,
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  factor double precision not null check (factor > 0 and factor <= 1000),
  primary key (plan_id, recipe_id)
);
create index shopping_recipes_recipe_idx on private.shopping_recipes (recipe_id);

-- Abgehakt, zusammen mit der Menge von damals. Ändert sich die Menge, gilt der Haken nicht mehr.
create table private.shopping_done (
  plan_id uuid not null references public.plans (id) on delete cascade,
  item text not null check (char_length(item) between 1 and 300),
  amount text not null check (char_length(amount) <= 200),
  primary key (plan_id, item)
);

create table private.shopping_extra (
  plan_id uuid not null references public.plans (id) on delete cascade,
  id uuid not null,
  body text not null check (char_length(body) between 1 and 200),
  done boolean not null default false,
  created_at timestamptz not null default clock_timestamp(),
  primary key (plan_id, id)
);

alter table public.plans enable row level security;
alter table public.plan_members enable row level security;
alter table private.plan_days enable row level security;
alter table private.shopping_recipes enable row level security;
alter table private.shopping_done enable row level security;
alter table private.shopping_extra enable row level security;
revoke all on public.plans, public.plan_members, private.plan_days, private.shopping_recipes,
  private.shopping_done, private.shopping_extra from public, anon, authenticated;
grant select on public.plans, public.plan_members to authenticated;

-- ---------------------------------------------------------------- Lesen

create function private.my_plan_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select plan_id from public.plan_members where user_id = (select auth.uid())
$$;

create policy "Eigenen Plan sehen" on public.plans for select to authenticated
  using (id = (select private.my_plan_id()));
create policy "Mitglieder des eigenen Plans sehen" on public.plan_members for select to authenticated
  using (plan_id = (select private.my_plan_id()));

create function private.read_plan(pid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id,
    'owner', p.owner_id,
    'updated', p.updated_at,
    'week', p.shopping_week,
    'members', (select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', f.display_name) order by m.joined_at)
      from public.plan_members m join public.profiles f on f.id = m.user_id where m.plan_id = p.id),
    'days', (select coalesce(jsonb_object_agg(d.day, d.recipe_id), '{}') from private.plan_days d where d.plan_id = p.id),
    'recipes', (select coalesce(jsonb_object_agg(s.recipe_id, s.factor), '{}') from private.shopping_recipes s where s.plan_id = p.id),
    'done', (select coalesce(jsonb_object_agg(s.item, s.amount), '{}') from private.shopping_done s where s.plan_id = p.id),
    'extra', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'text', e.body, 'done', e.done) order by e.created_at, e.id), '[]')
      from private.shopping_extra e where e.plan_id = p.id)
  )
  from public.plans p where p.id = pid
$$;

/* Legt beim ersten Mal einen leeren Plan an */
create function private.ensure_plan(uid uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  pid uuid;
begin
  if uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select plan_id into pid from public.plan_members where user_id = uid;
  if pid is null then
    perform pg_advisory_xact_lock(hashtextextended('plan' || uid::text, 0));
    select plan_id into pid from public.plan_members where user_id = uid;
  end if;
  if pid is null then
    insert into public.plans (owner_id) values (uid) returning id into pid;
    insert into public.plan_members (user_id, plan_id) values (uid, pid);
  end if;
  return pid;
end $$;

create function private.my_plan() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  pid uuid := private.ensure_plan(auth.uid());
begin
  -- Eigene Anweisung, damit read_plan() einen gerade angelegten Plan schon sieht
  return private.read_plan(pid);
end $$;

-- Geplante Rezepte von Personen aus demselben Plan
create function private.my_planned_recipe_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select r.id
  from public.plan_members me
  join public.plan_members other on other.plan_id = me.plan_id and other.user_id <> me.user_id
  join public.recipes r on r.owner_id = other.user_id
  where me.user_id = (select auth.uid()) and (
    exists (select 1 from private.plan_days d where d.plan_id = me.plan_id and d.recipe_id = r.id)
    or exists (select 1 from private.shopping_recipes s where s.plan_id = me.plan_id and s.recipe_id = r.id)
  )
$$;

create or replace function private.my_directly_shared_recipe_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select recipe_id from public.recipe_shares where user_id = (select auth.uid())
  union
  select cr.recipe_id
  from public.cookbook_recipes cr
  join public.cookbook_members cm on cm.cookbook_id = cr.cookbook_id
  where cm.user_id = (select auth.uid())
  union
  select private.my_planned_recipe_ids()
$$;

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
  union
  select user_id from public.plan_members where plan_id = private.my_plan_id()
$$;

-- ---------------------------------------------------------------- Ändern

/*
 * Wendet eine Reihe von Änderungen an und gibt den neuen Stand zurück. Jede setzt oder löscht genau einen Wert,
 * darum ist es egal, wenn eine zweimal ankommt oder zwei Personen gleichzeitig arbeiten.
 *   {"k": "day",    "id": "2027-01-04", "v": "<rezept>" oder null}
 *   {"k": "recipe", "id": "<rezept>",   "v": 1.5 oder null}
 *   {"k": "done",   "id": "zwiebel",    "v": "3" oder null}
 *   {"k": "extra",  "id": "<uuid>",     "v": {"text": "Servietten", "done": false} oder null}
 *   {"k": "week",   "v": {...} oder null}
 * p_plan: der Plan, für den die Änderungen gedacht waren. Wer inzwischen in einem anderen ist, ändert dort nichts.
 */
create function private.change_plan(p_plan uuid, p_ops jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  pid uuid := private.ensure_plan(auth.uid());
  op jsonb;
  v jsonb;
  allowed uuid[];
begin
  if p_plan is distinct from pid then
    raise exception 'plan_gone' using errcode = 'P0002';
  end if;
  if jsonb_typeof(p_ops) is distinct from 'array' or jsonb_array_length(p_ops) > 2000 then
    raise exception 'bad_ops' using errcode = '22023';
  end if;
  -- Planen darf man, was man sieht oder was schon im Plan steht. Einmal zu Beginn ermittelt, sonst
  -- verschwände ein geteiltes Rezept beim Verschieben auf einen anderen Tag.
  allowed := array(
    select private.my_recipe_ids()
    union select recipe_id from private.plan_days where plan_id = pid
    union select recipe_id from private.shopping_recipes where plan_id = pid
  );

  for op in select * from jsonb_array_elements(p_ops) loop
    v := nullif(op -> 'v', 'null'::jsonb);
    begin
      case op ->> 'k'
        when 'day' then
          if v is null then
            delete from private.plan_days where plan_id = pid and day = (op ->> 'id')::date;
          elsif (op ->> 'v')::uuid = any (allowed) then
            insert into private.plan_days (plan_id, day, recipe_id) values (pid, (op ->> 'id')::date, (op ->> 'v')::uuid)
            on conflict (plan_id, day) do update set recipe_id = excluded.recipe_id;
          end if;
        when 'recipe' then
          if v is null then
            delete from private.shopping_recipes where plan_id = pid and recipe_id = (op ->> 'id')::uuid;
          elsif (op ->> 'id')::uuid = any (allowed) then
            insert into private.shopping_recipes (plan_id, recipe_id, factor) values (pid, (op ->> 'id')::uuid, (op ->> 'v')::double precision)
            on conflict (plan_id, recipe_id) do update set factor = excluded.factor;
          end if;
        when 'done' then
          if v is null then
            delete from private.shopping_done where plan_id = pid and item = op ->> 'id';
          else
            insert into private.shopping_done (plan_id, item, amount) values (pid, op ->> 'id', op ->> 'v')
            on conflict (plan_id, item) do update set amount = excluded.amount;
          end if;
        when 'extra' then
          if v is null then
            delete from private.shopping_extra where plan_id = pid and id = (op ->> 'id')::uuid;
          else
            insert into private.shopping_extra (plan_id, id, body, done)
            values (pid, (op ->> 'id')::uuid, v ->> 'text', coalesce((v ->> 'done')::boolean, false))
            on conflict (plan_id, id) do update set body = excluded.body, done = excluded.done;
          end if;
        when 'week' then
          update public.plans set shopping_week = v where id = pid;
        else null;
      end case;
    exception when data_exception or integrity_constraint_violation then
      null; -- Eine unbrauchbare Änderung, etwa zu einem gelöschten Rezept, hält die übrigen nicht auf
    end;
  end loop;

  delete from private.plan_days where plan_id = pid and day < current_date - 60;
  if jsonb_array_length(p_ops) > 0 then
    update public.plans set updated_at = clock_timestamp() where id = pid;
  end if;
  return private.read_plan(pid);
end $$;

/*
 * Verlässt den gemeinsamen Plan, oder entfernt als Besitzerin oder Besitzer eine andere Person.
 * Wer geht, bekommt einen eigenen Plan mit dem heutigen Stand.
 */
create function private.leave_plan(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  pid uuid := private.ensure_plan(auth.uid());
  target uuid := coalesce(p_user, auth.uid());
  own uuid;
  fresh uuid;
begin
  select owner_id into own from public.plans where id = pid for update;
  if target <> me and own <> me then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.plan_members where plan_id = pid and user_id = target)
    or (select count(*) from public.plan_members where plan_id = pid) = 1 then
    return private.read_plan(pid);
  end if;

  insert into public.plans (owner_id, shopping_week) select target, shopping_week from public.plans where id = pid returning id into fresh;
  insert into private.plan_days select fresh, day, recipe_id from private.plan_days where plan_id = pid;
  insert into private.shopping_recipes select fresh, recipe_id, factor from private.shopping_recipes where plan_id = pid;
  insert into private.shopping_done select fresh, item, amount from private.shopping_done where plan_id = pid;
  insert into private.shopping_extra select fresh, id, body, done, created_at from private.shopping_extra where plan_id = pid;
  update public.plan_members set plan_id = fresh, joined_at = clock_timestamp() where user_id = target;

  -- Mit einem alten Link käme die Person sonst gleich wieder herein
  delete from public.share_links where plan_id = pid;
  update public.plans set updated_at = clock_timestamp(),
    owner_id = case when own = target then (select user_id from public.plan_members where plan_id = pid order by joined_at limit 1) else own end
  where id = pid;
  return private.read_plan(private.my_plan_id());
end $$;

-- ---------------------------------------------------------------- Einladen

alter table public.share_links add column plan_id uuid references public.plans (id) on delete cascade;
create index share_links_plan_idx on public.share_links (plan_id);
alter table public.share_links drop constraint share_links_kind_check;
alter table public.share_links add constraint share_links_kind_check check (kind in ('cookbook', 'collection', 'recipe', 'plan'));
alter table public.share_links add constraint share_links_plan_check check ((kind = 'plan') = (plan_id is not null));
grant insert (plan_id) on public.share_links to authenticated;

create function private.i_own_plan(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.plans where id = pid and owner_id = (select auth.uid()))
$$;

drop policy "Einladungslink für Eigenes erstellen" on public.share_links;
create policy "Einladungslink für Eigenes erstellen" on public.share_links for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and case kind
      when 'cookbook' then private.i_own_cookbook(cookbook_id)
      when 'recipe' then private.i_own_recipe(recipe_id)
      when 'plan' then private.i_own_plan(plan_id)
      else kind = 'collection'
    end
  );

/* Wechselt in den Plan pid. Was allein geplant war, füllt dort die freien Tage. */
create function private.join_plan(pid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  old uuid := private.ensure_plan(auth.uid());
begin
  if old = pid then return; end if;
  if (select count(*) from public.plan_members where plan_id = old) > 1 then
    perform private.leave_plan(null);
    old := private.my_plan_id();
  else
    insert into private.plan_days select pid, day, recipe_id from private.plan_days where plan_id = old and day >= current_date - 1
    on conflict do nothing;
    insert into private.shopping_recipes select pid, recipe_id, factor from private.shopping_recipes where plan_id = old
    on conflict do nothing;
    insert into private.shopping_extra select pid, id, body, done, created_at from private.shopping_extra where plan_id = old
    on conflict do nothing;
  end if;
  update public.plan_members set plan_id = pid, joined_at = clock_timestamp() where user_id = me;
  delete from public.plans where id = old;
  update public.plans set updated_at = clock_timestamp() where id = pid;
end $$;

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
  if l.created_by <> me then
    if l.kind = 'cookbook' then
      insert into public.cookbook_members (cookbook_id, user_id) values (l.cookbook_id, me)
      on conflict do nothing;
    elsif l.kind = 'recipe' then
      insert into public.recipe_shares (recipe_id, user_id) values (l.recipe_id, me)
      on conflict do nothing;
    elsif l.kind = 'plan' then
      perform private.join_plan(l.plan_id);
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

-- ---------------------------------------------------------------- Öffentliche Hüllen und Rechte

create function public.my_plan() returns jsonb
language sql volatile security invoker set search_path = '' as $$ select private.my_plan() $$;
create function public.change_plan(p_plan uuid, p_ops jsonb) returns jsonb
language sql volatile security invoker set search_path = '' as $$ select private.change_plan(p_plan, p_ops) $$;
create function public.leave_plan(p_user uuid default null) returns jsonb
language sql volatile security invoker set search_path = '' as $$ select private.leave_plan(p_user) $$;

revoke execute on function public.my_plan(), public.change_plan(uuid, jsonb), public.leave_plan(uuid),
  private.my_plan_id(), private.read_plan(uuid), private.ensure_plan(uuid), private.my_plan(), private.my_planned_recipe_ids(),
  private.change_plan(uuid, jsonb), private.leave_plan(uuid), private.i_own_plan(uuid), private.join_plan(uuid) from public, anon;
grant execute on function public.my_plan(), public.change_plan(uuid, jsonb), public.leave_plan(uuid),
  private.my_plan_id(), private.my_plan(), private.my_planned_recipe_ids(), private.change_plan(uuid, jsonb),
  private.leave_plan(uuid), private.i_own_plan(uuid) to authenticated;
-- read_plan, ensure_plan und join_plan nehmen fremde Nummern an. Sie bleiben intern.
revoke execute on function private.read_plan(uuid), private.ensure_plan(uuid), private.join_plan(uuid) from authenticated;

alter publication supabase_realtime add table public.plans, public.plan_members;
