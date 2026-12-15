-- CircularDebt schema. Run once in the Supabase SQL editor.
-- Tables are locked; the browser only calls the RPC functions at the bottom.

create schema if not exists app_private;

create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  secret text not null unique,
  name text not null check (length(trim(name)) > 0),
  created_at timestamptz not null default now()
);
create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  bank_bin text,
  bank_account text,
  bank_account_name text
);
alter table public.members add column if not exists bank_bin text;
alter table public.members add column if not exists bank_account text;
alter table public.members add column if not exists bank_account_name text;
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  parent_id uuid references public.categories(id) on delete restrict
);
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  kind text not null check (kind in ('expense','loan','repayment')),
  payer_id uuid not null references public.members(id) on delete restrict,
  amount bigint not null check (amount > 0),
  category_id uuid references public.categories(id) on delete restrict,
  note text not null default '',
  date date not null,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
alter table public.transactions add column if not exists deleted_at timestamptz;
create table if not exists public.shares (
  transaction_id uuid not null references public.transactions(id) on delete cascade,
  member_id uuid not null references public.members(id) on delete restrict,
  amount bigint not null check (amount > 0),
  primary key (transaction_id, member_id)
);

-- If these fail, rename the existing duplicates first.
create unique index if not exists members_name_uq on public.members (group_id, lower(trim(name)));
create unique index if not exists categories_name_uq on public.categories (group_id, parent_id, lower(trim(name))) nulls not distinct;

alter table public.groups enable row level security;
alter table public.members enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.shares enable row level security;
revoke all on public.groups, public.members, public.categories, public.transactions, public.shares from anon, authenticated;
revoke all on schema app_private from anon, authenticated;

-- Resolve a secret to a group id or fail.
create or replace function app_private.gid(p_secret text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare g uuid;
begin
  select id into g from public.groups where secret = p_secret;
  if g is null then raise exception 'Không tìm thấy nhóm'; end if;
  return g;
end $$;

create or replace function public.create_group(p_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare s text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
begin
  insert into public.groups(secret, name) values (s, trim(p_name));
  return s;
end $$;

create or replace function public.get_group(p_secret text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g public.groups;
begin
  select * into g from public.groups where secret = p_secret;
  if g.id is null then return null; end if;
  return jsonb_build_object(
    'name', g.name,
    'members', coalesce((select jsonb_agg(jsonb_build_object(
        'id', id, 'name', name, 'bankBin', bank_bin, 'bankAccount', bank_account, 'bankAccountName', bank_account_name
      ) order by name) from public.members where group_id = g.id), '[]'),
    'categories', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'parentId', parent_id) order by name) from public.categories where group_id = g.id), '[]'),
    'transactions', coalesce((select jsonb_agg(jsonb_build_object(
        'id', t.id, 'kind', t.kind, 'payerId', t.payer_id, 'amount', t.amount, 'categoryId', t.category_id,
        'note', t.note, 'date', t.date, 'createdAt', t.created_at,
        'shares', coalesce((select jsonb_agg(jsonb_build_object('memberId', s.member_id, 'amount', s.amount)) from public.shares s where s.transaction_id = t.id), '[]')
      ) order by t.date desc, t.created_at desc) from public.transactions t where t.group_id = g.id and t.deleted_at is null), '[]'),
    'deletedTransactions', coalesce((select jsonb_agg(jsonb_build_object(
        'id', t.id, 'kind', t.kind, 'payerId', t.payer_id, 'amount', t.amount, 'categoryId', t.category_id,
        'note', t.note, 'date', t.date, 'createdAt', t.created_at, 'deletedAt', t.deleted_at,
        'shares', coalesce((select jsonb_agg(jsonb_build_object('memberId', s.member_id, 'amount', s.amount)) from public.shares s where s.transaction_id = t.id), '[]')
      ) order by t.deleted_at desc) from public.transactions t where t.group_id = g.id and t.deleted_at is not null and t.deleted_at > now() - interval '30 days'), '[]'));
end $$;

