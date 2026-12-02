create or replace function cheongla_private.search_registration_names(
  student_name_query text,
  result_offset integer
)
returns jsonb
language plpgsql
stable security definer
set search_path = ''
as $$
declare
  keyword text := lower(btrim(student_name_query));
  results jsonb;
begin
  if auth.uid() is null or not coalesce(cheongla_private.can_manage_life(), false) then
    raise exception '원장·실장만 등록카드를 조회할 수 있습니다.' using errcode = '42501';
  end if;
  if keyword is null or char_length(keyword) not between 1 and 60
      or result_offset is null or result_offset < 0 then
    raise exception '학생 이름을 확인해 주세요.' using errcode = '22023';
  end if;

  select coalesce(jsonb_agg(row_data order by record_on desc, id desc), '[]'::jsonb)
  into results
  from (
    select r.id, r.record_on,
      to_jsonb(r) || jsonb_build_object('student_name', p.full_name) as row_data
    from cheongla_private.learning_records r
    left join public.cheongla_profiles p on p.id = r.student_id
    where r.kind = 'registration'
      and r.archived_at is null
      and strpos(lower(coalesce(nullif(btrim(r.payload->>'name'), ''), p.full_name, '')), keyword) > 0
    order by r.record_on desc, r.id desc
    limit 51 offset result_offset
  ) matches;
  return results;
end;
$$;

create or replace function public.cheongla_search_registration_names(
  student_name_query text,
  result_offset integer default 0
)
returns jsonb
language sql
stable security invoker
set search_path = ''
as $$
  select cheongla_private.search_registration_names(student_name_query, result_offset);
$$;

revoke all on function cheongla_private.search_registration_names(text, integer) from public, anon;
revoke all on function public.cheongla_search_registration_names(text, integer) from public, anon;
grant execute on function cheongla_private.search_registration_names(text, integer) to authenticated;
grant execute on function public.cheongla_search_registration_names(text, integer) to authenticated;
