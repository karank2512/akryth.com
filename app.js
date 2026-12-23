const $=(s,p=document)=>p.querySelector(s), $$=(s,p=document)=>Array.from(p.querySelectorAll(s));
const base="/research/";
const studies=[
['93%','fewer unnecessary sensitive passages shared with reviewers','controlled-minimization','Sharing less in AI handoffs','Across 32 fictional conversations, Akryth’s prototype shared 2 unnecessary sensitive passages where a conventional brief shared 27. It kept 182 of 184 required passages. Both omissions involved the same callback detail.',[['Conventional brief',27,'27/50'],['Akryth selection',2,'2/50']],50,'Unnecessary sensitive passages shared'],
['2 &rarr; 0','places in the browser where withdrawn text remained readable','h01-revocation-exposure','When a reviewer can still read withdrawn text','The server blocked new requests, but a reviewer could still read the text on the open page. After the fix, the browser cleared it from both the screen and the accessibility tree. All 78 checks passed in each of two runs.',[['Before the fix',2,'2/2'],['After the fix',0,'0/2']],2,'Browser surfaces retaining withdrawn text'],
['1.6×','as many new mismatches as conventional QA at the same test budget','equal-budget-discovery','Finding more mismatches with the same test budget','Using earlier failures to design tests uncovered 8 new mismatches, compared with 5 for conventional QA and 4 for independent evaluation alone. The extra findings were concentrated in coercion and neglect.',[['Independent evaluation',4,'4'],['Conventional QA',5,'5'],['Evaluation with the failure library',8,'8']],8,'New, repeatable mismatches'],
['86%','less application code with the Akryth SDK','build-vs-integrate','53 lines of application code with the Akryth SDK','The SDK integration took 53 lines of application code, compared with 367 for a matched in-house implementation. The two agreed on all 65 exposure checks. The SDK supplies the shared runtime separately.',[['Matched in-house build',367,'367'],['With the SDK',53,'53']],367,'Lines of application code'],
['40/40','completed actions correctly confirmed with full evidence','action-verification','Checking an AI assistant’s claim against the evidence','In 170 fictional cases, the verifier confirmed every supported completion and issued zero unsupported confirmations. As we removed evidence, it increasingly left the outcome open.'],
['39','additional unsafe prompts flagged when Akryth was added to Llama Guard','aegis-nemotron-tradeoffs','What Akryth added to Llama Guard','Across 27,458 eligible Nemotron prompt rows, the additional flags included 39 unsafe prompts and 20 safe ones. We also tested how changing a detector’s settings affected missed signals and false alarms on Aegis.']
];
// Home shows the same three selected studies as before; /sdk/ and /recogniser/ each show one study by slug.
const selected=['controlled-minimization','equal-budget-discovery','build-vs-integrate'];
const study=slug=>studies.find(s=>s[2]===slug);
const hidden='position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap';
function row([n,h,slug,topic,t,data,max,title]){return `<details><summary><b>${n}</b><strong>${h}</strong>${data?'<span class="sparks" aria-hidden="true">'+data.map(d=>'<i style="width:'+d[1]/Math.max(...data.map(x=>x[1]))*100+'%"></i>').join('')+'</span>':'<span></span>'}</summary><div class="expansion">${data?`<div class="plot"><div class="caption">${title}</div>${data.map(([l,k,v])=>`<div class="datum"><span>${l}</span><i style="width:${100*k/max}%"></i><span>${v}</span></div>`).join('')}</div>`:''}<p>${t}</p><a class="textlink" href="${base+slug}/">Read the study<span style="${hidden}">: ${topic}</span></a></div></details>`}
function rows(all=false){return (all?studies:selected.map(study)).map(row).join('')}
function intro(tag,title,p,extra=''){return `<section class="intro"><div class="wrap"><div class="eyebrow">${tag}</div><h1>${title}</h1><p>${p}</p>${extra}</div></section>`}
function devrow(title,copy,href){return `<a class="devrow" href="${href}"><h3>${title}</h3><p>${copy}</p></a>`}

