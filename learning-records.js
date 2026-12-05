/* Private learning forms. No student or guardian data is kept in browser storage. */
(function(root){'use strict';
const subjects={korean:'국어',math:'수학',english:'영어',exploration:'탐구'},marks={planned:'○ 계획',done:'✓ 달성',partial:'△ 일부 달성',missed:'× 미실행'},kinds={study:'일일 학습계획표',external:'외부 수업 · 출결 예외 일정',registration:'상담 · 신규 등록카드'};
const weekdays=['월','화','수','목','금','토','일'];
function today(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
function week(date){const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);const a=d.toISOString().slice(0,10);d.setUTCDate(d.getUTCDate()+6);return [a,d.toISOString().slice(0,10)];}
function hours(m){return Math.floor(m/60)+'시간 '+m%60+'분';}
function total(p){return(p.subjects||[]).reduce((a,s)=>a+Number(s.minutes||0),0);}
function range(date){
 const first=date.slice(0,7)+'-01',last=new Date(first+'T00:00:00Z');
 last.setUTCMonth(last.getUTCMonth()+1,0);
 return [first,last.toISOString().slice(0,10)];
}
function mount(api){const doc=api.document||document;let sequence=0,currentKind='',loaded=[],students=[],selected='',editing=null,dirty=false,busy=false,day=today(),studySession=null,lastToday=today(),rolloverBusy=false,unsavedPrevious=[],refreshWeek=()=>{};
 const panel=doc.getElementById('learningPanel'),external=doc.getElementById('externalPanel'),registration=doc.getElementById('registrationPanel');
 const containers={study:panel,external,registration},metaNodes=new Map();
 let registrationName='',searchAllRegistrations=false;
 const registrationPageSize=50;
 const e=(tag,text,cls)=>{const n=doc.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 const button=(label,fn,cls='secondary')=>{const n=e('button',label,cls);n.type='button';n.addEventListener('click',fn);return n;};
 const select=(parent,label,choices,value)=>{const n=e('select');for(const[v,t]of choices){const op=e('option',t);op.value=v;n.append(op);}n.value=value;const l=e('label',label);l.append(n);parent.append(l);return n;};
 const field=(parent,label,type,value='',required=false,max=1000)=>{const n=e(type==='textarea'?'textarea':'input');if(type!=='textarea')n.type=type;n.value=value;n.required=required;n.maxLength=max;const l=e('label',label);l.append(n);parent.append(l);return n;};
 const actor=()=>api.profile(),manager=()=>api.manager(),principal=()=>api.principal();
 const permitted=k=>actor()?.approval_status==='approved'&&actor()?.membership_state!=='withdrawn'&&(k==='registration'?manager():manager()||['student','parent'].includes(actor()?.role));
 const recordManager=k=>principal()||manager();
 const writable=k=>k==='registration'?manager():actor()?.role==='student'||manager();
 const stamp=v=>v?new Date(v).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}):'';
 const notice=(box,text)=>{const p=e('p',text,'lr-feedback');p.setAttribute('role','status');box.append(p);return p;};
 async function rpc(name,args){const c=await api.client(),r=await c.rpc(name,args);if(r.error)throw r.error;return r.data;}
 function accountChanged(){registrationName='';searchAllRegistrations=false;studySession?.dispose();studySession=null;unsavedPrevious=[];lastToday=today();sequence++;loaded=[];students=[];editing=null;selected='';dirty=false;busy=false;currentKind='';for(const[k,c]of Object.entries(containers)){c.replaceChildren();c.hidden=!permitted(k);}}
 async function dirtyGuard(){if(currentKind==='study'&&studySession&&dirty)return studySession.flush();return !dirty||api.confirm('저장하지 않은 양식 내용이 있습니다. 이동하면 변경 내용이 사라집니다. 이동하시겠습니까?');}
 async function open(k,context=null){if(!permitted(k))return;if(!await dirtyGuard())return;if(k==='registration'&&(k!==currentKind||context)){registrationName='';searchAllRegistrations=false;}if(context){day=context.date;selected=context.student_id||'';}else if(k!==currentKind){day=today();selected=actor()?.role==='student'?actor().id:'';}currentKind=k;editing=null;dirty=false;await load(context?.id);}
 async function load(targetId=null,message=''){const k=currentKind;if(!k||!permitted(k))return;const who=actor(),req=++sequence,box=containers[k];busy=true;box.replaceChildren();notice(box,'양식 확인 중…');try{const [a,b]=k==='study'?week(day):range(day),data=await rpc('cheongla_learning_list',{record_kind:k,from_on:a,to_on:b});if(actor()!==who||req!==sequence)return;loaded=data.items||[];students=data.students||[];if(!students.some(s=>s.id===selected))selected=actor()?.role==='student'?actor().id:students[0]?.id||'';if(targetId){const r=loaded.find(r=>r.id===targetId&&!r.archived_at);if(!r)throw Error('양식이 삭제되었거나 조회 대상이 변경되었습니다.');editing=r;selected=r.student_id||selected;day=r.record_on;}render(message);}catch(err){if(actor()===who&&req===sequence){box.replaceChildren();notice(box,api.readable(err));box.append(button('다시 불러오기',()=>void load(targetId)));}}finally{if(actor()===who&&req===sequence)busy=false;}}
 function render(message=''){studySession?.dispose();studySession=null;metaNodes.clear();const k=currentKind,box=containers[k];box.replaceChildren();eHeader(box,k);const controls=e('div',undefined,'lr-controls');if(k==='registration')registrationMonthControls(controls);else{const date=field(controls,k==='study'?'학습 날짜':'조회 월 · 날짜','date',day,true);date.addEventListener('change',async()=>{if(!date.value){date.value=day;return;}if(!await dirtyGuard()){date.value=day;return;}day=date.value;editing=null;dirty=false;void load();});}if(k!=='registration'&&actor()?.role!=='student'){const s=select(controls,actor()?.role==='parent'?'자녀 선택':'학생 선택',students.map(s=>[s.id,s.name]),selected);s.addEventListener('change',async()=>{if(!await dirtyGuard()){s.value=selected;return;}selected=s.value;editing=null;dirty=false;render();});}controls.append(button('새로고침',async()=>{if(await dirtyGuard()){dirty=false;editing=null;void load();}}));box.append(controls);if(message)notice(box,message);
 if(k==='study'){const dates=week(day),rows=loaded.filter(r=>!r.archived_at&&r.student_id===selected),sum=rows.reduce((n,r)=>n+total(r.payload),0),summary=e('div',undefined,'lr-week');summary.append(e('strong',dates[0]+' ~ '+dates[1]+' · 주간 실제 학습 '+hours(sum)));for(const[key,label]of Object.entries(subjects))summary.append(e('span',label+' '+hours(rows.reduce((a,r)=>a+Number(r.payload.subjects?.find(s=>s.key===key)?.minutes||0),0))));summary.append(e('span','주간 셀프 점검 · 결석 '+rows.reduce((n,r)=>n+Number(r.payload.absences||0),0)+' / 지각 '+rows.reduce((n,r)=>n+Number(r.payload.late||0),0)+' / 자리 비움 '+rows.reduce((n,r)=>n+Number(r.payload.away||0),0)+'회'));summary.append(e('small','저장한 실제 학습시간의 합계입니다. 출석시간을 자동 측정한 값은 아닙니다.'));box.append(summary);refreshWeek=()=>{const fresh=loaded.filter(x=>!x.archived_at&&x.student_id===selected);summary.children[0].textContent=dates[0]+' ~ '+dates[1]+' · 주간 실제 학습 '+hours(fresh.reduce((n,x)=>n+total(x.payload),0));Object.entries(subjects).forEach(([key,label],i)=>{summary.children[i+1].textContent=label+' '+hours(fresh.reduce((n,x)=>n+Number(x.payload.subjects?.find(y=>y.key===key)?.minutes||0),0));});summary.children[5].textContent='주간 셀프 점검 · 결석 '+fresh.reduce((n,x)=>n+Number(x.payload.absences||0),0)+' / 지각 '+fresh.reduce((n,x)=>n+Number(x.payload.late||0),0)+' / 자리 비움 '+fresh.reduce((n,x)=>n+Number(x.payload.away||0),0)+'회';};if(manager()){const roster=e('details',undefined,'lr-card');roster.append(e('summary',day+' · 학생별 제출 현황'));for(const s of students){const row=loaded.find(r=>r.student_id===s.id&&r.record_on===day&&!r.archived_at);roster.append(button(s.name+' · '+(row?(row.reviewed_at?'관리자 확인':row.state==='submitted'?'제출 완료':'작성 중'):'미작성'),async()=>{if(!await dirtyGuard())return;selected=s.id;dirty=false;render();}));}box.append(roster);}editing=rows.find(r=>r.record_on===day)||null;if(editing)recordMeta(box,editing);if(selected&&((writable(k)&&day===today())||(recordManager(k)&&editing))){studyEditor(box,editing);if(editing)recordActions(box,editing);}else if(editing){notice(box,'보관된 기록입니다. 지난 날짜의 수정·삭제는 원장·실장이 가능합니다.');studyRead(box,editing.payload);review(box,editing);recordActions(box,editing);}else notice(box,students.length?'이 날짜에 저장된 학습계획표가 없습니다.':'연결된 승인 학생이 없습니다. 자녀 연결을 확인해 주세요.');
 if(unsavedPrevious.length){const preserved=e('details',undefined,'lr-card');preserved.append(e('summary','전날 저장하지 못한 내용 · 원장에게 정정 요청'));notice(preserved,'날짜가 바뀌기 전에 서버 저장이 완료되지 않았습니다. 아래 내용을 복사해 원장에게 전달해 주세요. 이 화면을 닫으면 이 임시 내용은 사라집니다.');for(const x of unsavedPrevious){preserved.append(e('h3',x.day));studyRead(preserved,x.payload);}box.append(preserved);}const history=e('details',undefined,'lr-card');history.append(e('summary','이번 주 날짜별 기록'));for(const r of rows)history.append(button(r.record_on+' · '+(r.state==='submitted'?'제출':'작성 중')+' · '+hours(total(r.payload)),async()=>{if(!await dirtyGuard())return;day=r.record_on;dirty=false;render();}));if(rows.length)box.append(history);
 }else if(k==='registration'){
  registrationEditor(box,editing);
  registrationResults(box);
 }else{
  if(writable(k))externalEditor(box,editing);
  const list=e('div'),rows=loaded.filter(r=>!r.archived_at&&r.student_id===selected);
  for(const r of rows)list.append(recordCard(k,r));
  box.append(list);
  if(!rows.length)notice(box,'선택한 기간의 외부 수업·출결 예외 일정이 없습니다.');
 }
 const archived=loaded.filter(r=>r.archived_at);if(principal()&&archived.length){const trash=e('details',undefined,'lr-card');trash.append(e('summary','휴지통 · '+archived.length+'건'),button('이 조회 기간 휴지통 비우기',()=>emptyRecords(archived),'danger'));for(const r of archived){const card=e('div',undefined,'lr-card');card.append(e('strong',(r.student_name||r.payload.name||'')+' · '+r.record_on));for(const [action,label]of[['restore','복구'],['purge','영구 삭제']])card.append(button(label,()=>archive(r,action),action==='purge'?'danger':'secondary'));trash.append(card);}box.append(trash);}}
 function registrationMonthControls(controls){
  const [year,month]=day.split('-').map(Number);
  const group=e('div',undefined,'lr-registration-month');
  group.setAttribute('role','group');
  group.setAttribute('aria-label','상담 · 등록 조회 월');
  const picker=e('details',undefined,'lr-registration-picker');
  picker.append(e('summary',year+'년 '+month+'월'));
  const choices=e('div',undefined,'lr-registration-picker-fields');
  const yearInput=field(choices,'연도','number',year,true);
  yearInput.min=1;
  yearInput.max=9999;
  const monthInput=select(choices,'월',Array.from({length:12},(_,i)=>[String(i+1),(i+1)+'월']),String(month));
  async function changeMonth(nextYear,nextMonth){
   if(busy||!Number.isInteger(nextYear)||nextYear<1||nextYear>9999||!await dirtyGuard()){
    yearInput.value=year;
    monthInput.value=month;
    return;
   }
   day=String(nextYear).padStart(4,'0')+'-'+String(nextMonth).padStart(2,'0')+'-01';
   searchAllRegistrations=false;
   registrationName='';
   editing=null;
   dirty=false;
   await load();
  }
  function shiftMonth(offset){
   const next=year*12+month-1+offset;
   return changeMonth(Math.floor(next/12),next%12+1);
  }
  const previous=button('‹',()=>void shiftMonth(-1)),next=button('›',()=>void shiftMonth(1));
  previous.setAttribute('aria-label','이전 달');
  next.setAttribute('aria-label','다음 달');
  const applyMonth=()=>void changeMonth(yearInput.valueAsNumber,Number(monthInput.value));
  monthInput.addEventListener('change',applyMonth);
  choices.append(button('이 달 보기',applyMonth));
  picker.append(choices);
  group.append(previous,picker,next);
  controls.append(group);
 }
 function registrationStudentName(r){
  return String(r.payload.name||'').trim()||r.student_name||'';
 }
 function recordCard(k,r){
  const card=e('details',undefined,'lr-card');
  card.open=editing?.id===r.id;
  api.mark?.(card,'external_schedule',r.id);
  const status=r.reviewed_at?'관리자 확인':r.state==='submitted'?'제출 완료':'작성 중';
  const title=k==='registration'
   ?r.record_on+' · '+(registrationStudentName(r)||'이름 미기재')+(r.payload.category?' · '+r.payload.category:'')
   :r.student_name+' · '+r.record_on+' · '+status;
  card.append(e('summary',title));
  recordMeta(card,r);
  if(k==='external')externalRead(card,r.payload);else registrationRead(card,r.payload);
  if(writable(k))card.append(button('수정',async()=>{
   if(!await dirtyGuard())return;
   editing=r;
   dirty=false;
   render();
   containers[k].scrollIntoView({block:'start',behavior:'instant'});
  }));
  if(k==='external')review(card,r);
  recordActions(card,r);
  return card;
 }
 function registrationResults(box){
  const form=e('form',undefined,'lr-registration-search');
  const search=field(form,'학생 이름 검색','search',registrationName,false,60);
  const all=button('전체 기간',()=>{
   searchAllRegistrations=!searchAllRegistrations;
   update();
  });
  const submit=e('button','검색','secondary');
  submit.type='submit';
  form.append(all,submit);
  const status=notice(box,'');
  const list=e('div');
  box.insertBefore(form,status);
  box.append(list);
  let request=0;
  const monthly=loaded.filter(r=>!r.archived_at).map(r=>[registrationStudentName(r).toLowerCase(),recordCard('registration',r)]);
  function update(){
   request++;
   registrationName=search.value;
   const name=registrationName.trim();
   all.setAttribute('aria-pressed',String(searchAllRegistrations));
   submit.hidden=!searchAllRegistrations;
   list.replaceChildren();
   if(searchAllRegistrations){
    status.textContent=name?'':'전체 기간에서 찾을 학생 이름을 입력해 주세요.';
    if(name)void searchAll(name,0);
    return;
   }
   const matches=monthly.filter(([student])=>student.includes(name.toLowerCase()));
   status.textContent=matches.length?'상담·등록카드 '+matches.length+'건':name
    ?'선택한 월에 해당 이름의 상담·등록카드가 없습니다.'
    :'선택한 월의 상담·등록카드가 없습니다.';
   for(const [,card]of matches)list.append(card);
  }
  async function searchAll(name,offset){
   const id=++request;
   status.textContent='전체 기간 검색 중…';
   try{
    const rows=await rpc('cheongla_search_registration_names',{student_name_query:name,result_offset:offset});
    if(id!==request||!list.isConnected)return;
    const page=rows.slice(0,registrationPageSize);
    for(const row of page)list.append(recordCard('registration',row));
    status.textContent=page.length||offset?'전체 기간 검색 결과 '+(offset+page.length)+'건 표시':'해당 이름의 상담·등록카드가 없습니다.';
    if(rows.length>registrationPageSize)list.append(button('더 보기',event=>{
     event.currentTarget.remove();
     void searchAll(name,offset+registrationPageSize);
    }));
   }catch(err){
    if(id!==request||!list.isConnected)return;
    status.textContent=api.readable(err);
    list.append(button('다시 검색',event=>{
     event.currentTarget.remove();
     void searchAll(name,offset);
    }));
   }
  }
  form.addEventListener('submit',event=>{event.preventDefault();update();});
  search.addEventListener('input',()=>{
   registrationName=search.value;
   if(!searchAllRegistrations){
    update();
    return;
   }
   request++;
   list.replaceChildren();
   status.textContent=search.value.trim()?'검색을 누르면 전체 기간에서 찾습니다.':'전체 기간에서 찾을 학생 이름을 입력해 주세요.';
  });
  update();
 }
 function eHeader(box,k){box.append(e('h2',kinds[k]));if(actor()?.role==='student')box.append(e('p',actor().full_name+' 학생','badge'));box.append(e('p',k==='study'?'입력 후 자동 저장됩니다. 당일 수정 가능 · 지난 날짜는 원장·실장이 수정·삭제 가능. 하원 전 달성 표시와 실제 학습시간을 입력해 제출하세요. 학생 작성 · 연결된 학부모 열람 · 관리자 확인':k==='external'?'타 학원·과외·등하원 조정 등 반복되는 예외 일정을 기록합니다. 이동시간을 포함해 외출·복귀 시간을 적어 주세요.': '원장·실장 전용 비공개 기록입니다. 학생·학부모에게는 표시되지 않습니다.','muted'));}
 async function printRecord(r){
  if(!await dirtyGuard())return;
  const saved=loaded.find(x=>x.id===r.id)||r;
  root.CheonglaPrint.open(kinds[saved.kind]+' · '+saved.record_on,(body)=>{
   body.append(e('p',(saved.student_name||saved.payload.name||actor()?.full_name||'')+' · '+saved.record_on));
   if(saved.kind==='study')studyRead(body,saved.payload);
   else if(saved.kind==='registration')registrationRead(body,saved.payload);
   else externalRead(body,saved.payload);
  },'청라학습기록_'+saved.record_on);
 }
 function recordMeta(box,r){box.append(button('인쇄 / PDF 저장',()=>printRecord(r)));api.mark?.(box,r.kind==='study'?'study_plan':'external_schedule',r.id);const saved=e('p',undefined,'badge'),checked=e('p');box.append(saved);if(r.kind!=='registration')box.append(checked);const update=x=>{saved.textContent=(x.state==='submitted'?'제출 완료':'작성 중 · 저장됨')+' · 마지막 저장 '+stamp(x.updated_at);checked.className=x.reviewed_at?'lr-review':'muted';checked.textContent=x.reviewed_at?'✓ 관리자 확인 · '+(x.reviewer_name||'')+' · '+stamp(x.reviewed_at)+(x.review_note?'\n'+x.review_note:''):'관리자 확인 전';};update(r);metaNodes.set(r.id,update);if(['external','study'].includes(r.kind))box.append(e('p',r.parent_checks?.length?'학부모 확인: '+r.parent_checks.map(p=>p.parent_name+' '+stamp(p.checked_at)).join(', '):'학부모 확인 전 · 내용이 바뀌면 확인을 다시 받습니다.','muted'));}
 function recordActions(box,r){if((r.kind==='study'?principal():recordManager(r.kind))||(r.kind!=='study'&&r.created_by===actor()?.id&&r.state==='draft'))box.append(button('삭제 · 휴지통으로',()=>archive(r,'archive'),'danger'));}
 async function archive(r,action){if(currentKind==='study'&&!await dirtyGuard())return;r=loaded.find(x=>x.id===r.id)||r;if(busy||!await api.confirm(action==='purge'?'정말 영구 삭제하시겠습니까? 복구할 수 없습니다.':action==='restore'?'이 양식을 복구하시겠습니까?':'이 양식을 휴지통으로 이동하시겠습니까?'))return;const who=actor();busy=true;try{await rpc('cheongla_archive_learning',{target_record:r.id,record_action:action,expected_updated_at:r.updated_at});if(who!==actor())return;editing=null;dirty=false;await load(null,action==='purge'?'영구 삭제했습니다.':action==='restore'?'복구했습니다.':'휴지통으로 이동했습니다.');}catch(err){if(who===actor())notice(containers[currentKind],api.readable(err));}finally{if(who===actor())busy=false;}}
 async function emptyRecords(items){if(busy||!recordManager(currentKind)||!await dirtyGuard()||!await api.confirm('현재 조회 기간의 휴지통 '+items.length+'건을 영구삭제할까요? 복구할 수 없습니다.'))return;const who=actor();busy=true;let count=0;try{for(const r of items){if(who!==actor())return;await rpc('cheongla_archive_learning',{target_record:r.id,record_action:'purge',expected_updated_at:r.updated_at});count++;}await load(null,count+'건을 영구삭제했습니다.');}catch(err){if(who===actor())await load(null,count+'건 처리 완료 · 나머지는 휴지통에 남아 있습니다. '+api.readable(err));}finally{if(who===actor())busy=false;}}
 function setupForm(box,r){const form=e('form',undefined,'lr-editor');form.addEventListener('input',()=>{dirty=true;});form.addEventListener('change',()=>{dirty=true;});form.addEventListener('submit',ev=>ev.preventDefault());box.append(form);return form;}
 async function save(form,r,payload,recordDay,submit,status,student=selected){if(busy||!form.reportValidity())return;const who=actor(),k=currentKind,version=r?.updated_at||null;busy=true;form.querySelectorAll('button').forEach(b=>b.disabled=true);status.textContent='저장 중…';try{await rpc('cheongla_save_learning',{record_kind:k,target_record:r?.id||null,target_student:student||null,day_on:recordDay,content:payload,submit_record:submit,expected_updated_at:version});if(who!==actor())return;dirty=false;day=recordDay;editing=null;await load(null,k==='registration'?'등록카드를 저장했습니다. 원장·실장 전용 기록입니다.':submit?'제출 완료 · 학부모와 관리자에게 공유했습니다.':'저장 완료 · 작성 중인 내용을 보관했습니다.');}catch(err){if(who===actor())status.textContent=api.readable(err);}finally{if(who===actor()){busy=false;form.querySelectorAll('button').forEach(b=>b.disabled=false);}}}
 function studyDuration(section, storedMinutes, refreshTotal) {
  const group = e('fieldset', undefined, 'lr-study-duration');
  group.append(e('legend', '실제 학습시간'));
  const inputs = e('div');
  const hoursInput = field(inputs, '시간', 'number', Math.floor(storedMinutes / 60), true);
  const minutesInput = field(inputs, '분', 'number', storedMinutes % 60, true);
  hoursInput.min = minutesInput.min = 0;
  hoursInput.max = 24;
  hoursInput.step = minutesInput.step = 1;
  function updateMinuteLimit() {
   minutesInput.max = Number(hoursInput.value) === 24 ? 0 : 59;
  }
  updateMinuteLimit();
  hoursInput.addEventListener('input', updateMinuteLimit);
  hoursInput.addEventListener('change', updateMinuteLimit);
  for (const input of [hoursInput, minutesInput]) {
   input.addEventListener('input', refreshTotal);
   input.addEventListener('change', refreshTotal);
  }
  group.append(inputs);
  section.append(group);
  return {
   read: () => Number(hoursInput.value) * 60 + Number(minutesInput.value),
   valid: () => hoursInput.checkValidity() && minutesInput.checkValidity()
  };
 }
 function studyWritingField(parent, label, value, maxLength, rows) {
  const input = field(parent, label, 'textarea', value, false, maxLength);
  input.rows = rows;
  input.className = 'lr-study-writing';
  return input;
 }
 function studyEditor(box,r){const p=r?.payload||{},form=setupForm(box,r),readers=[];
 if(actor()?.role==='student')form.append(e('p','교재·범위와 셀프 총평은 펜슬이나 키보드로 작성하세요. 아이패드에서는 설정 → Apple Pencil → 손글씨 입력을 켜면 쓴 글이 텍스트로 바뀝니다.','muted lr-study-writing-help'));
 const seat=field(form,'좌석번호 (선택)','text',p.seat||'',false,30);
 const daily=e('p','하루 실제 학습시간: '+hours(total(p)),'lr-total');
 function refreshTotal() {
  const valid = readers.every(({duration}) => duration.valid());
  daily.textContent = '하루 실제 학습시간: ' + (valid
   ? hours(readers.reduce((sum, {duration}) => sum + duration.read(), 0))
   : '입력값 확인');
 }
 for(const[key,label]of Object.entries(subjects)){const data=p.subjects?.find(s=>s.key===key)||{},section=e('section',undefined,'lr-card');section.append(e('h3',label));const tasks=e('div');section.append(tasks);function addTask(t={}){const row=e('div',undefined,'lr-task'),text=studyWritingField(row,'학습계획 · 교재·범위',t.text||'',1000,3),mark=select(row,'달성 표시',Object.entries(marks),t.mark||'planned');const del=button('계획 지우기',()=>{row.remove();dirty=true;studySession?.changed();},'text-button');row.append(del);row.read=()=>({text:text.value.trim(),mark:mark.value});tasks.append(row);}for(const t of data.tasks?.length?data.tasks:[{}])addTask(t);section.append(button('＋ 계획 추가',()=>{if(tasks.children.length<20){addTask();dirty=true;studySession?.changed();}}));const duration=studyDuration(section,Number(data.minutes||0),refreshTotal);readers.push({key,duration,tasks});form.append(section);}form.append(daily);const reflection=e('details',undefined,'lr-card');reflection.append(e('summary','하루 셀프 점검'));const absences=field(reflection,'결석 횟수','number',p.absences||0,true),late=field(reflection,'지각 횟수','number',p.late||0,true),away=field(reflection,'자리 비움 횟수','number',p.away||0,true);for(const n of[absences,late,away]){n.min=0;n.max=99;n.step=1;}const satisfaction=select(reflection,'자기 만족도',[['','선택'],['high','상'],['medium','중'],['low','하']],p.satisfaction||''),note=studyWritingField(reflection,'셀프 총평',p.reflection||'',3000,5);form.append(reflection);const status=notice(form,''),content=()=>({seat:seat.value.trim(),subjects:readers.map(x=>({key:x.key,minutes:x.duration.read(),tasks:Array.from(x.tasks.children).map(n=>n.read()).filter(t=>t.text)})),absences:Number(absences.value),late:Number(late.value),away:Number(away.value),satisfaction:satisfaction.value,reflection:note.value.trim()});const recordDay=day,who=actor(),recordStudent=selected;let saved=r,revision=0,persisted=0,timer=null,running=null,disposed=false,wantsSubmit=false,composing=false;
 const auto=actor()?.role==='student';
 function changed(){if(disposed)return;revision++;dirty=true;status.textContent=auto?'변경 내용 자동 저장 대기 중…':'변경 내용 저장 대기 중…';if(timer)root.clearTimeout?.(timer);if(auto)timer=root.setTimeout?.(()=>void flush(),1200);}
 async function flush(submit=false,force=false){if(disposed||composing)return false;if(timer)root.clearTimeout?.(timer);timer=null;if(force&&revision===persisted)revision++;if(submit)wantsSubmit=true;if(running){const ok=await running;if(!ok)return false;return revision>persisted||wantsSubmit?flush():true;}if(revision===persisted&&!wantsSubmit)return true;
 running=(async()=>{while(revision>persisted||wantsSubmit){if(who!==actor()||disposed||composing)return false;if(auto&&recordDay!==today()){status.textContent='날짜가 지나 수정할 수 없습니다. 저장하지 못한 내용은 원장에게 정정을 요청해 주세요.';return false;}if(!form.reportValidity()){status.textContent='입력값을 확인해 주세요. 아직 저장되지 않았습니다.';return false;}const rev=revision,submitNow=wantsSubmit;wantsSubmit=false;status.textContent='저장 중…';try{const result=await rpc('cheongla_save_learning',{record_kind:'study',target_record:saved?.id||null,target_student:recordStudent,day_on:recordDay,content:content(),submit_record:submitNow,expected_updated_at:saved?.updated_at||null});if(who!==actor()||disposed)return false;saved=result;editing=result;loaded=loaded.filter(x=>x.id!==result.id);loaded.push(result);refreshWeek();metaNodes.get(result.id)?.(result);persisted=rev;dirty=revision>persisted;status.textContent=(submitNow?'제출 완료 · 학부모와 관리자에게 공유했습니다.':'자동 저장 완료')+' · '+stamp(result.updated_at);if(r&&submitNow)r=result;}catch(err){status.textContent='저장되지 않았습니다. '+api.readable(err)+' · 다시 저장을 눌러 주세요.';dirty=true;return false;}}return true;})();try{return await running;}finally{running=null;}}
 studySession={changed,flush,dispose(){disposed=true;if(timer)root.clearTimeout?.(timer);},snapshot:()=>({day:recordDay,payload:content()})};
 form.addEventListener('compositionstart',()=>{composing=true;});
 form.addEventListener('compositionend',()=>{composing=false;changed();});
 for(const event of ['input','change']){
  form.addEventListener(event,()=>{if(!composing)changed();});
 }
 if(auto)status.textContent='입력하면 자동 저장됩니다. 저장 완료 표시를 확인해 주세요.';
 const actions=e('div',undefined,'row');actions.append(button('계획 · 변경 내용 저장',()=>flush(false,true)),button('인쇄 / PDF 저장',async()=>{if(await flush(false,true)&&saved)await printRecord(saved);}));if(auto)actions.append(button('하원 전 제출',()=>flush(true,true),''));else notice(form,'원장 정정 · 변경 후 저장 버튼을 눌러 주세요. 정정 전 기록은 서버에 보관됩니다.');form.append(actions);if(r)review(box,r);}
 function studyRead(box,p){box.append(e('p','하루 실제 학습시간: '+hours(total(p)),'lr-total'));for(const s of p.subjects||[]){const sec=e('section',undefined,'lr-card');sec.append(e('h3',subjects[s.key]+' · '+hours(Number(s.minutes||0))));for(const t of s.tasks||[])sec.append(e('p',(marks[t.mark]||'○ 계획')+' · '+t.text,'notice-body'));if(!s.tasks?.length)sec.append(e('p','계획 없음','muted'));box.append(sec);}box.append(e('p','셀프 점검 · 결석 '+(p.absences||0)+' / 지각 '+(p.late||0)+' / 자리 비움 '+(p.away||0)+'회 · 만족도 '+({high:'상',medium:'중',low:'하'}[p.satisfaction]||'미입력')));if(p.reflection)box.append(e('p',p.reflection,'notice-body'));}
 function review(box,r){if(r.state!=='submitted')return;if(manager()){const form=e('form',undefined,'lr-review'),note=field(form,r.kind==='study'?'관리자 확인 · 총평':'보호자 확인 전화 · 접수 메모','textarea',r.review_note||'',r.kind==='external',3000),status=notice(form,'');const save=button('확인 표시 남기기',async()=>{if(busy||!form.reportValidity()||!await dirtyGuard())return;const who=actor();busy=true;save.disabled=true;try{await rpc('cheongla_review_learning',{target_record:r.id,review_text:note.value.trim(),expected_updated_at:(loaded.find(x=>x.id===r.id)||r).updated_at});if(who===actor()){dirty=false;await load(null,'관리자 확인을 남겼습니다.');}}catch(err){if(who===actor())status.textContent=api.readable(err);}finally{if(who===actor()){busy=false;save.disabled=false;}}});form.addEventListener('submit',ev=>ev.preventDefault());form.append(save);box.append(form);}if(['external','study'].includes(r.kind)&&actor()?.role==='parent'&&!r.parent_checks?.some(p=>p.parent_id===actor().id)){const status=notice(box,'');box.append(button(r.kind==='study'?'학습계획표 확인 완료':'자녀의 외부 일정 확인',async()=>{if(busy||!await api.confirm(r.kind==='study'?'자녀의 학습계획표를 확인하셨습니까? 확인한 기록은 작성일부터 7일 후 휴지통으로 이동합니다.':'자녀의 외부 수업·출결 예외 일정을 확인하셨습니까?'))return;const who=actor();busy=true;try{await rpc(r.kind==='study'?'cheongla_acknowledge_study':'cheongla_acknowledge_external',{target_record:r.id,expected_updated_at:r.updated_at});if(who===actor())await load(null,'학부모 확인을 남겼습니다. 관리자 확인은 별도로 진행됩니다.');}catch(err){if(who===actor())status.textContent=api.readable(err);}finally{if(who===actor())busy=false;}}));}}
 function externalEditor(box,r){const p=r?.payload||{},details=e('details',undefined,'lr-card');details.open=!!r;details.append(e('summary',r?'외부 일정 수정':'＋ 외부 수업·출결 예외 일정 작성'));box.append(details);const form=setupForm(details,r),start=field(form,'적용 시작일','date',r?.record_on||day,true),end=field(form,'적용 종료일','date',p.until||day,true),rows=e('div');form.append(rows);function add(data={}){const sec=e('section',undefined,'lr-card'),checks=[];sec.append(e('h3','반복 일정'));const days=e('div',undefined,'lr-days');for(let i=1;i<=7;i++){const l=e('label'),c=e('input');c.type='checkbox';c.checked=data.days?.includes(i)||false;c.value=i;l.append(c,doc.createTextNode(weekdays[i-1]));checks.push(c);days.append(l);}sec.append(days);const from=field(sec,'외출 시작 · 이동시간 포함','time',data.start||'',true),to=field(sec,'복귀 · 이동시간 포함','time',data.end||'',true),reason=field(sec,'학원·과외명 / 예외 사유','text',data.reason||'',true,500),type=select(sec,'예외 유형',[['out','외출'],['late','지각'],['early','조퇴'],['absent','결석']],data.type||'out');sec.append(button('이 일정 지우기',()=>{sec.remove();dirty=true;},'text-button'));sec.read=()=>({days:checks.filter(c=>c.checked).map(c=>Number(c.value)),start:from.value,end:to.value,reason:reason.value.trim(),type:type.value});rows.append(sec);}for(const row of p.rows?.length?p.rows:[{}])add(row);form.append(button('＋ 일정 추가',()=>{if(rows.children.length<10){add();dirty=true;}}));const note=field(form,'비고 · 기존 일정 변경 사유','textarea',p.note||'',false,3000);form.append(e('p','학부모 확인은 제출 후 앱에서 남길 수 있습니다. 수능생 등 보호자 확인 전화가 필요한 경우 관리자가 별도로 연락해 확인합니다. 이미 제출한 일정이 바뀌면 다시 제출하고 관리자에게 알려 주세요.','muted'));const status=notice(form,'');form.append(button('일정 제출 · 변경 저장',()=>save(form,r,{until:end.value,rows:Array.from(rows.children).map(n=>n.read()),note:note.value.trim()},start.value,true,status),''));if(r)form.append(button('새 일정 작성',async()=>{if(!await dirtyGuard())return;editing=null;dirty=false;render();}));}
 function externalRead(box,p){box.append(e('p','적용 종료 '+p.until));for(const row of p.rows||[])box.append(e('p',row.days.map(d=>weekdays[d-1]).join('·')+' '+row.start+'~'+row.end+' · '+({out:'외출',late:'지각',early:'조퇴',absent:'결석'}[row.type])+'\n'+row.reason,'notice-body'));if(p.note)box.append(e('p',p.note,'notice-body'));}
 const regFields=[
  ['name','학생 이름','text'],
  ['seat','좌석번호 (선택)','text',30],
  ['birth','생년월일','date'],
  ['gender','성별 (선택)','text'],
  ['address','주소','text'],
  ['phone','학생 휴대전화','tel'],
  ['email','이메일 (선택)','email'],
  ['school','학교 · 졸업/재학 · 학년','text'],
  ['guardian','보호자 성함 · 관계','text'],
  ['guardian_phone','보호자 휴대전화','tel'],
  ['registration_on','등록일','date'],
  ['class_time','학원 수업 시간','text'],
  ['school_grades','내신등급 · 국어/영어/수학/사회탐구/과학탐구','text'],
  ['exam_grades','수능등급 · 국어/영어/수학/사회탐구/과학탐구','text'],
  ['consultation','상담 일자별 세부 내용','textarea',10000]
 ];
 const registrationGradeFields={school_grades:'내신등급',exam_grades:'수능등급'};
 function registrationValues(p){
  if(Object.hasOwn(p,'guardian')||Object.hasOwn(p,'guardian_phone'))return p;
  const primary=p.father||p.father_phone;
  return {...p,guardian:primary?p.father:p.mother,guardian_phone:primary?p.father_phone:p.mother_phone};
 }
 const legacyGrade=(p,key)=>registrationGradeFields[key]&&p[key]&&!p[key+'_format'];
 function registrationEditor(box,r){
  const details=e('details',undefined,'lr-card');
  details.open=!!r;
  details.append(e('summary',r?'상담·등록카드 수정':'＋ 상담·등록카드 작성'));
  box.append(details);
  const form=setupForm(details,r),original=r?.payload||{},values=registrationValues(original);
  const date=field(form,'상담일','date',r?.record_on||today(),true);
  const linked=select(form,'재원생 계정 연결 (선택)',[['','미가입 · 연결하지 않음'],...students.map(s=>[s.id,s.name])],r?.student_id||'');
  const state=select(form,'카드 구분',[['상담','상담'],['등록','등록']],original.category||'상담');
  const fields={};
  for(const [key,label,type,max] of regFields){
   fields[key]=field(form,label,type,values[key]||'',key==='name',max);
   if(legacyGrade(values,key))form.append(e('p','이전에 입력한 등급입니다. 탐구 영역을 확인한 뒤 필요하면 수정해 주세요.','muted'));
  }
  const status=notice(form,'');
  form.append(button('등록카드 저장',()=>{
   const p={...original,category:state.value};
   for(const [key,input] of Object.entries(fields))p[key]=input.value.trim();
   for(const key of Object.keys(registrationGradeFields))if(p[key]&&p[key]!==String(original[key]||'').trim())p[key+'_format']='subject_areas';
   return save(form,r,p,date.value,true,status,linked.value);
  },''));
  if(r)form.append(button('새 카드 작성',async()=>{if(!await dirtyGuard())return;editing=null;dirty=false;render();}));
 }
 function registrationRead(box,p){
  const values=registrationValues(p);
  box.append(e('p','구분: '+(p.category||'상담')));
  for(const [key,label] of regFields){
   if(!values[key])continue;
   const title=legacyGrade(values,key)?registrationGradeFields[key]+' · 기존 표기':label;
   box.append(e('p',title+'\n'+values[key],'notice-body'));
  }
 }
 async function checkDay(){const now=today();if(now===lastToday||rolloverBusy)return;const previous=lastToday;lastToday=now;if(currentKind!=='study'||actor()?.role!=='student')return;rolloverBusy=true;try{if(dirty&&studySession){const ok=await studySession.flush();if(!ok)unsavedPrevious.push(studySession.snapshot());}studySession?.dispose();studySession=null;dirty=false;day=now;editing=null;await load(null,previous+' 기록은 보관됩니다. '+now+' 새 계획표를 작성해 주세요.');}finally{rolloverBusy=false;}}
 root.setInterval?.(()=>void checkDay(),15000);
 root.addEventListener?.('focus',()=>void checkDay());
 root.addEventListener?.('pageshow',()=>void checkDay());
 root.addEventListener?.('online',()=>{if(dirty&&studySession)void studySession.flush();});
 doc.addEventListener?.('visibilitychange',()=>{if(doc.visibilityState==='visible')void checkDay();else if(dirty&&studySession)void studySession.flush();});
 root.addEventListener?.('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
 return {open,accountChanged,permitted,dirtyGuard,checkDay,leave:async()=>{const ok=await dirtyGuard();if(ok)dirty=false;return ok;},get dirty(){return dirty;},context:async(id)=>rpc('cheongla_learning_context',{target_record:id})};
}
root.CheonglaLearning={mount,week,total,hours,range,subjects,marks};
})(globalThis);

/* Load operational scripts in order while allowing their downloads to overlap. */
(function(root){
 const doc=root.document;
 if(!doc?.head)return;
 const scripts=['season-admin.js?v=1.9.44','print-tools.js?v=2.0.2','journal-ink.js?v=1.9.79','journal-handover.js?v=1.9.79','journal-home.js?v=1.9.79','staff-journal.js?v=month-cue-1','trash-history.js?v=1.9.36','winter-school.js?v=1.9.79','score-coaching.js?v=2.0.13','journal-mute.js?v=2.0.1','role-coaching.js?v=2.0.11','manual-fees.js?v=2.0.8','office-sms.js?v=4','swipe-navigation.js?v=12','mobile-home.js?v=3'];
 root.CheonglaHomeModulesReady=new Promise(resolve=>{
  function load(){
   const pending=scripts.map(path=>new Promise(loaded=>{
    const script=doc.createElement('script');
    script.src=path;
    script.async=false;
    script.onload=loaded;
    script.onerror=()=>{
     root.console?.error('청라 화면 모듈을 불러오지 못했습니다: '+path);
     loaded();
    };
    doc.head.append(script);
   }));
   void Promise.all(pending).then(resolve);
  }
  if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',load,{once:true});
  else load();
 });
})(globalThis);
