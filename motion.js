// One native scroll position drives the ribbon, story and reviewer window.
function choreograph(reduce,setView){
 const opening=$('.opening'),passage=$('.passage'),handoff=$('#handoff'),problem=$('#problem'),products=$('#products'),close=$('.close'),stat=$('.survey'),sequence=$('.sequence');
 const nav=$('.stepsNav'),reader=$('.reader'),head=$('header');
 const limit=x=>Math.max(0,Math.min(x,1)),ease=x=>x*x*(3-2*x);
 const progress=(v,a,b)=>ease(limit((v-a)/(b-a)));
 let raf=0,last=-1,pinned=false,manual=false,manualY,oldWidth=0;
 const art=$('.signature');
 // Each of the three diagrams is constructed from the same set of strokes.
 function diagram(index) {
  const paths=Array.from({length:21},(_,j)=>{
   const i=j-10;
   const d=[
    'M0 '+(46+i*1.35)+' C75 '+(46+i*1.35)+' 60 '+(45-i*4.1)+' 103 '+(45-i*3.9)+' S150 '+(46+i*.6)+' 210 '+(46+i*.6),
    'M0 '+(45+i*.7)+' C60 '+(45+i*.7)+' 72 '+(45+i*1.9)+' 107 '+(45+i*1.9)+' S148 '+((i>1?72:25)+i*1.3)+' 210 '+((i>1?72:25)+i*1.3),
    'M0 '+(46+i*1.5)+' C40 '+(46+i*1.5)+' 46 '+(12+i*.85)+' 88 '+(44+i*.9)+' S145 '+(85+i*.85)+' 210 '+(32+i*1.7)
   ][index];
   return '<path d="'+d+'" pathLength="1" style="--stagger:'+j*16+'ms"/>'
  }).join('');
  return '<svg aria-hidden="true" class="etching" viewBox="0 0 210 94">'+paths+'</svg>'
 }
 $$('#products .triptych>div').forEach((el,i)=>{el.insertAdjacentHTML('afterbegin',diagram(i));el.onclick=e=>{if(!e.target.closest('a')&&!window.getSelection().toString())$('a',el).click()}});
 art.innerHTML='<svg width="100%" height="100%" viewBox="0 0 1100 540" preserveAspectRatio="xMidYMid slice">'+Array.from({length:58},(_,i)=>'<path d="M-80 '+(420+i*2)+' C270 590 530 '+(460-i*6.5)+' 755 '+(250+i*2.6)+' S1020 '+(180-i*6)+' 1200 '+(190-i*3)+'" />').join('')+'</svg>';
 const end=()=>{head.classList.remove('compact');cancelAnimationFrame(raf);window.removeEventListener('resize',measure);window.removeEventListener('scroll',request);observer.disconnect()};
 const observer=new ResizeObserver(measure);
 const takeOver=e=>{manual=true;manualY=e.currentTarget.matches('.run')?null:scrollY};
 for (const b of $$('.run,.stepsNav button,.replayBtn'))b.addEventListener('click',takeOver);
 function measure(){
  const wide=innerWidth>760;
  if(wide===nav.parentElement.classList.contains('reader')){
    if(wide)$('#handoff>div').append(nav);else reader.prepend(nav)
  }
  reader.style.setProperty('--readerH',reader.offsetHeight+'px');
  pinned=!reduce && innerHeight>=(wide?600:620) && (wide?handoff.scrollHeight<=innerHeight+4||Math.max(reader.offsetHeight,$('#handoff>div').offsetHeight)<innerHeight-110:reader.offsetHeight<innerHeight-90);
  passage.classList.toggle('pinned',pinned);passage.classList.toggle('slim',!wide);
  if(oldWidth!==innerWidth){oldWidth=innerWidth;last=-1}
  request()
 }
 function request(){if(!raf)raf=requestAnimationFrame(paint)}
 function paint(){
  raf=0;
  const vh=innerHeight,y=scrollY,small=innerWidth<=760;
  const p=problem.getBoundingClientRect(),b=stat.getBoundingClientRect(),r=passage.getBoundingClientRect(),a=products.getBoundingClientRect(),z=close.getBoundingClientRect();
  const duration=opening.offsetHeight-$('.seam').offsetHeight;

  const offset=small?$('#handoff>div').offsetHeight+parseFloat(getComputedStyle(handoff).paddingTop)+parseFloat(getComputedStyle(handoff).rowGap)-Math.max(76,(vh-reader.offsetHeight)/2):0;
  head.classList.toggle('compact',y>48);
  if(reduce||opening.classList.contains('still')&&p.top>vh)return;
  if(p.top>0){
    const f=limit(y/Math.max(1,duration)),fade=progress(f,small?.19:.03,small?.73:.46);
    sequence.style.setProperty('--fade',1-fade);
    sequence.style.visibility=fade===1?'hidden':'visible';
    sequence.style.translate='0 '+(-fade*32)+'px';

  }
  if(p.top<vh*1.1&&p.bottom>0){
    problem.style.setProperty('--ink',progress(p.top/vh,.98,.47));
    stat.style.setProperty('--amount',progress(b.top/vh,1,.56));
  }
  if(pinned){
    const track=(small?1.14:1.36)*vh;
    const f=limit((-r.top-offset)/track);
    const phase=f<.23?0:f<.63?1:2;
    if(manual){
      if(manualY!==null&&(r.bottom<0||r.top>=vh))manual=false;
      if(manualY===null&&r.top<=offset+12&&r.bottom>vh-5)manualY=y;
      if(manualY!==null&&Math.abs(y-manualY)>vh*.16)manual=false
    }
    if(!manual&&last!==phase){setView(phase);last=phase}
    if(manual)last=-1;

  }
  if(a.top<vh*1.15&&a.bottom>0)products.style.setProperty('--draw',progress(a.top/vh,1,.13));
  if(z.top<vh&&z.bottom>0)art.style.transform='translateY('+((z.top/vh)*15)+'%)';
 }
 window.addEventListener('resize',measure);window.addEventListener('scroll',request,{passive:true});
 observer.observe(reader);observer.observe($('#handoff>div'));
 measure();paint();return end
}
