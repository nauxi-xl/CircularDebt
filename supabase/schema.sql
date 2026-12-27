-- CircularDebt schema. Run once (or re-run safely) in the Supabase SQL editor.
-- Tables are locked; the browser only calls the RPC functions at the bottom.

create schema if not exists app_private;

create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  secret text not null unique,
  view_secret text unique,
  name text not null check (length(trim(name)) > 0),
  created_at timestamptz not null default now()
);
alter table public.groups add column if not exists view_secret text;
update public.groups
set view_secret = replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
where view_secret is null;
alter table public.groups alter column view_secret set not null;
create unique index if not exists groups_view_secret_uq on public.groups (view_secret);

create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  qr_image text,
  qr_payload text
);
alter table public.members add column if not exists qr_image text;
alter table public.members add column if not exists qr_payload text;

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
  deleted_at timestamptz,
  is_netting_settlement boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by_name text,
  itemized jsonb
);
alter table public.transactions add column if not exists deleted_at timestamptz;
alter table public.transactions add column if not exists is_netting_settlement boolean not null default false;
alter table public.transactions add column if not exists updated_at timestamptz not null default now();
alter table public.transactions add column if not exists updated_by_name text;
alter table public.transactions add column if not exists itemized jsonb;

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

-- Resolve an edit secret to a group id or fail.
create or replace function app_private.gid(p_secret text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare g uuid;
begin
  select id into g from public.groups where secret = p_secret;
  if g is null then raise exception 'Không tìm thấy nhóm hoặc bạn không có quyền chỉnh sửa'; end if;
  return g;
end $$;

-- Shared serializer for both edit and read-only group fetches.
create or replace function app_private.serialize_group(g public.groups, p_read_only boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  return jsonb_build_object(
    'name', g.name,
    'viewSecret', g.view_secret,
    'readOnly', p_read_only,
    'members', coalesce((select jsonb_agg(jsonb_build_object(
        'id', id, 'name', name, 'qrImage', qr_image, 'qrPayload', qr_payload
      ) order by name) from public.members where group_id = g.id), '[]'),
    'categories', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'parentId', parent_id) order by name) from public.categories where group_id = g.id), '[]'),
    'transactions', coalesce((select jsonb_agg(jsonb_build_object(
        'id', t.id, 'kind', t.kind, 'payerId', t.payer_id, 'amount', t.amount, 'categoryId', t.category_id,
        'note', t.note, 'date', t.date, 'createdAt', t.created_at,
        'isNettingSettlement', t.is_netting_settlement, 'updatedAt', t.updated_at, 'updatedByName', t.updated_by_name,
        'itemized', t.itemized,
        'shares', coalesce((select jsonb_agg(jsonb_build_object('memberId', s.member_id, 'amount', s.amount)) from public.shares s where s.transaction_id = t.id), '[]')
      ) order by t.date desc, t.created_at desc) from public.transactions t where t.group_id = g.id and t.deleted_at is null), '[]'),
    'deletedTransactions', case when p_read_only then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object(
        'id', t.id, 'kind', t.kind, 'payerId', t.payer_id, 'amount', t.amount, 'categoryId', t.category_id,
        'note', t.note, 'date', t.date, 'createdAt', t.created_at, 'deletedAt', t.deleted_at,
        'isNettingSettlement', t.is_netting_settlement, 'updatedAt', t.updated_at, 'updatedByName', t.updated_by_name,
        'itemized', t.itemized,
        'shares', coalesce((select jsonb_agg(jsonb_build_object('memberId', s.member_id, 'amount', s.amount)) from public.shares s where s.transaction_id = t.id), '[]')
      ) order by t.deleted_at desc) from public.transactions t where t.group_id = g.id and t.deleted_at is not null and t.deleted_at > now() - interval '30 days'), '[]') end
  );
end $$;

