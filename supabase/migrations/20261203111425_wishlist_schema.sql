-- Wishlist database: items, their price history, and a private bucket for photos.
-- Every row and photo belongs to one (anonymous) user; row-level security keeps each list private.

create table public.items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  raw_input text,
  name text not null,
  brand text,
  category text not null default 'Other',
  description text,
  specs jsonb not null default '[]'::jsonb,
  image_path text,
  my_price numeric(12,2),
  quantity int not null default 1 check (quantity > 0),
  priority smallint not null default 2 check (priority between 1 and 3),
  status text not null default 'wish' check (status in ('wish','cart','bought')),
  live_low numeric(12,2),
  live_high numeric(12,2),
  live_avg numeric(12,2),
  live_currency text not null default 'INR',
  live_checked_at timestamptz,
  offers jsonb not null default '[]'::jsonb,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index items_user_idx on public.items(user_id, created_at desc);

create table public.price_history (
  id bigint generated always as identity primary key,
  item_id uuid not null references public.items(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  low numeric(12,2),
  avg numeric(12,2),
  high numeric(12,2),
  offer_count int not null default 0,
  checked_at timestamptz not null default now()
);
create index price_history_item_idx on public.price_history(item_id, checked_at);
create index price_history_user_idx on public.price_history(user_id);

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;
create trigger items_touch before update on public.items
for each row execute function public.touch_updated_at();

alter table public.items enable row level security;
alter table public.price_history enable row level security;

create policy "own items select" on public.items for select to authenticated using ((select auth.uid()) = user_id);
create policy "own items insert" on public.items for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own items update" on public.items for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own items delete" on public.items for delete to authenticated using ((select auth.uid()) = user_id);

create policy "own history select" on public.price_history for select to authenticated using ((select auth.uid()) = user_id);
create policy "own history insert" on public.price_history for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own history delete" on public.price_history for delete to authenticated using ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('item-images', 'item-images', false, 10485760, array['image/jpeg','image/png','image/webp','image/heic','image/heif','image/gif'])
on conflict (id) do nothing;

create policy "own images read" on storage.objects for select to authenticated
  using (bucket_id = 'item-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own images insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'item-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own images update" on storage.objects for update to authenticated
  using (bucket_id = 'item-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own images delete" on storage.objects for delete to authenticated
  using (bucket_id = 'item-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
