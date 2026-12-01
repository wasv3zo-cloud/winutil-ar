-- قاعدة بيانات موقع WinUtil العربي على Supabase
-- تُنفَّذ مرة واحدة في محرر SQL. لا تحتاج أي مفتاح سري في الموقع:
-- الزائر لا يصل إلى الجداول مباشرة، بل إلى ثلاث دوال فقط تتحقق من المدخلات.

-- ===== 1. الإعدادات المحفوظة (روابط مختصرة) =====
-- المعرّف مشتق من محتوى الإعداد نفسه، فالإعداد المكرر لا يُنشئ صفًا جديدًا.
create table if not exists public.configs (
  id         text primary key check (id ~ '^[a-f0-9]{10}$'),
  keys       text[] not null check (cardinality(keys) between 1 and 400),
  created_at timestamptz not null default now()
);
alter table public.configs enable row level security;   -- بلا سياسات = لا وصول مباشر للزوار

-- ===== 2. إحصاءات مجهولة الهوية =====
-- لا يُحفظ عنوان IP ولا أي معرّف للزائر: نوع الحدث والعناصر والوقت فقط.
create table if not exists public.events (
  id         bigint generated always as identity primary key,
  kind       text not null check (kind in ('copy_full', 'copy_short', 'download', 'share')),
  keys       text[] not null default '{}' check (cardinality(keys) <= 400),
  created_at timestamptz not null default now()
);
alter table public.events enable row level security;
create index if not exists events_created_at on public.events (created_at);

-- مفتاح صالح: يبدأ بـ WPFInstall أو WPFTweaks وبعده حروف وأرقام فقط
create or replace function public._valid_keys(k text[]) returns text[]
language sql immutable as $$
  select coalesce(array_agg(distinct x order by x), '{}')
  from unnest(k) x
  where x ~ '^WPF(Install|Tweaks)[A-Za-z0-9_]{1,60}$'
$$;

-- يحفظ الإعداد ويعيد معرّفه القصير
create or replace function public.save_config(p_keys text[]) returns text
language plpgsql security definer set search_path = public as $$
declare
  k  text[] := public._valid_keys(p_keys);
  cid text;
begin
  if cardinality(k) = 0 or cardinality(k) > 400 then
    raise exception 'invalid config';
  end if;
  cid := left(encode(extensions.digest(array_to_string(k, ','), 'sha256'), 'hex'), 10);
  insert into public.configs (id, keys) values (cid, k) on conflict (id) do nothing;
  return cid;
end $$;

-- يسجّل حدثًا مجهول الهوية
create or replace function public.track(p_kind text, p_keys text[] default '{}') returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into public.events (kind, keys) values (p_kind, public._valid_keys(coalesce(p_keys, '{}')));
end $$;

-- يقرأ إعدادًا بمعرّفه. للقراءة فقط (stable) حتى يقبل طلب GET بسيطًا من PowerShell
create or replace function public.get_config(p_id text) returns text[]
language sql stable security definer set search_path = public as $$
  select keys from public.configs where id = p_id
$$;

-- الصلاحيات: الزائر المجهول ينفّذ الدوال الثلاث فقط
revoke all on public.configs, public.events from anon, authenticated;
revoke all on function public._valid_keys(text[]) from public, anon, authenticated;
revoke all on function public.save_config(text[]), public.track(text, text[]), public.get_config(text) from public;
grant execute on function public.save_config(text[]), public.track(text, text[]), public.get_config(text) to anon, authenticated;

-- ===== 3. عرض للإحصاءات (للمالك من لوحة Supabase) =====
create or replace view public.stats_top_items with (security_invoker = true) as
  select x as item, count(*) as times
  from public.events, unnest(keys) x
  where kind in ('copy_full', 'copy_short', 'download')
  group by x order by times desc;
revoke all on public.stats_top_items from anon, authenticated;

-- ===== 4. إعدادات المستخدمين المسجّلين =====
-- كل مستخدم يرى ويعدّل صفوفه فقط (auth.uid())، ولا يصل غيره إليها.
create table if not exists public.user_configs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 60),
  keys       text[] not null check (cardinality(keys) between 1 and 400),
  created_at timestamptz not null default now()
);
create index if not exists user_configs_user on public.user_configs (user_id, created_at desc);
alter table public.user_configs enable row level security;

drop policy if exists "own rows: read" on public.user_configs;
drop policy if exists "own rows: insert" on public.user_configs;
drop policy if exists "own rows: delete" on public.user_configs;
-- الحساب المحظور (Ban) أو المحذوف يُمنع فورًا، حتى لو بقي رمز جلسته صالحًا حتى انتهائه
create or replace function public.is_active_user() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users u
                 where u.id = (select auth.uid()) and u.deleted_at is null
                   and (u.banned_until is null or u.banned_until <= now()))
$$;
revoke all on function public.is_active_user() from public, anon;
grant execute on function public.is_active_user() to authenticated;

-- حالة حساب المستخدم نفسه فقط، ليعرض الموقع سبب الطرد ومدة الحظر
create or replace function public.account_status() returns json
language sql stable security definer set search_path = '' as $$
  select case
    when u.id is null or u.deleted_at is not null then json_build_object('active', false, 'deleted', true)
    when u.banned_until > now() then json_build_object('active', false, 'banned_until', u.banned_until)
    else json_build_object('active', true)
  end
  from (select 1) one left join auth.users u on u.id = (select auth.uid())
$$;
revoke all on function public.account_status() from public, anon;
grant execute on function public.account_status() to authenticated;

create policy "own rows: read"   on public.user_configs for select to authenticated
  using ((select auth.uid()) = user_id and (select public.is_active_user()));
create policy "own rows: insert" on public.user_configs for insert to authenticated
  with check ((select auth.uid()) = user_id and (select public.is_active_user()));
create policy "own rows: delete" on public.user_configs for delete to authenticated
  using ((select auth.uid()) = user_id and (select public.is_active_user()));

-- المفاتيح تُنظَّف قبل الحفظ كما في الإعدادات المختصرة، وحد أقصى 50 إعدادًا لكل مستخدم
create or replace function public._user_configs_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.keys := public._valid_keys(new.keys);
  if cardinality(new.keys) = 0 then raise exception 'invalid config'; end if;
  if (select count(*) from public.user_configs where user_id = new.user_id) >= 50 then
    raise exception 'limit reached';
  end if;
  return new;
end $$;
drop trigger if exists user_configs_guard on public.user_configs;
create trigger user_configs_guard before insert on public.user_configs
  for each row execute function public._user_configs_guard();
revoke all on function public._user_configs_guard() from public, anon, authenticated;

revoke all on public.user_configs from anon, authenticated;
grant select, insert, delete on public.user_configs to authenticated;