create or replace function public.create_group(p_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  nm text := trim(coalesce(p_name, ''));
  s text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  vs text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
begin
  if length(nm) < 1 or length(nm) > 100 then
    raise exception 'Tên nhóm phải từ 1 đến 100 ký tự';
  end if;
  insert into public.groups(secret, view_secret, name) values (s, vs, nm);
  return s;
end $$;

create or replace function public.get_group(p_secret text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g public.groups;
begin
  select * into g from public.groups where secret = p_secret;
  if g.id is null then return null; end if;
  return app_private.serialize_group(g, false);
end $$;

create or replace function public.get_group_readonly(p_view_secret text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g public.groups;
begin
  select * into g from public.groups where view_secret = p_view_secret;
  if g.id is null then return null; end if;
  return app_private.serialize_group(g, true);
end $$;

create or replace function public.rename_group(p_secret text, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare nm text := trim(coalesce(p_name, ''));
begin
  if length(nm) < 1 or length(nm) > 100 then
    raise exception 'Tên nhóm phải từ 1 đến 100 ký tự';
  end if;
  update public.groups set name = nm where id = app_private.gid(p_secret);
end $$;

create or replace function public.add_member(p_secret text, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  g uuid := app_private.gid(p_secret);
  nm text := trim(coalesce(p_name, ''));
  cnt int;
begin
  if length(nm) < 1 or length(nm) > 60 then
    raise exception 'Tên thành viên phải từ 1 đến 60 ký tự';
  end if;
  select count(*) into cnt from public.members where group_id = g;
  if cnt >= 60 then
    raise exception 'Mỗi nhóm tối đa 60 thành viên';
  end if;
  insert into public.members(group_id, name) values (g, nm);
end $$;

create or replace function public.rename_member(p_secret text, p_id uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  g uuid := app_private.gid(p_secret);
  nm text := trim(coalesce(p_name, ''));
begin
  if length(nm) < 1 or length(nm) > 60 then
    raise exception 'Tên thành viên phải từ 1 đến 60 ký tự';
  end if;
  update public.members set name = nm where id = p_id and group_id = g;
  if not found then raise exception 'Không tìm thấy thành viên'; end if;
end $$;

drop function if exists public.update_member_bank(text, uuid, text, text, text);
drop function if exists public.update_member_qr(text, uuid, text);
create or replace function public.update_member_qr(p_secret text, p_id uuid, p_qr_image text, p_qr_payload text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  q text := nullif(trim(coalesce(p_qr_image, '')), '');
  pl text := nullif(trim(coalesce(p_qr_payload, '')), '');
begin
  if q is not null and (length(q) > 350000 or q !~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$') then
    raise exception 'Ảnh QR không hợp lệ hoặc quá lớn';
  end if;
  if pl is not null and length(pl) > 512 then
    raise exception 'Chuỗi VietQR không hợp lệ hoặc quá dài';
  end if;
  update public.members
  set qr_image = q, qr_payload = pl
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
declare
  g uuid := app_private.gid(p_secret);
  nm text := trim(coalesce(p_name, ''));
  nid uuid;
  cnt int;
begin
  if length(nm) < 1 or length(nm) > 60 then
    raise exception 'Tên loại chi phải từ 1 đến 60 ký tự';
  end if;
  select count(*) into cnt from public.categories where group_id = g;
  if cnt >= 150 then
    raise exception 'Mỗi nhóm tối đa 150 loại chi';
  end if;
  if p_parent is not null and not exists (select 1 from public.categories where id = p_parent and group_id = g and parent_id is null) then
    raise exception 'Loại cha không hợp lệ (chỉ có 2 cấp)';
  end if;
  insert into public.categories(group_id, name, parent_id) values (g, nm, p_parent) returning id into nid;
  return nid;
end $$;

create or replace function public.rename_category(p_secret text, p_id uuid, p_name text, p_parent uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  g uuid := app_private.gid(p_secret);
  nm text := trim(coalesce(p_name, ''));
begin
  if length(nm) < 1 or length(nm) > 60 then
    raise exception 'Tên loại chi phải từ 1 đến 60 ký tự';
  end if;
  if p_parent is not null then
    if p_parent = p_id or not exists (select 1 from public.categories where id = p_parent and group_id = g and parent_id is null) then
      raise exception 'Loại cha không hợp lệ (chỉ có 2 cấp)';
    end if;
    if exists (select 1 from public.categories where parent_id = p_id) then
      raise exception 'Loại này đang có loại con, không thể đặt làm loại con';
    end if;
  end if;
  update public.categories set name = nm, parent_id = p_parent where id = p_id and group_id = g;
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

-- p_tx: {id?, kind, payerId, amount, categoryId, note, date, isNettingSettlement?, updatedByName?, shares:[{memberId, amount}]}
create or replace function public.save_transaction(p_secret text, p_tx jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  g uuid := app_private.gid(p_secret);
  tid uuid := nullif(p_tx->>'id', '')::uuid;
  amt bigint := (p_tx->>'amount')::bigint;
  payer uuid := (p_tx->>'payerId')::uuid;
  cat uuid := nullif(p_tx->>'categoryId', '')::uuid;
  k text := p_tx->>'kind';
  nt text := coalesce(p_tx->>'note', '');
  dt date := (p_tx->>'date')::date;
  is_net boolean := coalesce((p_tx->>'isNettingSettlement')::boolean, false);
  upd_by text := nullif(left(trim(coalesce(p_tx->>'updatedByName', '')), 60), '');
  itm jsonb := case when k = 'expense' and p_tx ? 'itemized' and jsonb_typeof(p_tx->'itemized') = 'object' then p_tx->'itemized' else null end;
  total bigint;
  n int;
  tx_cnt int;
begin
  if amt is null or amt <= 0 or amt > 100000000000 then
    raise exception 'Số tiền phải từ 1 đến 100.000.000.000 VNĐ';
  end if;
  if length(nt) > 500 then raise exception 'Ghi chú tối đa 500 ký tự'; end if;
  if itm is not null and length(itm::text) > 50000 then
    raise exception 'Dữ liệu chia theo món quá lớn';
  end if;
  if dt is null or dt < '2000-01-01'::date or dt > '2100-12-31'::date then
    raise exception 'Ngày giao dịch không hợp lệ';
  end if;
  if k not in ('expense','loan','repayment') then raise exception 'Loại giao dịch không hợp lệ'; end if;
  if k <> 'repayment' then is_net := false; end if;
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
    select count(*) into tx_cnt from public.transactions where group_id = g;
    if tx_cnt >= 5000 then raise exception 'Nhóm đã đạt giới hạn 5.000 giao dịch'; end if;
    insert into public.transactions(group_id, kind, payer_id, amount, category_id, note, date, is_netting_settlement, updated_at, updated_by_name, itemized)
    values (g, k, payer, amt, cat, nt, dt, is_net, now(), upd_by, itm) returning id into tid;
  else
    update public.transactions
    set kind = k, payer_id = payer, amount = amt, category_id = cat,
        note = nt, date = dt, is_netting_settlement = is_net, updated_at = now(), updated_by_name = upd_by, itemized = itm
    where id = tid and group_id = g and deleted_at is null;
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

create or replace function public.import_group_json(p_secret text, p_payload jsonb, p_mode text default 'merge') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  g uuid := app_private.gid(p_secret);
  grp jsonb := coalesce(p_payload->'group', p_payload);
  m_rec jsonb;
  c_rec jsonb;
  t_rec jsonb;
  s_rec jsonb;
  m_map jsonb := '{}'::jsonb;
  c_map jsonb := '{}'::jsonb;
  old_id text;
  new_id uuid;
  nm text;
  qr text;
  qr_pl text;
  p_old text;
  p_new uuid;
  tid uuid;
  amt bigint;
  payer uuid;
  cat uuid;
  k text;
  nt text;
  dt date;
  is_net boolean;
  upd_by text;
  itm jsonb;
  itm_items jsonb;
  it_rec jsonb;
  mapped_ids jsonb;
  mid_txt text;
  total bigint;
  n int;
  m_added int := 0;
  c_added int := 0;
  t_added int := 0;
  cur_m int;
  cur_c int;
  cur_t int;
begin
  if p_mode not in ('merge', 'replace') then
    raise exception 'Chế độ nhập không hợp lệ (chỉ hỗ trợ merge hoặc replace)';
  end if;
  if jsonb_typeof(grp->'members') <> 'array' or jsonb_typeof(grp->'categories') <> 'array' or jsonb_typeof(grp->'transactions') <> 'array' then
    raise exception 'Tệp JSON thiếu danh sách thành viên, loại chi hoặc giao dịch';
  end if;

  if p_mode = 'replace' then
    delete from public.transactions where group_id = g;
    delete from public.categories where group_id = g;
    delete from public.members where group_id = g;
    if nullif(trim(coalesce(grp->>'name', '')), '') is not null then
      nm := trim(grp->>'name');
      if length(nm) between 1 and 100 then
        update public.groups set name = nm where id = g;
      end if;
    end if;
  end if;

  -- 1. Members
  for m_rec in select * from jsonb_array_elements(grp->'members') loop
    old_id := coalesce(m_rec->>'id', '');
    nm := trim(coalesce(m_rec->>'name', ''));
    qr := nullif(trim(coalesce(m_rec->>'qrImage', '')), '');
    qr_pl := nullif(trim(coalesce(m_rec->>'qrPayload', '')), '');
    if length(nm) < 1 or length(nm) > 60 then raise exception 'Tên thành viên không hợp lệ trong JSON'; end if;
    if qr is not null and (length(qr) > 350000 or qr !~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$') then
      qr := null;
    end if;
    if qr_pl is not null and length(qr_pl) > 512 then
      qr_pl := null;
    end if;
    select id into new_id from public.members where group_id = g and lower(trim(name)) = lower(nm);
    if new_id is null then
      select count(*) into cur_m from public.members where group_id = g;
      if cur_m >= 60 then raise exception 'Vượt quá giới hạn 60 thành viên mỗi nhóm'; end if;
      insert into public.members(group_id, name, qr_image, qr_payload) values (g, nm, qr, qr_pl) returning id into new_id;
      m_added := m_added + 1;
    end if;
    if old_id <> '' then m_map := jsonb_set(m_map, array[old_id], to_jsonb(new_id::text)); end if;
  end loop;

  -- 2. Categories: parents first, then children
  for c_rec in select * from jsonb_array_elements(grp->'categories') where nullif(value->>'parentId', '') is null loop
    old_id := coalesce(c_rec->>'id', '');
    nm := trim(coalesce(c_rec->>'name', ''));
    if length(nm) < 1 or length(nm) > 60 then raise exception 'Tên loại chi không hợp lệ trong JSON'; end if;
    select id into new_id from public.categories where group_id = g and parent_id is null and lower(trim(name)) = lower(nm);
    if new_id is null then
      select count(*) into cur_c from public.categories where group_id = g;
      if cur_c >= 150 then raise exception 'Vượt quá giới hạn 150 loại chi mỗi nhóm'; end if;
      insert into public.categories(group_id, name, parent_id) values (g, nm, null) returning id into new_id;
      c_added := c_added + 1;
    end if;
    if old_id <> '' then c_map := jsonb_set(c_map, array[old_id], to_jsonb(new_id::text)); end if;
  end loop;

  for c_rec in select * from jsonb_array_elements(grp->'categories') where nullif(value->>'parentId', '') is not null loop
    old_id := coalesce(c_rec->>'id', '');
    nm := trim(coalesce(c_rec->>'name', ''));
    p_old := c_rec->>'parentId';
    p_new := nullif(c_map->>p_old, '')::uuid;
    if length(nm) < 1 or length(nm) > 60 then raise exception 'Tên loại chi con không hợp lệ trong JSON'; end if;
    if p_new is null then raise exception 'Loại chi con thiếu loại cha hợp lệ trong JSON'; end if;
    select id into new_id from public.categories where group_id = g and parent_id = p_new and lower(trim(name)) = lower(nm);
    if new_id is null then
      select count(*) into cur_c from public.categories where group_id = g;
      if cur_c >= 150 then raise exception 'Vượt quá giới hạn 150 loại chi mỗi nhóm'; end if;
      insert into public.categories(group_id, name, parent_id) values (g, nm, p_new) returning id into new_id;
      c_added := c_added + 1;
    end if;
    if old_id <> '' then c_map := jsonb_set(c_map, array[old_id], to_jsonb(new_id::text)); end if;
  end loop;

  -- 3. Transactions
  for t_rec in select * from jsonb_array_elements(grp->'transactions') loop
    select count(*) into cur_t from public.transactions where group_id = g;
    if cur_t >= 5000 then raise exception 'Vượt quá giới hạn 5.000 giao dịch mỗi nhóm'; end if;

    k := t_rec->>'kind';
    amt := (t_rec->>'amount')::bigint;
    payer := nullif(m_map->>(t_rec->>'payerId'), '')::uuid;
    cat := case when k = 'expense' and nullif(t_rec->>'categoryId', '') is not null then nullif(c_map->>(t_rec->>'categoryId'), '')::uuid else null end;
    nt := coalesce(t_rec->>'note', '');
    dt := (t_rec->>'date')::date;
    is_net := case when k = 'repayment' then coalesce((t_rec->>'isNettingSettlement')::boolean, false) else false end;
    upd_by := nullif(left(trim(coalesce(t_rec->>'updatedByName', '')), 60), '');
    itm := null;
    if k = 'expense' and t_rec ? 'itemized' and jsonb_typeof(t_rec->'itemized') = 'object' and jsonb_typeof(t_rec->'itemized'->'items') = 'array' then
      itm_items := '[]'::jsonb;
      for it_rec in select * from jsonb_array_elements(t_rec->'itemized'->'items') loop
        mapped_ids := '[]'::jsonb;
        if jsonb_typeof(it_rec->'memberIds') = 'array' then
          for mid_txt in select value from jsonb_array_elements_text(it_rec->'memberIds') loop
            new_id := nullif(m_map->>mid_txt, '')::uuid;
            if new_id is not null then
              mapped_ids := mapped_ids || to_jsonb(new_id::text);
            end if;
          end loop;
        end if;
        itm_items := itm_items || jsonb_build_object(
          'id', coalesce(it_rec->>'id', gen_random_uuid()::text),
          'name', coalesce(it_rec->>'name', ''),
          'amount', coalesce((it_rec->>'amount')::bigint, 0),
          'memberIds', mapped_ids
        );
      end loop;
      itm := jsonb_build_object(
        'items', itm_items,
        'extraFee', coalesce((t_rec->'itemized'->>'extraFee')::bigint, 0),
        'discount', coalesce((t_rec->'itemized'->>'discount')::bigint, 0),
        'extraMode', case when t_rec->'itemized'->>'extraMode' = 'equal' then 'equal' else 'proportional' end
      );
      if length(itm::text) > 50000 then itm := null; end if;
    end if;

    if k not in ('expense','loan','repayment') then raise exception 'Loại giao dịch không hợp lệ trong JSON'; end if;
    if amt is null or amt <= 0 or amt > 100000000000 then raise exception 'Số tiền không hợp lệ trong JSON'; end if;
    if length(nt) > 500 then nt := left(nt, 500); end if;
    if dt is null or dt < '2000-01-01'::date or dt > '2100-12-31'::date then raise exception 'Ngày không hợp lệ trong JSON'; end if;
    if payer is null then raise exception 'Người trả không khớp danh sách thành viên'; end if;

    insert into public.transactions(group_id, kind, payer_id, amount, category_id, note, date, is_netting_settlement, updated_at, updated_by_name, itemized)
    values (g, k, payer, amt, cat, nt, dt, is_net, now(), upd_by, itm) returning id into tid;

    total := 0; n := 0;
    for s_rec in select * from jsonb_array_elements(t_rec->'shares') loop
      new_id := nullif(m_map->>(s_rec->>'memberId'), '')::uuid;
      if new_id is null or (s_rec->>'amount')::bigint <= 0 then
        raise exception 'Phần chia không hợp lệ trong JSON';
      end if;
      insert into public.shares(transaction_id, member_id, amount) values (tid, new_id, (s_rec->>'amount')::bigint);
      total := total + (s_rec->>'amount')::bigint;
      n := n + 1;
    end loop;

    if n = 0 or total <> amt then raise exception 'Tổng phần chia không khớp số tiền trong JSON'; end if;
    if k <> 'expense' and n <> 1 then raise exception 'Giao dịch cho mượn/trả nợ trong JSON phải có đúng 1 người nhận'; end if;
    t_added := t_added + 1;
  end loop;

  return jsonb_build_object('membersAdded', m_added, 'categoriesAdded', c_added, 'transactionsAdded', t_added);
end $$;

revoke execute on all functions in schema public from public;
grant execute on function
  public.create_group(text),
  public.get_group(text),
  public.get_group_readonly(text),
  public.rename_group(text, text),
  public.add_member(text, text),
  public.rename_member(text, uuid, text),
  public.update_member_qr(text, uuid, text, text),
  public.delete_member(text, uuid),
  public.add_category(text, text, uuid),
  public.rename_category(text, uuid, text, uuid),
  public.delete_category(text, uuid),
  public.save_transaction(text, jsonb),
  public.delete_transaction(text, uuid),
  public.restore_transaction(text, uuid),
  public.purge_transaction(text, uuid),
  public.import_group_json(text, jsonb, text)
to anon;

notify pgrst, 'reload schema';
