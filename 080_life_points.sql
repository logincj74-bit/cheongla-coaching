-- 청라 생활포인트: additive only. Existing profiles and grants are untouched.
begin;
create schema if not exists cheongla_life_private;
revoke all on schema cheongla_life_private from public, anon, authenticated;
grant usage on schema cheongla_life_private to authenticated;
create table cheongla_life_private.permissions(
 manager_id uuid primary key, enabled boolean not null default false, changed_by uuid not null, changed_at timestamptz not null default now()
);
create table cheongla_life_private.permission_history(
 id bigint generated always as identity primary key, manager_id uuid not null, enabled boolean not null, actor uuid not null, at timestamptz not null default now()
);
create table cheongla_life_private.settings(
 singleton boolean primary key default true check(singleton), threshold int not null default 1 check(threshold between 1 and 9999), duration int not null default 60 check(duration between 1 and 1440), changed_by uuid, changed_at timestamptz not null default now()
);
insert into cheongla_life_private.settings(singleton) values(true);
create table cheongla_life_private.rules(
 code text primary key, kind text not null check(kind in('plus','minus')), label text not null, points int not null check(points between 1 and 999), position int not null
);
insert into cheongla_life_private.rules values
 ('plus1','plus','일일 모범생활',1,1),('plus2','plus','우수 학습계획·실천',2,2),('plus3','plus','특별 모범행동',3,3),
 ('r1','minus','1. 등하원 시간 미준수 (08:00~22:00 의무 / 22:00~23:00 자율)',5,4),
 ('r2','minus','2. 열람실 입실 후 타종 전 이동',5,5),('r3','minus','3. 휴대전화 전원을 끄고 제출하지 않음',5,6),
 ('r4','minus','4. 월 1회 학원 모의고사 불참',2,7),('r5','minus','5. 학원 내 사담',5,8),
 ('r67','minus','6·7. 학습 중 열람실 이탈 — 쉬는 시간 타종까지 재입실 금지',5,9),
 ('r8','minus','8. 열람실·화장실 문 개폐 소음',3,10),('r9','minus','9. 학습 방해 교재·물품 반입',5,11),
 ('r10','minus','10. 인터넷 강의 외 인터넷 사용',10,12);
create table cheongla_life_private.ledger(
 id bigint generated always as identity primary key, student_id uuid not null, on_date date not null,
 kind text not null check(kind in('plus','minus')), points int not null check(points between 1 and 999),
 rule_code text, label text not null, note text not null default '', actor uuid not null, created_at timestamptz not null default now(),
 voided_at timestamptz, voided_by uuid, void_reason text
);
create index life_ledger_student_date on cheongla_life_private.ledger(student_id,on_date);
create index life_ledger_date on cheongla_life_private.ledger(on_date);
create table cheongla_life_private.closed_months(
 month date primary key check(extract(day from month)=1), threshold int not null, duration int not null, actor uuid not null, closed_at timestamptz not null default now()
);
create table cheongla_life_private.passes(
 id bigint generated always as identity primary key, student_id uuid not null, earned_month date not null references cheongla_life_private.closed_months(month),
 valid_month date not null, duration int not null, used_at timestamptz, unique(student_id,earned_month)
);
create table cheongla_life_private.outings(
 id bigint generated always as identity primary key, student_id uuid not null, on_date date not null, category text not null,
 starts_at time not null, ends_at time not null check(ends_at>starts_at), note text not null,
 pass_id bigint unique references cheongla_life_private.passes(id), actor uuid not null, created_at timestamptz not null default now(),
 returned_at timestamptz, returned_by uuid
);
create index life_outings_date on cheongla_life_private.outings(on_date,student_id);
do $$ declare t text; begin
 foreach t in array array['permissions','permission_history','settings','rules','ledger','closed_months','passes','outings'] loop
 execute format('alter table cheongla_life_private.%I enable row level security',t);
 execute format('revoke all on table cheongla_life_private.%I from public, anon, authenticated',t);
 end loop;
