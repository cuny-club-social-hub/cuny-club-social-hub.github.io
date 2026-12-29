-- A club assignment does not entitle an officer to see other people's requests.
alter policy "Tickets viewable by requester, club officers, and admins"
  on public.support_tickets to authenticated
  using (public.current_user_matches_email(requester_email) or public.is_platform_admin());

alter policy "Tickets viewable by requester, club officers, and admins"
  on public.support_tickets rename to "Tickets visible to requester and platform admins";
