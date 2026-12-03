alter table public.cheongla_tuition_settings
  drop constraint cheongla_tuition_settings_program_check,
  add constraint cheongla_tuition_settings_program_check
    check (program in ('repeat','repeat_existing','school','winter','summer','civil','custom')
           and (program <> 'repeat_existing' or monthly_fee = 610000));

alter table public.cheongla_tuition_notices
  drop constraint cheongla_tuition_notices_program_check,
  add constraint cheongla_tuition_notices_program_check
    check (program in ('repeat','repeat_existing','school','winter','summer','civil','custom')
           and (program <> 'repeat_existing' or (monthly_fee = 610000 and calculation_basis = 'monthly')));

-- Keep the deployed notice function's archive, concurrency, and deposit handling.
do $migration$
declare
  source text;
  allowed_programs constant text := $$not in('repeat','school','winter','summer','civil','custom')$$;
  expected_fee constant text := $$when 'repeat'then 450000$$;
  month_guard constant text := $$if billing_basis='monthly'and cfg.program not in('winter','summer')and first_day>last_day then$$;
  effective_basis constant text := $$basis:=case when cfg.program in('winter','summer')then 'daily'else billing_basis end;$$;
begin
  source := pg_get_functiondef('public.cheongla_save_tuition_settings_v2(uuid,date,integer,text,timestamptz)'::regprocedure);
  if strpos(source, allowed_programs) = 0 or strpos(source, expected_fee) = 0 then
    raise exception 'Unexpected tuition settings function';
  end if;
  source := replace(source, allowed_programs, $$not in('repeat','repeat_existing','school','winter','summer','civil','custom')$$);
  source := replace(source, expected_fee, $$when 'repeat'then 450000 when 'repeat_existing'then 610000$$);
  execute source;

  source := pg_get_functiondef('public.cheongla_save_tuition_notice_v3(uuid,date,date,text,text,timestamptz,text,date,date,date[],boolean)'::regprocedure);
  if strpos(source, month_guard) = 0 or strpos(source, effective_basis) = 0 then
    raise exception 'Unexpected tuition notice function';
  end if;
  source := replace(source, month_guard,
    $$if (cfg.program='repeat_existing' or (billing_basis='monthly' and cfg.program not in('winter','summer'))) and first_day>last_day then$$);
  source := replace(source, effective_basis,
    $$basis:=case when cfg.program in('winter','summer')then 'daily' when cfg.program='repeat_existing'then 'monthly' else billing_basis end;$$);
  execute source;
end;
$migration$;

alter table public.cheongla_winter_promotions
  add column destination_url text not null default 'https://cheongla-winter-2027.logincj.chatgpt.site/',
  add constraint season_promotion_https_destination check (
    char_length(destination_url) <= 500
    and destination_url ~ '^https://[[:alnum:]][^[:space:]/?#@]*([/?#][^[:space:]]*)?$'
  );

grant insert (destination_url), update (destination_url)
  on public.cheongla_winter_promotions to authenticated;

notify pgrst, 'reload schema';
