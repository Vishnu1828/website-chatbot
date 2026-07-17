-- Website chatbot schema (Postgres + pgvector)
-- Run this once against your database (see scripts/db-init.js or paste into the Supabase SQL editor).
--
-- NOTE: the vector(1024) dimension must match EMBED_DIM in .env and the
-- embedding model's output size. gemini-embedding-001 is requested at 1024 dims.

create extension if not exists vector;

-- A source document = one crawled page or one manual upload.
create table if not exists documents (
  id          bigint generated always as identity primary key,
  site_id     text        not null default 'default',
  url         text,
  title       text,
  source      text        not null default 'crawl',   -- 'crawl' | 'manual'
  created_at  timestamptz not null default now()
);

-- A chunk = a slice of a document, with its embedding vector.
create table if not exists chunks (
  id           bigint generated always as identity primary key,
  document_id  bigint      not null references documents(id) on delete cascade,
  site_id      text        not null default 'default',
  content      text        not null,
  embedding    vector(1024) not null,
  created_at   timestamptz not null default now()
);

-- Approximate-nearest-neighbour index for fast cosine search.
-- (Uses cosine distance operator <=> at query time.)
create index if not exists chunks_embedding_idx
  on chunks using hnsw (embedding vector_cosine_ops);

create index if not exists chunks_site_idx on chunks (site_id);

-- Captured leads (demo requests / info requests).
create table if not exists leads (
  id          bigint generated always as identity primary key,
  site_id     text        not null default 'default',
  name        text        not null,
  email       text        not null,
  message     text,
  intent      text,                                   -- e.g. 'demo' | 'info'
  created_at  timestamptz not null default now()
);
