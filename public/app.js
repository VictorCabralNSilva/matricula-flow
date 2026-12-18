
(()=>{
function central(files){
 const csv=name=>files[name+'.csv'].trim().split(/\r?\n/).slice(1).map(line=>line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map(x=>x.replace(/^"|"$/g,'')));
 const norm=x=>x.trim().toLowerCase(), date=x=>x?x.slice(0,10).split('-').reverse().join('/'):'—',today='2030-12-15',group='Alunos',campaign='Campanha Especial';
 function end(d,n){const [y,m,i]=d.split('-').map(Number);return new Date(Date.UTC(y,m-1+n,Math.min(i,new Date(Date.UTC(y,m+n,0)).getUTCDate()))).toISOString().slice(0,10)}
 const orders=csv('vendas').map(([id,day,email,platform,offer,status])=>({id,day,email:norm(email),platform,offer,status,name:email.split('@')[0].split('.').map(x=>x[0].toUpperCase()+x.slice(1)).join(' ')}));
 const plans=csv('ofertas').map(([offer,price,group,duration])=>({offer,price,group,months:parseInt(duration)}));
 const members=csv('membros').map(([email,group,level,last])=>({email:norm(email),group,level,last}));
 const order=id=>orders.find(x=>x.id===id), batch=orders.filter(x=>x.offer===campaign);
 function parseEvent(obj){
  let e;
  if(obj.event==='PURCHASE_APPROVED'){
    const d=obj.data;e={platform:'A',id:d.transaction,type:'aprovada',date:d.approved_at,email:norm(d.buyer.email),offer:d.product.offer_name};
    if(!Number.isFinite(Date.parse(e.date))||!e.date.includes('T'))throw Error('Horário de aprovação inválido.');
  }else if(obj.tipo==='reembolso'){
    const bits=/^(\d\d)\/(\d\d)\/(\d{4}) (\d\d:\d\d)$/.exec(obj.data_evento);
    if(!bits)throw Error('Data de reembolso inválida.');
    e={platform:'B',id:obj.id_venda,type:'reembolsada',date:bits[3]+'-'+bits[2]+'-'+bits[1]+'T'+bits[4],email:norm(obj.cliente.email),offer:obj.oferta};
  }else throw Error('Formato sem adaptador neste protótipo.');
  const o=order(e.id);
  if(!o||o.platform!==e.platform||o.email!==e.email||o.offer!==e.offer||o.status!==e.type||e.date.slice(0,10)<o.day)throw Error('O evento diverge da venda. Encaminhar para revisão.');
  return {...e,key:[e.platform,e.id,e.type].join('/')};
 }
 function log(s,id,action,desc,who='Operação',status='ok'){
  s.logs.push({seq:s.logs.length+1,id,action,desc,who,status,time:new Date().toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo',hour12:false})})
 }
 function ingest(s,obj){
  const e=parseEvent(obj);
  if(s.events[e.key]){
    if(s.events[e.key].date!==e.date)throw Error('Ocorrência conflitante. Revisão necessária.');
    log(s,e.id,'Evento repetido','Plataforma '+e.platform+' · nenhum novo efeito sobre a matrícula.','Sistema','info');return false;
  }
  s.events[e.key]=e;log(s,e.id,'Evento conciliado',e.platform+' · '+e.type+' · '+date(e.date)+' às '+e.date.slice(11,16)+' · venda já presente no CSV.','Sistema','info');return true
 }
 function init(){
  const s={months:0,members:members.map(m=>({...m})),logs:[],tries:{},events:{},linked:false,protected:[],removed:[],reminded:false};
  ingest(s,JSON.parse(files['a.json']));ingest(s,JSON.parse(files['b.json']));return s
 }
 const member=(s,email)=>s.members.find(m=>m.email===norm(email));
 const candidate=order('M107').email.split('@')[0]+'.trabalho@example.invalid';
 function decide(s,o,ref=today){
  if(!o)return {state:'investigate',reason:'Sem compra no recorte'};
  const verified=o.id==='M107'&&s.linked, email=verified?candidate:o.email;
  const matches=s.members.filter(m=>m.email===email);
  const m=matches[0],inside=m?.group===group;
  const rule=plans.find(p=>p.offer===o.offer)||(o.offer===campaign&&s.months?{group,months:s.months}:null);
  const until=rule&&o.day?end(o.day,rule.months):null;
  const status=(state,reason)=>({state,reason,until,m,inside:!!inside});
  if(!o.day||!o.email||!o.status||!o.offer||matches.length>1)return status('investigate','Dados incompletos ou duplicados');
  if(!verified&&!m&&s.members.some(x=>x.email.split('@')[0].startsWith(email.split('@')[0]+'.')))return status('identity','E-mails divergentes');
  if(o.status!=='aprovada'&&o.status!=='reembolsada')return status('investigate','Pagamento a confirmar');
  if(s.protected.includes(o.id))return status('protected','Outra matrícula vigente');
  if(o.status==='reembolsada')return status(!m?'investigate':inside?'refund':'removed',!m?'Identidade a verificar':inside?'Reembolso com grupo ativo':'Saída confirmada');
  if(!rule)return status('offer','Oferta sem regra');
  if(ref<o.day)return status('investigate','Compra futura');
  if(ref>=until)return status('expired','Vigência encerrada');
  if(m&&!inside)return status('investigate','Grupo divergente');
  if(inside)return status(m.last==='nunca'&&o.id==='M104'&&!s.reminded?'activation':'ok',m.last==='nunca'?'Sem primeiro acesso':'Grupo correto');
  if(s.tries[o.id])return status('failed','Inclusão não confirmada');
  return status('allow','Inclusão permitida');
 }
 function attempt(s,o,fail){
  const state=decide(s,o).state;
  if(!['allow','failed'].includes(state))return false;
  s.tries[o.id]=(s.tries[o.id]||0)+1;
  if(fail){log(s,o.id,'Falha simulada · '+o.name,'A comunidade não confirmou a inclusão. Nenhum acesso gravado.','Comunidade','error');return false}
  s.members.push({email:o.email,group,level:'Básico',last:'nunca'});
  if(member(s,o.email)?.group===group){log(s,o.id,'Grupo confirmado · '+o.name,'Fora do grupo → Alunos · tentativa '+s.tries[o.id]+'. Primeira entrada ainda não registrada.','Comunidade');return true}
  return false
 }
 function act(s,cmd,input={}){
  const {id}=input,o=order(id),d=decide(s,o);
  if(cmd==='apply'&&!s.months&&[6,12].includes(input.months)&&input.checked===true){
    s.months=input.months;log(s,'camp','Regra cadastrada','Campanha Especial · A, B e C → Alunos · '+s.months+' meses desde a compra. Regra simulada.');
    batch.forEach(x=>attempt(s,x,x.id==='M108'&&input.fail===true));return true
  }
  if(cmd==='retry'&&d.state==='failed'){
    log(s,id,'Repetição individual',o.name+' · somente a inclusão pendente será repetida.','Operação','info');return attempt(s,o,false)
  }
  if(cmd==='event'&&['a','b'].includes(input.file))return ingest(s,JSON.parse(files[input.file+'.json']));
  if(cmd==='recheck'&&s.months){
    const pending=batch.filter(x=>decide(s,x).state!=='ok').length;
    log(s,'camp','Nova conferência','Regra preservada · '+pending+' pendências · nenhum acesso duplicado.','Sistema','info');return true
  }
  if(cmd==='link'&&id==='M107'&&d.state==='identity'&&input.a===true&&input.b===true&&member(s,candidate)?.group===group){
    s.linked=true;log(s,id,'Vínculo verificado','Confirmação simulada das duas contas. E-mails e nível preservados.');return true
  }
  if(cmd==='undoLink'&&s.linked&&id==='M107'){s.linked=false;log(s,id,'Vínculo desfeito','Sem alteração no grupo.','Operação','info');return true}
  if(cmd==='keep'&&['expired','refund'].includes(d.state)&&input.right==='active'){
    s.protected.push(id);log(s,id,'Acesso preservado','Consulta simulada encontrou outra matrícula ativa para o mesmo grupo.');return true
  }
  if(cmd==='remove'&&d.state==='refund'&&input.right==='none'&&input.approve===true&&d.inside&&!s.protected.includes(id)){
    const other=orders.filter(x=>x.id!==id&&x.email===o.email&&!s.removed.includes(x.id));
    if(other.length)return false;
    log(s,id,'Remoção aprovada','Revisão humana simulada · histórico completo conferido e nenhum outro direito vigente.');
    d.m.group='';s.removed.push(id);
    if(!member(s,o.email).group)log(s,id,'Saída confirmada','Alunos → fora do grupo. Perfil e nível preservados.','Comunidade');
    return true
  }
  if(cmd==='nudge'&&id==='M104'&&d.state==='activation'){s.reminded=true;log(s,id,'Orientação simulada','Grupo mantido. Nenhum envio externo.');return true}
  return false
 }
 function tickets(s){
  const q=batch.map(o=>decide(s,o)),n=q.filter(x=>x.state==='ok').length;
  return [{id:'camp',name:campaign,reason:!s.months?'Regra pendente':n===3?'3 de 3 confirmadas':n+' de 3 confirmadas',state:!s.months?'offer':n===3?'ok':'failed',n},
  ...['M110','M107','M103','M112','tiago','M104','M101','M102','M109','M111'].map(id=>{
    const o=order(id);return {id,name:o?.name||'Tiago Muniz',...decide(s,o),...(id==='M104'&&s.reminded?{reason:'Orientação simulada'}:{})}
  })].map(x=>({...x,open:!['ok','removed','protected'].includes(x.state)}))
 }
 return {date,today,group,orders,members,plans,batch,order,norm,init,decide,act,tickets,parseEvent,ingest,end,member,candidate};
}
function supportModel(){
 const guide={
  offer:['O pagamento foi aprovado','Falta a regra da oferta','Confirmar grupo e duração com a operação','sua compra foi aprovada','vamos verificar a regra da oferta antes de confirmar sua entrada no grupo'],
  failed:['A compra está válida','A comunidade não confirmou a inclusão','Repetir apenas a inclusão pendente e conferir o grupo','seu pagamento está confirmado','vamos conferir a inclusão no grupo e avisar quando a entrada estiver confirmada'],
  refund:['A compra foi reembolsada','O grupo ainda consta no cadastro','Verificar outras matrículas e preservar o acesso até a revisão','seu reembolso está registrado','vamos verificar se outra matrícula mantém seu acesso antes de alterar o grupo'],
  expired:['A validade desta compra terminou','Há um acesso posterior e a amostra é parcial','Investigar possível renovação sem retirar o acesso','precisamos conferir se houve renovação da sua matrícula','vamos consultar o histórico antes de qualquer alteração no seu acesso'],
  identity:['A compra e o perfil usam e-mails diferentes','A titularidade ainda não foi comprovada','Pedir a confirmação de ambos os endereços sem vincular as contas','precisamos confirmar quais e-mails você usa para a compra e para as aulas','vamos orientar a verificação das duas contas sem alterar seu cadastro'],
  investigate:['O perfil aparece na comunidade','As vendas disponíveis não comprovam a situação da matrícula','Consultar o histórico completo e manter o grupo','encontramos seu perfil na comunidade','vamos consultar o histórico da sua matrícula antes de qualquer alteração'],
  activation:['O perfil já está no grupo','A primeira entrada ainda não foi registrada','Oferecer ajuda com o primeiro acesso sem criar outra matrícula','seu perfil já aparece no grupo Alunos','podemos ajudar você a entrar pela primeira vez e encontrar as aulas'],
  protected:['Há outro direito ativo','A matrícula adicional mantém o grupo','Preservar a participação','outra matrícula válida mantém seu acesso','você pode continuar usando seu perfil de sempre'],
  removed:['A compra foi reembolsada','A saída do grupo foi confirmada após revisão','Informar que o perfil foi preservado','a saída do grupo foi confirmada após a revisão do reembolso','seu cadastro foi preservado'],
  ok:['Há um direito vigente','A comunidade confirmou o grupo','Orientar a entrada pelo perfil já cadastrado','sua participação no grupo Alunos está confirmada','se precisar de ajuda para entrar, conte com a equipe']
 };
 // Classificador de intenção treinado localmente com frases sintéticas. Só orienta a redação.
 const samples={
 urgent:['preciso entrar agora na aula','minha aula começa em dez minutos','é urgente tenho aula hoje','estou aguardando a aula ao vivo agora','tenho pressa começa em breve','vou perder a aula','minha primeira aula já começou','começa daqui a pouco'],
 upset:['estou frustrado já pedi ajuda','muito chateada irritada com a demora','não aguento mais reclamar','péssimo serviço decepcionada','absurdo ninguém resolve faz dias','estou cansado de pedir socorro','já esperei muito tempo e nada'],
 normal:['tenho dúvida sobre minha matrícula','podem verificar meu acesso','como faço para entrar no grupo','oi preciso de ajuda com o cadastro','comprei o curso e queria informações','olá queria conferir meu pagamento','qual meu email','quero saber o motivo']
 };
 const words=t=>t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().match(/[a-z]{3,}/g)||[];
 const all=new Set(),stats=Object.entries(samples).map(([k,list])=>{const dict=new Map(),tokens=words(list.join(' '));for(const w of tokens){all.add(w);dict.set(w,(dict.get(w)||0)+1)}return {k,dict,n:tokens.length}});
 function predict(t){
  const x=words(t).filter(w=>all.has(w));if(!x.length)return 'normal';
  const picked=stats.map(({k,dict,n})=>[k,x.reduce((a,w)=>a+Math.log((1+(dict.get(w)||0))/(n+all.size)),k==='normal'?.32:0)]).sort((a,b)=>b[1]-a[1])[0][0];
  const evidence=words(t);
  if(picked==='urgent'&&!evidence.some(w=>/^(urgente|urgencia|agora|pressa|minutos?|comecou|breve|perder|atrasad[oa])$/.test(w)))return 'normal';
  if(picked==='upset'&&!evidence.some(w=>/^(frustr|chatead|irritad|demora|pessim|absurdo|cansad|aguento|reclam|decepcion|esperei|transtorno)/.test(w)))return 'normal';
  return picked
 }
 function explain(name,state,msg){
  let [a,b,c,d,e]=guide[state]||guide.investigate;
  const tone=predict(msg),intro={urgent:'Entendo a urgência. ',upset:'Sinto muito pelo transtorno. ',normal:''}[tone];
  return {reason:a+'. '+b+'. '+c+'.',reply:'Oi, '+name+'! '+intro+d[0].toUpperCase()+d.slice(1)+'. '+e[0].toUpperCase()+e.slice(1)+'.',tone}
 }
 return {guide,predict,explain}
}
function showDesk(el,files,logo,local){
 const e=central(files),ai=supportModel(),{date,tickets,order,decide,batch,member,act}=e;
 // sj-casos-v4
 let scope='',origin='pending';
 let s=e.init(),page='pending',id='camp',mode='',message='',alert='',q='',draft={},aiTarget='',answer=null,prompt='',busy=false,generation=0,custom={name:'',problem:'identity'};
 const esc=x=>String(x??'').replace(/[&<>"']/g,a=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[a]));
 const paths={
  queue:'<path d="M4.2 5.4a2 2 0 0 1 2-1.4h11.6a2 2 0 0 1 2 1.4L22 13v5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-5z"/><path d="M2 13h5.6l1.8 3h5.2l1.8-3H22"/>',
  people:'<circle cx="9" cy="7.5" r="3.6"/><path d="M2.5 20v-1.6a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5V20M16 4.3a3.6 3.6 0 0 1 0 6.5M18 14a5 5 0 0 1 3.5 4.8V20"/>',
  clock:'<circle cx="12" cy="12" r="9.35"/><path d="M12 6.5V12l3.9 2.4"/>',
  wait:'<circle cx="12" cy="12" r="9.25"/><path d="M12 6.9V12l3.6 2.2"/>',
  rew:'<path d="M3 10a9.1 9.1 0 1 1 1.8 7.7M3 4.5V10h5.5"/>',
  reset:'<path d="M3 10a9.1 9.1 0 1 1 1.8 7.7M3 4.5V10h5.5"/>',
  event:'<path d="M2 12h5l3.2-8.5 4 17 3-8.5H22"/>',
  cal:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7.5 3v4m9-4v4M3 10h18m-13 4h.2m3.8 0h.2m3.8 0h.2M8 17h.2m3.8 0h.2"/>',
  info:'<circle cx="12" cy="12" r="9.3"/><path d="M12 11.5v5M12 7.6h.01"/>',
  ok:'<path d="m4.8 12.2 4.6 4.6L19.3 7"/>',
  error:'<path d="m6.2 6.2 11.6 11.6M17.8 6.2 6.2 17.8"/>',
  review:'<circle cx="10.6" cy="10.6" r="7.4"/><path d="m16 16 5 5"/>',
  ai:'<path d="M4.5 4.5h15a2 2 0 0 1 2 2V16a2 2 0 0 1-2 2h-11L3 21V6a1.5 1.5 0 0 1 1.5-1.5Z"/><path d="m12 7.5 1.1 2.6L16 11.3l-2.9 1.1L12 15l-1.1-2.6L8 11.3l2.9-1.2Z"/>',
  go:'<path d="m9 6 6 6-6 6"/>',
  plus:'<path d="M5 12h14M12 5v14"/>',
  tag:'<path d="M3.5 4.5v6.7L13 20.7a1.7 1.7 0 0 0 2.4 0l5.3-5.3a1.7 1.7 0 0 0 0-2.4l-9.5-9.5H4.5a1 1 0 0 0-1 1Z"/><circle cx="8" cy="8" r="1.3"/>'
 };
 const icon=n=>'<svg viewBox="0 0 24 24" class="ic ic-'+n+'" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">'+(paths[n]||paths.info)+'</svg>';
 const B=(a,t,c='btn',dis=false,attrs='')=>`<button type="button" class="${c}" data-a="${a}" ${dis?'disabled':''} ${attrs}>${t}</button>`;
 const badge=(t,c='info')=>`<span class="tag ${c}">${icon(c)}${t}</span>`;
 const tone=state=>['ok','removed','protected'].includes(state)?'ok':state==='failed'?'error':['offer','refund','identity','expired'].includes(state)?'wait':'info';
 const row=(...x)=>`<div class="inline">${x.join('')}</div>`;
 const pair=(a,b,c='')=>`<div class="flex ${c}">${a}${b}</div>`;
 const stack=(...a)=>`<div class="stack">${a.join('')}</div>`;
 const box=(...a)=>`<section class="box inner stack">${a.join('')}</section>`;
 const note=t=>`<p class="note">${t}</p>`;
 const tip=(a,b,c='info')=>`<div class="banner ${c}">${icon(c)}<div><b>${a}</b>${b}</div></div>`;
 const facts=arr=>'<dl>'+arr.map(([k,v])=>`<div class="fact"><dt>${k}</dt><dd>${v}</dd></div>`).join('')+'</dl>';
 const select=(field,label,list,val)=>`<label>${label}<select data-f="${field}">${list.map(([k,v])=>`<option value="${k}" ${String(val)===String(k)?'selected':''}>${v}</option>`).join('')}</select></label>`;
 const check=(k,label)=>`<label class="check"><input data-f="${k}" type="checkbox" ${draft[k]?'checked':''}>${label}</label>`;
 const initials=n=>n.split(' ').map(w=>w[0]).slice(0,2).join('');
 const avatar=x=>`<span class="avatar ${x.id==='camp'?'camp':'t'+((parseInt(x.id.slice(1))||1)%4)}">${x.id==='camp'?icon('tag'):initials(x.name)}</span>`;
 const trail=(step,labels=['Pagamento','Oferta','Grupo','Primeira entrada'])=>'<div class="journey" aria-label="Jornada da matrícula">'+labels.map((l,i)=>`<div class="stop ${i<step?'past':i===step?'here':''}" aria-label="${i<step?'Concluído':i===step?'Ponto atual':'Aguardando'}"><i>${i<step?icon('ok'):i+1}</i>${l}</div>`).join('')+'</div>';
 const head=(mini,t,b='')=>pair(`<div><div class="kicker">${mini}</div><h2>${t}</h2></div>`,b,'detailtop');
 const foot=(l,r)=>pair(l,r,'cta');
 const audit=()=>B(page==='events'?'history':'caseHistory',icon('clock')+' Ver histórico','link');
 const goBack=()=>B('back','Voltar');
 const ref=()=>draft.ref||e.today;
 const tab=(p,t,i,num)=>B(p,icon(i)+t+(num?`<span class="number">${num}</span>`:''),'',false,`aria-pressed="${page===p}"`);
 const titles={pending:['Pendências','Confira o que impede a entrada ou exige revisão.'],all:['Matrículas','Compras, vínculos e situação do grupo.'],history:['Histórico','Decisões e retornos da comunidade nesta sessão.'],events:['Eventos','Conferência dos dois eventos fictícios de pagamento.'],assistant:['Assistente de suporte','Explique um caso e prepare uma resposta para revisão.']};
 const rail=n=>`<nav class="rail" aria-label="Navegação principal"><img class="logo" src="${logo}" alt="Matrícula Flow"><div class="rail-links"><small>Operação</small>${tab('pending','Pendências','queue',n)}${tab('all','Matrículas','people')}${tab('history','Histórico','clock')}<small>Ferramentas</small>${tab('assistant','Assistente IA','ai')}${tab('events','Eventos','event')}</div><div class="travel" aria-hidden="true"></div><div class="foot"><div class="avatar">VC</div><div>Victor Cabral<span>Ambiente de teste</span></div></div></nav>`;
 function listOf(ts){return page==='all'?ts:ts.filter(x=>x.open||x.id===id)}
 function caseRows(ts){
  const filtered=ts.filter(x=>(x.name+' '+x.id+' '+(order(x.id)?.email||'')+(x.id==='camp'?' lara caio natalia M105 M106 M108':'')).toLowerCase().includes(q.toLowerCase()));
  return filtered.map(x=>B('pick:'+x.id,avatar(x)+`<span class="qtext">${x.name}<small>${x.reason}</small></span>`+icon('go'),'item',false,`aria-pressed="${id===x.id}"`)).join('')||note('Nenhum resultado nesta lista.')
 }
 function queue(ts){
   const items=listOf(ts);
   return `<div><aside class="box queue"><div class="flex qtitle"><b class="kicker">${page==='all'?'Casos':'Fila de revisão'}</b><span>${ts.filter(x=>x.open).length} abertos</span></div><div id="sj-list">${caseRows(items)}</div></aside><div class="mobile">${select('pick','Caso selecionado',items.map(x=>[x.id,x.name+' · '+x.reason]),id)}</div></div>`
 }
 const aiButton=x=>pair(row(icon('ai'),'<strong>Assistente IA</strong>'),B('ask:'+x,'Explicar e responder','link'),'aiBox');
 function camp(c){
  const config=mode==='config',m=s.months||draft.months||12;
  const live=batch.filter(o=>e.end(o.day,m)>ref());
  const intro=head('Campanha · 3 compras',c.name,badge(!s.months?'Sem regra':c.n===3?'3 de 3 confirmadas':'2 de 3 confirmadas',tone(c.state)));
  let top=trail(!s.months?1:c.n<3?2:3);
  let info=!s.months?tip('Três pagamentos aprovados, nenhum grupo confirmado.','A campanha não consta no catálogo. Confirme se as três plataformas oferecem o mesmo acesso.'):c.n===3?tip('As três inclusões foram confirmadas.','Uma regra aplicada. A primeira entrada de cada aluno ainda precisa ser observada.','ok'):tip('Só falta confirmar Natalia.','A falha simulada não alterou o grupo dela. Lara e Caio já estão em Alunos.','error');
  const rows='<div>'+pair('<h3>Compras vinculadas</h3>',`<span class="note">${s.months?'Alunos · '+s.months+' meses':'Plataformas A, B e C'}</span>`)+batch.map(o=>{
    const d=decide(s,o),until=e.end(o.day,m);
    const status=config?badge(until>ref()?'Incluir':'Vencida',until>ref()?'ok':'wait'):!s.months?badge('Aguardando','wait'):d.inside?badge('Em Alunos','ok'):badge('Falha simulada','error');
    return `<div class="line">${avatar(o)}<div><strong>${o.name}</strong><small>${o.id} · ${o.platform} · ${date(o.day)}${config||s.months?' · vence em '+date(until):''}</small></div><div class="right">${status}</div></div>`
  }).join('')+'</div>';
  if(config)return box(intro,`<div class="fields">${select('months','Prazo a partir da compra',[[12,'12 meses'],[6,'6 meses']],m)}${select('ref','Prévia em',[[e.today,'15/12/2030 · data-base'],['2031-05-23','23/05/2031 · simulação']],ref())}</div>`,rows,
  note('Grupo Alunos · prazo hipotético. A prévia futura não altera os dados da sessão.'),
  check('checked','Confirmo a mesma regra de acesso para A, B e C.'),check('fail','Simular falha na primeira inclusão de Natalia.'),
  foot(goBack(),B('apply',ref()!==e.today?'Volte à data da sessão':'Cadastrar regra e processar '+live.length+' matrículas','btn primary',!draft.checked||ref()!==e.today)));
  const action=!s.months?B('config','Cadastrar regra','btn primary'):c.n===3?B('recheck',icon('rew')+'Conferir novamente'):B('retry',icon('rew')+'Repetir só para Natalia','btn primary');
  return box(intro,top,info,rows,foot(audit(),action),aiButton('M108'))
 }
 function individual(c){
  const o=order(c.id),d=decide(s,o),m=d.m||member(s,id==='M107'?e.candidate:'tiago.muniz@example.invalid');
  const header=head(o?o.id+' · Plataforma '+o.platform:'Comunidade · sem venda',c.name,badge(c.reason,tone(c.state)));
  let st=3,labs,brief,actions=[],extra=[];
  const a=[['E-mail do perfil',m?.email||'Sem correspondência'],['Grupo atual',m?.group||'Sem participação'],['Nível',m?.level||'—'],['Último acesso',m?.last==='nunca'?'Nunca':date(m?.last)]];
  if(o)a.unshift(['Compra',date(o.day)+' · '+o.offer]);
  if(o?.status==='reembolsada'){
    labs=['Compra','Reembolso','Outros direitos','Confirmação'];
    a.splice(1,0,['Reembolso',c.id==='M110'?date(s.events['B/M110/reembolsada'].date)+' às 10h15':'Sem horário no recorte']);
  }
  if(c.state==='refund'){
    st=2;
    brief=tip('Ainda consta no grupo Alunos.','O reembolso encerra o direito desta compra. Verifique se existe outra matrícula antes de alterar o acesso.','wait');
    extra.push(select('right','Retorno da consulta completa · simulação',[['unknown','Ainda não conferido'],['active','Há outra matrícula ativa'],['none','Nenhum outro direito ativo']],draft.right||'unknown'));
    if(draft.right==='none'){
      extra.push(check('approve','Conferi o histórico completo e o grupo atual. Aprovo a saída simulada.'));
      actions.push(B('remove','Confirmar remoção','btn danger',!draft.approve))
    }else if(draft.right==='active')actions.push(B('keep','Manter acesso','btn primary'));
    else actions.push(badge('Em investigação','wait'))
  }else if(c.state==='identity'){
    st=1;labs=['Pagamento','Identidade','Grupo','Entrada'];
    a.splice(1,0,['E-mail de compra',o.email]);a[2][0]='Perfil candidato';
    brief=tip('Confirme a titularidade das duas contas.','A semelhança dos endereços é apenas uma pista. O vínculo exige duas verificações.','wait');
    extra.push(check('a','Simular comprovação do e-mail de compra.'),check('b','Simular comprovação da conta da comunidade.'));
    actions.push(B('link','Vincular ao perfil','btn primary',!(draft.a&&draft.b)))
  }else if(c.state==='expired'){
    labs=['Compra','Vencimento','Renovação','Conferência'];st=2;
    a.splice(1,0,['Vencimento',date(d.until)]);
    brief=tip('Investigar renovação. Acesso preservado.','O último acesso ocorreu 18 dias após o vencimento desta compra. O arquivo parcial pode omitir outra matrícula.','wait');
    extra.push(select('right','Consulta de outros direitos · simulação',[['unknown','Histórico ainda incompleto'],['active','Renovação ativa localizada']],draft.right||'unknown'));
    if(draft.right==='active')actions.push(B('keep','Registrar renovação','btn primary'))
  }else if(c.state==='investigate'){
    st=0;labs=['Localizar venda','Oferta','Grupo','Entrada'];
    brief=tip('Consultar as três plataformas.','O recorte não inclui todas as compras. Preserve o grupo até localizar a origem da matrícula.','wait')
  }else if(c.state==='activation'){
    brief=tip('Ajudar na primeira entrada.','Andre já está em Alunos. A ausência de login não comprova bloqueio.');
    actions.push(B('nudge','Simular orientação','btn primary'))
  }else{
    st=c.state==='ok'&&m?.last==='nunca'?3:4;
    if(c.state==='removed'||c.state==='protected')labs=['Compra','Revisão','Direito','Resultado'];
    brief=tip(c.state==='removed'?'Saída confirmada pela comunidade.':c.state==='protected'?'Acesso mantido por outra matrícula.':id==='M107'?'Vínculo confirmado sem duplicar o perfil.':'Participação confirmada.',c.state==='removed'?'Somente o grupo foi removido. O perfil foi preservado.':'O nível informado pela comunidade foi preservado.','ok');
    if(id==='M107')actions.push(B('undoLink','Desfazer vínculo'));
  }
  return box(header,trail(st,labs),brief,facts(a),...extra,foot(audit(),row(...actions)),aiButton(id))
 }

 function history(){
  const selected=scope?tickets(s).find(t=>t.id===scope):null;
  const campaign=scope==='camp';
  const ids=new Set(campaign?['camp',...batch.map(o=>o.id)]:[scope]);
  const logs=s.logs.filter(l=>!scope||ids.has(l.id)).reverse();
  const totals=batch.map(o=>o.name.split(' ')[0]+' · '+(s.tries[o.id]||0)).join('   /   ');
  const header=selected?head(campaign?'Campanha':order(scope)?'Matrícula · '+scope:'Comunidade',esc(selected.name),badge(esc(selected.reason),tone(selected.state))):pair('<h2>Trilha de auditoria</h2>',B('pending','Voltar às pendências'));
  const summary=(!scope||campaign)&&s.months?tip('Tentativas de inclusão por aluno',totals):!scope?note('Os eventos iniciais foram conciliados com o CSV de vendas.'):''; 
  const timeline=logs.length?'<div>'+logs.map(l=>`<div class="log"><i class="tag ${l.status}" style="padding:0">${icon(l.status)}</i><div class="flex"><strong>${l.action}</strong><small><span>#${l.seq}</span><time>${icon("clock")}${l.time}</time><span class="who">${l.who}</span></small></div><p class="muted">${l.id==='camp'?'Campanha Especial':l.id} · ${l.desc}</p></div>`).join('')+'</div>':tip('Nenhuma ação registrada neste caso.','As ações e confirmações desta sessão aparecerão aqui.');
  const controls=scope?foot(B('returnCase','Voltar ao caso'),B('history','Ver histórico geral','link')):pair(note('Horários de Brasília. As datas da compra e do evento são preservadas.'),B('reset',icon('reset')+'Reiniciar sessão','reset-quiet'),'session-tools');
  return box(header,summary,timeline,controls)
 }
 function events(){
  return stack(pair('<span class="muted">12 vendas · 2 ofertas iniciais · 10 membros · 2 eventos</span>',audit()),...['a','b'].map(f=>{
   const raw=files[f+'.json'],evt=e.parseEvent(JSON.parse(raw)),o=order(evt.id);
   return box(head('Plataforma '+evt.platform,evt.id+' · '+o.name,badge('Conciliado','ok')),
    facts([['Situação',o.status],['Compra',date(o.day)],['Evento',date(evt.date)+' às '+evt.date.slice(11,19)],['E-mail normalizado',evt.email],['Oferta',o.offer]]),
    `<details><summary>Ver JSON original</summary><pre>${esc(raw)}</pre></details>`,
    foot(note(f==='a'?'Espaço final removido e e-mail em minúsculas.':'A data do reembolso não substitui a data da compra.'),B('event:'+f,icon('rew')+'Reenviar evento')))
  }),note('A plataforma C consta na base de matrículas. Apenas A e B possuem eventos de exemplo nesta demo.'))
 }
 function aiCase(){
  if(aiTarget==='new'){
    const obj={id:'TESTE',email:'teste.sintetico@example.invalid',day:'2030-12-12',status:'aprovada',offer:'Trilha Pro'};
    const cp={...s,members:s.members.map(x=>({...x}))};
    if(custom.problem==='identity')cp.members.push({email:'teste.sintetico.trabalho@example.invalid',group:'Alunos'});
    if(custom.problem==='offer')obj.offer='Campanha sintética';
    if(custom.problem==='refund'){obj.status='reembolsada';cp.members.push({email:obj.email,group:'Alunos'})}
    return {name:custom.name.trim(),state:decide(cp,obj).state}
  }
  let state=tickets(s).find(x=>x.id===aiTarget)?.state;
  if(!state)state=decide(s,order(aiTarget)).state;
  return {name:order(aiTarget)?.name.split(' ')[0]||'Tiago',state}
 }
 function suggestedMessage(){
  const state=aiCase().state;
  if(aiTarget==='M107'&&state==='ok')return 'Já confirmei os dois e-mails. Posso continuar usando meu perfil da comunidade?';
  const examples={
   identity:'Comprei o curso com um e-mail e uso outro na comunidade. Como faço para usar meu perfil atual?',
   offer:'Meu pagamento foi aprovado, mas ainda não apareço no grupo Alunos. Podem conferir meu acesso?',
   failed:'Já paguei e ainda não apareço no grupo. Podem tentar me incluir novamente?',
   refund:'Meu reembolso foi confirmado, mas continuo no grupo Alunos. Podem verificar se ainda tenho acesso?',
   expired:'Minha matrícula venceu e ainda consigo entrar. Podem verificar se houve renovação?',
   investigate:'Meu perfil está na comunidade. Podem conferir a situação da minha matrícula?',
   activation:'Ainda não entrei na comunidade. Meu acesso já está liberado?',
   protected:'Tenho outra matrícula ativa. Posso continuar usando o mesmo perfil?',
   removed:'Depois do reembolso, meu perfil também foi apagado ou só saí do grupo?',
   ok:'Podem confirmar se meu acesso ao grupo Alunos está ativo?'
  };
  return examples[state]||examples.investigate
 }
 function assistant(){
   const c=aiCase(),fresh=aiTarget==='new',g=ai.guide[c.state]||ai.guide.investigate;
   const options=[['new','Caso novo · sintético'],...e.orders.map(o=>[o.id,o.id+' · '+o.name]),['tiago','Tiago Muniz']];
   return box(head('Somente leitura','Apoio ao atendimento',badge(local?'Qwen3 local':'Naive Bayes · navegador','ai')),
    select('target','Matrícula para análise',options,aiTarget),
    fresh?`<div class="fields"><label>Primeiro nome fictício<input maxlength="24" placeholder="Ex. Nina" data-f="name" value="${esc(custom.name)}"></label>${select('problem','Cenário sintético',[['identity','Compra e perfil com e-mails distintos'],['offer','Campanha sem regra de acesso'],['refund','Reembolso com grupo ativo']],custom.problem)}</div>`:'',
    tip('Fatos verificados pelas regras',g[0]+'. '+g[1]+'.'),
    `<label>Mensagem do aluno · exemplo simulado e editável<textarea rows="3" maxlength="220" data-f="prompt" placeholder="Escreva a dúvida do aluno (opcional)">${esc(prompt)}</textarea></label>`,
    foot(note('A IA não altera o grupo e não envia mensagens.'),B('generate',icon('ai')+(busy?'Analisando…':'Gerar com IA'),'btn primary',busy)),
    `<div aria-live="polite" id="sj-response">${answer?answer.error?tip('Não foi possível gerar',esc(answer.error),'error'):`<div class="answer stack"><div>${pair('<h3>Para o suporte</h3>',badge('Revisar antes de enviar'))}<p style="margin-top:7px">${esc(answer.reason)}</p></div><div><h3>Resposta sugerida</h3><p style="margin-top:7px">${esc(answer.reply)}</p></div>${note(esc(answer.model)+' · '+(answer.tokens?answer.tokens+' tokens · ':'')+(answer.ms/1000).toLocaleString('pt-BR',{maximumFractionDigits:2})+' s · nenhum envio')}</div>`:busy?tip('Lendo os fatos desta matrícula…','Aguarde a conclusão da inferência.'):''}</div>`,
    note(local?'Qwen3-0.6B Q8 no computador · geração limitada a frases compatíveis com os fatos. Classificação de intenção por Naive Bayes.':'Demo web · Naive Bayes classifica a intenção no navegador e combina frases verificáveis. O modo local executa Qwen3-0.6B Q8 com geração restrita aos fatos.'),
    B('pending','Voltar às pendências','link'))
 }
 async function generate(){
  const {name,state}=aiCase();
  if(!/^[a-zA-ZÀ-ÿ]{2,24}$/.test(name)){answer={error:'Digite apenas o primeiro nome fictício, com 2 a 24 letras.'};return draw()}
  const nr=++generation;busy=true;answer=null;draw();
  const t=performance.now();
  try{
   if(!local){answer={...ai.explain(name,state,prompt),model:'Naive Bayes + composição por fatos',ms:Math.round(performance.now()-t)};return}
   const res=await fetch('/api/apoio',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,state,tone:ai.predict(prompt),message:prompt})});
   if(nr!==generation)return;
   if(!res.ok)throw Error('modelo');
   const result=await res.json();if(nr!==generation)return;answer=result
  }catch{if(nr===generation)answer={error:'O modelo local não respondeu. Verifique se o servidor está em execução. Nenhum texto foi enviado.'}}
  finally{if(nr===generation){busy=false;draw()}}
 }
 function draw(){
  const oldMain=el.querySelector('.main'),oldMenu=el.querySelector('.rail-links');
  const panel=page+'|'+id+'|'+mode+'|'+scope, previous=oldMain?.dataset.panel;
  const scrollY=oldMain?.scrollTop||0,menuY=oldMenu?.scrollTop||0;
  const hadAnswer=!!el.querySelector('#sj-response .answer');
  const ts=tickets(s),t=ts.find(x=>x.id===id),n=ts.filter(x=>x.open).length;
  const isList=['pending','all'].includes(page);
  const content=mode==='reset'?box('<h2>Reiniciar a sessão?</h2>','Você vai perder a regra cadastrada, as alterações nas matrículas e o histórico desta sessão. Os dados originais serão restaurados.',foot(B('back','Cancelar'),B('confirmReset',icon('reset')+'Reiniciar sessão','btn danger'))):isList?`<div class="cols">${queue(ts)}${id==='camp'?camp(t):individual(t)}</div>`:page==='history'?history():page==='events'?events():assistant();
  const finder=isList?`<label class="search">${icon("review")}<input aria-label="Pesquisar na lista" placeholder="Buscar nome ou venda" data-f="search" value="${esc(q)}"></label>`:'';
  el.innerHTML=`<div class="frame">${rail(n)}<main class="main" data-panel="${esc(panel)}"><header class="top flex">${row('<b>Central de Acessos</b>','<span class="sep">'+icon('go')+'</span>','<span class="muted">'+titles[page][0]+'</span>')}<time class="day" datetime="2030-12-15" title="Data de referência da demonstração">${icon('cal')}15/12/2030</time></header><div class="body">${pair(`<div><h1>${titles[page][0]}</h1><p class="muted">${titles[page][1]}</p></div>`,finder,'heading')}${message?`<div style="margin-bottom:12px" role="status">${tip(message,alert,'ok')}</div>`:''}${content}<div class="subtle">Projeto de portfólio · Dados sintéticos · Integrações simuladas · Sessão temporária</div></div></main></div>`
  const main=el.querySelector(".main");
  main.scrollTop=panel===previous?scrollY:0;
  el.querySelector(".rail-links").scrollTop=menuY;
  if(!hadAnswer&&answer&&page==="assistant"&&main.clientHeight<main.scrollHeight){main.scrollTop=main.scrollHeight}
 }
 function clear(){generation++;busy=false;mode='';message='';alert='';draft={};answer=null;prompt='';q=''}
 function pick(k){clear();id=k;draw()}
 el.addEventListener('input',ev=>{
  const t=ev.target,key=t.dataset.f;
  if(key==='search'){q=t.value;const list=el.querySelector('#sj-list');if(list)list.innerHTML=caseRows(listOf(tickets(s)));if(typeof lucide!=='undefined')lucide.createIcons({attrs:{width:18,height:18}})}
  if(['name','prompt'].includes(key)){
   if(key==='name')custom.name=t.value;else prompt=t.value;
   if(answer){answer=null;el.querySelector('#sj-response').innerHTML=''}
   if(busy){generation++;busy=false;const b=el.querySelector('[data-a="generate"]');if(b){b.disabled=false;b.textContent='Gerar com IA'}el.querySelector('#sj-response').innerHTML=''}
  }
 });
 el.addEventListener('change',ev=>{
  const t=ev.target,key=t.dataset.f;
  if(!key||['search','name','prompt'].includes(key))return;
  if(key==='pick')return pick(t.value);
  if(key==='target'){clear();aiTarget=t.value;prompt=suggestedMessage()}
  else if(key==='problem'){custom.problem=t.value;answer=null;busy=false;generation++;prompt=suggestedMessage()}
  else {draft[key]=t.type==='checkbox'?t.checked:key==='months'?Number(t.value):t.value;if(key==='right')draft.approve=false}
  draw();el.querySelector(`[data-f="${key}"]`)?.focus({preventScroll:true})
 });
 el.addEventListener('click',ev=>{
  const button=ev.target.closest('button[data-a]');if(!button||button.disabled||!el.contains(button))return;
  const [cmd,param]=button.dataset.a.split(':');message='';alert='';
  if(cmd==='pick')return pick(param);
  if(cmd==='generate')return generate();
  if(cmd==='caseHistory'){origin=page;scope=id;page='history'}
  else if(cmd==='returnCase'){page=origin;scope=''}
  else if(cmd in titles){clear();scope='';page=cmd;if(cmd==='assistant'){aiTarget='new';custom={name:'',problem:'identity'};prompt=suggestedMessage()}if(cmd==='pending'&&!tickets(s).find(x=>x.id===id)?.open)id=tickets(s).find(x=>x.open)?.id||'camp'}
  else if(cmd==='ask'){clear();page='assistant';aiTarget=param;prompt=suggestedMessage()}
  else if(cmd==='config'){mode=cmd;draft={months:12,checked:false,fail:true,ref:e.today}}
  else if(cmd==='reset'){clear();mode='reset'}
  else if(cmd==='back')clear();
  else if(cmd==='confirmReset'){clear();s=e.init();id='camp';page='pending'}
  else if(cmd==='event'){act(s,cmd,{file:param});message='Evento repetido sem alterar a matrícula.';alert='A tentativa ficou registrada no histórico.'}
  else{
    const ok=act(s,cmd,{...draft,id:cmd==='retry'?'M108':id});clear();
    if(!ok){message='Nenhuma alteração aplicada.';alert='Confira os dados e as autorizações do caso.'}
    if(cmd==='recheck')message='Conferência concluída. Nenhuma inclusão duplicada.';
  }
  draw()
 });
 draw()
}
showDesk(document.getElementById("sjv"), window.DEMO_DATA, "logo.svg", window.MATRICULA_LOCAL === true);
})();
