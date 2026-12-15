const moments = [
  ['Тишина','Слышно, как с весла капает вода','Пара гребков — и разговоры на пляже стихают. Впереди сосны и их отражение в озере.'],
  ['Спонтанно','«А давай на воду?»','Ещё час назад вы выбирали, куда пойти. Теперь смеётесь, потому что оба взяли с собой по термосу кофе.'],
  ['Вдвоём','У каждого свой каяк. Курс один.','До мыса — наперегонки. Обратно — рядом, чтобы успеть договорить обо всём.']
];
function storyHero(){
 return `<section class="story-hero">
 <div><b class="kicker">Автономная аренда каяков</b><h1>А давай на воду?</h1></div>
 <div class="covers" role="group" aria-label="Истории с воды">
 ${moments.map(([name],i)=>`<button class="cover" type="button" data-story="${i}" aria-label="Смотреть сторис — ${name}" aria-haspopup="dialog">
 <span class="photo photo-${i}"></span><span class="cover-play">▷</span><span class="cover-name">${name}</span></button>`).join('')}
 </div>
 <div>
 <p class="lead">Выберите станцию и время. Оплатите онлайн и заберите каяк по коду. Весло и спасжилет уже на берегу.</p>
 <p>От 2 500 ₽ за 2 часа · залог 1 000 ₽ за каяк</p>
 <button type="button" data-action="find" class="primary cta">Выбрать станцию <span>↓</span></button></div>
</section>
 <dialog class="viewer" aria-label="Истории с воды">
 <div class="story-scene"><span class="photo"></span>
 <div class="progress" aria-hidden="true">${moments.map(()=>'<i></i>').join('')}</div>
 <div class="story-bar"><strong></strong><button type="button" class="pause"></button><button type="button" class="exit" aria-label="Закрыть">×</button></div>
 <div class="caption" aria-live="polite"><h2></h2><p></p></div>
 <div class="story-nav"><button type="button" aria-label="Предыдущая история">←</button><button type="button" class="reserve">Выбрать станцию</button><button type="button" aria-label="Следующая история">→</button></div>
 </div></dialog>`;
}
let stopStories=()=>{};
function initStories(dialog){
 const get=s=>dialog.querySelector(s);
 let index=0,elapsed=0,frame=0,last=0,paused=false,startX=null;
 const duration=9000;
 const bars=dialog.querySelectorAll('.progress i');
 function playState(){
  get('.pause').textContent=paused?'▷':'Ⅱ';
  get('.pause').setAttribute('aria-label',paused?'Продолжить':'Пауза');
 }
 function tick(t){
  if(!dialog.open)return;
  if(!paused && !document.hidden && last)elapsed+=Math.min(t-last,150);
  last=t;
  if(elapsed>=duration){if(index===moments.length-1){dialog.close();return} show(index+1)}
  bars[index].style.setProperty('--pct',elapsed/duration*100+'%');
  frame=requestAnimationFrame(tick);
 }
 function show(i){
  index=(i+moments.length)%moments.length;elapsed=last=0;
  const [name,title,text]=moments[index];
  get('.photo').className='photo photo-'+index;
  get('.story-bar strong').textContent=(index+1)+' / '+moments.length+'　'+name;
  get('h2').textContent=title;get('p').textContent=text;
  bars.forEach((bar,n)=>bar.style.setProperty('--pct',n<index?'100%':'0%'));
  playState();
 }
 stopStories=()=>{cancelAnimationFrame(frame);if(dialog.open)dialog.close()};
 dialog.onclose=()=>cancelAnimationFrame(frame);
 for(const btn of document.querySelectorAll('[data-story]'))btn.onclick=()=>{
  paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
  show(Number(btn.dataset.story));dialog.showModal();frame=requestAnimationFrame(tick);
 };
 get('.pause').onclick=()=>{paused=!paused;playState()};
 get('.exit').onclick=()=>dialog.close();
 get('.reserve').onclick=()=>{dialog.close();document.querySelector('#finder').scrollIntoView()};
 get('.story-nav button:first-child').onclick=()=>show(index-1);
 get('.story-nav button:last-child').onclick=()=>show(index+1);
 dialog.onkeydown=e=>{
  if(e.key==='ArrowRight')show(index+1);
  if(e.key==='ArrowLeft')show(index-1);
 };
 dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
 const scene=get('.story-scene');
 scene.onpointerdown=e=>{startX=e.target.closest('button')?null:e.clientX};
 scene.onpointerup=e=>{
  if(startX===null)return;
  const diff=e.clientX-startX;startX=null;
  const rect=scene.getBoundingClientRect();
  show(index+(Math.abs(diff)>35?(diff<0?1:-1):(e.clientX<rect.left+rect.width*.4?-1:1)));
 };
 scene.onpointercancel=()=>{startX=null};
}
