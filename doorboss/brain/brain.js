/* DoorBoss Rep Brain — PROTOTYPE. All data is fake; every action is a dry run. No network calls. */
(function(){
'use strict';
var $=function(s,r){return (r||document).querySelector(s)}, $$=function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))};
var KEY='doorboss.brain.v1';
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
var LEADS=[
 {id:'L1',name:'Dana Whitfield',addr:'412 Maple Ridge Dr',phone:'(555) 010-2231'},
 {id:'L2',name:'Ray & Tina Ortiz',addr:'88 Cedar Hollow Ln',phone:'(555) 010-7742'},
 {id:'L3',name:'Gloria Bennett',addr:'1290 Aspen Ct',phone:''},
 {id:'L4',name:'Kevin Liu',addr:'57 Juniper Way',phone:'(555) 010-9310'},
 {id:'L5',name:'The Hendersons',addr:'903 Willow Bend',phone:''},
 {id:'L6',name:'Priya Shah',addr:'21 Sagebrush Rd',phone:'(555) 010-4418'}
];
function lead(id){return LEADS.filter(function(l){return l.id===id})[0]||LEADS[0]}
function defaults(){return{
 theme:'dark',tab:'assistant',doors:23,appts:1,
 chat:[{r:'ai',t:'Morning Marcus. You have 2 appointments, 4 follow-ups due, and 38 doors to knock on Maple Ridge. Want me to read your day plan?'}],
 tasks:[
  {id:'t1',lane:'todo',t:'Call Dana Whitfield — utility bill photo',src:'ai',due:'Today 2:00 PM'},
  {id:'t2',lane:'todo',t:'Knock 1290 Aspen Ct (no phone on file)',src:'ai',due:'Today 4:30 PM'},
  {id:'t3',lane:'doing',t:'Prep proposal for Kevin Liu',src:'me',due:'Today'},
  {id:'t4',lane:'wait',t:'Ortiz — waiting on HOA approval letter',src:'rec',due:'Thu'},
  {id:'t5',lane:'done',t:'Logged 12 doors on Cedar Hollow',src:'ai',due:'Yesterday'}],
 plan:[
  {time:'10:30 AM',kind:'appt',t:'Appointment — Kevin Liu',d:'57 Juniper Way · bring 12-mo usage',phone:true},
  {time:'1:00 PM',kind:'fu',t:'Follow-up call — Dana Whitfield',d:'Asked for a callback after lunch',phone:true},
  {time:'1:20 PM',kind:'fu',t:'Follow-up text — Priya Shah',d:'Sent docs Monday; nudge',phone:true},
  {time:'2:15 PM',kind:'fu',t:'Follow-up call — Ray & Tina Ortiz',d:'HOA letter status',phone:true},
  {time:'3:00 PM',kind:'appt',t:'Appointment — Ortiz kitchen table',d:'Jamie joins by video',phone:true},
  {time:'4:00 PM',kind:'knock',t:'Knock — Gloria Bennett',d:'1290 Aspen Ct · no phone, must knock',phone:false},
  {time:'4:20 PM',kind:'knock',t:'Knock — The Hendersons',d:'903 Willow Bend · left door hanger last week',phone:false},
  {time:'4:40 PM',kind:'knock',t:'Maple Ridge sweep (36 doors)',d:'Best-hour zone for you',phone:false}],
 dispos:[
  {lead:'L4',out:'appt',rep:'Marcus T.',co:'Elite Solar Recovery',when:'Today 9:12 AM',note:'Set for 10:30 AM'},
  {lead:'L2',out:'callback',rep:'Marcus T.',co:'Elite Solar Recovery',when:'Yesterday 5:40 PM',note:'Call after HOA reply'},
  {lead:'L5',out:'noanswer',rep:'Jordan P.',co:'Solar Freedom',when:'Yesterday 4:02 PM',note:'Door hanger left'},
  {lead:'L6',out:'docs',rep:'Alyssa K.',co:'Elite Solar Recovery',when:'Mon 2:14 PM',note:'Needs ID + bill'},
  {lead:'L3',out:'ni',rep:'Marcus T.',co:'Elite Solar Recovery',when:'Mon 11:20 AM',note:'Renting — not owner'}],
 tickets:[],asked:false,msgCount:0,rec:{step:'consent',agreed:false}
}}
var S;try{S=JSON.parse(localStorage.getItem(KEY))||defaults()}catch(e){S=defaults()}
function save(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}}
function toast(t){var el=$('#toast');el.textContent=t;el.classList.add('on');clearTimeout(toast._t);toast._t=setTimeout(function(){el.classList.remove('on')},2400)}
function confetti(x,y){for(var i=0;i<18;i++){var c=document.createElement('i');c.className='conf';c.style.left=x+'px';c.style.top=y+'px';c.style.background=['#f05a1a','#ffb36b','#22c55e','#60a5fa'][i%4];c.style.setProperty('--dx',(Math.random()*200-100)+'px');c.style.setProperty('--dy',(Math.random()*160-40)+'px');document.body.appendChild(c);setTimeout(c.remove.bind(c),1100)}}
var DRY='Dry-run: nothing was sent';

