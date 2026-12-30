-- Mehrere Menüs pro Tag. Bestehende Einträge bleiben, wie sie sind.
alter table private.plan_days add column added_at timestamptz not null default clock_timestamp();
alter table private.plan_days drop constraint plan_days_pkey;
alter table private.plan_days add primary key (plan_id, day, recipe_id);

create or replace function private.read_plan(pid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p.id,
    'owner', p.owner_id,
    'updated', p.updated_at,
    'week', p.shopping_week,
    'members', (select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', f.display_name) order by m.joined_at)
      from public.plan_members m join public.profiles f on f.id = m.user_id where m.plan_id = p.id),
    -- days: nur das erste Menü pro Tag, für noch offene ältere Fassungen der App
    'days', (select coalesce(jsonb_object_agg(d.day, d.recipe_id), '{}') from (
      select distinct on (day) day, recipe_id from private.plan_days where plan_id = p.id order by day, added_at, recipe_id) d),
    'menus', (select coalesce(jsonb_object_agg(d.day, d.ids), '{}') from (
      select day, jsonb_agg(recipe_id order by added_at, recipe_id) as ids from private.plan_days where plan_id = p.id group by day) d),
    'recipes', (select coalesce(jsonb_object_agg(s.recipe_id, s.factor), '{}') from private.shopping_recipes s where s.plan_id = p.id),
    'done', (select coalesce(jsonb_object_agg(s.item, s.amount), '{}') from private.shopping_done s where s.plan_id = p.id),
    'extra', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'text', e.body, 'done', e.done) order by e.created_at, e.id), '[]')
      from private.shopping_extra e where e.plan_id = p.id)
  )
  from public.plans p where p.id = pid
$$;

/*
 * Neu: {"k": "menu", "id": "2027-01-04 <rezept>", "v": true oder null} legt ein Menü auf einen Tag oder nimmt es weg.
 * So stört es nicht, wenn zwei Personen am selben Tag gleichzeitig etwas dazulegen. Höchstens 10 pro Tag.
 */
create or replace function private.change_plan(p_plan uuid, p_ops jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  pid uuid := private.ensure_plan(auth.uid());
  op jsonb;
  v jsonb;
  allowed uuid[];
  menu_day date;
  menu_recipe uuid;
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
        when 'menu' then
          menu_day := split_part(op ->> 'id', ' ', 1)::date;
          menu_recipe := split_part(op ->> 'id', ' ', 2)::uuid;
          if v is null then
            delete from private.plan_days where plan_id = pid and day = menu_day and recipe_id = menu_recipe;
          elsif menu_recipe = any (allowed) and (select count(*) < 10 from private.plan_days where plan_id = pid and day = menu_day) then
            insert into private.plan_days (plan_id, day, recipe_id) values (pid, menu_day, menu_recipe) on conflict do nothing;
          end if;
        when 'day' then -- ältere Fassungen der App kennen nur ein Menü pro Tag, sie ändern das erste
          delete from private.plan_days d where d.plan_id = pid and d.day = (op ->> 'id')::date and d.recipe_id = (
            select f.recipe_id from private.plan_days f where f.plan_id = pid and f.day = d.day order by f.added_at, f.recipe_id limit 1)
            and (v is null or (op ->> 'v')::uuid = any (allowed));
          if v is not null and (op ->> 'v')::uuid = any (allowed) then
            insert into private.plan_days (plan_id, day, recipe_id) values (pid, (op ->> 'id')::date, (op ->> 'v')::uuid) on conflict do nothing;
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

create or replace function private.leave_plan(p_user uuid) returns jsonb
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
  insert into private.plan_days (plan_id, day, recipe_id, added_at) select fresh, day, recipe_id, added_at from private.plan_days where plan_id = pid;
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

/* Wechselt in den Plan pid. Was allein geplant war, füllt dort die freien Tage. */
create or replace function private.join_plan(pid uuid) returns void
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
    insert into private.plan_days (plan_id, day, recipe_id, added_at)
    select pid, d.day, d.recipe_id, d.added_at from private.plan_days d
    where d.plan_id = old and d.day >= current_date - 1
      and not exists (select 1 from private.plan_days x where x.plan_id = pid and x.day = d.day);
    insert into private.shopping_recipes select pid, recipe_id, factor from private.shopping_recipes where plan_id = old
    on conflict do nothing;
    insert into private.shopping_extra select pid, id, body, done, created_at from private.shopping_extra where plan_id = old
    on conflict do nothing;
  end if;
  update public.plan_members set plan_id = pid, joined_at = clock_timestamp() where user_id = me;
  delete from public.plans where id = old;
  update public.plans set updated_at = clock_timestamp() where id = pid;
end $$;