create or replace function public.add_member(p_secret text, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.members(group_id, name) values (app_private.gid(p_secret), trim(p_name));
end $$;

create or replace function public.update_member_bank(p_secret text, p_id uuid, p_bank_bin text, p_bank_account text, p_bank_account_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.members
  set bank_bin = nullif(trim(coalesce(p_bank_bin, '')), ''),
      bank_account = nullif(regexp_replace(coalesce(p_bank_account, ''), '\s+', '', 'g'), ''),
      bank_account_name = nullif(trim(coalesce(p_bank_account_name, '')), '')
  where id = p_id and group_id = app_private.gid(p_secret);
end $$;

create or replace function public.delete_member(p_secret text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare g uuid := app_private.gid(p_secret);
begin
  if exists (select 1 from public.transactions where group_id = g and payer_id = p_id)
     or exists (select 1 from public.shares s join public.transactions t on t.id = s.transaction_id where t.group_id = g and s.member_id = p_id) then
    raise exception 'Thành viên đã có giao dịch, không xóa được';
  end if;
  delete from public.members where id = p_id and group_id = g;
end $$;

create or replace function public.add_category(p_secret text, p_name text, p_parent uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare g uuid := app_private.gid(p_secret); nid uuid;
begin
  if p_parent is not null and not exists (select 1 from public.categories where id = p_parent and group_id = g and parent_id is null) then
    raise exception 'Loại cha không hợp lệ (chỉ có 2 cấp)';
  end if;
  insert into public.categories(group_id, name, parent_id) values (g, trim(p_name), p_parent) returning id into nid;
  return nid;
end $$;

create or replace function public.rename_category(p_secret text, p_id uuid, p_name text, p_parent uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare g uuid := app_private.gid(p_secret);
begin
  if p_parent is not null then
    if p_parent = p_id or not exists (select 1 from public.categories where id = p_parent and group_id = g and parent_id is null) then
      raise exception 'Loại cha không hợp lệ (chỉ có 2 cấp)';
    end if;
    if exists (select 1 from public.categories where parent_id = p_id) then
      raise exception 'Loại này đang có loại con, không thể đặt làm loại con';
    end if;
  end if;
  update public.categories set name = trim(p_name), parent_id = p_parent where id = p_id and group_id = g;
end $$;

create or replace function public.delete_category(p_secret text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare g uuid := app_private.gid(p_secret);
begin
  if exists (select 1 from public.transactions where group_id = g and category_id = p_id)
     or exists (select 1 from public.categories where group_id = g and parent_id = p_id) then
    raise exception 'Loại đã có giao dịch hoặc loại con, không xóa được';
  end if;
  delete from public.categories where id = p_id and group_id = g;
end $$;

-- p_tx: {id?, kind, payerId, amount, categoryId, note, date, shares:[{memberId, amount}]}
create or replace function public.save_transaction(p_secret text, p_tx jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  g uuid := app_private.gid(p_secret);
  tid uuid := nullif(p_tx->>'id', '')::uuid;
  amt bigint := (p_tx->>'amount')::bigint;
  payer uuid := (p_tx->>'payerId')::uuid;
  cat uuid := nullif(p_tx->>'categoryId', '')::uuid;
  k text := p_tx->>'kind';
  total bigint;
  n int;
begin
  if amt is null or amt <= 0 then raise exception 'Số tiền phải lớn hơn 0'; end if;
  if k not in ('expense','loan','repayment') then raise exception 'Loại giao dịch không hợp lệ'; end if;
  if k <> 'expense' and cat is not null then raise exception 'Chỉ khoản chi chung mới có loại chi'; end if;
  if not exists (select 1 from public.members where id = payer and group_id = g) then raise exception 'Người trả không thuộc nhóm'; end if;
  if cat is not null and not exists (select 1 from public.categories where id = cat and group_id = g) then raise exception 'Loại chi không thuộc nhóm'; end if;
  select coalesce(sum((s->>'amount')::bigint), 0), count(*) into total, n from jsonb_array_elements(p_tx->'shares') s;
  if k <> 'expense' and (n <> 1 or (p_tx->'shares'->0->>'memberId')::uuid = payer) then
    raise exception 'Cho mượn/trả nợ cần đúng một người khác người trả';
  end if;
  if n = 0 or total <> amt then raise exception 'Tổng phần chia (%) phải bằng số tiền (%)', total, amt; end if;
  if exists (select 1 from jsonb_array_elements(p_tx->'shares') s
             where (s->>'amount')::bigint <= 0
                or not exists (select 1 from public.members m where m.id = (s->>'memberId')::uuid and m.group_id = g)) then
    raise exception 'Phần chia không hợp lệ';
  end if;
  if (select count(distinct s->>'memberId') from jsonb_array_elements(p_tx->'shares') s) <> n then
    raise exception 'Một người xuất hiện hai lần trong phần chia';
  end if;
  if tid is null then
    insert into public.transactions(group_id, kind, payer_id, amount, category_id, note, date)
    values (g, k, payer, amt, cat, coalesce(p_tx->>'note', ''), (p_tx->>'date')::date) returning id into tid;
  else
    update public.transactions set kind = k, payer_id = payer, amount = amt, category_id = cat,
      note = coalesce(p_tx->>'note', ''), date = (p_tx->>'date')::date where id = tid and group_id = g and deleted_at is null;
    if not found then raise exception 'Không tìm thấy giao dịch'; end if;
    delete from public.shares where transaction_id = tid;
  end if;
  insert into public.shares(transaction_id, member_id, amount)
  select tid, (s->>'memberId')::uuid, (s->>'amount')::bigint from jsonb_array_elements(p_tx->'shares') s;
end $$;

create or replace function public.delete_transaction(p_secret text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.transactions set deleted_at = now()
  where id = p_id and group_id = app_private.gid(p_secret) and deleted_at is null;
end $$;

create or replace function public.restore_transaction(p_secret text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.transactions set deleted_at = null
  where id = p_id and group_id = app_private.gid(p_secret) and deleted_at is not null;
end $$;

create or replace function public.purge_transaction(p_secret text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.transactions
  where id = p_id and group_id = app_private.gid(p_secret) and deleted_at is not null;
end $$;

revoke execute on all functions in schema public from public;
grant execute on function
  public.create_group(text), public.get_group(text), public.add_member(text, text), public.update_member_bank(text, uuid, text, text, text), public.delete_member(text, uuid),
  public.add_category(text, text, uuid), public.rename_category(text, uuid, text, uuid), public.delete_category(text, uuid),
  public.save_transaction(text, jsonb), public.delete_transaction(text, uuid), public.restore_transaction(text, uuid), public.purge_transaction(text, uuid)
to anon;
