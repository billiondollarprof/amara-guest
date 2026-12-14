-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo for 20261214170000_remove_payments.sql: no removing payments, and
-- who removed one is forgotten (removed payments stay removed).
drop function public.restore_payment(uuid);
drop function public.remove_payment(uuid);
drop function private.restore_payment(uuid);
drop function private.remove_payment(uuid);
alter table public.payments drop column archived_by;
