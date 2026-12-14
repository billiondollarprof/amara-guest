-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- =============================================================================
-- 20261214170000_remove_payments.sql: take a wrong payment off a bill, and
-- put it back, for the Removed list.
--
--   payments.archived_by   who removed it (archived_at already says when)
--   remove_payment         admin access only: the payment leaves the bill
--   restore_payment        admin access only: it comes back
--
-- Why: Anthony, 2026-12-14 (request 29): "Any data removed should go to
-- remove list, of which they can go and recover it." A payment typed wrong
-- must come off the bill, but money is never deleted: it is archived, kept,
-- logged, and can be put back.
--
-- Never: delete a payment; let front desk remove one (money); let one
-- venue remove another's.
-- =============================================================================

-- ===== 1. Who removed it ======================================================
alter table public.payments
  add column archived_by uuid references auth.users (id) on delete set null;

-- ===== 2. Remove and put back =================================================
create function private.remove_payment(p_payment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_venue uuid;
begin
  select venue_id into v_venue from public.payments
  where id = p_payment_id and archived_at is null
  for update;
  if v_venue is null or not private.is_admin(v_venue) then
    raise exception 'Only admin access can remove a payment' using errcode = '42501';
  end if;
  update public.payments set archived_at = now(), archived_by = (select auth.uid())
  where id = p_payment_id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (v_venue, (select auth.uid()), 'payment_removed', 'payments', p_payment_id::text);
end;
$$;

create function private.restore_payment(p_payment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_venue uuid;
begin
  select venue_id into v_venue from public.payments
  where id = p_payment_id and archived_at is not null
  for update;
  if v_venue is null or not private.is_admin(v_venue) then
    raise exception 'Only admin access can put a payment back' using errcode = '42501';
  end if;
  update public.payments set archived_at = null, archived_by = null where id = p_payment_id;
  insert into public.activity_log (venue_id, actor_id, action, record_table, record_id)
  values (v_venue, (select auth.uid()), 'payment_restored', 'payments', p_payment_id::text);
end;
$$;

-- ===== 3. The public doors ====================================================
create function public.remove_payment(p_payment_id uuid) returns void
language sql security invoker set search_path = ''
as $$ select private.remove_payment(p_payment_id); $$;

create function public.restore_payment(p_payment_id uuid) returns void
language sql security invoker set search_path = ''
as $$ select private.restore_payment(p_payment_id); $$;

-- ===== 4. Rights ==============================================================
revoke all on function private.remove_payment(uuid) from public, anon;
revoke all on function private.restore_payment(uuid) from public, anon;
revoke all on function public.remove_payment(uuid) from public, anon;
revoke all on function public.restore_payment(uuid) from public, anon;
grant execute on function
  private.remove_payment(uuid), private.restore_payment(uuid),
  public.remove_payment(uuid), public.restore_payment(uuid)
  to authenticated, service_role;
