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
insert into auth.users (id, email, raw_user_meta_data)
  select v::uuid, k || '-test@example.invalid', jsonb_build_object('display_name', initcap(k)) from t_ids;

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

-- Freigabe beenden
delete from public.cookbook_members where cookbook_id = pg_temp.id('c1') and user_id = pg_temp.id('beat');
delete from public.collection_shares where member_id = pg_temp.id('cora');
select pg_temp.act_as('beat');
select pg_temp.check('Beat sieht nach dem Entfernen nichts mehr', (select count(*) = 0 from public.recipes));
select pg_temp.check('Beat sieht auch das Bild nicht mehr', (select count(*) = 0 from storage.objects));
select pg_temp.act_as('cora');
select pg_temp.check('Cora sieht nach dem Entfernen nichts mehr', (select count(*) = 0 from public.recipes));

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

-- Ohne Login
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select pg_temp.denied('Ohne Login Rezepte lesen', 'select * from public.recipes');
select pg_temp.denied('Ohne Login Einladung lesen', 'select public.peek_share_link(''x'')');
reset role;
rollback;