/* ---------- theme + tabs ---------- */
function applyTheme(){document.documentElement.dataset.theme=S.theme}
$('#theme').onclick=function(){S.theme=S.theme==='dark'?'light':'dark';applyTheme();save()};
function movePill(){var b=$('#tabs button.on'),p=$('#pill');if(!b)return;p.style.left=b.offsetLeft+'px';p.style.width=b.offsetWidth+'px'}
function go(tab){S.tab=tab;save();$$('#tabs button').forEach(function(b){b.classList.toggle('on',b.dataset.tab===tab)});$$('.screen').forEach(function(s){s.classList.toggle('on',s.id==='s-'+tab)});movePill();
 if(tab==='day')renderDay(true);if(tab==='tasks')renderKB();if(tab==='dispo')renderDispo();if(tab==='rec')renderRec();if(tab==='assistant')scrollChat()}
$$('#tabs button').forEach(function(b){b.onclick=function(){go(b.dataset.tab)}});
window.addEventListener('resize',movePill);

/* ---------- assistant ---------- */
var POWERS={
 contract:{ico:'📄',ttl:'Send contract — intake portal',det:function(l){return 'Send the Recovery Agreement to '+l.name+' for e-sign via intake.elitesolarrecovery.com'}},
 void:{ico:'🗑️',ttl:'Void contract — intake portal',det:function(l){return 'Void the pending agreement for '+l.name+' (sent Mon)'}},
 note:{ico:'📝',ttl:'Add GHL note',det:function(l){return l.name+': "Wants a callback after the HOA replies. Spouse decides."'}},
 tag:{ico:'🏷️',ttl:'GHL tag + stage',det:function(l){return l.name+' → tag "hot-callback", stage "Appointment Set"'}},
 alert:{ico:'🔔',ttl:'GHL alert to manager',det:function(l){return 'Notify your manager: '+l.name+' asked for a pricing review'}},
 support:{ico:'🛟',ttl:'Text DoorBoss support',det:function(){return 'Message support desk: "Map pins load slowly on Maple Ridge"'}}
};
var SUGG=[['📋 Plan my day','plan my day'],['📄 Send contract to Dana','send contract to dana'],['📝 Note on Ortiz','add a note on ortiz'],['🏷️ Tag Kevin hot','tag kevin as hot'],['🗑️ Void Priya\'s contract','void contract priya'],['🛟 Text support','text support the map is slow'],['🔔 Alert manager','alert my manager about dana']];
$('#sugg').innerHTML=SUGG.map(function(s){return '<button class="chip" data-q="'+esc(s[1])+'">'+esc(s[0])+'</button>'}).join('');
$$('#sugg .chip').forEach(function(c){c.onclick=function(){ask(c.dataset.q)}});
function renderChat(){var h='';S.chat.forEach(function(m,i){h+=msgHTML(m,i)});$('#chat').innerHTML=h;bindCards();scrollChat()}
function msgHTML(m,i){
 if(m.r==='card'){var p=POWERS[m.p],l=lead(m.lead);var body='<div class="ttl">'+p.ico+' '+esc(p.ttl)+' <span class="tag">Needs approval</span></div><div class="det">'+esc(m.det||p.det(l))+'</div>';
  if(m.state==='pending')body+='<div class="acts"><button class="btn sm ok" data-a="ok" data-i="'+i+'">Approve</button><button class="btn sm" data-a="edit" data-i="'+i+'">Edit</button><button class="btn sm" data-a="no" data-i="'+i+'">Cancel</button></div>';
  else if(m.state==='ok')body+='<div class="done-badge">✓ Approved</div><div class="dry">'+DRY+'</div>';
  else body+='<div class="dry">Cancelled — nothing queued.</div>';
  return '<div class="msg ai approve card" data-testid="approve-card">'+body+'</div>'}
 if(m.r==='ticket')return '<div class="msg ai ticket" data-testid="ticket"><b>🎫 Support ticket #'+m.n+'</b><div class="dry">'+esc(m.t)+' · status: '+esc(m.st)+'</div></div>';
 return '<div class="msg '+m.r+'">'+esc(m.t)+'</div>'}