end $$;
revoke all on all sequences in schema cheongla_life_private from public, anon, authenticated;
create function cheongla_life_private.rpc(action text, payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor_id uuid:=auth.uid(); actor_role text; is_owner boolean:=false; is_staff boolean:=false;
 kst_today date:=(clock_timestamp() at time zone 'Asia/Seoul')::date;
 selected_month date; next_month date; current_month date:=date_trunc('month',kst_today)::date;
 target_student uuid; event_date date; r cheongla_life_private.rules%rowtype;
 setting cheongla_life_private.settings%rowtype; target_record cheongla_life_private.ledger%rowtype;
 target_pass cheongla_life_private.passes%rowtype; p_id bigint; pts int; point_kind text; point_label text;
 note_text text; begin_time time; end_time time; category_text text; target_manager uuid; enabled_value boolean;
begin
 select p.role into actor_role from public.cheongla_profiles p where p.id=actor_id and p.approval_status='approved' and p.membership_state='active';
 if actor_id is null or actor_role is null then raise exception '승인된 재원생·교직원만 이용할 수 있습니다.' using errcode='42501'; end if;
 is_owner:=cheongla_private.can_manage_app_content();
 is_staff:=is_owner or (actor_role='manager' and exists(select 1 from cheongla_life_private.permissions g where g.manager_id=actor_id and g.enabled));
 if not is_staff and actor_role<>'student' then raise exception '총괄 원장이 생활관리 권한을 위임해야 합니다.' using errcode='42501';end if;
 if action not in ('read','record','void','close','outing','return','grant','settings') then raise exception '지원하지 않는 동작';end if;
 if action<>'read' and not is_staff then raise exception '관리자 전용 동작입니다.' using errcode='42501';end if;
 if action in ('grant','settings') and not is_owner then raise exception '총괄 원장만 변경할 수 있습니다.' using errcode='42501';end if;
 selected_month:=coalesce(nullif(payload->>'month','')::date,current_month);
 if extract(day from selected_month)<>1 or selected_month>current_month then raise exception '조회 월을 확인하세요.';end if;
 next_month:=(selected_month+interval '1 month')::date;
 -- Serialize writes and recheck authorization after obtaining the lock.
 if action<>'read' then
  perform pg_advisory_xact_lock(741935320);
  if not cheongla_private.can_manage_app_content() and not (actor_role='manager' and exists(select 1 from cheongla_life_private.permissions g where g.manager_id=actor_id and g.enabled) and exists(select 1 from public.cheongla_profiles p where p.id=actor_id and p.role='manager' and p.approval_status='approved' and p.membership_state='active')) then raise exception '생활관리 권한이 없습니다.' using errcode='42501';end if;
 end if;
 select * into setting from cheongla_life_private.settings where singleton;
 if action='grant' then
  target_manager:=(payload->>'manager_id')::uuid; enabled_value:=(payload->>'enabled')::boolean;
  if enabled_value is null or not exists(select 1 from public.cheongla_profiles p where p.id=target_manager and p.role='manager' and p.approval_status='approved' and p.membership_state='active') then raise exception '재직 중인 승인 실장 계정을 선택하세요.';end if;
  insert into cheongla_life_private.permissions values(target_manager,enabled_value,actor_id,now()) on conflict on constraint permissions_pkey do update set enabled=excluded.enabled,changed_by=excluded.changed_by,changed_at=excluded.changed_at;
  insert into cheongla_life_private.permission_history(manager_id,enabled,actor) values(target_manager,enabled_value,actor_id);
 elsif action='settings' then
  update cheongla_life_private.settings set threshold=(payload->>'threshold')::int,duration=(payload->>'duration')::int,changed_by=actor_id,changed_at=now() where singleton;
 elsif action in ('record','outing') then
  target_student:=(payload->>'student_id')::uuid;event_date:=(payload->>'date')::date;note_text:=trim(coalesce(payload->>'note',''));
  if not exists(select 1 from public.cheongla_profiles p where p.id=target_student and p.role='student' and p.approval_status='approved' and p.membership_state='active') then raise exception '승인된 재원생을 선택하세요.';end if;
  if event_date is null or event_date>kst_today or event_date<selected_month or event_date>=next_month or length(note_text)>500 then raise exception '기록 날짜 또는 메모를 확인하세요.';end if;
  if action='record' then
   if exists(select 1 from cheongla_life_private.closed_months where month=selected_month) then raise exception '이미 정산한 달입니다.';end if;
   select * into r from cheongla_life_private.rules where code=payload->>'rule';
   if found then pts:=r.points;point_kind:=r.kind;point_label:=r.label;
   elsif payload->>'rule'='manual' then
    pts:=(payload->>'points')::int;point_kind:=payload->>'kind';point_label:=note_text;
    if note_text='' then raise exception '직접 입력은 사유가 필요합니다.';end if;
   else raise exception '상벌점 항목을 선택하세요.';end if;
   insert into cheongla_life_private.ledger(student_id,on_date,kind,points,rule_code,label,note,actor) values(target_student,event_date,point_kind,pts,payload->>'rule',point_label,case when payload->>'rule'='manual' then '' else note_text end,actor_id);
  else
   begin_time:=(payload->>'from')::time;end_time:=(payload->>'to')::time;category_text:=payload->>'category';
   if note_text='' or begin_time is null or end_time is null or end_time<=begin_time then raise exception '외출 사유와 시간을 확인하세요.';end if;
   if category_text='외출권 사용' then
    p_id:=(payload->>'pass_id')::bigint;
    select * into target_pass from cheongla_life_private.passes where id=p_id for update;
    if not found or target_pass.student_id<>target_student or target_pass.used_at is not null or target_pass.valid_month<>current_month or date_trunc('month',event_date)::date<>target_pass.valid_month or extract(epoch from (end_time-begin_time))/60>target_pass.duration then raise exception '사용할 수 없는 외출권이거나 허용 시간을 초과했습니다.';end if;
    update cheongla_life_private.passes set used_at=now() where id=p_id;
   elsif category_text in ('타학원 수강','병원 진료','가족 모임','긴급·안전상 외출') then p_id:=null;
   else raise exception '승인 외출 유형을 선택하세요.';end if;
   insert into cheongla_life_private.outings(student_id,on_date,category,starts_at,ends_at,note,pass_id,actor) values(target_student,event_date,category_text,begin_time,end_time,note_text,p_id,actor_id);
  end if;
 elsif action='void' then
  note_text:=trim(coalesce(payload->>'note',''));
  select * into target_record from cheongla_life_private.ledger where id=(payload->>'id')::bigint for update;
  if not found or target_record.voided_at is not null or exists(select 1 from cheongla_life_private.closed_months where month=date_trunc('month',target_record.on_date)::date) or note_text='' or length(note_text)>500 then raise exception '취소할 수 없는 기록 또는 취소 사유입니다.';end if;
  update cheongla_life_private.ledger set voided_at=now(),voided_by=actor_id,void_reason=note_text where id=target_record.id;
 elsif action='close' then
  if selected_month>=current_month or exists(select 1 from cheongla_life_private.closed_months where month=selected_month) then raise exception '아직 월말이 지나지 않았거나 정산된 달입니다.';end if;
  insert into cheongla_life_private.closed_months(month,threshold,duration,actor) values(selected_month,setting.threshold,setting.duration,actor_id);
  insert into cheongla_life_private.passes(student_id,earned_month,valid_month,duration)
   select l.student_id,selected_month,next_month,setting.duration from cheongla_life_private.ledger l join public.cheongla_profiles p on p.id=l.student_id
   where l.on_date>=selected_month and l.on_date<next_month and l.voided_at is null and p.role='student' and p.approval_status='approved' and p.membership_state='active'
   group by l.student_id having sum(case when l.kind='plus' then l.points else -l.points end)>=setting.threshold;
 elsif action='return' then
  update cheongla_life_private.outings set returned_at=now(),returned_by=actor_id where id=(payload->>'id')::bigint and returned_at is null;
  if not found then raise exception '복귀 확인할 외출 기록이 없습니다.';end if;
 end if;
 select * into setting from cheongla_life_private.settings where singleton;
 return jsonb_build_object('owner',is_owner,'staff',is_staff,'today',kst_today,'current_month',current_month,'month',selected_month,
  'settings',jsonb_build_object('threshold',setting.threshold,'duration',setting.duration),
  'closed',exists(select 1 from cheongla_life_private.closed_months where month=selected_month),
  'rules',(select coalesce(jsonb_agg(to_jsonb(rules) order by position),'[]'::jsonb) from cheongla_life_private.rules),
  'students',(select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.full_name) order by p.full_name),'[]'::jsonb) from public.cheongla_profiles p where p.role='student' and ((is_staff and ((p.approval_status='approved' and p.membership_state='active') or exists(select 1 from cheongla_life_private.ledger l where l.student_id=p.id and l.on_date>=selected_month and l.on_date<next_month))) or p.id=actor_id)),
  'records',(select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'student_id',l.student_id,'date',l.on_date,'kind',l.kind,'points',l.points,'label',l.label,'note',case when is_staff then l.note else null end,'voided',l.voided_at is not null,'void_reason',case when is_staff then l.void_reason end,'actor',case when is_staff then p.full_name end) order by l.on_date desc,l.id desc),'[]'::jsonb) from cheongla_life_private.ledger l left join public.cheongla_profiles p on p.id=l.actor where l.on_date>=selected_month and l.on_date<next_month and (is_staff or l.student_id=actor_id)),
  'passes',(select coalesce(jsonb_agg(to_jsonb(q) order by q.id),'[]'::jsonb) from (select id,student_id,earned_month,valid_month,duration,used_at from cheongla_life_private.passes where (earned_month=selected_month or valid_month=selected_month) and (is_staff or student_id=actor_id))q),
  'outings',(select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'student_id',o.student_id,'date',o.on_date,'category',o.category,'from',o.starts_at,'to',o.ends_at,'note',case when is_staff then o.note end,'returned',o.returned_at is not null,'actor',case when is_staff then p.full_name end) order by o.on_date desc,o.id desc),'[]'::jsonb) from cheongla_life_private.outings o left join public.cheongla_profiles p on p.id=o.actor where o.on_date>=selected_month and o.on_date<next_month and (is_staff or o.student_id=actor_id)),
  'managers',case when is_owner then (select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.full_name,'enabled',coalesce(g.enabled,false)) order by p.full_name),'[]'::jsonb) from public.cheongla_profiles p left join cheongla_life_private.permissions g on g.manager_id=p.id where p.role='manager' and p.approval_status='approved' and p.membership_state='active') else '[]'::jsonb end
 );
end $$;
revoke all on function cheongla_life_private.rpc(text,jsonb) from public, anon, authenticated;
grant execute on function cheongla_life_private.rpc(text,jsonb) to authenticated;
create function public.cheongla_life_points(action text,payload jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path='' as $$ select cheongla_life_private.rpc(action,payload); $$;
revoke all on function public.cheongla_life_points(text,jsonb) from public, anon, authenticated;
grant execute on function public.cheongla_life_points(text,jsonb) to authenticated;
commit;
