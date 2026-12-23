(() => {
'use strict';
const root=()=>document.getElementById('lifePointsPanel'), $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const monthNow=()=>new Date(Date.now()+9*3600000).toISOString().slice(0,7);
let month=monthNow(),data=null,request=0,busy=false,tab='summary';
function member(){return currentProfile?.approval_status==='approved'&&currentProfile.membership_state==='active'&&(isContentOwner()||['manager','student'].includes(currentProfile.role));}
const btn=(label,action,extra='')=>'<button type="button" data-life-action="'+action+'" '+extra+'>'+label+'</button>';
const panel=(title,body)=>'<div class="lp-card"><h3>'+title+'</h3>'+body+'</div>';
const empty=msg=>'<p class="lp-empty">'+esc(msg)+'</p>';
const date10=s=>String(s??'').slice(0,10),time5=s=>String(s??'').slice(0,5);
const name=id=>data.students.find(s=>s.id===id)?.name||'이전 재원생';
const sums=id=>data.records.filter(r=>r.student_id===id&&!r.voided).reduce((a,r)=>{a[r.kind]+=r.points;return a},{plus:0,minus:0});
const net=x=>x.plus-x.minus, signed=x=>(x>0?'+':'')+x;
const opts=(arr,value,label)=>arr.map(x=>'<option value="'+esc(value(x))+'">'+esc(label(x))+'</option>').join('');
const studentOpts=()=>'<option value="">학생 선택</option>'+opts(data.students,s=>s.id,s=>s.name);
const warning=n=>n<=-30?'30점 이상 · 상담 필요':n<=-20?'20점 이상 · 강력 경고':'';
function reset(){request++;data=null;busy=false;tab='summary';month=monthNow();if(root())root().innerHTML='';}
async function call(action='read', payload={}){
 const actor=currentProfile;if(!member())return;const token=++request;busy=true;
 if(root())root().setAttribute('aria-busy','true');
 try{const c=await getClient();if(actor!==currentProfile||token!==request)return;
 const r=await c.rpc('cheongla_life_points',{action,payload:{month:month+'-01',...payload}});if(actor!==currentProfile||token!==request)return;if(r.error)throw r.error;
 data=r.data;render();if(action!=='read')$('lpStatus').textContent='처리했습니다.';
 }catch(e){if(actor!==currentProfile||token!==request)return;
 if(!data)root().innerHTML='<h2>생활포인트</h2><p role="status" id="lpStatus">'+esc(e.message||'생활관리 자료를 불러오지 못했습니다.')+'</p>'+btn('다시 확인','refresh');
 else if($('lpStatus'))$('lpStatus').textContent=e.message||'처리하지 못했습니다.';
 }finally{if(token===request){busy=false;root()?.removeAttribute('aria-busy');}}
}
function open(){
 if(!member()){reset();return;}
 if(!data)root().innerHTML='<h2>생활포인트</h2><p role="status" id="lpStatus">불러오는 중…</p>';
 void call();
}
function render(){
 if(!member()||!data)return;
 const tabs=data.staff?[['summary','현황'],['record','상벌점 기록'],['pass','외출권·외출'],...(data.owner?[['settings','운영 설정']]:[])]:[['summary','나의 상벌점'],['pass','나의 외출권']];
 if(!tabs.some(x=>x[0]===tab))tab='summary';
 root().innerHTML='<div class="lp-head"><h2>청라 생활포인트</h2><p class="muted">'+(data.owner?'총괄 원장':data.staff?'위임받은 실장':'학생 본인 조회')+'</p><div class="lp-month"><label>조회 월<input id="lpMonth" type="month" value="'+esc(month)+'" max="'+esc(data.current_month.slice(0,7))+'"></label>'+btn('새로고침','refresh')+'</div></div><div class="lp-tabs">'+tabs.map(([k,t])=>btn(t,'tab','data-tab="'+k+'" aria-current="'+(k===tab?'page':'false')+'" class="'+(k===tab?'lp-active':'secondary')+'"')).join('')+'</div><p id="lpStatus" role="status" aria-live="polite" class="muted"></p><div id="lpContent">'+({summary,record,pass:passes,settings}[tab])()+'</div>';
}
function summary(){
 const all=data.students.map(s=>({...s,...sums(s.id)})),warn=all.filter(x=>warning(net(x))).sort((a,b)=>net(a)-net(b));
 const warnings=panel('생활관리 경고', '<p class="muted">당월 상계 후 순벌점 20점 이상: 강력 경고 및 부모님 통보 / 30점 이상: 부모님 상담 후 퇴원 결정. 자동 통보·퇴원은 하지 않습니다.</p>'+(warn.map(s=>'<p class="lp-warning">'+esc(s.name)+' · 순벌점 '+Math.abs(net(s))+'점 · '+warning(net(s))+'</p>').join('')||empty('해당 학생이 없습니다.')));
 return '<p class="lp-note">'+(data.closed?'월말 정산 완료':'월간 순상점 '+data.settings.threshold+'점 이상이면 월말 외출권 1장 발급')+'</p>'+warnings+panel('학생별 이번 달 현황',all.map(s=>'<div class="lp-student"><strong>'+esc(s.name)+'</strong><div class="lp-metrics"><span>상점 <b class="lp-plus">+'+s.plus+'</b></span><span>벌점 <b class="lp-minus">−'+s.minus+'</b></span><span>순상점 <b>'+signed(net(s))+'</b></span></div></div>').join('')||empty('학생 기록이 없습니다.'))+panel('상벌점 내역',history())+panel('생활규정','<p>08:00~22:00 의무학습 · 22:00~23:00 자율학습. 월 1회 학원 모의고사 필수 참여.</p><p>학습 시간 중 열람실 이탈 시 쉬는 시간 타종까지 재입실 금지(5점). 의료·긴급·안전상 필요한 이탈은 예외입니다.</p><p>등원 후 타학원 수강·병원 진료·가족 모임 외 임의 외출 금지. 외출권은 관리자 승인 후 사용합니다.</p><details><summary>전체 상벌점 규정</summary>'+data.rules.map(r=>'<p>'+esc(r.label)+' · '+(r.kind==='plus'?'+':'−')+r.points+'점</p>').join('')+'<p>11. 졸음 관리 — 서서 학습, 필요 시 중앙홀 유도.</p><p>12. 일일 학습계획표 작성 및 하원 시 제출.</p><p>13. 기물 고의 파손 시 배상 및 원장 판단에 따른 퇴원 조치.</p></details>');
}
function history(){
 return data.records.map(r=>'<div class="lp-row"><div><strong>'+esc(name(r.student_id))+' · '+esc(r.label)+'</strong><p class="muted">'+esc(r.date)+(r.actor?' · '+esc(r.actor):'')+(r.note?' · '+esc(r.note):'')+'</p>'+(r.voided?'<p class="muted">취소'+(r.void_reason?' · '+esc(r.void_reason):'')+'</p>':'')+'</div><div class="lp-end"><b class="'+(r.kind==='plus'?'lp-plus':'lp-minus')+'">'+(r.kind==='plus'?'+':'−')+r.points+'</b>'+(data.staff&&!data.closed&&!r.voided?btn('취소','void','data-id="'+r.id+'" class="secondary"'):'')+'</div></div>').join('')||empty('현재 기록이 없습니다.');
}
function record(){
 if(!data.staff)return '';
 return panel('상벌점 등록',data.closed?empty('정산이 완료된 달입니다.'):`<p class="muted">1차 경고 후 시정되지 않을 때 벌점 부과. 2번과 6·7번의 동일 이탈 행위 중복 부과에 유의하세요.</p><form id="lpRecord" class="lp-form"><label>학생<select name="student_id" required>${studentOpts()}</select></label><label>일자<input type="date" name="date" value="${month===data.current_month.slice(0,7)?data.today:month+'-01'}" min="${month}-01" max="${data.today}" required></label><label class="lp-wide">항목<select name="rule" id="lpRule" required><option value="">항목 선택</option>${opts(data.rules,r=>r.code,r=>(r.kind==='plus'?'상점 +':'벌점 −')+r.points+'점 · '+r.label)}<option value="manual">직접 입력</option></select></label><div id="lpManual" class="lp-form lp-wide" hidden><label>구분<select name="kind"><option value="plus">상점</option><option value="minus">벌점</option></select></label><label>점수<input name="points" type="number" min="1" max="999" value="1"></label></div><label class="lp-wide">사유/메모 (직접 입력 시 필수)<textarea name="note" rows="2" maxlength="500"></textarea></label><button class="lp-wide">저장</button></form>`)+panel('상벌점 내역',history());
}
function passStatus(p){return p.used_at?'사용 완료':p.valid_month===data.current_month?'사용 가능':p.valid_month<data.current_month?'만료':'사용 예정';}
function passes(){
 const close=data.staff?panel('월말 정산','<p class="muted">'+(data.closed?'정산 완료':data.month>=data.current_month?'다음 달 1일부터 확정 가능':'아직 정산하지 않았습니다.')+'</p>'+btn('월말 확정 및 발급','close',data.closed||data.month>=data.current_month?'disabled':'')):'';
 const list=data.passes.map(p=>'<div class="lp-row"><div><strong>'+esc(name(p.student_id))+' · '+passStatus(p)+'</strong><p class="muted">발급 월 '+p.earned_month.slice(0,7)+' · 사용 가능 월 '+p.valid_month.slice(0,7)+' · '+p.duration+'분</p></div>'+(data.staff&&passStatus(p)==='사용 가능'&&data.month===data.current_month?btn('외출 승인','use','data-id="'+p.id+'"'):'')+'</div>').join('')||empty('외출권이 없습니다.');
 const outs=data.outings.map(o=>'<div class="lp-row"><div><strong>'+esc(name(o.student_id))+' · '+esc(o.category)+'</strong><p class="muted">'+esc(o.date)+' '+time5(o.from)+'~'+time5(o.to)+(o.note?' · '+esc(o.note):'')+'</p></div><div class="lp-end">'+(o.returned?'복귀 확인':data.staff?btn('복귀 확인','return','data-id="'+o.id+'"'):'복귀 대기')+'</div></div>').join('')||empty('외출 기록이 없습니다.');
 return close+panel('외출권',list)+(data.staff?panel('일반 승인 외출','<p class="muted">타학원 수강·병원 진료·가족 모임 및 긴급·안전상 외출은 외출권을 차감하지 않습니다.</p>'+btn('일반 외출 등록','ordinary')):'')+panel('외출 기록',outs);
}
function settings(){
 if(!data.owner)return '';
 return panel('외출권 기준',`<form id="lpSettings" class="lp-form"><label>최소 순상점<input name="threshold" type="number" min="1" max="9999" value="${data.settings.threshold}" required></label><label>허용 시간(분)<input name="duration" type="number" min="1" max="1440" value="${data.settings.duration}" required></label><button class="lp-wide">기준 저장</button></form><p class="muted">아직 정산하지 않은 월에만 적용합니다.</p>`)+panel('실장 생활관리 권한 위임·회수','<p class="muted">총괄 원장만 변경 가능합니다. 권한을 부여하면 상벌점 등록·취소, 월말 정산, 외출 승인·복귀 확인이 가능합니다.</p>'+ (data.managers.map(m=>'<div class="lp-row"><div><strong>'+esc(m.name)+'</strong><p>'+ (m.enabled?'권한 부여됨':'미부여')+'</p></div>'+btn(m.enabled?'권한 회수':'권한 부여','grant','data-id="'+esc(m.id)+'" data-enabled="'+!m.enabled+'"')+'</div>').join('')||empty('승인된 실장 계정이 없습니다.')));
}
function outing(p){
 const today=data.month===data.current_month?data.today:month+'-01';
 $('lpContent').innerHTML=panel(p?'외출권 사용 승인':'일반 승인 외출',`<form id="lpOut" class="lp-form"><input type="hidden" name="pass_id" value="${p?.id||''}"><label class="lp-wide">학생<select name="student_id" required>${p?'<option value="'+esc(p.student_id)+'">'+esc(name(p.student_id))+'</option>':studentOpts()}</select></label><label class="lp-wide">유형<select name="category">${(p?['외출권 사용']:['타학원 수강','병원 진료','가족 모임','긴급·안전상 외출']).map(x=>'<option>'+x+'</option>').join('')}</select></label><label class="lp-wide">외출일<input name="date" type="date" value="${today}" min="${month}-01" max="${data.today}" required></label><label>외출 시각<input name="from" type="time" required></label><label>복귀 예정<input name="to" type="time" required></label><label class="lp-wide">사유 / 목적지<textarea name="note" maxlength="500" required></textarea></label><button class="lp-wide">승인 및 기록</button>${btn('돌아가기','cancel','class="secondary lp-wide"')}</form>`);
}
document.addEventListener('change',e=>{if(e.target.id==='lpMonth'){month=e.target.value;void call()}if(e.target.id==='lpRule')$('lpManual').hidden=e.target.value!=='manual';});
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-life-action]');if(!b||!member()||busy)return;
 const a=b.dataset.lifeAction;if(a==='refresh'){void call();return}if(!data)return;
 if(a==='tab'){tab=b.dataset.tab;render();return}if(a==='cancel'){render();return}
 if(!data.staff)return;
 if(a==='ordinary'){outing();return}if(a==='use'){outing(data.passes.find(p=>String(p.id)===b.dataset.id));return}
 if(a==='close'){if(await appConfirm(month+' 정산을 확정하여 대상 학생에게 외출권을 발급하시겠습니까? 이후 점수 수정이 불가능합니다.'))await call('close');return}
 if(a==='void'){const r=data.records.find(x=>String(x.id)===b.dataset.id);if(!r)return;$('lpContent').innerHTML=panel('기록 취소',`<p>${esc(name(r.student_id))} · ${esc(r.label)}</p><form id="lpVoid"><input type="hidden" name="id" value="${r.id}"><label>취소 사유<textarea name="note" required maxlength="500"></textarea></label><button>취소 확정</button>${btn('돌아가기','cancel','class="secondary"')}</form>`);return}
 if(a==='return'){if(await appConfirm('학생의 복귀를 확인했습니까?'))await call('return',{id:b.dataset.id});return}
 if(a==='grant'&&data.owner){const enabled=b.dataset.enabled==='true',m=data.managers.find(x=>x.id===b.dataset.id);if(m&&await appConfirm(m.name+' 실장의 생활관리 권한을 '+(enabled?'부여':'회수')+'할까요?'))await call('grant',{manager_id:m.id,enabled});}
});
document.addEventListener('submit',async e=>{
 const f=e.target,actions={lpRecord:'record',lpVoid:'void',lpOut:'outing',lpSettings:'settings'};if(!actions[f.id])return;e.preventDefault();if(busy||!data?.staff||!member())return;
 const payload=Object.fromEntries(new FormData(f));if(f.id==='lpOut'&&!await appConfirm('외출을 승인하고 기록하시겠습니까?'))return;if(f.id==='lpSettings'&&!await appConfirm('외출권 기준을 변경하시겠습니까?'))return;
 await call(actions[f.id],payload);
});
// The role-specific home renderer replaces the whole menu; preserve this entry
// even when an older cached renderer is still loaded.
function syncLifeMenu(){
 const menu=$('deskMenuItems');if(!menu)return;
 let b=menu.querySelector('[data-swipe-route="account_lifePointsPanel"]');
 if(!member()){b?.remove();return;}
 if(!b){
  b=document.createElement('button');b.type='button';
  b.textContent='생활포인트 · 상벌점·외출권';
  b.dataset.swipeRoute='account_lifePointsPanel';
  b.addEventListener('click',()=>void openSiteDestination('account_lifePointsPanel'));
 }
 const learning=Array.from(menu.children).find(el=>el.dataset.swipeRoute==='account_learningPanel'||/^일일 학습계획표(?: 확인)?$/.test(el.textContent.trim()));
 if(learning){if(learning.nextElementSibling!==b)learning.after(b);}
 else if(b.parentElement!==menu)menu.append(b);
}
const lifeMenu=$('deskMenuItems');
if(lifeMenu){new MutationObserver(syncLifeMenu).observe(lifeMenu,{childList:true});syncLifeMenu();}
window.CheonglaLifePoints={open,reset,member};
})();
