-- Saison von Hand. null: aus den Zutaten abgeleitet, leere Liste: immer
alter table public.recipes add column seasons text[]
  check (seasons <@ array['fruehling', 'sommer', 'herbst', 'winter']::text[]);
grant insert (seasons), update (seasons) on public.recipes to authenticated;
