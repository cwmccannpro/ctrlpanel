-- Read: private book files, position and bookmarks.
create table if not exists public.read_books (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 250),
  author text not null default '' check (char_length(author) <= 250),
  format text not null check (format in ('epub', 'pdf', 'txt')),
  file_name text not null check (char_length(file_name) between 1 and 500),
  file_size integer not null check (file_size between 1 and 52428800),
  cover boolean not null default false,
  location text check (char_length(location) <= 4000),
  progress double precision not null default 0 check (progress between 0 and 1),
  finished boolean not null default false,
  deleting boolean not null default false,
  created_at timestamptz not null default now(),
  last_read_at timestamptz,
  unique (id, user_id)
);

create table if not exists public.read_bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  book_id uuid not null,
  location text not null check (char_length(location) between 1 and 4000),
  label text not null check (char_length(label) between 1 and 250),
  note text not null default '' check (char_length(note) <= 2000),
  created_at timestamptz not null default now(),
  foreign key (book_id, user_id) references public.read_books(id, user_id) on delete cascade
);

create index if not exists read_books_owner_created on public.read_books (user_id, created_at desc);
create index if not exists read_bookmarks_owner_book on public.read_bookmarks (user_id, book_id, created_at);

do $$ declare t text; begin
  foreach t in array array['read_books', 'read_bookmarks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
  end loop;
end $$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('reading-library', 'reading-library', false, 52428800,
  array['application/epub+zip', 'application/pdf', 'text/plain', 'image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "own reading files" on storage.objects;
create policy "own reading files" on storage.objects for all to authenticated
  using (bucket_id = 'reading-library' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'reading-library' and (storage.foldername(name))[1] = (select auth.uid())::text);
