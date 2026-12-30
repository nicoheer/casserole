-- Vegetarisch von Hand. null: aus den Zutaten abgeleitet
alter table public.recipes add column vegetarian boolean;
grant insert (vegetarian), update (vegetarian) on public.recipes to authenticated;
