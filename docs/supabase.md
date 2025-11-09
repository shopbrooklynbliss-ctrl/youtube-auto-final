# Supabase: YouTube Tokens Storage

Create a dedicated table for storing YouTube OAuth tokens server-side. Use the service role key on the server so that tokens are never exposed to the client.

## SQL

```sql
-- Create table to store per-user YouTube tokens
create table if not exists public.youtube_tokens (
  user_id uuid primary key references auth.users(id) on delete cascade,
  youtube_access_token text,
  youtube_refresh_token text,
  youtube_token_expiry timestamptz,
  channel_title text,
  updated_at timestamptz default now()
);

-- Enable RLS; do not add any policies so only service role can access
alter table public.youtube_tokens enable row level security;
```

With RLS enabled and no read/write policies, only the Supabase service role (`SUPABASE_SERVICE_ROLE_KEY`) can access this table from server-side code.

## Optional encryption

For additional protection, you can encrypt the token columns using `pgcrypto`:

```sql
-- Example using pgcrypto; store encrypted blobs
-- Requires setting an app-level key: alter system set app.encryption_key = '<your-key>';

-- When inserting:
-- insert into public.youtube_tokens (user_id, youtube_access_token, youtube_refresh_token)
-- values (
--   '<uuid>',
--   pgp_sym_encrypt('<access_token>', current_setting('app.encryption_key')),
--   pgp_sym_encrypt('<refresh_token>', current_setting('app.encryption_key'))
-- );

-- When selecting:
-- select pgp_sym_decrypt(youtube_access_token::bytea, current_setting('app.encryption_key')) as youtube_access_token
-- from public.youtube_tokens where user_id = '<uuid>';
```

If you implement encryption, keep the decrypt/insert logic on the server using the service role client only.

---

# Supabase: Generated Videos Storage and RLS

## Storage Bucket

Create a storage bucket named `generated-videos`. For simplest public viewing, set it to public. Alternatively, keep it private and serve signed URLs.

```sql
-- Create bucket (run in Supabase SQL editor)
-- Note: UI typically handles this, but SQL example for reference
-- select storage.create_bucket('generated-videos', public := true);
```

If you prefer private bucket, set `public := false` and use server-generated signed URLs.

## Videos Table

```sql
create table if not exists public.videos (
  id uuid primary key,
  user_id uuid references auth.users(id) on delete cascade,
  prompt text,
  title text,
  video_url text,
  storage_path text,
  status text check (status in ('generated','uploading','uploaded','failed')) default 'generated',
  youtube_video_id text,
  youtube_url text,
  created_at timestamptz default now()
);

alter table public.videos enable row level security;
```

## RLS Policies (Client-safe)

These policies allow authenticated users to read and manage only their own rows.

```sql
-- Select own videos
create policy "select own videos" on public.videos
  for select using (auth.uid() = user_id);

-- Insert own videos (if you want client-side inserts)
create policy "insert own videos" on public.videos
  for insert with check (auth.uid() = user_id);

-- Update own videos (optional)
create policy "update own videos" on public.videos
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Delete own videos (optional)
create policy "delete own videos" on public.videos
  for delete using (auth.uid() = user_id);
```

If you keep all writes server-side (service role), you can skip insert/update/delete policies and only add the select policy for client reads. SSR listing in Next.js can also use the service role for reads without client policies.

---

# Supabase: Cron Jobs Logging

Create a table to track automated cron job runs for debugging and monitoring.

## SQL

```sql
create table if not exists public.cron_jobs (
  id uuid primary key default gen_random_uuid(),
  job_type text not null, -- e.g., 'auto_video_generation'
  status text check (status in ('started','success','failed')),
  started_at timestamptz default now(),
  completed_at timestamptz,
  details jsonb,
  error text
);

-- Enable RLS; server-side only writes, optional client reads
alter table public.cron_jobs enable row level security;

-- Optional: allow admins to view logs
-- create policy "select cron logs" on public.cron_jobs for select using (true);
```

The scheduler will insert a row when a job starts and update it with completion status, results, and any errors.

### Scheduler Upload Authentication

To allow the scheduler to trigger YouTube uploads securely, set a server-only secret and base URL in your environment:

```env
CRON_SERVICE_KEY=replace-with-strong-secret
CRON_UPLOAD_BASE_URL=http://localhost:3002
```

The upload API (`/api/upload-youtube`) accepts a header `x-cron-key: $CRON_SERVICE_KEY` and a JSON body containing `userId` and `storagePath`. When the header matches, the route runs server-side for the specified user without relying on browser session cookies.