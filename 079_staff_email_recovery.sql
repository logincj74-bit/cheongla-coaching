create table if not exists cheongla_private.staff_email_recovery_requests (
  user_id uuid not null references auth.users(id) on delete cascade,
  requested_at timestamptz not null default clock_timestamp()
);
alter table cheongla_private.staff_email_recovery_requests enable row level security;
revoke all on cheongla_private.staff_email_recovery_requests from public, anon, authenticated;
create index if not exists staff_email_recovery_user_time
  on cheongla_private.staff_email_recovery_requests (user_id, requested_at);

create or replace function public.cheongla_staff_email_recovery(full_name text, recovery_phone text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  matched record;
  matched_count integer := 0;
  account_id uuid;
  account_email text;
  request_time timestamptz := clock_timestamp();
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'server only' using errcode = '42501';
  end if;
  if full_name is null or length(btrim(full_name)) not between 2 and 60
    or recovery_phone is null or recovery_phone !~ '^01[016789][0-9]{7,8}$' then
    return null;
  end if;

  for matched in
    select u.id, u.email
    from public.cheongla_profiles p
    join auth.users u on u.id = p.id
    join cheongla_private.recovery_phones phone on phone.user_id = p.id
    where lower(btrim(p.full_name)) = lower(btrim(cheongla_staff_email_recovery.full_name))
      and phone.phone = recovery_phone
      and p.role in ('owner', 'english_director', 'math_director', 'manager', 'korean_teacher')
      and p.approval_status = 'approved' and p.membership_state = 'active'
      and u.email_confirmed_at is not null and u.email not ilike '%.invalid'
      and u.deleted_at is null and (u.banned_until is null or u.banned_until <= request_time)
    limit 2
  loop
    matched_count := matched_count + 1;
    account_id := matched.id;
    account_email := matched.email;
  end loop;
  if matched_count <> 1 then return null; end if;

  perform pg_advisory_xact_lock(hashtextextended(account_id::text, 7492079));
  request_time := clock_timestamp();
  delete from cheongla_private.staff_email_recovery_requests r
    where r.user_id = account_id and r.requested_at <= request_time - interval '1 day';
  if exists (
    select from cheongla_private.staff_email_recovery_requests r
    where r.user_id = account_id and r.requested_at > request_time - interval '2 minutes'
  ) or (
    select count(*) from cheongla_private.staff_email_recovery_requests r where r.user_id = account_id
  ) >= 5 then
    return null;
  end if;

  insert into cheongla_private.staff_email_recovery_requests (user_id) values (account_id);
  return account_email;
end;
$$;
revoke all on function public.cheongla_staff_email_recovery(text, text) from public, anon, authenticated;
grant execute on function public.cheongla_staff_email_recovery(text, text) to service_role;
notify pgrst, 'reload schema';