function bindCards(){$$('#chat [data-a]').forEach(function(b){b.onclick=function(e){var m=S.chat[+b.dataset.i];
 if(b.dataset.a==='edit'){var v=prompt('Edit before approving:',m.det||POWERS[m.p].det(lead(m.lead)));if(v){m.det=v;save();renderChat()}return}
 m.state=b.dataset.a==='ok'?'ok':'no';save();renderChat();
 if(m.state==='ok'){confetti(e.clientX,e.clientY);toast('✓ '+DRY);if(m.p==='support')fileTicket(m.det||'Map pins load slowly on Maple Ridge');
  addTask({t:POWERS[m.p].ttl+' — '+lead(m.lead).name,lane:'done',src:'ai',due:'Now'})}}})}
function scrollChat(){var c=$('#chat');c.scrollTop=c.scrollHeight}
function push(m){S.chat.push(m);if(S.chat.length>60)S.chat.splice(0,S.chat.length-60);save();renderChat()}
function say(t){push({r:'ai',t:t});if($('#speak').checked&&window.speechSynthesis){try{speechSynthesis.cancel();var u=new SpeechSynthesisUtterance(t.replace(/[^\w\s.,'?!:-]/g,''));u.rate=1.05;speechSynthesis.speak(u)}catch(e){}}}
function typing(cb,ms){var c=$('#chat'),d=document.createElement('div');d.className='msg ai typing';d.innerHTML='<span></span><span></span><span></span>';c.appendChild(d);scrollChat();setTimeout(function(){d.remove();cb()},ms||700)}
function findLead(q){var m=LEADS.filter(function(l){return q.indexOf(l.name.split(' ')[0].toLowerCase())>=0||q.indexOf(l.name.split(' ').slice(-1)[0].toLowerCase())>=0});return m[0]||LEADS[0]}
function ask(q){q=String(q||'').trim();if(!q)return;push({r:'me',t:q});S.msgCount++;var lq=q.toLowerCase(),l=findLead(lq);
 typing(function(){
  var p=null;
  if(S.awaitFeedback){S.awaitFeedback=false;fileTicket(q);say('Thanks — logged it for the tech desk. I\'ll tell you when it\'s fixed.');save();return}
  if(/void/.test(lq))p='void';else if(/contract|agreement|sign/.test(lq))p='contract';else if(/support|bug|slow|broken/.test(lq))p='support';
  else if(/note/.test(lq))p='note';else if(/tag|stage|hot/.test(lq))p='tag';else if(/alert|manager|notify/.test(lq))p='alert';
  if(p){say(p==='support'?'I drafted a message to support. Approve and I\'ll file it.':'Here\'s what I\'ll do for '+l.name+'. Tap approve when it looks right.');push({r:'card',p:p,lead:l.id,state:'pending',det:p==='support'&&lq.length>14?'Message support desk: "'+q+'"':null})}
  else if(/plan|day|today/.test(lq)){say('2 appointments: Kevin Liu at 10:30 and the Ortiz table at 3. 4 follow-ups with phones to call while driving. Then Gloria Bennett and the Hendersons have no phone, so they\'re knocks. Opening My Day.');setTimeout(function(){go('day')},1600)}
  else if(/record/.test(lq)){say('Opening the door recorder. Remember: ask first.');setTimeout(function(){go('rec')},1000)}
  else if(/dispo|outcome/.test(lq)){say('Opening the disposition sheet.');setTimeout(function(){go('dispo')},900)}
  else say('Got it. I can send or void contracts, add GHL notes, tags, stages and alerts, text support, or plan your day. Try a chip above.');
  if(!S.asked&&S.msgCount>=2&&!S.awaitFeedback){S.asked=true;S.awaitFeedback=true;setTimeout(function(){say('Quick one: anything in the app slowing you down? Just tell me and I\'ll pass it to the team.')},1400)}
  save()},650)}
function fileTicket(t){var n=1040+S.tickets.length+1;S.tickets.push({n:n,t:t,st:'open'});push({r:'ticket',n:n,t:t,st:'open — assigned to Chase (Tech/Support, dry-run)'});
 setTimeout(function(){var tk=S.chat.filter(function(m){return m.r==='ticket'&&m.n===n})[0];if(tk)tk.st='fixed';push({r:'ai support',t:'🛟 Chase (Support) replied on #'+n+': "We fixed that — pins now load 3× faster. Thanks for flagging it!"'});toast('Support replied on #'+n)},4500)}
$('#form').onsubmit=function(e){e.preventDefault();var v=$('#inp').value;$('#inp').value='';ask(v)};
// mic + waveform
var wave=$('#wave');for(var i=0;i<28;i++)wave.appendChild(document.createElement('i'));
var live=false,waveT=null,rec=null,simT=null,heard='';
function animWave(on){clearInterval(waveT);$$('#wave i').forEach(function(b){b.style.height='6px'});if(on)waveT=setInterval(function(){$$('#wave i').forEach(function(b,i){b.style.height=(6+Math.abs(Math.sin(Date.now()/180+i*.6))*22*Math.random()+4)+'px'})},90)}
var SIM=['add a note on ortiz they want a callback','tag kevin liu as hot','send the contract to dana whitfield','plan my day'];
function startTalk(){if(live)return;live=true;heard='';$('#mic').classList.add('live');animWave(true);$('#micHint').textContent='Listening… release or tap to send';
 var SR=window.SpeechRecognition||window.webkitSpeechRecognition;
 if(SR&&!window.__brainSim){try{rec=new SR();rec.interimResults=true;rec.onresult=function(e){heard=Array.prototype.map.call(e.results,function(r){return r[0].transcript}).join(' ');$('#inp').value=heard};rec.onerror=function(){rec=null;sim()};rec.start();return}catch(e){rec=null}}
 sim()}
function sim(){var s=SIM[(S.msgCount)%SIM.length],k=0;clearInterval(simT);simT=setInterval(function(){k+=2;heard=s.slice(0,k);$('#inp').value=heard+' ▍';if(k>=s.length){clearInterval(simT)}},45)}
function stopTalk(){if(!live)return;live=false;$('#mic').classList.remove('live');animWave(false);clearInterval(simT);if(rec){try{rec.stop()}catch(e){}}
 $('#micHint').innerHTML='Hold to talk · tap to toggle · <label><input type="checkbox" id="speak" checked style="width:auto"> talk back</label>';
 var t=(heard||SIM[S.msgCount%SIM.length]).trim();$('#inp').value='';ask(t)}
var downAt=0;$('#mic').addEventListener('pointerdown',function(e){e.preventDefault();downAt=Date.now();if(live){stopTalk();downAt=0}else startTalk()});
$('#mic').addEventListener('pointerup',function(){if(downAt&&Date.now()-downAt>450)setTimeout(stopTalk,250)});

/* ---------- my day ---------- */
function ring(el,val,max,label){var r=50,c=2*Math.PI*r,p=Math.min(1,val/max);el.innerHTML='<svg width="118" height="118" viewBox="0 0 118 118"><defs><linearGradient id="g'+el.id+'"><stop offset="0" stop-color="#f05a1a"/><stop offset="1" stop-color="#ffb36b"/></linearGradient></defs><circle cx="59" cy="59" r="'+r+'" stroke="rgba(127,127,127,.18)"/><circle class="p" cx="59" cy="59" r="'+r+'" stroke="url(#g'+el.id+')" stroke-dasharray="'+c+'" stroke-dashoffset="'+c+'"/></svg><div class="c"><div>'+Math.round(p*100)+'%<small>'+label+'</small></div></div>';
 requestAnimationFrame(function(){requestAnimationFrame(function(){var pc=$('circle.p',el);if(pc)pc.style.strokeDashoffset=c*(1-p)})})}
function renderDay(skel){$('#dayDate').textContent=new Date().toLocaleDateString([], {weekday:'short',month:'short',day:'numeric'});
 $('#stDoors').textContent=S.doors;$('#stAppts').textContent=S.appts;$('#stFu').textContent=S.plan.filter(function(p){return p.kind==='fu'}).length;
 ring($('#ring1'),S.doors/60*0.7+S.appts/3*0.3,1,'daily goal');
 var dp=$('#dayPlan');if(skel){dp.innerHTML='<div class="skel"></div><div class="skel"></div><div class="skel"></div><div class="skel"></div>';setTimeout(function(){drawPlan()},550)}else drawPlan()}
function drawPlan(){var groups=[['appt','📅 Appointments','b'],['fu','📞 Has phone — call or text','g'],['knock','🚪 No phone — must knock','y']];var h='',k=0;
 groups.forEach(function(g){var items=S.plan.filter(function(p){return p.kind===g[0]});if(!items.length)return;h+='<div class="grp">'+g[1]+' <span class="tag '+g[2]+'">'+items.length+'</span></div><div class="tl">';
  items.forEach(function(p){h+='<div class="ti" style="animation-delay:'+(k++*60)+'ms"><div class="card"><div class="row"><span class="t">'+esc(p.time)+'</span><div class="sp"></div>'+(p.phone?'<span class="tag g">has phone</span>':'<span class="tag y">knock</span>')+(p.src?' <span class="tag">'+esc(p.src)+'</span>':'')+'</div><div style="font-weight:650;margin-top:3px">'+esc(p.t)+'</div><div class="dry">'+esc(p.d)+'</div></div></div>'});h+='</div>'});
 $('#dayPlan').innerHTML=h}
$('#knock').onclick=function(e){S.doors++;save();renderDay(false);if(S.doors%10===0)confetti(e.clientX,e.clientY)};
$('#replan').onclick=function(){toast('🧠 Re-planning around traffic + your best hours…');renderDay(true)};

/* ---------- kanban ---------- */
var LANES=[['todo','To do'],['doing','Doing'],['wait','Waiting on homeowner'],['done','Done']];
var SRC={ai:'🧠 Assistant',rec:'🎙️ Recorder',me:'✍️ You'};
function addTask(t){t.id='t'+Date.now()+Math.floor(Math.random()*999);S.tasks.unshift(t);save()}
function renderKB(){$('#kb').innerHTML=LANES.map(function(L){var ts=S.tasks.filter(function(t){return t.lane===L[0]});return '<div class="lane" data-lane="'+L[0]+'" data-testid="lane-'+L[0]+'"><h3>'+L[1]+' <em>'+ts.length+'</em></h3>'+ts.map(function(t){return '<div class="tk" data-id="'+t.id+'">'+esc(t.t)+'<div class="m"><span class="tag '+(t.src==='rec'?'b':t.src==='ai'?'':'g')+'">'+SRC[t.src]+'</span>'+esc(t.due||'')+'</div></div>'}).join('')+'</div>'}).join('');
 $$('#kb .tk').forEach(dragify)}
function dragify(el){el.addEventListener('pointerdown',function(e){if(e.button>0)return;var sx=e.clientX,sy=e.clientY,started=false,r=el.getBoundingClientRect(),ghost,ph,over=null;
 function mv(ev){var dx=ev.clientX-sx,dy=ev.clientY-sy;if(!started){if(Math.abs(dx)+Math.abs(dy)<6)return;started=true;ghost=el.cloneNode(true);ghost.classList.add('drag');ghost.style.width=r.width+'px';document.body.appendChild(ghost);ph=document.createElement('div');ph.className='ph';ph.style.height=r.height+'px';el.replaceWith(ph)}
  var kb=$('#kb');if(ev.clientX>innerWidth-36)kb.scrollLeft+=14;else if(ev.clientX<36)kb.scrollLeft-=14;ghost.style.left=(r.left+dx)+'px';ghost.style.top=(r.top+dy)+'px';var t=document.elementFromPoint(ev.clientX,ev.clientY),ln=t&&t.closest('.lane');if(over&&over!==ln)over.classList.remove('over');over=ln;if(ln){ln.classList.add('over');if(ph.parentNode!==ln)ln.appendChild(ph)}}
 function up(){document.removeEventListener('pointermove',mv);document.removeEventListener('pointerup',up);document.removeEventListener('pointercancel',up);if(!started)return;ghost.remove();if(over){over.classList.remove('over');var task=S.tasks.filter(function(t){return t.id===el.dataset.id})[0];if(task&&task.lane!==over.dataset.lane){task.lane=over.dataset.lane;save();toast('Moved to “'+LANES.filter(function(L){return L[0]===task.lane})[0][1]+'”'+(task.lane==='done'?' 🎉':''))}}renderKB()}
 document.addEventListener('pointermove',mv);document.addEventListener('pointerup',up);document.addEventListener('pointercancel',up)})}
$('#addTask').onclick=function(){var t=prompt('New task');if(t){addTask({t:t,lane:'todo',src:'me',due:'Today'});renderKB()}};

/* ---------- disposition ---------- */
var OUTS=[['noanswer','🚪 No answer'],['ni','✋ Not interested'],['callback','📞 Callback'],['appt','📅 Appointment set'],['sat','🪑 Sat'],['sold','✍️ Sold / signed'],['docs','📎 Need docs'],['dq','⛔ Disqualified']];
var ROUTE={noanswer:['DoorBoss','Re-knock queue','Door hanger + re-knock in 2 days. No phone → stays on your route.'],
 ni:['DoorBoss','Nurture (90-day)','Suppressed from your route; long-term nurture only.'],
 callback:['Speed-to-Lead','Callback scheduled','Speed-to-Lead AI calls at the time set — babysitter won\'t double-touch your callbacks.'],
 appt:['Jamie appointment','Appointment Set','Lands on Jamie\'s calendar + confirmation (dry-run).'],
 sat:['Jamie appointment','Sat — pending decision','Follow-up babysitter watches for 48h silence.'],
 sold:['Paralegal','Contract signed → Intake','Intake portal opens a case; paralegal review queue.'],
 docs:['Paralegal','Docs requested','Portal doc checklist sent (dry-run); reminder task created.'],
 dq:['DoorBoss','Disqualified','Removed from all pipelines.']};
var NEXT=['Call back','Re-knock','Send docs link','Book appointment','Send contract','None'];
var dOut='callback',dFilter='all';
function renderDispo(){var ls=$('#dLead');if(!ls.options.length){ls.innerHTML=LEADS.map(function(l){return '<option value="'+l.id+'">'+esc(l.name+' — '+l.addr)+'</option>'}).join('');$('#dNext').innerHTML=NEXT.map(function(n){return '<option>'+n+'</option>'}).join('');var d=new Date(Date.now()+864e5);d.setHours(16,30,0,0);$('#dWhen').value=new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,16);
  ['dCo','dRep','dLead','dNext','dWhen'].forEach(function(id){$('#'+id).onchange=flow})}
 $('#outs').innerHTML=OUTS.map(function(o){return '<button class="out'+(o[0]===dOut?' on':'')+'" data-o="'+o[0]+'">'+o[1]+'</button>'}).join('');
 $$('#outs .out').forEach(function(b){b.onclick=function(){dOut=b.dataset.o;renderDispo()}});flow();list()}
function flow(){var r=ROUTE[dOut],co=$('#dCo').value;$('#flow').innerHTML='<span class="n">'+esc(co.split(' ')[0])+'</span><span class="ar">➜</span><span class="n" style="border-color:var(--accent)">'+esc(r[0])+'</span><span class="ar">➜</span><span class="n">'+esc(r[1])+'</span>';$('#flowWhy').textContent=r[2]+' Next: '+$('#dNext').value+'.'}
function list(){var f=[['all','All'],['mine','Mine'],['appt','Appointments'],['callback','Callbacks'],['Solar Freedom','Solar Freedom']];
 $('#dFilt').innerHTML=f.map(function(x){return '<button class="chip'+(x[0]===dFilter?' on':'')+'" data-f="'+esc(x[0])+'">'+x[1]+'</button>'}).join('');$$('#dFilt .chip').forEach(function(c){c.onclick=function(){dFilter=c.dataset.f;list()}});
 var rows=S.dispos.filter(function(d){return dFilter==='all'||(dFilter==='mine'&&d.rep==='Marcus T.')||d.out===dFilter||d.co===dFilter});
 $('#dList').innerHTML=rows.map(function(d){var o=OUTS.filter(function(x){return x[0]===d.out})[0];return '<div class="it"><div style="flex:1"><b>'+esc(lead(d.lead).name)+'</b><div class="dry">'+esc(d.when+' · '+d.rep+' · '+d.note)+'</div></div><span class="tag b">'+esc(ROUTE[d.out][0])+'</span><span style="font-size:12px">'+o[1]+'</span></div>'}).join('')||'<div class="dry">No dispositions match.</div>'}
$('#dSave').onclick=function(e){var l=$('#dLead').value;S.dispos.unshift({lead:l,out:dOut,rep:$('#dRep').value,co:$('#dCo').value,when:'Just now',note:$('#dNotes').value||'—'});
 if(dOut==='appt')S.appts++;if(dOut!=='ni'&&dOut!=='dq'&&$('#dNext').value!=='None')addTask({t:$('#dNext').value+' — '+lead(l).name,lane:'todo',src:'ai',due:$('#dWhen').value.replace('T',' ')});
 save();$('#dNotes').value='';list();confetti(e.clientX,e.clientY);toast('Routed to '+ROUTE[dOut][0]+' · '+DRY)};
$('#dPortal').onclick=function(){var l=lead($('#dLead').value);$('#pCtx').textContent=l.name+' · '+(OUTS.filter(function(o){return o[0]===dOut})[0][1]);
 $('#pBody').innerHTML='<div style="font-size:12px;color:#64748b;font-weight:700;letter-spacing:.5px">INTAKE PORTAL · MOCK</div><h2 style="margin:6px 0 12px">'+esc(l.name)+'</h2><div class="card"><b>Prefilled from DoorBoss</b><div style="margin-top:6px;font-size:14px">'+esc(l.addr)+'<br>'+esc(l.phone||'No phone on file')+'<br>Rep: '+esc($('#dRep').value)+' · '+esc($('#dCo').value)+'<br>Notes: '+esc($('#dNotes').value||'(none)')+'</div></div><div class="card"><b>Documents</b><div style="font-size:14px;margin-top:6px">☐ Utility bill · ☐ Photo ID · ☐ Recovery Agreement</div><button class="btn pri" style="margin-top:10px" onclick="this.textContent=\'Dry-run: nothing was sent\'">Send agreement (approve-first)</button></div><p style="color:#64748b;font-size:13px">The orange bar stays pinned on every portal page so the rep is never stranded.</p>';
 $('#portal').classList.add('on')};
$('#pBack').onclick=function(){$('#portal').classList.remove('on');toast('Back in DoorBoss — context kept')};

/* ---------- recorder ---------- */
var TX=[['Rep','Hi! I\'m Marcus with Elite Solar Recovery — following up on the panels.'],['Homeowner','Yeah, the installer went bankrupt and the system\'s been down since March.'],['Rep','That\'s exactly what we fix. Who else is on the loan?'],['Homeowner','My husband. He\'s home tomorrow — come by around 4:30.'],['Homeowner','Can you text me the paperwork list? Bills are in a drawer somewhere.'],['Rep','Absolutely. I\'ll send it tonight.']];
var recT=null,waveR=null;
function renderRec(){var r=S.rec,b=$('#recBody');
 if(r.step==='consent'){b.innerHTML='<div class="h2">Door Recorder</div><p class="sub">Consent first. Always.</p><div class="card consent"><div style="font-size:44px">🎙️</div><div class="q">“Can I record? It\'s just a note taker.”</div><p class="sub">Say it out loud. If they hesitate, skip it — notes by hand are fine.</p><p class="sub" data-testid="two-party-note" style="font-size:12px">⚖️ CA &amp; NV: both parties must agree before you record (two-party consent).</p><div class="card" style="text-align:left;box-shadow:none"><b>Script</b><p style="margin:6px 0 0;font-size:14px">“So I don\'t miss anything, mind if my phone takes notes while we talk? It\'s just for me — nothing gets posted or shared.”</p></div>'+
  '<div class="row" style="justify-content:center;margin:16px 0"><button class="sw'+(r.agreed?' on':'')+'" id="agree" data-testid="consent-toggle" aria-label="Homeowner agreed"></button><b>Homeowner agreed</b></div><button class="btn pri" id="startRec" data-testid="start-rec" '+(r.agreed?'':'disabled style="opacity:.45"')+'>● Start recording</button></div>';
  $('#agree').onclick=function(){r.agreed=!r.agreed;save();renderRec()};$('#startRec').onclick=function(){if(!r.agreed)return;r.step='live';r.lines=0;save();renderRec()};return}
 if(r.step==='live'){b.innerHTML='<div class="row"><span class="recdot"></span><b>Recording</b><span class="dry" id="rtime">0:00</span><div class="sp"></div><span class="tag g">Consent logged</span></div><div class="bigwave" id="bw"></div><div class="card"><b>Live transcript</b><div class="tx" id="tx"></div></div><div class="row" style="justify-content:center;margin-top:14px"><button class="btn pri" id="stopRec" data-testid="stop-rec">■ Stop &amp; summarize</button></div>';
  var bw=$('#bw');for(var i=0;i<40;i++)bw.appendChild(document.createElement('i'));clearInterval(waveR);waveR=setInterval(function(){$$('#bw i').forEach(function(x,i){x.style.height=(8+Math.random()*50*Math.abs(Math.sin(Date.now()/250+i/3)))+'px'})},100);
  var sec=0,n=0;clearInterval(recT);recT=setInterval(function(){sec++;var rt=$('#rtime');if(!rt){clearInterval(recT);return}rt.textContent='0:'+(sec<10?'0':'')+sec;if(n<TX.length){var p=document.createElement('p');p.innerHTML='<b>'+TX[n][0]+':</b> '+esc(TX[n][1]);$('#tx').appendChild(p);$('#tx').scrollTop=1e4;n++}},window.__brainFast?120:1100);
  $('#stopRec').onclick=function(){clearInterval(recT);clearInterval(waveR);r.step='sum';r.acts={};save();renderRec()};return}
 // summary
 b.innerHTML='<div class="h2">AI notes</div><p class="sub">From a 1-min door conversation · Ortiz household</p><div id="sumBody"><div class="skel"></div><div class="skel"></div><div class="skel"></div></div>';
 setTimeout(function(){var acts=[['book','📅 They said 4:30 tomorrow — book it?','Adds appointment to My Day + Jamie calendar'],['docs','📎 Text the paperwork list?','Portal doc checklist via SMS (approve-first)'],['note','📝 Save these notes to GHL?','Note on contact: installer bankrupt, down since March, spouse on loan']];
  var h='<div class="card" style="margin-bottom:12px"><b>Summary</b><ul style="margin:8px 0 0;padding-left:18px;font-size:14px"><li>Installer went bankrupt; system down since March</li><li>Spouse is co-borrower — both present tomorrow</li><li>Needs a paperwork list; bills not handy</li></ul><div class="row wrap" style="margin-top:8px"><span class="tag g">Warm</span><span class="tag b">Spouse decision</span><span class="tag">Speed-to-Lead: paused for 24h (rep owns)</span></div></div>';
  acts.forEach(function(a){var st=r.acts[a[0]];h+='<div class="card approve" style="margin-bottom:10px;max-width:none" data-testid="rec-act"><div class="ttl">'+a[1]+'</div><div class="det">'+a[2]+'</div>'+(st?(st==='yes'?'<div class="done-badge">✓ Done — added to Tasks'+(a[0]==='book'?' + My Day':'')+'</div><div class="dry">'+DRY+'</div>':'<div class="dry">Skipped.</div>'):'<div class="acts"><button class="btn ok" data-y="'+a[0]+'">Yes</button><button class="btn" data-n="'+a[0]+'">No</button></div>')+'</div>'});
  h+='<button class="btn" id="newRec" style="margin-top:6px">New recording</button>';$('#sumBody').innerHTML=h;
  $$('#sumBody [data-y]').forEach(function(x){x.onclick=function(e){var k=x.dataset.y;r.acts[k]='yes';
   if(k==='book'){S.plan.unshift({time:'Tomorrow 4:30 PM',kind:'appt',t:'Appointment — Ray & Tina Ortiz',d:'Booked from door recording · spouse present',phone:true,src:'🎙️ recorder'});S.appts++;addTask({t:'Ortiz appointment tomorrow 4:30 PM',lane:'todo',src:'rec',due:'Tomorrow 4:30 PM'})}
   if(k==='docs')addTask({t:'Ortiz — waiting on utility bill + ID',lane:'wait',src:'rec',due:'Tomorrow'});
   if(k==='note')addTask({t:'GHL note saved — Ortiz door visit',lane:'done',src:'rec',due:'Now'});
   save();confetti(e.clientX,e.clientY);toast('✓ '+DRY);renderRec()}});
  $$('#sumBody [data-n]').forEach(function(x){x.onclick=function(){r.acts[x.dataset.n]='no';save();renderRec()}});
  $('#newRec').onclick=function(){S.rec={step:'consent',agreed:false};save();renderRec()}},r._seen?0:700);r._seen=true}

/* ---------- boot ---------- */
applyTheme();renderChat();
var q=new URLSearchParams(location.search);if(q.get('lead')){var L=LEADS.filter(function(l){return l.id===q.get('lead')})[0];if(L)toast('Opened from DoorBoss · '+L.name)}
var start=q.get('tab')||S.tab||'assistant';go(start);setTimeout(movePill,50);
window.__brainReset=function(){localStorage.removeItem(KEY);location.reload()};
})();
/* Deep-link back: return to the exact DoorBoss page the rep came from (keeps map/house state) */
(function(){var b=document.getElementById('backDB');try{var r=document.referrer;if(r&&new URL(r).origin===location.origin&&/\/doorboss\//.test(r)&&!/\/brain\//.test(r))b.href=r}catch(e){}})();
