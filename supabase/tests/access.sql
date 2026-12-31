-- Prüft die Zugriffsregeln mit vier Personen. Läuft in einer Transaktion und hinterlässt nichts.
-- Aufruf: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/access.sql
begin;

create temp table t_ids (k text primary key, v text);
grant all on t_ids to authenticated;
create function pg_temp.act_as(who text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', (select v from t_ids where k = who), 'role', 'authenticated')::text, true);
end $$;
create function pg_temp.id(who text) returns uuid language sql as $$ select v::uuid from t_ids where k = who $$;
create function pg_temp.check(label text, ok boolean) returns void language plpgsql as $$
begin
  if ok is not true then raise exception 'FEHLER: %', label; end if;
  raise notice 'ok   %', label;
end $$;
create function pg_temp.denied(label text, cmd text) returns void language plpgsql as $$
declare n int;
begin
  begin
    execute cmd;
    get diagnostics n = row_count;
  exception when insufficient_privilege or check_violation then
    raise notice 'ok   % (abgelehnt)', label; return;
  end;
  if n > 0 then raise exception 'FEHLER: % war erlaubt', label; end if;
  raise notice 'ok   % (0 Zeilen)', label;
end $$;

insert into t_ids select n, gen_random_uuid()::text from unnest(array['anna','beat','cora','dino']) n;
insert into auth.users (id, email, raw_user_meta_data, invited_at)
  select v::uuid, k || '-test@example.invalid', jsonb_build_object('display_name', initcap(k)), now() from t_ids;

set local role authenticated;

-- Anna erfasst zwei Rezepte und ein Kochbuch
select pg_temp.act_as('anna');
with r as (insert into public.recipes (title) values ('Älplermagronen') returning id) insert into t_ids select 'r1', id from r;
with r as (insert into public.recipes (title) values ('Geheimrezept') returning id) insert into t_ids select 'r2', id from r;
insert into public.cookbooks (name) values ('Familie');
insert into t_ids select 'c1', id from public.cookbooks where name = 'Familie';
insert into public.cookbook_recipes (cookbook_id, recipe_id) values (pg_temp.id('c1'), pg_temp.id('r1'));
select pg_temp.check('Anna sieht ihre 2 Rezepte', (select count(*) = 2 from public.recipes));
select pg_temp.check('Anna ist Besitzerin im Kochbuch', (select role = 'owner' from public.cookbook_members));
select pg_temp.denied('Rezept unter fremdem Namen erfassen', format('insert into public.recipes (title, owner_id) values (''x'', %L)', pg_temp.id('beat')));

-- Fremde sehen nichts
select pg_temp.act_as('beat');
select pg_temp.check('Beat sieht ohne Freigabe kein Rezept', (select count(*) = 0 from public.recipes));
select pg_temp.check('Beat sieht nur sein Profil', (select count(*) = 1 from public.profiles));
select pg_temp.denied('Fremdes Rezept ändern', format('update public.recipes set title = ''gehackt'' where id = %L', pg_temp.id('r1')));
select pg_temp.denied('Fremdes Rezept bewerten', format('insert into public.ratings (recipe_id, value) values (%L, 1)', pg_temp.id('r1')));
select pg_temp.denied('Sich selbst ins Kochbuch schreiben', format('insert into public.cookbook_members (cookbook_id, user_id) values (%L, %L)', pg_temp.id('c1'), pg_temp.id('beat')));
select pg_temp.denied('Sich selbst eine Sammlung freigeben', format('insert into public.collection_shares (owner_id, member_id) values (%L, %L)', pg_temp.id('anna'), pg_temp.id('beat')));
select pg_temp.denied('Einladungslink für fremdes Kochbuch', format('insert into public.share_links (kind, cookbook_id) values (''cookbook'', %L)', pg_temp.id('c1')));
select pg_temp.denied('Bild zu fremdem Rezept hochladen', format('insert into storage.objects (bucket_id, name) values (''recipe-images'', %L)', pg_temp.id('r1') || '/a.jpg'));

-- Kochbuch teilen
select pg_temp.act_as('anna');
with l as (insert into public.share_links (kind, cookbook_id) values ('cookbook', pg_temp.id('c1')) returning token) insert into t_ids select 'l1', token from l;
select pg_temp.act_as('beat');
select pg_temp.check('Fremde sehen den Link nicht', (select count(*) = 0 from public.share_links));
select pg_temp.check('Vorschau der Einladung', (select public.peek_share_link(v) ->> 'name' = 'Familie' and public.peek_share_link(v) ->> 'inviter' = 'Anna' from t_ids where k = 'l1'));
select public.accept_share_link(v) from t_ids where k = 'l1';
select public.accept_share_link(v) from t_ids where k = 'l1';
select pg_temp.check('Beat sieht nur das Kochbuch-Rezept', (select array_agg(title) = array['Älplermagronen'] from public.recipes));
update public.recipes set title = 'Älplermagronen mit Apfelmus' where id = pg_temp.id('r1');
insert into public.ratings (recipe_id, value) values (pg_temp.id('r1'), 9);
select pg_temp.denied('Geteiltes Rezept löschen', format('delete from public.recipes where id = %L', pg_temp.id('r1')));
select pg_temp.denied('Besitz übernehmen', format('update public.recipes set owner_id = %L where id = %L', pg_temp.id('beat'), pg_temp.id('r1')));
select pg_temp.denied('Kochbuch umbenennen', format('update public.cookbooks set name = ''x'' where id = %L', pg_temp.id('c1')));
select pg_temp.denied('Annas Rezept einzeln weiterteilen', format('insert into public.share_links (kind, recipe_id) values (''recipe'', %L)', pg_temp.id('r1')));
insert into public.cookbooks (name) values ('Beats Buch');
select pg_temp.denied('Annas Rezept ins eigene Kochbuch legen', format('insert into public.cookbook_recipes (cookbook_id, recipe_id) select id, %L from public.cookbooks where name = ''Beats Buch''', pg_temp.id('r1')));
select pg_temp.denied('Besitzerin aus Kochbuch werfen', format('delete from public.cookbook_members where cookbook_id = %L and role = ''owner''', pg_temp.id('c1')));
insert into storage.objects (bucket_id, name) values ('recipe-images', pg_temp.id('r1') || '/a.jpg');

select pg_temp.act_as('anna');
select pg_temp.check('Anna sieht Beats Änderung sofort', (select title = 'Älplermagronen mit Apfelmus' and updated_by = pg_temp.id('beat') from public.recipes where id = pg_temp.id('r1')));
select pg_temp.check('Anna sieht Beats Bewertung und Namen', (select r.value = 9 and p.display_name = 'Beat' from public.ratings r join public.profiles p on p.id = r.user_id));
insert into public.ratings (recipe_id, value) values (pg_temp.id('r1'), 6);
select pg_temp.denied('Fremde Bewertung ändern', format('update public.ratings set value = 1 where user_id = %L', pg_temp.id('beat')));
select pg_temp.denied('Bewertung ausserhalb 1 bis 10', format('update public.ratings set value = 11 where user_id = %L', pg_temp.id('anna')));

-- Ganze Sammlung mit Cora, Einzelrezept mit Dino
with l as (insert into public.share_links (kind) values ('collection') returning token) insert into t_ids select 'l2', token from l;
with l as (insert into public.share_links (kind, recipe_id) values ('recipe', pg_temp.id('r2')) returning token) insert into t_ids select 'l3', token from l;
select pg_temp.act_as('cora');
select public.accept_share_link(v) from t_ids where k = 'l2';
select pg_temp.check('Cora sieht die ganze Sammlung', (select count(*) = 2 from public.recipes));
select pg_temp.act_as('dino');
select public.accept_share_link(v) from t_ids where k = 'l3';
select pg_temp.check('Dino sieht nur das Einzelrezept', (select array_agg(title) = array['Geheimrezept'] from public.recipes));
insert into public.recipes (title) values ('Dinos Risotto');
select pg_temp.act_as('anna');
select pg_temp.check('Freigabe gilt nur in eine Richtung', (select count(*) = 2 from public.recipes));
insert into public.recipes (title) values ('Neu nach Freigabe');
select pg_temp.act_as('cora');
select pg_temp.check('Cora sieht auch neue Rezepte', (select count(*) = 3 from public.recipes));

-- Gegenseitig teilen
select pg_temp.act_as('dino');
with l as (insert into public.share_links (kind) values ('collection') returning token) insert into t_ids select 'l4', token from l;
select pg_temp.act_as('cora');
insert into public.recipes (title) values ('Coras Kuchen');
select public.accept_share_link(v, true) from t_ids where k = 'l4';
select pg_temp.act_as('dino');
select pg_temp.check('Gegenseitig geteilt: Dino sieht Coras Rezept', (select count(*) = 1 from public.recipes where title = 'Coras Kuchen'));
select pg_temp.check('Annas Rezepte wandern nicht über Cora zu Dino', (select count(*) = 0 from public.recipes where title = 'Neu nach Freigabe'));
select pg_temp.act_as('cora');
delete from public.collection_shares where owner_id = pg_temp.id('dino') or member_id = pg_temp.id('dino');
delete from public.recipes where title = 'Coras Kuchen';

-- Verlauf ist privat
insert into public.recipe_opens (recipe_id) values (pg_temp.id('r1'));
select pg_temp.act_as('anna');
select pg_temp.check('Verlauf ist privat', (select count(*) = 0 from public.recipe_opens));

-- Eigene Fotos und Bemerkungen
select pg_temp.act_as('beat');
insert into public.recipe_entries (recipe_id, body) values (pg_temp.id('r1'), 'Mit mehr Zwiebeln');
select pg_temp.denied('Bemerkung unter fremdem Namen', format('insert into public.recipe_entries (recipe_id, body, user_id) values (%L, ''x'', %L)', pg_temp.id('r1'), pg_temp.id('anna')));
select pg_temp.denied('Bemerkung zu fremdem Rezept', format('insert into public.recipe_entries (recipe_id, body) values (%L, ''x'')', pg_temp.id('r2')));
select pg_temp.denied('Leerer Eintrag', format('insert into public.recipe_entries (recipe_id) values (%L)', pg_temp.id('r1')));
select pg_temp.act_as('anna');
select pg_temp.check('Anna sieht Beats Bemerkung', (select body = 'Mit mehr Zwiebeln' from public.recipe_entries));
select pg_temp.denied('Fremde Bemerkung ändern', 'update public.recipe_entries set body = null');
select pg_temp.denied('Fremde Bemerkung löschen', 'delete from public.recipe_entries');
select pg_temp.act_as('dino');
select pg_temp.check('Dino sieht Beats Bemerkung nicht', (select count(*) = 0 from public.recipe_entries));
select pg_temp.act_as('anna');

-- Gemeinsamer Wochenplan
create function pg_temp.op(k text, id text, v jsonb) returns jsonb language sql as $$ select jsonb_build_array(jsonb_build_object('k', k, 'id', id, 'v', v)) $$;
create function pg_temp.change(ops jsonb) returns jsonb language sql as $$ select public.change_plan((public.my_plan() ->> 'id')::uuid, ops) $$;
select pg_temp.act_as('cora');
with r as (insert into public.recipes (title) values ('Coras Curry') returning id) insert into t_ids select 'rc', id from r;
select pg_temp.check('Neuer Plan ist leer und gehört mir', (select p ->> 'owner' = pg_temp.id('cora')::text and p -> 'days' = '{}' and jsonb_array_length(p -> 'members') = 1 from public.my_plan() p));
select pg_temp.change(pg_temp.op('day', (current_date + 1)::text, to_jsonb(pg_temp.id('rc'))));
select pg_temp.change(pg_temp.op('day', (current_date + 2)::text, to_jsonb(pg_temp.id('rc'))));
select pg_temp.change(pg_temp.op('extra', gen_random_uuid()::text, '{"text": "Reis", "done": false}'));
select pg_temp.act_as('dino');
select pg_temp.check('Dinos Rezept', (select count(*) = 1 from public.recipes where title = 'Dinos Risotto'));
insert into t_ids select 'rd', id from public.recipes where title = 'Dinos Risotto';
select pg_temp.change(pg_temp.op('day', (current_date + 1)::text, to_jsonb(pg_temp.id('rd'))) || pg_temp.op('recipe', pg_temp.id('rd')::text, '1.5') || pg_temp.op('done', 'zwiebel', '"3"'));
insert into t_ids select 'pd', public.my_plan() ->> 'id';
select pg_temp.check('Plan und Liste gespeichert', (select p -> 'days' ->> (current_date + 1)::text = pg_temp.id('rd')::text and (p -> 'recipes' ->> pg_temp.id('rd')::text)::numeric = 1.5 and p -> 'done' ->> 'zwiebel' = '3' from public.my_plan() p));
select pg_temp.change(pg_temp.op('day', (current_date + 5)::text, to_jsonb(pg_temp.id('rc'))));
select pg_temp.check('Unsichtbares Rezept lässt sich nicht einplanen', (select not (public.my_plan() -> 'days') ? (current_date + 5)::text));
select pg_temp.change(pg_temp.op('day', 'quatsch', to_jsonb(pg_temp.id('rd'))) || pg_temp.op('recipe', pg_temp.id('rd')::text, '-1') || pg_temp.op('done', 'salz', '"1 TL"'));
select pg_temp.check('Unbrauchbare Änderung hält die übrigen nicht auf', (select p -> 'done' ->> 'salz' = '1 TL' and (p -> 'recipes' ->> pg_temp.id('rd')::text)::numeric = 1.5 from public.my_plan() p));
select pg_temp.act_as('cora');
select pg_temp.check('Cora sieht Dinos Plan nicht', (select count(*) = 1 from public.plans));
select pg_temp.denied('Planzeilen direkt lesen', 'select * from private.plan_days');
select pg_temp.denied('Fremden Plan lesen', format('select private.read_plan(%L)', pg_temp.id('pd')));
select pg_temp.denied('Fremdem Plan ohne Einladung beitreten', format('select private.join_plan(%L)', pg_temp.id('pd')));
select pg_temp.denied('Sich selbst in einen Plan schreiben', format('update public.plan_members set plan_id = %L', pg_temp.id('pd')));
select pg_temp.denied('Einladungslink für fremden Plan', format('insert into public.share_links (kind, plan_id) values (''plan'', %L)', pg_temp.id('pd')));
do $$ begin
  perform public.change_plan(pg_temp.id('pd'), pg_temp.op('done', 'x', '"1"'));
  raise exception 'FEHLER: fremder Plan geändert';
exception when no_data_found then raise notice 'ok   Fremder Plan lässt sich nicht ändern';
end $$;
select pg_temp.act_as('dino');
with l as (insert into public.share_links (kind, plan_id) values ('plan', pg_temp.id('pd')) returning token) insert into t_ids select 'lp', token from l;
select pg_temp.act_as('cora');
select pg_temp.check('Vorschau der Einladung zum Plan', (select public.peek_share_link(v) ->> 'kind' = 'plan' and public.peek_share_link(v) ->> 'inviter' = 'Dino' from t_ids where k = 'lp'));
select public.accept_share_link(v) from t_ids where k = 'lp';
select public.accept_share_link(v) from t_ids where k = 'lp';
select pg_temp.check('Cora ist in Dinos Plan, ihre freien Tage kamen mit', (select p ->> 'id' = pg_temp.id('pd')::text and jsonb_array_length(p -> 'members') = 2 and p -> 'days' ->> (current_date + 1)::text = pg_temp.id('rd')::text and p -> 'days' ->> (current_date + 2)::text = pg_temp.id('rc')::text and p -> 'extra' -> 0 ->> 'text' = 'Reis' from public.my_plan() p));
select pg_temp.check('Cora sieht Dinos geplantes Rezept, sonst keines von ihm', (select count(*) = 1 from public.recipes where owner_id = pg_temp.id('dino')));
select pg_temp.check('Cora sieht Dinos Namen', (select count(*) = 1 from public.profiles where display_name = 'Dino'));
select pg_temp.change(pg_temp.op('day', (current_date + 1)::text, 'null') || pg_temp.op('recipe', pg_temp.id('rd')::text, 'null') || pg_temp.op('day', (current_date + 3)::text, to_jsonb(pg_temp.id('rd'))));
select pg_temp.check('Cora verschiebt Dinos Rezept', (select public.my_plan() -> 'days' ->> (current_date + 3)::text = pg_temp.id('rd')::text));
select pg_temp.denied('Einladen darf nur, wem der Plan gehört', format('insert into public.share_links (kind, plan_id) values (''plan'', %L)', pg_temp.id('pd')));
select pg_temp.denied('Entfernen darf nur, wem der Plan gehört', format('select public.leave_plan(%L)', pg_temp.id('dino')));
select pg_temp.act_as('dino');
select pg_temp.check('Dino sieht Coras geplantes Rezept', (select count(*) = 1 from public.recipes where title = 'Coras Curry'));
select pg_temp.check('Dino sieht Coras Änderung', (select public.my_plan() -> 'days' ->> (current_date + 3)::text = pg_temp.id('rd')::text));
insert into t_ids select 'ld', token from public.share_links where kind = 'plan';
select pg_temp.change(pg_temp.op('day', (current_date + 2)::text, 'null'));
select pg_temp.check('Aus dem Plan genommen: Dino sieht Coras Rezept nicht mehr', (select count(*) = 0 from public.recipes where title = 'Coras Curry'));
-- Rezepte von Dritten gehen nicht über den Plan weiter. Cora sieht Annas Sammlung, Dino nicht.
select pg_temp.act_as('cora');
select pg_temp.change(pg_temp.op('day', (current_date + 4)::text, to_jsonb(pg_temp.id('r1'))));
select pg_temp.act_as('dino');
select pg_temp.check('Rezept einer dritten Person bleibt verborgen', (select (public.my_plan() -> 'days') ? (current_date + 4)::text and (select count(*) = 0 from public.recipes where id = pg_temp.id('r1'))));
select public.leave_plan(pg_temp.id('cora'));
select pg_temp.check('Dino hat Cora entfernt, der Link ist weg', (select jsonb_array_length(public.my_plan() -> 'members') = 1 and (select count(*) = 0 from public.share_links where kind = 'plan')));
select pg_temp.act_as('cora');
select pg_temp.check('Cora hat wieder einen eigenen Plan mit dem letzten Stand', (select p ->> 'id' <> pg_temp.id('pd')::text and p ->> 'owner' = pg_temp.id('cora')::text and (p -> 'days') ? (current_date + 3)::text from public.my_plan() p));
select pg_temp.check('Cora sieht Dinos Rezept nicht mehr', (select count(*) = 0 from public.recipes where id = pg_temp.id('rd')));
-- Mehrere Menüs pro Tag
create function pg_temp.menu(d int, k text, v jsonb) returns jsonb language sql as $$ select pg_temp.op('menu', (current_date + d)::text || ' ' || pg_temp.id(k)::text, v) $$;
create function pg_temp.menus(d int) returns jsonb language sql as $$ select public.my_plan() -> 'menus' -> (current_date + d)::text $$;
with r as (insert into public.recipes (title) values ('Coras Suppe') returning id) insert into t_ids select 'rs', id from r;
select pg_temp.change(pg_temp.menu(6, 'rc', 'true') || pg_temp.menu(6, 'rs', 'true') || pg_temp.menu(6, 'rc', 'true'));
select pg_temp.check('Zwei Menüs am selben Tag, in der Reihenfolge', (select pg_temp.menus(6) = jsonb_build_array(pg_temp.id('rc'), pg_temp.id('rs'))));
select pg_temp.check('Ältere App sieht das erste Menü', (select public.my_plan() -> 'days' ->> (current_date + 6)::text = pg_temp.id('rc')::text));
select pg_temp.change(pg_temp.op('day', (current_date + 6)::text, 'null'));
select pg_temp.check('Ältere App löscht nur das erste Menü', (select pg_temp.menus(6) = jsonb_build_array(pg_temp.id('rs'))));
select pg_temp.change(pg_temp.menu(6, 'rc', 'true') || pg_temp.op('day', (current_date + 6)::text, to_jsonb(pg_temp.id('rc'))));
select pg_temp.check('Ältere App ersetzt das erste durch ein schon geplantes', (select pg_temp.menus(6) = jsonb_build_array(pg_temp.id('rc'))));
select pg_temp.change(pg_temp.menu(6, 'rs', 'true') || pg_temp.menu(6, 'rc', 'null') || pg_temp.op('menu', 'quatsch', 'true') || pg_temp.op('menu', (current_date + 7)::text || ' quatsch', 'true'));
select pg_temp.check('Einzelnes Menü weg, Unbrauchbares ohne Wirkung', (select pg_temp.menus(6) = jsonb_build_array(pg_temp.id('rs')) and pg_temp.menus(7) is null));
with r as (insert into public.recipes (title) select 'Vorrat ' || n from generate_series(1, 12) n returning id)
  select pg_temp.change((select jsonb_agg(jsonb_build_object('k', 'menu', 'id', (current_date + 8)::text || ' ' || id::text, 'v', true)) from r)) is not null;
select pg_temp.check('Höchstens zehn Menüs pro Tag', (select jsonb_array_length(pg_temp.menus(8)) = 10));
delete from public.recipes where title like 'Vorrat %';
select pg_temp.change(pg_temp.menu(9, 'rs', 'true') || pg_temp.menu(9, 'rc', 'true'));
-- Besitz geht über, wenn die einladende Person selbst geht
with l as (insert into public.share_links (kind, plan_id) select 'plan', (public.my_plan() ->> 'id')::uuid returning token) insert into t_ids select 'lq', token from l;
select pg_temp.act_as('dino');
select pg_temp.change(pg_temp.menu(6, 'rs', 'true'));
select pg_temp.check('Unsichtbares Rezept auch als weiteres Menü nicht', (select pg_temp.menus(6) is null));
select pg_temp.change(pg_temp.menu(3, 'rd', 'true'));
select public.accept_share_link(v) from t_ids where k = 'lq';
select pg_temp.act_as('cora');
select pg_temp.check('Beim Beitreten bleiben beide Menüs, belegte Tage bekommen nichts dazu', (select pg_temp.menus(9) = jsonb_build_array(pg_temp.id('rs'), pg_temp.id('rc')) and pg_temp.menus(3) = jsonb_build_array(pg_temp.id('rd'))));
select public.leave_plan();
select pg_temp.check('Mehrere Menüs kommen beim Trennen mit', (select pg_temp.menus(9) = jsonb_build_array(pg_temp.id('rs'), pg_temp.id('rc'))));
select pg_temp.act_as('dino');
select pg_temp.check('Beide Menüs bleiben beim Trennen', (select pg_temp.menus(9) = jsonb_build_array(pg_temp.id('rs'), pg_temp.id('rc'))));
select pg_temp.check('Cora geht, der Plan gehört jetzt Dino', (select p ->> 'owner' = pg_temp.id('dino')::text and jsonb_array_length(p -> 'members') = 1 from public.my_plan() p));
select pg_temp.act_as('cora');
delete from public.recipes where title in ('Coras Curry', 'Coras Suppe');

select pg_temp.act_as('anna');
-- Freigabe beenden
delete from public.cookbook_members where cookbook_id = pg_temp.id('c1') and user_id = pg_temp.id('beat');
delete from public.collection_shares where member_id = pg_temp.id('cora');
select pg_temp.act_as('beat');
select pg_temp.check('Beat sieht nach dem Entfernen nichts mehr', (select count(*) = 0 from public.recipes));
select pg_temp.check('Beat sieht auch das Bild nicht mehr', (select count(*) = 0 from storage.objects));
select pg_temp.act_as('cora');
select pg_temp.check('Cora sieht nach dem Entfernen nichts mehr', (select count(*) = 0 from public.recipes));

-- ---------------------------------------------------------------- Nur ansehen, Fassungen, Einladung, Konto löschen
reset role;
insert into t_ids select n, gen_random_uuid()::text from unnest(array['eva','finn','gabi']) n;
insert into auth.users (id, email, raw_user_meta_data, invited_at)
  select v::uuid, k || '-test@example.invalid', jsonb_build_object('display_name', initcap(k)), now() from t_ids where k in ('eva','finn','gabi');
create function pg_temp.link(k text, kind text, edit boolean, book uuid default null, recipe uuid default null) returns void language sql as $$
  with l as (insert into public.share_links (kind, can_edit, cookbook_id, recipe_id) values (kind, edit, book, recipe) returning token) insert into t_ids select k, token from l $$;
create function pg_temp.take(k text) returns jsonb language sql as $$ select public.accept_share_link(v) from t_ids where t_ids.k = take.k $$;
set local role authenticated;
select pg_temp.act_as('eva');
with r as (insert into public.recipes (title, steps) values ('Evas Suppe', '["Kochen"]') returning id) insert into t_ids select 'e1', id from r;
with r as (insert into public.recipes (title) values ('Evas Kuchen') returning id) insert into t_ids select 'e2', id from r;
with c as (insert into public.cookbooks (id, name) values (gen_random_uuid(), 'Evas Buch') returning id) insert into t_ids select 'eb', id from c;
insert into public.cookbook_recipes (cookbook_id, recipe_id) values (pg_temp.id('eb'), pg_temp.id('e2'));
select pg_temp.link('lv', 'recipe', false, null, pg_temp.id('e1')), pg_temp.link('le', 'recipe', true, null, pg_temp.id('e1')), pg_temp.link('lb', 'cookbook', false, pg_temp.id('eb'));

select pg_temp.act_as('finn');
select pg_temp.check('Vorschau sagt: nur ansehen', (select not (public.peek_share_link(v) ->> 'can_edit')::boolean from t_ids where k = 'lv'));
select pg_temp.take('lv'), pg_temp.take('lb');
select pg_temp.check('Finn sieht Rezept und Kochbuch', (select count(*) = 2 from public.recipes));
select pg_temp.denied('Nur ansehen: Rezept ändern', format('update public.recipes set title = ''x'' where id = %L', pg_temp.id('e1')));
select pg_temp.denied('Nur ansehen: Rezept im Kochbuch ändern', format('update public.recipes set title = ''x'' where id = %L', pg_temp.id('e2')));
select pg_temp.denied('Nur ansehen: Rezept aus dem Kochbuch nehmen', format('delete from public.cookbook_recipes where recipe_id = %L', pg_temp.id('e2')));
with r as (insert into public.recipes (title) values ('Finns Brot') returning id) insert into t_ids select 'f1', id from r;
select pg_temp.denied('Nur ansehen: eigenes Rezept hineinlegen', format('insert into public.cookbook_recipes values (%L, %L)', pg_temp.id('eb'), pg_temp.id('f1')));
select pg_temp.denied('Eigenes Recht erhöhen (Rezept)', 'update public.recipe_shares set can_edit = true');
select pg_temp.denied('Eigenes Recht erhöhen (Kochbuch)', 'update public.cookbook_members set role = ''editor'' where user_id = auth.uid()');
select pg_temp.take('le');
select pg_temp.check('Zweiter Link hebt die Einschränkung nicht auf', (select not can_edit from public.recipe_shares));
insert into public.ratings (recipe_id, value) values (pg_temp.id('e1'), 8);
insert into public.recipe_entries (recipe_id, body) values (pg_temp.id('e1'), 'Fein');
insert into storage.objects (bucket_id, name) values ('recipe-images', pg_temp.id('e1') || '/finn.jpg');
select pg_temp.check('Nur ansehen: bewerten und Bemerkung mit Foto gehen', true);
select pg_temp.check('Nur ansehen: keine früheren Fassungen', (select count(*) = 0 from public.recipe_versions));

select pg_temp.act_as('eva');
insert into storage.objects (bucket_id, name) values ('recipe-images', pg_temp.id('e1') || '/eva.jpg');
select pg_temp.act_as('finn');
select pg_temp.denied('Nur ansehen: fremdes Bild löschen', format('delete from storage.objects where name = %L', pg_temp.id('e1') || '/eva.jpg'));
delete from storage.objects where name = pg_temp.id('e1') || '/finn.jpg';
select pg_temp.check('Eigenes Foto löschen geht', (select count(*) = 1 from storage.objects where name like pg_temp.id('e1') || '/%'));

select pg_temp.act_as('eva');
update public.recipe_shares set can_edit = true where recipe_id = pg_temp.id('e1');
update public.cookbook_members set role = 'editor' where user_id = pg_temp.id('finn');
select pg_temp.denied('Jemanden zum Besitzer machen', format('update public.cookbook_members set role = ''owner'' where user_id = %L', pg_temp.id('finn')));
select pg_temp.denied('Sich selbst herabstufen', format('update public.cookbook_members set role = ''viewer'' where user_id = %L', pg_temp.id('eva')));
select pg_temp.act_as('finn');
update public.recipes set title = 'Suppe von Finn', vegan = true where id = pg_temp.id('e1');
update public.recipes set title = 'Kuchen von Finn' where id = pg_temp.id('e2');
insert into public.cookbook_recipes values (pg_temp.id('eb'), pg_temp.id('f1'));
select pg_temp.check('Mit Recht: ändern und hineinlegen', (select count(*) = 3 from public.recipes where title like '%Finn%'));

-- Fassungen
select pg_temp.check('Frühere Fassung bleibt, mit Urheberin', (select data ->> 'title' = 'Evas Suppe' and saved_by = pg_temp.id('eva') from public.recipe_versions where recipe_id = pg_temp.id('e1')));
update public.recipes set image_path = pg_temp.id('e1') || '/eva.jpg' where id = pg_temp.id('e1');
select pg_temp.check('Nur ein neues Bild ist keine neue Fassung', (select count(*) = 1 from public.recipe_versions where recipe_id = pg_temp.id('e1')));
select pg_temp.denied('Fassungen fälschen', format('insert into public.recipe_versions (recipe_id, saved_at, data) values (%L, now(), ''{}'')', pg_temp.id('e1')));
select pg_temp.denied('Fassungen löschen', 'delete from public.recipe_versions');
do $$ begin for i in 1..25 loop update public.recipes set title = 'Suppe ' || i where id = pg_temp.id('e1'); end loop; end $$;
select pg_temp.check('Höchstens 20 Fassungen, die neusten', (select count(*) = 20 and max(data ->> 'title') filter (where data ->> 'title' = 'Suppe 24') is not null from public.recipe_versions where recipe_id = pg_temp.id('e1')));

-- Gemeinsamer Plan: eingeplante Rezepte nur ansehen
select pg_temp.act_as('gabi');
insert into t_ids select 'gplan', public.my_plan() ->> 'id';
with r as (insert into public.recipes (title) values ('Gabis Curry') returning id) insert into t_ids select 'gcurry', id from r;
with l as (insert into public.share_links (kind, plan_id) values ('plan', pg_temp.id('gplan')) returning token) insert into t_ids select 'lplan', token from l;
select public.change_plan(pg_temp.id('gplan'), jsonb_build_array(jsonb_build_object('k', 'menu', 'id', current_date::text || ' ' || pg_temp.id('gcurry')::text, 'v', true)));
select pg_temp.act_as('eva');
select pg_temp.take('lplan');
select pg_temp.check('Eingeplantes Rezept ist sichtbar', (select count(*) = 1 from public.recipes where id = pg_temp.id('gcurry')));
select pg_temp.denied('Eingeplantes Rezept ändern', format('update public.recipes set title = ''x'' where id = %L', pg_temp.id('gcurry')));

-- Konten
reset role;
do $$ begin
  insert into auth.users (email) values ('fremd-test@example.invalid');
  raise exception 'FEHLER: Konto ohne Einladung';
exception when insufficient_privilege then raise notice 'ok   Konto ohne Einladung wird abgelehnt';
end $$;
insert into auth.users (email, raw_user_meta_data) select 'gast-test@example.invalid', jsonb_build_object('display_name', 'Gast', 'invite', v) from t_ids where k = 'lv';
select pg_temp.check('Konto mit Einladung, der Link wird nicht gespeichert', (select not raw_user_meta_data ? 'invite' from auth.users where email = 'gast-test@example.invalid'));
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select pg_temp.check('Ohne Login: erfundener Link öffnet die Registrierung nicht', (select not public.signup_open('x') and not public.signup_open()));
select pg_temp.check('Ohne Login: nur Zahlen zur Gesundheit', (select public.health() ? 'errors'));
select pg_temp.denied('Ohne Login Fehler melden', 'select public.report_error(''x'')');
select pg_temp.denied('Ohne Login Konto löschen', 'select public.delete_account()');
reset role;
select pg_temp.check('Ohne Login sind genau 2 interne Funktionen erreichbar', (select count(*) = 2 from pg_proc p where pronamespace = 'private'::regnamespace and has_function_privilege('anon', p.oid, 'execute')));
select pg_temp.check('Gültiger Link öffnet die Registrierung', (select private.signup_open(v) from t_ids where k = 'lv'));

-- Fehlerprotokoll
set local role authenticated;
select pg_temp.act_as('eva');
do $$ begin for i in 1..25 loop perform public.report_error('Kaputt', '/woche', '1', 'Test'); end loop; end $$;
select pg_temp.denied('Fehlerprotokoll lesen', 'select * from private.app_errors');
reset role;
select pg_temp.check('Höchstens 20 Meldungen pro Person und Tag', (select count(*) = 20 from private.app_errors where user_id = pg_temp.id('eva')));

-- Konto löschen: Eva ist mit Gabi im Plan
set local role authenticated;
select pg_temp.act_as('eva');
select public.delete_account();
reset role;
select pg_temp.check('Evas Konto, Rezepte und Bücher sind weg', (select not exists (select 1 from auth.users where id = pg_temp.id('eva')) and not exists (select 1 from public.recipes where owner_id = pg_temp.id('eva'))
  and not exists (select 1 from public.cookbooks where owner_id = pg_temp.id('eva')) and not exists (select 1 from public.plans where owner_id = pg_temp.id('eva'))));
select pg_temp.check('Finns Rezept und Gabis Plan bleiben', (select exists (select 1 from public.recipes where id = pg_temp.id('f1')) and exists (select 1 from public.plans where id = pg_temp.id('gplan') and owner_id = pg_temp.id('gabi'))));
set local role authenticated;

-- Abgelaufene Links
reset role;
update public.share_links set expires_at = now() - interval '1 minute';
set local role authenticated;
select pg_temp.act_as('cora');
select pg_temp.check('Abgelaufene Einladung hat keine Vorschau', (select public.peek_share_link(v) is null from t_ids where k = 'l2'));
do $$ begin
  perform public.accept_share_link((select v from t_ids where k = 'l2'));
  raise exception 'FEHLER: abgelaufener Link wurde angenommen';
exception when no_data_found then raise notice 'ok   Abgelaufener Link wird abgelehnt';
end $$;

-- Kontingent
select pg_temp.check('40 Foto-Importe pro Tag erlaubt', (select bool_and(public.use_import_quota('photo')) from generate_series(1, 40)));
select pg_temp.check('Der 41. wird abgelehnt', not public.use_import_quota('photo'));
reset role;
insert into private.import_events (user_id, kind) select pg_temp.id('dino'), 'photo' from generate_series(1, 80);
set local role authenticated;
select pg_temp.act_as('finn');
select pg_temp.check('Tageslimit für alle zusammen', not public.use_import_quota('photo') and public.use_import_quota('link'));

-- Ohne Login
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select pg_temp.denied('Ohne Login Rezepte lesen', 'select * from public.recipes');
select pg_temp.denied('Ohne Login Plan lesen', 'select public.my_plan()');
select pg_temp.denied('Ohne Login Einladung lesen', 'select public.peek_share_link(''x'')');
reset role;
rollback;
