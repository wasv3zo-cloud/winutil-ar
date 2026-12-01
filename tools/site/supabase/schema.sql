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
