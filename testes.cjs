// Testes do motor com fixtures sintéticas. Execute com node testes.cjs
const {readFileSync}=require('node:fs'),{join}=require('node:path');
const read=f=>readFileSync(join(__dirname,f),'utf8');
const html=read('public/app.js');
const body=html.slice(html.indexOf("function central(files)"),html.indexOf("function showDesk("));
const {central,supportModel}=Function(body+'\nreturn {central,supportModel}')();
const files=Object.fromEntries(['vendas.csv','ofertas.csv','membros.csv','a.json','b.json'].map(x=>[x,read('fixtures/'+x).trimEnd()]));
const example=JSON.parse(read('public/data.js').replace(/^window\.DEMO_DATA = /,'').trim().replace(/;$/, ''));
for(let k of Object.keys(files))if(files[k]!==example[k].trimEnd())throw Error('Fonte divergente: '+k);
function checks(central,files,supportModel){
 const e=central(files),s=e.init(),{order,act,decide}=e, state=(id,ss=s)=>decide(ss,order(id)).state;
 let checks=[]; function ok(cond,what){if(!cond)throw Error(what);checks.push(what)}
 ok(e.orders.length===12&&e.members.length===10&&e.plans.length===2&&Object.keys(s.events).length===2,'12 vendas, 10 membros, 2 ofertas e 2 eventos');
 ok(JSON.parse(files['a.json']).data.buyer.email.endsWith(' ')&&Object.values(s.events)[0].email==='lara.melo@example.invalid','normalização de Lara');
 ok(Object.values(s.events)[1].date==='2030-11-28T10:15'&&order('M110').day==='2030-11-25','compra e reembolso separados');
 ok(['M101','M102','M109','M111'].every(id=>state(id)==='ok'),'quatro acessos coerentes');
 ok(state('M104')==='activation','Andre sem primeiro acesso');
 ok(e.tickets(s).find(x=>x.id==='tiago').state==='investigate','Tiago sem venda no recorte');
 ok(['M103','M110'].every(id=>state(id)==='refund'),'dois reembolsos no grupo');
 ok(decide(s,order('M112')).until==='2030-11-10'&&state('M112')==='expired','Hugo vencido na data simulada');
 ok(!act(s,'remove',{id:'M112',right:'none',approve:true}),'Hugo sem autorização de remoção');
 ok(act(s,'keep',{id:'M112',right:'active'})&&state('M112')==='protected','renovação sintética protege Hugo');
 ok(e.batch.length===3&&e.batch.every(o=>state(o.id)==='offer'),'uma causa para três compras');
 const config={months:12,checked:true,fail:true};
 ok(!act(s,'apply',{...config,checked:false})&&s.months===0,'regra exige confirmação');
 ok(act(s,'apply',config)&&!act(s,'apply',config),'cadastro único');
 ok(e.batch.map(o=>state(o.id)).join('/')==='ok/ok/failed'&&!e.member(s,order('M108').email),'falha isolada de Natalia');
 ok(!act(s,'retry',{id:'M105'})&&act(s,'retry',{id:'M108'})&&!act(s,'retry',{id:'M108'}),'repetição somente de quem falhou');
 ok(e.batch.every(o=>state(o.id)==='ok')&&e.batch.map(o=>s.tries[o.id]).join('')==='112'&&s.members.length===13,'histórico de tentativas 1/1/2');
 ok(!act(s,'event',{file:'a'})&&!act(s,'event',{file:'b'})&&s.members.length===13&&Object.keys(s.events).length===2,'reenvio sem novos efeitos');
 ok(state('M107')==='identity'&&!act(s,'link',{id:'M107',a:true}),'e-mail parecido não autoriza vínculo');
 ok(act(s,'link',{id:'M107',a:true,b:true})&&s.members.length===13&&state('M107')==='ok','confirmação dupla preserva perfil');
 ok(!act(s,'remove',{id:'M110',approve:true})&&!act(s,'remove',{id:'M110',right:'none'}),'consulta e aprovação obrigatórias');
 ok(act(s,'keep',{id:'M103',right:'active'})&&!act(s,'remove',{id:'M103',right:'none',approve:true}),'direito sobreposto bloqueia remoção');
 ok(act(s,'remove',{id:'M110',right:'none',approve:true})&&state('M110')==='removed'&&e.member(s,order('M110').email).level==='Básico','saída de Camila preserva perfil e nível');
 ok(!act(s,'event',{file:'b'})&&state('M110')==='removed'&&!act(s,'remove',{id:'M110',right:'none',approve:true}),'reembolso repetido sem nova saída');
 ok(decide(s,{...order('M101'),email:''}).state==='investigate','identidade incompleta');
 const k=e.init(); k.members[0].group='Equipe';
 ok(state('M101',k)==='investigate','grupo divergente');
 ok(decide(s,order('M101'),'2031-11-20').state==='expired'&&e.end('2028-02-29',12)==='2029-02-28','fim de vigência no calendário');
 const b=e.init();act(b,'apply',{months:6,checked:true,fail:false});ok(e.batch.every(o=>state(o.id,b)==='ok'),'sem falha simulada');
 const snapshot=JSON.stringify(s),reason=supportModel().explain('Nina','identity','Minha aula começa em dez minutos. Usei outro e-mail, como entro?');
 ok(reason.tone==='urgent'&&reason.reply.includes('Nina')&&snapshot===JSON.stringify(s),'classificação sem efeito sobre direitos');
 const model=supportModel();
 const dora=model.explain('Dora','refund','Pedi um reembolso e fiz uma segunda compra. Posso entrar hoje?');
 ok(dora.tone==='normal'&&!dora.reply.includes('aula')&&dora.reply.includes('outra matrícula'),'não deduz aula a partir de hoje');
 ok(model.predict('Minha aula começa em dez minutos, preciso entrar agora')==='urgent','urgência explícita reconhecida');
 return checks
}
const tests=checks(central,files,supportModel);
tests.forEach((t,i)=>console.log(i+1,'OK',t));console.log(tests.length,"verificações aprovadas.");

