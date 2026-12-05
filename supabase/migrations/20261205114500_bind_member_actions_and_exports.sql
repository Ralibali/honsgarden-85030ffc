-- Legacy invitations had no authoritative role. Grant read access until the owner explicitly changes it.
alter table public.farm_invitations add column invite_role text not null default 'viewer'
  check (invite_role in ('viewer','editor'));

revoke insert, update on public.farm_invitations from public, anon, authenticated;
drop policy if exists "Farm owners can update invitations" on public.farm_invitations;
drop policy if exists "Farm owners can insert invitations" on public.farm_invitations;
revoke delete on public.farm_members from public, anon, authenticated;
drop policy if exists "Farm owners can delete members" on public.farm_members;
revoke insert, update on public.backup_exports, public.generated_reports from public, anon, authenticated;
drop policy if exists "Users insert own backups" on public.backup_exports;
drop policy if exists "Farm owners can create reports" on public.generated_reports;
drop policy if exists "Farm owners can update own reports" on public.generated_reports;

create function public.accept_member_invitation(p_token text, p_actor uuid)
returns table(invitation_id uuid, inviter_id uuid, farm_name text, membership_role text)
language plpgsql security definer set search_path = '' as $$
declare
  invitation public.farm_invitations%rowtype;
  confirmed_email text;
  display_name text;
begin
  select * into invitation from public.farm_invitations where token = p_token for update;
  if not found or invitation.status <> 'pending' or invitation.expires_at <= now() then
    raise exception 'Inbjudan är inte längre giltig';
  end if;
  select lower(u.email) into confirmed_email from auth.users u
    where u.id = p_actor and u.email_confirmed_at is not null;
  if confirmed_email is null or confirmed_email <> lower(invitation.email) then
    raise exception 'Logga in med den bekräftade e-postadress som inbjudan skickades till';
  end if;
  perform 1 from public.farm_members m
    where m.farm_id = invitation.farm_id and m.user_id = invitation.invited_by and m.role = 'owner'
    for share;
  if not found then raise exception 'Inbjudan saknar en aktiv gårdsägare'; end if;
  select c.coop_name into display_name from public.coop_settings c where c.id = invitation.farm_id;
  insert into public.farm_members(farm_id,user_id,role)
    values (invitation.farm_id,p_actor,invitation.invite_role);
  update public.farm_invitations set status = 'accepted' where id = invitation.id;
  return query select invitation.id, invitation.invited_by, display_name, invitation.invite_role;
end;
$$;
revoke all on function public.accept_member_invitation(text, uuid) from public, anon, authenticated;
grant execute on function public.accept_member_invitation(text, uuid) to service_role;
