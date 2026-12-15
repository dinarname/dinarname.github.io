// Only Toksovo uses coordinates from the operator. All other pins are illustrative.
const stationPositions = {
 'spb-1':[59.9748,30.2535],'spb-2':[59.9815,30.2221],'spb-3':[59.9537,30.3182],
 priozersk:[61.042,30.131], toksovo:[60.156069,30.553449],
 'sortavala-1':[61.701,30.691],'sortavala-2':[61.693,30.671],
 'vyborg-1':[60.716,28.733],'vyborg-2':[60.722,28.75],'vyborg-3':[60.731,28.722],
 'moscow-oblast-1':[55.981,37.642],'moscow-oblast-2':[56.033,37.518],
 'moscow-oblast-3':[56.098,36.808],'moscow-oblast-4':[55.757,37.385],'moscow-oblast-5':[55.576,38.126],
 'petrozavodsk-1':[61.794,34.391],'petrozavodsk-2':[61.806,34.368],
 'losevo-1':[60.6798,30.002],'losevo-2':[60.682,30.013],
 lahdenpohja:[61.515,30.214],kazan:[55.788,49.104],samara:[53.204,50.109],
 'nizhny-novgorod':[56.329,43.972],ufa:[54.719,55.926],
 ekaterinburg:[56.848,60.602],krasnodar:[45.026,38.941]
};
let stationMap;
function mountMap(container) {
 const ids=container.dataset.ids.split(',').filter(Boolean);
 const status=container.nextElementSibling;
 if(!window.L || !window.regionData){container.hidden=true;status.textContent='Карта недоступна. Выберите станцию в списке.';return}
 const view=stationMap=L.map(container,{scrollWheelZoom:false,zoomSnap:0.25,minZoom:3,maxZoom:9,maxBounds:[[32,5],[73,85]],maxBoundsViscosity:1,zoomAnimation:false,markerZoomAnimation:false,attributionControl:false});
 const coords=ids.map(id=>stationPositions[id]);
 const fit=points=>view.fitBounds(points,{padding:[42,48],maxZoom:9,animate:false});
 if(coords.length) fit(coords);else view.setView([55,42],4);
 L.control.attribution({prefix:false}).addTo(view).addAttribution('Обзорная карта · Natural Earth');
 L.control.scale({imperial:false}).addTo(view);
 const base=view.createPane('regional');base.style.zIndex=150;
 const renderer=L.canvas({pane:'regional'});
 if(window.regionData)for(const [key,style] of Object.entries({
  land:{fillColor:'#f6f5f2',fillOpacity:1,color:'#b9c7cb',weight:1},
  borders:{color:'#aaa',weight:1,dashArray:'4 3'},
  roads:{color:'#d7c9b4',weight:1.15}, lakes:{color:'#a6cddd',weight:1,fillOpacity:1}, rivers:{color:'#86b8ce',weight:1.6}
 })) L.geoJSON(regionData[key]||[],{style:{...style,renderer,interactive:false}}).addTo(view);
 base.setAttribute('aria-hidden','true');
 const labels=L.layerGroup().addTo(view);
 const pins=L.layerGroup().addTo(view);
 const cities=[
 [55.75,37.62,'Москва'],[59.94,30.31,'Санкт-Петербург'],[56.84,60.61,'Екатеринбург'],
 [53.19,50.1,'Самара'],[55.79,49.12,'Казань'],[56.33,44,'Нижний Новгород'],
 [58.52,31.27,'Великий Новгород'],[57.63,39.87,'Ярославль'],[48.71,44.51,'Волгоград'],
 [51.67,39.2,'Воронеж'],[58.01,56.25,'Пермь'],[54.73,55.95,'Уфа'],[45.04,38.98,'Краснодар'],
 [61.79,34.35,'Петрозаводск'],[56.86,35.91,'Тверь'],[54.19,37.62,'Тула'],[55.03,82.92,'Новосибирск'],
 [53.9,27.57,'Минск'],[60.17,24.94,'Хельсинки'],[59.44,24.75,'Таллин'],[56.95,24.11,'Рига'],
 [59.22,39.88,'Вологда'],[64.54,40.54,'Архангельск'],[57.82,28.33,'Псков'],[54.78,32.04,'Смоленск'],
 [51.53,46.03,'Саратов'],[55.16,61.4,'Челябинск'],[57.15,65.53,'Тюмень'],[56.85,53.2,'Ижевск'],
 [47.23,39.72,'Ростов-на-Дону'],[43.59,39.72,'Сочи'],[44.61,40.1,'Майкоп'],[56.13,47.25,'Чебоксары'],
 [55.75,37.87,'Реутов'],[56.34,36.73,'Клин'],[56.86,37.35,'Дубна'],[56.31,38.13,'Сергиев Посад'],
 [59.99,30.65,'Всеволожск'],[60.17,29.87,'Зеленогорск'],[60.71,28.73,'Выборг'],[59.57,30.13,'Гатчина'],
 [60.04,30.44,'Мурино'],[61.04,30.13,'Приозерск'],[61.7,30.69,'Сортавала'],[60.15,30.52,'Токсово']
 ];
 function draw(){
  pins.clearLayers();labels.clearLayers();
  const groups=[];
  for(const id of ids){
   const p=view.latLngToLayerPoint(stationPositions[id]);
   const g=groups.find(g=>g.points.every(q=>q.distanceTo(p)<54));
   if(g){g.ids.push(id);g.points.push(p)}else groups.push({ids:[id],points:[p]});
  }
  const occupied=[];
  for(const group of groups){
   const many=group.ids.length>1,id=group.ids[0],s=stations[id];
   const points=group.ids.map(k=>stationPositions[k]);
   const center=L.latLngBounds(points).getCenter();
   const title=many?'Показать станции ('+points.length+')':s.name;
   const icon=L.divIcon({className:'station-pin '+(many?'group-pin':id==='toksovo'?'verified-pin':'demo-pin'),
     iconSize:[40,40],iconAnchor:[20,20],html:many?String(points.length):'●'});
   const pin=L.marker(center,{icon,title,alt:title}).addTo(pins);
   pin.getElement().setAttribute('aria-label',title);
   if(many && view.getZoom()<9 && view.getBoundsZoom(L.latLngBounds(points),false,L.point(84,96))>view.getZoom()) {
     pin.on('click',()=>fit(points));
   } else if(many) {
     pin.bindPopup('<strong>Выберите станцию</strong><div class="pin-options">'+
       group.ids.map(k=>action('station',stations[k].name+' →',k)).join('')+'</div>',{maxWidth:225});
   }
   else pin.bindPopup(`<strong>${s.name}</strong><br>${s.address}${id==='toksovo'?'<br><a target="_blank" rel="noopener" href="https://yandex.ru/maps/?ll=30.553449%2C60.156069&z=17&pt=30.553449%2C60.156069">Открыть в Яндекс Картах ↗</a>':''}<p>От ${money(types[0][1])} за 2 часа</p>
     ${action('station','Выбрать каяк',id,'class="primary"')}`,{maxWidth:215,autoPanPadding:[18,22]});
   pin.on('popupopen',e=>{
     for(const button of e.popup.getElement().querySelectorAll('button[data-value]')) button.onclick=evt=>{evt.stopPropagation();openStation(button.dataset.value)};
   });
   occupied.push(view.latLngToContainerPoint(center));
  }
  const used=new Set();
  function label(latlng,name,isPin){
    if(used.has(name)||!view.getBounds().contains(latlng))return;
    const pt=view.latLngToContainerPoint(latlng), width=name.length*7+12;
    const options=isPin?[[0,35],[0,-35],[width/2+26,0],[-width/2-26,0]]:[[0,0]];
    for(const [dx,dy] of options){
      const p=pt.add([dx,dy]);
      if(p.x<width/2 || p.x>view.getSize().x-width/2 || p.y<12 || p.y>view.getSize().y-24)continue;
      if(occupied.some(q=>Math.abs(q.x-p.x)<width/2+(q.half||24) && Math.abs(q.y-p.y)<(q.half?20:31)))continue;
      p.half=width/2;occupied.push(p);used.add(name);
      L.marker(latlng,{interactive:false,keyboard:false,pane:'regional',icon:L.divIcon({className:'region-label '+(isPin?'pin-name':'city-name'),html:name,iconSize:[width,20],iconAnchor:[width/2-dx,10-dy]})}).addTo(labels);
      return;
    }
  }
  for(const g of groups){
    const city=stations[g.ids[0]].area;
    const name=g.ids.every(id=>stations[id].area===city)?areas.find(a=>a[0]===city)[1] :
      g.ids.includes('toksovo')?'Северо-Запад':g.ids.some(k=>k.startsWith('moscow'))?'Центр':'Поволжье';
    label(L.latLngBounds(g.ids.map(k=>stationPositions[k])).getCenter(),name,true);
  }
  for(const [lat,lng,name] of cities)label([lat,lng],name,false);
 }
 view.on('moveend',()=>{if(!view._popup?.isOpen())draw()});
 draw();
 container.parentElement.querySelector('[data-fit]').onclick=()=>fit(coords);
}
