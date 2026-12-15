-- Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
-- Undo for 20261215070000_team.sql: the team functions and invites go.
-- Never on a database with real venues: open invites are lost. Members who
-- joined by invite stay members.

drop function public.team_gone();
drop function private.team_gone();
drop function public.team_restore(uuid, uuid);
drop function private.team_restore(uuid, uuid);
drop function public.team_remove(uuid, uuid);
drop function private.team_remove(uuid, uuid);
drop function public.team_change(uuid, uuid, text, boolean);
drop function private.team_change(uuid, uuid, text, boolean);
drop function private.team_member(uuid, uuid);
drop function public.team_list(uuid);
drop function private.team_list(uuid);
drop function public.team_accept();
drop function private.team_accept();
drop function public.team_cancel_invite(uuid);
drop function private.team_cancel_invite(uuid);
drop function public.team_invite(uuid, text, text, boolean);
drop function private.team_invite(uuid, text, text, boolean);
drop function private.team_may(uuid, text);
drop function private.invite_open(public.venue_invites);
drop table public.venue_invites;
