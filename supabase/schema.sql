create table if not exists public.books (
  id text primary key,
  slot integer not null,
  code text not null,
  title text not null default '',
  synopsis text not null default '',
  cover_url text,
  theme jsonb not null default '{}'::jsonb,
  published boolean not null default false
);

create table if not exists public.chapters (
  id bigserial primary key,
  book_id text not null references public.books(id) on delete cascade,
  position integer not null,
  title text not null default '',
  part text not null default '',
  body text not null default ''
);

alter table public.chapters add column if not exists part text not null default '';

create table if not exists public.filmstrip_frames (
  id bigserial primary key,
  book_id text not null references public.books(id) on delete cascade,
  position integer not null,
  image_url text not null default '',
  caption text not null default ''
);

alter table public.books enable row level security;
alter table public.chapters enable row level security;
alter table public.filmstrip_frames enable row level security;

drop policy if exists "public read published books" on public.books;
create policy "public read published books" on public.books
  for select using (published);
drop policy if exists "public read published chapters" on public.chapters;
create policy "public read published chapters" on public.chapters
  for select using (exists (
    select 1 from public.books where books.id = chapters.book_id and books.published
  ));
drop policy if exists "public read published frames" on public.filmstrip_frames;
create policy "public read published frames" on public.filmstrip_frames
  for select using (exists (
    select 1 from public.books where books.id = filmstrip_frames.book_id and books.published
  ));

-- The author UI gate is not security. Add write policies for authenticated author accounts separately.