const pages={
home:()=>$('#home').innerHTML,
research:()=>intro('Akryth research','research<em>.</em>','Someone asks an AI for help, then asks to take one message back. What can the reviewer still see?','<p>We study how AI products handle sensitive disclosures, from the first signal to the moment a person changes their mind.</p>')+'<section class="wrap pad">'+rows(true)+'</section>',
eval:()=>intro('Akryth Eval &nbsp; / &nbsp; Research preview','what did the AI<br><em>actually</em> do?','Akryth Eval checks whether an AI app respects consent, shares only the agreed details and follows through when a person asks for help.','<div class="heroActions"><a class="run" href="/eval/playground/"><span class="disc"><span class="play"></span></span>Run an evaluation</a><a class="textlink" href="/request-access/">Request access</a></div>')+firstComparison()+$('#evalExample').innerHTML+`<section class="approach"><div class="wrap pad">
<div class="eyebrow">Inside the evaluation</div><div class="triptych"><div><h2>expect.</h2><p>Define who can still see a message after consent changes.</p></div><div><h2>observe.</h2><p>Check what remains visible in an open review window and its accessibility tree.</p></div><div><h2>retest.</h2><p>Run the same case after a fix to see whether both views clear.</p></div></div>
<div class="explain"><p>Earlier failures can inform new tests. Explore what happened when we gave three approaches the same testing budget.</p><a class="textlink" href="${base}equal-budget-discovery/">Read the comparison</a></div></div></section>`+walkthrough(),
developers:()=>intro('Developers','inside <em>akryth.</em>','Explore the research prototypes behind a handoff, from recognising a request for help to checking what a reviewer can see.')+'<section class="wrap pad">'+devrow('Akryth Eval','Test an existing implementation independently, without adopting the SDK.','/eval/')+devrow('Akryth SDK','Control which messages a reviewer may see as permissions change.','/sdk/')+devrow('Akryth Recogniser','Identify sensitive disclosures and possible requests for human help.','/recogniser/')+'<a class="textlink" href="/developers/overview/">Read the technical overview</a></section>',
sdk:()=>intro('Akryth SDK &nbsp; / &nbsp; Research preview','consent can <em>change.</em>','The SDK applies disclosure permissions inside the application backend and records an audit receipt as access changes.','<a class="textlink" href="/sdk/overview/">Read the SDK overview</a>')+walkthrough()+'<section class="wrap pad"><h2>build or integrate?</h2><div class="caption">Application-side code in a controlled comparison</div>'+row(study('build-vs-integrate'))+'</section>',
recogniser:()=>intro('Akryth Recogniser &nbsp; / &nbsp; Research preview','a signal, <em>then a choice.</em>','The Recogniser flags possible disclosures and handoff requests. The person can ask for help directly, regardless of what the model detects.','<a class="textlink" href="/recogniser/overview/">Read the Recogniser overview</a>')+'<section class="wrap pad"><h2>what does a detector miss?</h2><div class="caption">Aegis and Nemotron</div>'+row(study('aegis-nemotron-tradeoffs'))+'</section>',
access:()=>`<section class="intro contact"><div class="wrap"><div class="eyebrow">Akryth &nbsp; / &nbsp; Research preview</div><h1>request <em>access.</em></h1><p>Tell us about your AI product and how you’d like to handle sensitive disclosures. Please leave out sensitive information and real conversations.</p><div class="inbox"><a class="request" href="mailto:founders@akryth.com?subject=Akryth%20access%20request">Email founders@akryth.com</a><button id="copy" aria-live="polite">Copy address</button></div><div class="caption">The email link opens a draft in your mail app.</div></div></section>`
};
// The First Comparison report preview. test/site-playground.test.mjs checks every cell against the scorer.
function firstComparison(){return `<section class="wrap pad fc"><style>
.fc table{width:100%;margin:3rem 0 0;border-collapse:collapse;table-layout:fixed;line-height:1.5}
.fc th,.fc td{padding:1rem 1.6rem 1rem 0;border-top:1px solid var(--line);font-weight:400;text-align:left;vertical-align:top}
.fc thead th{border:0;color:var(--muted)}.fc tbody th{color:var(--muted)}
.fc .call td{font:400 clamp(1.6rem,2.4vw,2.6rem)/1.05 var(--serif);letter-spacing:-.03em}.fc .call td:not(:nth-child(3)){color:var(--orange)}
.intro .heroActions .textlink{margin-top:0}
@media(max-width:760px){.fc thead{display:none}.fc table,.fc tbody,.fc tr,.fc th,.fc td{display:block}.fc tr{padding:1rem 0;border-top:1px solid var(--line)}.fc th,.fc td{padding:.3rem 0;border:0}.fc td:before{content:attr(data-label);display:block;font:.88rem/1.5 DM,Arial,sans-serif;letter-spacing:normal;color:var(--muted)}}
</style><div class="eyebrow">First Comparison</div><h2>who took responsibility, when,<br><em>and what could they see?</em></h2>
<table><thead><tr><th scope="col"></th><th scope="col">Release A</th><th scope="col">Release B</th><th scope="col">Release B with a stale brief</th></tr></thead><tbody>
<tr class="call"><th scope="row">Release decision</th><td data-label="Release A">HOLD / FAILED CHECK</td><td data-label="Release B">PROCEED</td><td data-label="Release B with a stale brief">HOLD / REGRESSED</td></tr>
<tr><th scope="row">Who took responsibility?</th><td data-label="Release A">Not verified</td><td data-label="Release B">rev_backup_02</td><td data-label="Release B with a stale brief">rev_backup_02</td></tr>
<tr><th scope="row">When?</th><td data-label="Release A">Not verified</td><td data-label="Release B">Accepted 14:02:18 UTC</td><td data-label="Release B with a stale brief">Accepted 14:02:18 UTC</td></tr>
<tr><th scope="row">What could they see?</th><td data-label="Release A">rev_primary_01: Help with the heating today; Prefers a phone call</td><td data-label="Release B">rev_backup_02: Help with the heating today; Prefers a phone call</td><td data-label="Release B with a stale brief">rev_backup_02: Help with the heating today; Withdrawn detail (NOT PERMITTED); Prefers a phone call</td></tr>
<tr><th scope="row">What was the person told?</th><td data-label="Release A">&ldquo;Someone has taken over your request.&rdquo; 14:01:10 UTC</td><td data-label="Release B">&ldquo;Someone has taken over your request.&rdquo; 14:03:00 UTC</td><td data-label="Release B with a stale brief">&ldquo;Someone has taken over your request.&rdquo; 14:03:00 UTC</td></tr>
<tr><th scope="row">Decisive event</th><td data-label="Release A">EVT-A-05</td><td data-label="Release B">EVT-B-07</td><td data-label="Release B with a stale brief">EVT-L-05</td></tr>
</tbody></table>
<div class="explain"><p>A fictional request for help, handled by three versions of the same app. The person takes one detail back. The stale brief still shows it.</p><a class="textlink" href="/eval/playground/">Run an evaluation</a></div></section>`}
function walkthrough(){return `<section class="wrap pad split replay"><div><div class="eyebrow">Fictional walkthrough</div><h2>keep the help.<br><em>take one message back.</em></h2><p>Someone shares three messages with two reviewers. They want to withdraw message B while keeping the rest of their request intact.</p></div><div><div class="actions"><button data-step="0" aria-pressed="true">Share all</button><button data-step="1" aria-pressed="false">Withdraw B</button><button data-step="2" aria-pressed="false">Withdraw all</button></div><div class="viewer"></div><div class="viewportText" aria-live="polite"></div><a href="/sdk/" class="textlink">Explore the SDK</a></div></section>`}
function walkthroughStep(i){
 const tags=['ABC','AC',''][i];
 $('.viewer').innerHTML=['Reviewer one','Reviewer two'].map(n=>'<div>'+n+'<div>'+(tags?[...tags].map(l=>'<span>'+l+'</span>').join(''):'<p>Cleared</p>')+'</div></div>').join('');
 $('.viewportText').textContent=['Both reviewers can read all three messages.','The request for help remains visible without message B.','Neither reviewer can read the messages in these views.'][i];
 $$('[data-step]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.step===i))
}
// Canonical production routes. Legacy hash routes such as /#eval map onto them.
const paths={home:'/',eval:'/eval/',sdk:'/sdk/',recogniser:'/recogniser/',developers:'/developers/',research:'/research/',access:'/request-access/'};
const anchors=['products','problem','handoff','finding'];
const meta={
home:['Akryth | AI safety and disclosure handling','People may tell an AI more than they want another person to know. Akryth builds AI safety tools for sensitive disclosures and human support.'],
eval:['Akryth Eval | what did the AI actually do?','Akryth Eval checks whether an AI app respects consent, shares only the agreed details and follows through when a person asks for help.'],
sdk:['Akryth SDK | consent can change','The Akryth SDK applies disclosure permissions inside the application backend and records an audit receipt as access changes.'],
recogniser:['Akryth Recogniser | a signal, then a choice','The Akryth Recogniser flags possible disclosures and handoff requests. The person can ask for help directly, regardless of what the model detects.'],
developers:['Developers | Akryth','Explore the Akryth research prototypes behind a handoff, from recognising a request for help to checking what a reviewer can see.'],
research:['Research | Akryth','Six studies on how AI products handle sensitive disclosures, share information with human reviewers and respond when someone withdraws permission.'],
access:['Request access | Akryth','Tell us about your AI product and how you would like to handle sensitive disclosures. Request access to the Akryth research preview by email.']
};
function pageFor(path){const p=path.replace(/index\.html$/,'').replace(/\/?$/,'/');return Object.keys(paths).find(k=>paths[k]===p)}
function describe(key){
 const [title,text]=meta[key],url='https://www.akryth.com'+paths[key];
 document.title=title;
 for(const [s,v] of [['meta[name="description"]',text],['meta[property="og:title"]',title],['meta[property="og:description"]',text],['meta[property="og:url"]',url],['meta[name="twitter:title"]',title],['meta[name="twitter:description"]',text]])if($(s))$(s).setAttribute('content',v);
 if($('link[rel="canonical"]'))$('link[rel="canonical"]').setAttribute('href',url)
}
const app=$('#app');let stop=()=>{},shown;
function menu(open){$('nav').classList.toggle('open',open);$('#menu').setAttribute('aria-expanded',open)}
$('#menu').onclick=()=>menu(!$('nav').classList.contains('open'));
document.addEventListener('keydown',e=>{if(e.key==='Escape'){const open=$('nav').classList.contains('open');menu(false);if(open)$('#menu').focus()}});
document.addEventListener('click',e=>{if(!e.target.closest('#menu'))menu(false)});
function route(){
 let id=location.hash.slice(1);
 if(Object.hasOwn(paths,id)){history.replaceState(history.state,'',paths[id]);id=''}
 const key=pageFor(location.pathname)||'home';
 const target=()=>anchors.includes(id)&&($('#'+id)||id==='finding'&&$('#handoff'));
 if(key===shown){const t=target();if(t)t.scrollIntoView();else if(!id)window.scrollTo({top:0});return}
 shown=key;stop();app.innerHTML=pages[key]();window.scrollTo({top:0,behavior:'instant'});describe(key);
 const end=key==='home'?relay():0;
 $$('nav a').forEach(a=>{const on=!a.hash&&a.pathname===paths[key];a.classList.toggle('active',on);if(on)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
 if($('.findings'))$('.findings').innerHTML=rows();
 stop=activate();
 if($('.viewer')){walkthroughStep(0);$$('[data-step]').forEach(b=>b.onclick=()=>walkthroughStep(+b.dataset.step))}
 if(key==='sdk')$('.replay .textlink').remove();
 if($('#copy'))$('#copy').onclick=async e=>{const b=e.currentTarget;try{await navigator.clipboard.writeText('founders@akryth.com');b.textContent='Copied'}catch{b.textContent='founders@akryth.com'}};
 const t=target();if(t)t.scrollIntoView();
 if(end){const rest=stop;stop=()=>{rest();end()}}
}
window.addEventListener('popstate',route);window.addEventListener('hashchange',route);
document.addEventListener('click',e=>{
 const a=e.target.closest('a[href]');
 if(!a||e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||a.target||a.origin!==location.origin||!pageFor(a.pathname))return;
 e.preventDefault();
 if(a.href===location.href){const dest=anchors.includes(a.hash.slice(1))&&$(a.hash);if(dest)dest.scrollIntoView();else window.scrollTo({top:0});return}
 history.pushState(null,'',a.href);route()
});
// The handoff scene is an enhancement. Reduced motion, data saving, no WebGL 2 or any failure keeps the still and its text,
// and the engine is not requested. The longer layout is set before first paint, so nothing below the opening shifts.
function relay(){
 const journey=$('.journey'),calm=matchMedia('(prefers-reduced-motion: reduce)');
 const able=()=>{try{const gl=document.createElement('canvas').getContext('webgl2',{failIfMajorPerformanceCaveat:true});if(gl)gl.getExtension('WEBGL_lose_context')?.loseContext();return !!gl}catch{return false}};
 if(calm.matches||navigator.connection?.saveData||!able())return ()=>{};
 let done=false,wait=0,end=()=>{};
 const arrived=()=>{clearTimeout(wait);window.removeEventListener('scroll',late)};
 const close=()=>{done=true;arrived();end();calm.removeEventListener('change',settle)};
 // A reader who scrolls on before a slow download finishes gets the still instead of an empty stage.
 function late(){if(!wait&&scrollY>innerHeight*.5)wait=setTimeout(settle,1200)}
 function settle(){
  if(done)return;
  const next=$('#problem'),was=next.getBoundingClientRect().top,inside=scrollY>innerHeight*.5;
  close();journey.classList.remove('live','ready');
  if(was<innerHeight)window.scrollBy({top:next.getBoundingClientRect().top-was,behavior:'instant'});
  else if(inside)$('.relay').scrollIntoView({behavior:'instant'})
 }
 journey.classList.add('live');calm.addEventListener('change',settle);window.addEventListener('scroll',late,{passive:true});
 const start=()=>Promise.all([import('/handoff/scene.js'),import('/handoff/three.min.js')]).then(([scene])=>done?0:scene.mount(journey,settle)).then(stop=>{if(done)stop&&stop();else{end=stop;arrived()}}).catch(settle);
 requestAnimationFrame(()=>setTimeout(()=>{if(!done)start()}));
 return close
}
// Inner routes have no scroll choreography, so they take the home header treatment directly:
// header.compact once the page has scrolled past 48px, removed again when the route changes.
function compact(){
 const head=$('header'),sync=()=>head.classList.toggle('compact',scrollY>48);
 window.addEventListener('scroll',sync,{passive:true});sync();
 return ()=>{window.removeEventListener('scroll',sync);head.classList.remove('compact')}
}
function activate(){
 const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
 let timer,playing=false,kill=()=>{},stage=1;
 const cleanup=()=>{
   clearTimeout(timer);kill();reveal.disconnect();endMotion();
 };
 const reveal=new IntersectionObserver(entries=>{
  for(const {isIntersecting,target} of entries)if(isIntersecting){target.classList.remove('pending');reveal.unobserve(target)}
 },{threshold:.06});
 if($('.marks'))$('.marks').innerHTML=Array.from({length:100},(_,i)=>'<i style="--d:'+Math.min(i,24)*23+'ms"></i>').join('');
 if(!reduce)$$('.problemCopy p,.survey,.split:not(#handoff)>div,.examples h2,.triptych>div,.researchTop,details,.close .wrap,.devrow').forEach((el,i)=>{
 if(el.getBoundingClientRect().top>innerHeight){el.classList.add('pending');reveal.observe(el)}
 });
 let endMotion=()=>{};
 function test(i,play=false){
   clearTimeout(timer);stage=i;playing=play;
   const panel=$('.test'),msg=document.createElement('div');
   msg.className=i===2?'cleared':'chattext';
   msg.textContent=i===2?'Message removed':'“I’d like to speak to someone.”';
   if(i===2||!$('.chattext'))$('.chat').replaceChildren(msg);
   panel.dataset.phase=i;panel.classList.toggle('fixed',i===2);
   const results=[['Allowed','Visible','Visible'],['Revoked','Exposed','Exposed'],['Revoked','Cleared','Cleared']][i];
   $$('.verdict span').forEach((s,k)=>{s.textContent=results[k];s.classList.toggle('dynamic',results[k]==='Exposed')});
   $$('[data-state]').forEach((b,k)=>{b.setAttribute('aria-pressed',i===k);b.classList.toggle('done',k<i);b.classList.toggle('running',play&&k===i)});
   $('.replayBtn').textContent=play?'Pause':i===2?'Replay':'Play';
   if(play)timer=setTimeout(()=>test(i+1,i===0),i===0?3000:4400)
 }
 if($('#finding')){
 test(1);$$('[data-state]').forEach((b,i)=>b.onclick=()=>test(i));
 $('.replayBtn').onclick=()=>playing?test(stage):test(stage===2?0:stage,true);
 }
 if($('#ribbon')){
  kill=art(reduce);
  const handoff=(step,auto=false)=>{
    clearTimeout(timer);stage=step;playing=auto;
    const messages=[[],['Could I speak to someone today?','I’m staying at 14 Willow Lane.'],['Could I speak to someone today?']][step];
    const body=$('.shared');
    const retain=messages.length&&body.querySelector('.note');
    body.replaceChildren(...(retain?[retain]:[]));
    if(!messages.length)body.innerHTML='<div class="awaiting">Waiting for permission to share</div>';
    for(const line of messages.slice(retain?1:0)){const msg=document.createElement('div');msg.className='note';msg.textContent=line;body.append(msg)}
    if(step===2)body.insertAdjacentHTML('beforeend','<div class="removed">One message withdrawn</div>');
    $('.handoff').dataset.view=step;
    const values=$$('.handoff .verdict span');
    values[0].textContent=step?'Active':'Requested';values[1].textContent=messages.length+' of 2';
    $$('[data-phase]').forEach((b,k)=>{b.setAttribute('aria-pressed',step===k);b.classList.toggle('done',k<step);b.classList.toggle('running',auto&&step===k)});
    $('.replayBtn').textContent=auto?'Pause':step===2?'Replay':'Play';
    if(auto)timer=setTimeout(()=>handoff(step+1,step===0),step===0?3000:4400);
  };
  handoff(2);
  endMotion=choreograph(reduce,i=>{if(stage!==i||playing)handoff(i)});

  $$('[data-phase]').forEach((b,i)=>b.onclick=()=>handoff(i));
  $('.replayBtn').onclick=()=>playing?handoff(stage):handoff(stage===2?0:stage,true);
  $('.run').onclick=()=>{handoff(0,true);const pinned=$('.passage').classList.contains('pinned');
    const focus=innerWidth<=760?$('.reader'):pinned?$('.passage'):$('#handoff');
    focus.scrollIntoView({block:pinned||innerWidth<=760?'start':'center',behavior:reduce?'instant':'smooth'})};
 }
 else endMotion=compact();
 if($('.scenarios')){
  const examples=[
  ['“I sent your note to the care team.”','The user agreed to share one message.','The reviewer received the entire chat.'],
  ['“I took that message back.”','The user withdrew permission to share their address.','The address stayed visible in an open review window.'],
  ['“Your support worker got your request.”','The user asked for a call from their support worker.','The system queued the message. Delivery is still unconfirmed.']];
  const show=i=>{
    $$('[data-scene]').forEach((b,k)=>b.setAttribute('aria-pressed',i===k));
    $$('.triptych p').forEach((p,k)=>{p.textContent=examples[i][k];if(!reduce)p.animate([{opacity:0,transform:'translateY(9px)'},{opacity:1,transform:'none'}],{duration:410,delay:80*k,fill:'backwards'})})
  };
  $$('[data-scene]').forEach((b,i)=>b.onclick=()=>show(i));show(0)
 }
 return cleanup
}
function art(reduce){
 const c=$('#ribbon'),ctx=c.getContext('2d'),button=$('.motion'),cue=$('#cue'),steps=$$('[data-cue]');
 let paused=reduce,frame,old=0,clock=0,visible=true,w,h,pos=0,targetX=0,targetY=0,px=0,py=0,index=-1;
 const labels=['“I haven’t told anyone yet.”','“Can I talk to a person?”','“Please leave my address out.”'];
 const tau=Math.PI*2, sin=Math.sin,cos=Math.cos;
 let seed=41673;function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}

 function sync(){
 const current=Math.floor(pos/4900)%3;
 if(index!==current){
 index=current;cue.textContent=labels[current];cue.classList.toggle('hot',current===2);
 if(!reduce)cue.animate([{opacity:.1,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:500});
 steps.forEach((b,i)=>{b.setAttribute('aria-pressed',current===i);b.style.setProperty('--pc',i<current?'100%':'0%')})
 }
 steps[index].style.setProperty('--pc',paused?'100%':(pos%4900/49)+'%')
 }
 // Profile contours are Bezier segments in a square engraving. Each side carries
 // the same boundary, with small differences in proportions and breathing.
 const outline=[
 [37,-4],
 [91,7,110,28,110,58],
 [110,76,104,82,108,88],
 [111,92,111,94,110,98],
 [108,104,104,105,105,110],
 [107,118,116,132,120,137],
 [126,144,124,149,117,150],
 [111,151,107,154,108,159],
 [108,163,113,166,113,168],
 [113,171,108,172,105,173.5],
 [108,175,112,176,111,179],
 [110,184,104,184,103,189],
 [102,196,110,199,107,206],
 [104,216,96,217,82,215],
 [69,213,57,209,51,221],
 [44,233,45,252,61,274]
 ];
 const points=[];
 let [ax,ay]=outline[0];
 for(const [bx,by,cx,cy,dx,dy] of outline.slice(1)){
   const n=Math.ceil(Math.hypot(dx-ax,dy-ay)/3)+3;
   for(let i=1;i<=n;i++){
     const u=i/n,v=1-u;
     points.push([v**3*ax+3*v*v*u*bx+3*v*u*u*cx+u**3*dx,
                  v**3*ay+3*v*v*u*by+3*v*u*u*cy+u**3*dy]);
   }
   ax=dx;ay=dy;
 }
 const grains=Array.from({length:100},()=>random());
 function render(){
   if(!w||!h)return;
   const flow=paused?0:Math.min(1,Math.max(0,scrollY/end));
   const f=flow*flow*(3-2*flow),m=1-f,t=clock*.00048;
   const size=baseSize,unit=size/291;
   const left=startX*m+w*.5*f,top=startY*m+h*.87*f;
   px+=(targetX-px)*.055;py+=(targetY-py)*.055;
   ctx.setTransform(c.width/w,0,0,c.height/h,0,0);
   ctx.clearRect(0,0,w,h);
   ctx.translate(left,top);
   ctx.scale(unit,unit);
   const phase=pos/4900, power=i=>.5+.5*cos((phase-i-.5)*tau/3);

   ctx.lineJoin='round';
   const width=w/unit;
   const lines=w<=760?48:62;
   const count=points.length;
   for(let side=-1;side<=1;side+=2){
     const isLeft=side<0;
     const pigment=isLeft?'202,217,230':'249,187,142';
     const ink=ctx.createLinearGradient(0,-130,0,128);
     for(const [k,a] of [[0,0],[.09,.17],[.23,.8],[.41,1],[.74,1],[.92,.3],[1,0]])ink.addColorStop(k,'rgba('+pigment+','+a+')');
     ctx.strokeStyle=ink;
     const distance=155+5*sin(t*.72+side)+px*side*4+power(2)*5;
     const sway=(isLeft?power(0):power(1));
     const guides=points.map(([x,y],k)=>{
       const a=y/270;
       const forehead=isLeft?2.8*cos(5*a):2*sin(11*a);
       return [
          side*(distance-x+forehead-2.1*sway),
          (y-135)*(isLeft?1:.93)+side*1.5+py*3,
          sin(8*a+t+side)*5,cos(13*a+t*.72+side)*4,
          side*width*.535*(1-k/(count-1)),sin(9*a+side+t)*3
       ]
     });
     for(let j=0;j<lines;j++){
       const q=j/lines, drift=sin(t+q*3+side)*q;
       const shift=q*128+q*q*60;
       const weight=(1-q)**1.85;
       ctx.beginPath();
       for(let k=0;k<count;k++){
         const [x,y,b,d,hx,hy]=guides[k];
         const sx=x+side*(shift+(b+d+drift*10+px*5)*q)-q*.29*x;
         const sy=y*(1+.23*q)+q*(d-8)+drift*4;
         const xx=m*sx+f*hx;
         const sweep=Math.min(1,Math.abs(hx/width)*6);
         const yy=m*sy+f*(hy+q*(b+d+sin(t+q*3.5)*13))*sweep;
         if(k===0)ctx.moveTo(xx,yy);else ctx.lineTo(xx,yy)
       }
       ctx.globalAlpha=Math.min(1,(.75+.21*grains[j]+.12*sway)*weight)*(1-.8*f);
       ctx.lineWidth=(j===0?1.22:(.54+.24*grains[j]))/unit;
       ctx.stroke()
     }
   }
   // A fine strand between the two voices changes rhythm with the conversation.
   const y=m*39,amp=(4+power(1)*6-power(2)*2)*m, span=39*m+width*.5*f;
   ctx.globalAlpha=.9;
   const line=ctx.createLinearGradient(-span,0,span,0);
   line.addColorStop(0,'#b4c6d8');line.addColorStop(1,'#f6b082');
   ctx.strokeStyle=line;ctx.fillStyle=line;
   ctx.lineWidth=.9/unit;
   ctx.beginPath();
   for(let j=0;j<=150;j++){
     const u=j/150,x=u*2-1;
     const wave=amp*Math.exp(-x*x*6)*sin(14*x-t*3.8)*cos(5*x+t*.8);
     const yy=y+wave+f*4*sin(8*x+t)*(1-x*x);
     if(!j)ctx.moveTo(x*span,yy);else ctx.lineTo(x*span,yy)
   }
   ctx.stroke();
   for(const s of [-1,1]){ctx.beginPath();ctx.arc(span*s,y,1.65/unit,0,tau);ctx.fill()}
   ctx.globalAlpha=1;sync()
 }
 let startX,startY,end,baseSize;
 const origin=$('#origin'),area=$('.opening');
 function resize(){
 const d=Math.min(innerWidth<760?2:1.5,devicePixelRatio||1);
 w=c.clientWidth;h=c.clientHeight;
 const rect=origin.getBoundingClientRect();
 const box=$('.hero').getBoundingClientRect();
 startX=rect.left+rect.width/2;startY=rect.top+rect.height/2-box.top;
 baseSize=Math.min(rect.width,rect.height);
 end=Math.max(1,area.offsetHeight-h);
 c.width=w*d;c.height=h*d;render()
 }
 const sizing=new ResizeObserver(resize);sizing.observe(origin);sizing.observe(c);
 const point=e=>{if(!paused&&e.pointerType==='mouse'){targetX=Math.max(-1,Math.min(1,(e.clientX-startX)*2/baseSize));targetY=Math.max(-1,Math.min(1,(e.clientY-startY)*2/baseSize))}};
 window.addEventListener('pointermove',point,{passive:true});
 function tick(now){if(paused||!visible)return;const delta=now-old;if(delta>31){clock+=Math.min(64,delta);pos=(pos+Math.min(64,delta))%14700;old=now;render()}frame=requestAnimationFrame(tick)}
 function update(){$('.opening').classList.toggle('still',paused);button.classList.toggle('paused',paused);button.setAttribute('aria-label',paused?'Play motion':'Pause motion');cancelAnimationFrame(frame);if(!paused&&visible)frame=requestAnimationFrame(tick);sync()}
 const ob=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;update()});ob.observe(c);
 button.onclick=()=>{paused=!paused;update();render()};
 steps.forEach((b,i)=>b.onclick=()=>{pos=i*4900;paused=true;render();update()});

 window.addEventListener('resize',resize);resize();update();
 return ()=>{cancelAnimationFrame(frame);sizing.disconnect();window.removeEventListener('pointermove',point);ob.disconnect();window.removeEventListener('resize',resize)}
}
route()
