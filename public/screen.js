const previewMode=new URL(location.href).searchParams.get('preview')==='1'&&window.parent&&window.parent!==window;
var db=null;
if(!previewMode){firebase.initializeApp(window.MZJ_FIREBASE_CONFIG);db=firebase.firestore();}
var PAGE_CACHE_BUSTER=window.MZJ_PAGE_CACHE_BUSTER||String(Date.now());

function esc(s){return String(s==null?'':s).replace(/[&<>\"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c];});}
function cleanText(s){return String(s==null?'':s).replace(/\s+/g,' ').trim();}
function normArabic(s){return cleanText(s).toLowerCase().replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[ًٌٍَُِّْـ]/g,'').replace(/[^\u0600-\u06ff0-9a-z]+/g,' ').replace(/\s+/g,' ').trim();}
function uniq(arr){var seen={};return(arr||[]).map(cleanText).filter(function(x){var k=normArabic(x);if(!x||seen[k])return false;seen[k]=1;return true;});}
function uniqueUrls(arr){return Array.from(new Set((arr||[]).map(x=>String(x||'').trim()).filter(Boolean)));}
function badImage(url){return /default-car|placeholder|no-image|noimage|logo|mzj-logo|favicon|icon|cropped-site-icon|cropped-logo|avatar|loader|spinner|blank/i.test(String(url||''));}
function normUrl(v){v=String(v||'').trim();if(!v)return'';try{var u=new URL(v,location.origin);u.hash='';var p=u.pathname.replace(/\/{2,}/g,'/');if(p.length>1)p=p.replace(/\/+$/,'');return(u.origin.toLowerCase()+p+u.search).toLowerCase();}catch(e){return v.replace(/\/+$/,'').toLowerCase();}}
function hash(str){var h=2166136261;str=String(str||'');for(var i=0;i<str.length;i++){h^=str.charCodeAt(i);h+=(h<<1)+(h<<4)+(h<<7)+(h<<8)+(h<<24);}return'car_'+(h>>>0).toString(16);}
function getScreenId(){var u=new URL(location.href),id=u.searchParams.get('id')||u.searchParams.get('screen')||u.searchParams.get('id/')||'';if(!id){u.searchParams.forEach(function(v,k){if(!id&&String(k).replace(/\/+$/,'').toLowerCase()==='id')id=v;});}id=cleanText(id).replace(/^\/+|\/+$/g,'').toUpperCase();return/^[A-Z]+\d+$/.test(id)?id:'A1';}

var screenId=getScreenId();
var data=null;
var screenOptions={carId:'',carUrl:'',carName:'',carPrice:'',imageFilterColor:'all',imageFilterLabel:'',selectedImages:[],sliderImages:[],sliderMode:'all',themeId:'',videoEnabled:false};
var displaySettings={featureFontSize:18,logoDataUrl:'/assets/display/logo.png',logoWidth:120,logoPosition:'right',activeThemeId:'pearl'};
var themeIdentity={},themeTypography=normalizeTypography({});
function activeThemeId(){return validTheme(screenOptions.themeId)}
var imageIndex=0,techIndex=0,featureSection='interior',featurePage=0;
var imageTimer=null,featureTimer=null,techTimer=null,badLoaded={},lastVehicleKey='',lastForceRefresh=0;

function stopImageLoop(){if(imageTimer)clearInterval(imageTimer);imageTimer=null;}
function stopFeatureLoop(){if(featureTimer)clearInterval(featureTimer);if(techTimer)clearInterval(techTimer);featureTimer=null;techTimer=null;}
function empty(msg){stopImageLoop();stopFeatureLoop();disposeReel();var root=document.getElementById('root');root.className='empty-state';root.innerHTML='<div><h1>الشاشة '+esc(screenId)+'</h1><p>'+esc(msg||'لا توجد سيارة مرتبطة بهذه الشاشة حاليًا')+'</p></div>';}
function listenDisplaySettings(){
  db.collection('showroom_settings').doc('display').onSnapshot(function(doc){
    if(doc.exists){
      var d=doc.data()||{};
      if(d.featureFontSize!==undefined)displaySettings.featureFontSize=d.featureFontSize;
      if(d.logoDataUrl!==undefined)displaySettings.logoDataUrl=d.logoDataUrl;
      if(d.logoWidth!==undefined)displaySettings.logoWidth=d.logoWidth;
      if(d.logoPosition!==undefined)displaySettings.logoPosition=d.logoPosition;else if(d.headerPosition!==undefined)displaySettings.logoPosition=d.headerPosition;
    }
    applyDisplaySettings();
    if(data)render();
  },function(){applyDisplaySettings();});
}

function applyDisplaySettings(){
  var fs=boundedNumber(displaySettings.featureFontSize,12,26,18);
  var lw=boundedNumber(displaySettings.logoWidth,60,280,120);
  document.documentElement.style.setProperty('--spec-font',fs+'px');
  document.documentElement.style.setProperty('--mzj-logo-width',lw+'px');
}

/* ---------- images ---------- */
function colorRows(){var ac=(data&&data.availableColors)||{};return{external:Array.isArray(ac.external)?ac.external:[],internal:Array.isArray(ac.internal)?ac.internal:[]};}
function selectedColorName(){if(!screenOptions.imageFilterColor||screenOptions.imageFilterColor==='all')return'';return cleanText(screenOptions.imageFilterLabel||screenOptions.imageFilterColor).replace(/\s+-\s+\d+\s+صورة.*$/,'');}
function colorImages(name){var key=normArabic(name),rows=colorRows().external,hit=null;rows.some(function(row){if(normArabic(row.name)===key){hit=row;return true;}return false;});return hit&&Array.isArray(hit.images)?uniqueUrls(hit.images).filter(function(u){return!badImage(u)&&!badLoaded[u];}):[];}
function imageKey(url){try{var u=new URL(String(url||''),location.origin);return(u.origin.toLowerCase()+u.pathname.replace(/\/{2,}/g,'/')).toLowerCase();}catch(e){return String(url||'').split('?')[0].split('#')[0].replace(/\/+$/,'').toLowerCase();}}
function vehicleImagePool(){if(!data)return[];var out=[].concat(data.images||[],data.image?[data.image]:[]),rows=colorRows().external||[];rows.forEach(function(row){out=out.concat(Array.isArray(row.images)?row.images:[]);});return uniqueUrls(out).filter(function(u){return!badImage(u);});}
function validManualImages(){var pool=vehicleImagePool(),allowed={};pool.forEach(function(u){allowed[imageKey(u)]=u;});return uniqueUrls([].concat(screenOptions.sliderImages||[],screenOptions.selectedImages||[])).map(function(u){return allowed[imageKey(u)]||'';}).filter(function(u){return u&&!badLoaded[u];});}
function images(){if(!data)return[];var manual=validManualImages();if(manual.length)return manual;var chosen=selectedColorName();if(chosen){var byColor=colorImages(chosen);if(byColor.length)return byColor;}return vehicleImagePool().filter(function(u){return!badLoaded[u];});}
function currentImage(){var arr=images();if(!arr.length)return'';if(imageIndex<0)imageIndex=arr.length-1;if(imageIndex>=arr.length)imageIndex=0;return arr[imageIndex];}
function compatibleImageUrl(url,original=true){return url?'/api/image-proxy?url='+encodeURIComponent(url)+(original?'&original=1':'&preserveDimensions=1')+'&cb='+encodeURIComponent(PAGE_CACHE_BUSTER):'';}

/* ---------- vehicle data ---------- */
function semanticSpecKey(label){var n=normArabic(label),map={'سعه المحرك':'engine','المحرك':'engine','ناقل الحركه':'transmission','نوع الناقل':'transmission','الدفع':'drive','نظام الدفع':'drive','نوع الوقود':'fuel','الوقود':'fuel','عدد المقاعد':'seats','الموديل':'year','السنه':'year','نوع الهيكل':'body','الهيكل':'body','الفئه':'trim','استهلاك الوقود':'fuel economy','الضمان':'warranty','عدد السرعات':'gears','الحصان الميكانيكي':'hp','القوه بالحصان':'hp','القوه الحصانيه':'hp','القدره الحصانيه':'hp','عزم نيوتن':'torque','السرعه القصوي':'max speed','عدد السلندرات':'cylinders','الطول مم':'length','العرض مم':'width','الارتفاع مم':'height','قاعده العجلات مم':'wheelbase','حجم الشنطه مم':'trunk'};return map[n]||n;}
function displaySpec(label,value){
 label=cleanText(label);value=cleanText(value);let key=semanticSpecKey(label);
 if(!label||!value||value==='—')return null;
 // Normalize only count-style Arabic values, never reorder category labels (e.g. بنزين 91).
 if(['hp','gears','seats','cylinders','transmission'].includes(key)){
   const reversed=value.match(/^(حصان|سرعات?|مقاعد?|سلندر(?:ات)?)\s+([0-9٠-٩]+(?:[.,٫][0-9٠-٩]+)?)$/);
   if(reversed)value=reversed[2]+' '+reversed[1];
 }
 if(key==='engine'&&(/نيوتن|n\s*[·⋅.\/-]?\s*m\b|newton/i.test(value))){label='عزم الدوران';key='torque'}
 return [label,value,key]
}
function mainSpecs(){
 const src=(data&&Array.isArray(data.quickSpecs))?data.quickSpecs:[],seen=new Set(),out=[];
 for(const item of src){const row=displaySpec(item.label,item.value);if(!row)continue;const k=row[2]+'|'+row[1];if(!seen.has(k)){seen.add(k);out.push(row)}}
 return out
}
function rawTechnicalGroups(){
 const src=data&&Array.isArray(data.specGroups)?data.specGroups:[],out=[];
 for(const group of src){const seen=new Set(),items=[];for(const x of group.items||[]){const row=displaySpec(x.label,x.value);if(!row)continue;const k=row[2]+'|'+row[1];if(!seen.has(k)){seen.add(k);items.push(row)}}if(items.length)out.push({title:cleanText(group.title)||'المواصفات الفنية',items})}
 return out
}
function primaryValues(){
 const values={};
 const add=(row)=>{if(row&&!values[row[2]])values[row[2]]=row[1]};
 mainSpecs().forEach(add);
 rawTechnicalGroups().forEach(g=>g.items.forEach(add));
 Object.entries((data&&data.specs)||{}).forEach(([label,value])=>add(displaySpec(label,value)));
 return values
}
function technicalGroups(){
 const out=rawTechnicalGroups(),seen=new Set(out.flatMap(g=>g.items.map(x=>x[2]+'|'+x[1]))),values=primaryValues(),extra=[];
 const known=new Set(['engine','hp','transmission','fuel','seats','body','drive','year','trim','warranty']);
 function add(row){if(!row)return;const k=row[2]+'|'+row[1];if(seen.has(k)||known.has(row[2])&&values[row[2]]===row[1])return;seen.add(k);extra.push(row)}
 mainSpecs().forEach(add);Object.entries((data&&data.specs)||{}).forEach(([label,value])=>add(displaySpec(label,value)));
 if(extra.length)out.push({title:'أخرى',items:extra});
 return out.flatMap(g=>{const pages=[];for(let i=0;i<g.items.length;i+=5)pages.push({title:g.title+(g.items.length>5?' '+(i/5+1):''),items:g.items.slice(i,i+5)});return pages})
}
function featureData(){var fg=(data&&data.featureGroups)||{};return{interior:uniq(fg.interior||[]),exterior:uniq(fg.exterior||[]),safety:uniq(fg.safety||[])};}
function validFeatureSections(){var d=featureData();return['interior','exterior','safety'].filter(function(k){return d[k].length;});}
function featureTitle(key){return key==='interior'?'المواصفات الداخلية':key==='exterior'?'المواصفات الخارجية':'مواصفات الأمان';}
function featurePageSize(){return activeThemeId()==='sapphire'?6:8;}
function featurePageCount(section){var items=featureData()[section]||[];return Math.max(1,Math.ceil(items.length/featurePageSize()));}

/* ---------- display composition and theme identity ---------- */
function textBox(tag,value,min,extra=''){
 return '<'+tag+' class="fit-box '+extra+'" dir="rtl" data-min-font="'+min+'"><span class="fit-content">'+esc(value)+'</span></'+tag+'>'
}
function themeCaptionStyle(cfg){
 return 'font-size:'+cfg.captionFontSize+'px;font-family:'+esc(fontFamily(cfg.captionFont))+';color:'+cfg.captionColor+';-webkit-text-stroke:'+cfg.captionStrokeWidth+'px '+cfg.captionStrokeColor+';paint-order:stroke fill;transform:rotate('+cfg.captionRotation+'deg);'
}
function identityParts(){
 const cfg=normalizedIdentity(activeThemeId(),themeIdentity);
 return {cfg,logo:cfg.showLogo?cfg.logoDataUrl:'',caption:cfg.showCaption?cleanText(cfg.caption):''}
}
function identityDragAttr(kind){return ' data-identity-drag="'+kind+'"'+(previewMode?' tabindex="0" title="اسحب لتغيير الموضع"':'')}
function identityLogo(cfg,logo){return '<img'+identityDragAttr('logo')+' draggable="false" src="'+esc(logo)+'" style="width:'+cfg.logoSize+'px;transform:rotate('+cfg.logoRotation+'deg);" alt="شعار المناسبة">'}
function identityCaption(cfg,caption,fit=false){return '<div'+identityDragAttr('caption')+' class="identity-caption'+(fit?' fit-box':'')+'" '+(fit?'data-min-font="10" ':'')+'style="'+themeCaptionStyle(cfg)+'">'+(fit?'<span class="fit-content">'+esc(caption)+'</span>':esc(caption))+'</div>'}
function identityHtml(){
 const {cfg,logo,caption}=identityParts(),l=logo&&!['spec-header','custom'].includes(cfg.logoPosition),c=caption&&!['spec-header','custom'].includes(cfg.captionPosition);
 if(!l&&!c)return '';
 const img=identityLogo(cfg,logo),txt=identityCaption(cfg,caption);
 if(l&&c&&cfg.logoPosition===cfg.captionPosition)return '<div class="theme-identity-layer"><div class="identity-combined position-'+cfg.logoPosition+'">'+img+txt+'</div></div>';
 return '<div class="theme-identity-layer">'+(l?'<div class="identity-logo-wrap position-'+cfg.logoPosition+'" style="width:'+cfg.logoSize+'px">'+img+'</div>':'')+(c?'<div class="identity-caption-wrap position-'+cfg.captionPosition+'">'+txt+'</div>':'')+'</div>'
}
function eventHeadingHtml(){
 const {cfg,logo,caption}=identityParts(),l=logo&&cfg.logoPosition==='spec-header',c=caption&&cfg.captionPosition==='spec-header';
 if(!l&&!c)return '';
 return '<div class="occasion-header'+((l&&cfg.logoRotation)||(c&&cfg.captionRotation)?' has-rotated-identity':'')+'">'+(l?identityLogo(cfg,logo):'')+(c?identityCaption(cfg,caption,true):'')+'</div>'
}
function freeIdentityHtml(){
 const {cfg,logo,caption}=identityParts();
 function item(kind,markup){return '<div class="identity-free" data-free-kind="'+kind+'" style="left:'+cfg[kind+'FreeX']+'%;top:'+cfg[kind+'FreeY']+'%">'+markup+'</div>'}
 return (logo&&cfg.logoPosition==='custom'?item('logo',identityLogo(cfg,logo)):'')+(caption&&cfg.captionPosition==='custom'?item('caption',identityCaption(cfg,caption)):'');
}
function applyTypography(){
 const cfg=normalizeTypography(themeTypography);
 for(const role of SPEC_TEXT_ROLES){
   const own=cfg.roles[role.id],parent=role.inherits?cfg.roles[role.inherits]:{};
   const r={size:own.size??parent.size,color:own.color??parent.color,font:own.font??parent.font};
   document.querySelectorAll(role.selector).forEach(el=>{
     el.style.fontSize=r.size==null?'':r.size+'px';
     el.style.color=r.color||'';
     el.style.fontFamily=fontFamily(r.font||cfg.font);
     el.dataset.specRole=role.id;
   });
 }
 if(document.fonts)document.fonts.ready.then(()=>{fitText();clampAllFree();refreshRotationHandles()});
}
function clampFreePosition(element){
 const root=document.getElementById('root'),rect=root.getBoundingClientRect(),child=element.querySelector&&element.querySelector('[data-identity-drag]'),box=(child||element).getBoundingClientRect();
 if(!rect.width||!rect.height)return;
 const x=Math.min(100-box.width/rect.width*50,Math.max(box.width/rect.width*50,parseFloat(element.style.left)||0));
 const y=Math.min(100-box.height/rect.height*50,Math.max(box.height/rect.height*50,parseFloat(element.style.top)||0));
 element.style.left=x+'%';element.style.top=y+'%';
}
function clampAllFree(){document.querySelectorAll('.identity-free').forEach(clampFreePosition)}
let identityDrag=null;
function identityAngle(x,y,cx,cy){return Math.atan2(y-cy,x-cx)*180/Math.PI}
function rotationTarget(kind,root){
 return root.querySelector&&root.querySelector('[data-identity-drag="'+kind+'"]');
}
function refreshRotationHandles(){
 if(!previewMode||identityDrag)return;
 const root=document.getElementById('root');if(!root.querySelectorAll)return;
 root.querySelectorAll('.identity-rotate-handle').forEach(h=>h.remove());
 const r=root.getBoundingClientRect();if(!r.width||!r.height)return;
 for(const kind of ['logo','caption']){
   const el=rotationTarget(kind,root);if(!el)continue;
   const b=el.getBoundingClientRect();if(!b.width||!b.height)continue;
   const scale=r.width/1920,pad=24*scale;
   const x=Math.max(pad,Math.min(r.width-pad,b.left+b.width/2-r.left));
   let y=b.top-r.top-24*scale;
   if(y<pad)y=b.bottom-r.top+24*scale;
   y=Math.max(pad,Math.min(r.height-pad,y));
   const h=document.createElement('button');h.type='button';h.className='identity-rotate-handle';
   h.dataset.identityRotate=kind;h.textContent='↻';
   h.setAttribute('aria-label',kind==='logo'?'تدوير شعار المناسبة':'تدوير العبارة');
   h.title=h.getAttribute('aria-label');
   h.style.left=x/r.width*100+'%';h.style.top=y/r.height*100+'%';
   root.appendChild(h);
 }
}
function startIdentityRotation(e,root,kind){
 if(!['logo','caption'].includes(kind))return;
 const el=rotationTarget(kind,root);if(!el)return;
 const b=el.getBoundingClientRect(),cx=b.left+b.width/2,cy=b.top+b.height/2;
 const initial=normalizedIdentity(activeThemeId(),themeIdentity)[kind+'Rotation'];
 identityDrag={mode:'rotate',kind,source:el,root,pointer:e.pointerId,cx,cy,angle:initial,initial,initialTransform:el.style.transform||'',start:identityAngle(e.clientX,e.clientY,cx,cy)};
 e.preventDefault();e.stopPropagation();root.setPointerCapture(e.pointerId);
}

function bindIdentityDrag(){
 if(!previewMode)return;
 const root=document.getElementById('root');
 root.classList.add('preview-editable');
 root.onpointerdown=e=>{
   if(e.button!==0||identityDrag)return;
   const handle=e.target.closest&&e.target.closest('[data-identity-rotate]');
   if(handle&&handle.dataset.identityRotate){startIdentityRotation(e,root,handle.dataset.identityRotate);return}
   const el=e.target.closest&&e.target.closest('[data-identity-drag]');
   if(!el||e.button!==0)return;
   e.preventDefault();e.stopPropagation();
   const r=root.getBoundingClientRect(),b=el.getBoundingClientRect();
   const node=document.createElement('div');node.className='identity-free dragging';
   const clone=el.cloneNode(true);clone.classList.remove('fit-box');clone.removeAttribute('tabindex');
   // Preserve the displayed source position while starting the drag.
   if(el.tagName!=='IMG'){clone.style.width='max-content';clone.style.maxWidth='100%'}
   node.appendChild(clone);root.appendChild(node);el.style.visibility='hidden';
   identityDrag={mode:'move',kind:el.dataset.identityDrag,source:el,node,pointer:e.pointerId,root,
      dx:e.clientX-(b.left+b.width/2),dy:e.clientY-(b.top+b.height/2)};
   root.setPointerCapture(e.pointerId);
   moveIdentityDrag(e);
 };
 root.onpointermove=e=>{if(identityDrag&&e.pointerId===identityDrag.pointer)moveIdentityDrag(e)};
 root.onpointerup=e=>{if(identityDrag&&e.pointerId===identityDrag.pointer)endIdentityDrag(e,false)};
 root.onpointercancel=e=>{if(identityDrag&&e.pointerId===identityDrag.pointer)endIdentityDrag(e,true)};
}
function moveIdentityDrag(e){
 const d=identityDrag;if(!d)return;
 if(d.mode==='rotate'){d.angle=normalizeRotation(d.initial+identityAngle(e.clientX,e.clientY,d.cx,d.cy)-d.start);d.source.style.transform='rotate('+d.angle+'deg)';return}
 const r=d.root.getBoundingClientRect(),x=(e.clientX-d.dx-r.left)/r.width*100,y=(e.clientY-d.dy-r.top)/r.height*100;
 d.node.style.left=x+'%';d.node.style.top=y+'%';clampFreePosition(d.node);
}
function endIdentityDrag(e,cancelled){
 const d=identityDrag;if(!d)return;
 identityDrag=null;
 if(d.root.hasPointerCapture(e.pointerId))d.root.releasePointerCapture(e.pointerId);
 if(d.mode==='rotate'){
   if(cancelled){d.source.style.transform=d.initialTransform;refreshRotationHandles();return}
   themeIdentity=normalizedIdentity(activeThemeId(),themeIdentity);
   themeIdentity[d.kind+'Rotation']=d.angle;
   window.parent.postMessage({type:'mzj-identity-rotated',kind:d.kind,angle:d.angle,screenId,themeId:activeThemeId()},location.origin);
   render();return
 }
 if(cancelled){d.node.remove();d.source.style.visibility='';refreshRotationHandles();return}
 const x=parseFloat(d.node.style.left),y=parseFloat(d.node.style.top);
 themeIdentity=normalizedIdentity(activeThemeId(),themeIdentity);
 themeIdentity[d.kind+'Position']='custom';themeIdentity[d.kind+'FreeX']=x;themeIdentity[d.kind+'FreeY']=y;
 window.parent.postMessage({type:'mzj-identity-moved',kind:d.kind,x,y,screenId,themeId:activeThemeId()},location.origin);
 render();
}
function mzjLogoHtml(){if(!displaySettings.logoDataUrl)return'';var pos=displaySettings.logoPosition==='left'?'logo-left':'logo-right';return'<div class="brand-row '+pos+'"><img class="mzj-logo" src="'+esc(displaySettings.logoDataUrl)+'" alt="MZJ"></div>'; }
function colorChip(row,type){var active=type==='external'&&selectedColorName()&&normArabic(row.name)===normArabic(selectedColorName());return'<span class="color-chip '+(active?'active':'')+'"><i style="background:'+esc(row.background||'#dedede')+'"></i><b>'+esc(row.name)+'</b></span>';}
function colorsHtml(){var rows=colorRows(),parts=[];if(rows.external.length)parts.push('<div class="color-line"><span>الخارجي</span><div class="color-list">'+rows.external.map(function(r){return colorChip(r,'external');}).join('')+'</div></div>');if(rows.internal.length)parts.push('<div class="color-line"><span>الداخلي</span><div class="color-list">'+rows.internal.map(function(r){return colorChip(r,'internal');}).join('')+'</div></div>');return parts.length?'<div class="colors-ribbon"><strong>الألوان المتاحة</strong><div class="color-groups">'+parts.join('')+'</div></div>':'';}
function art(n){return '<img class="art" alt="" src="/assets/display/'+n+'.webp">'}
function sectionHeading(i,title){return textBox('h2',title,10)}
function resizeStage(){
 document.documentElement.style.setProperty('--scale',Math.min(innerWidth/1920,innerHeight/1080));
}
window.addEventListener('resize',resizeStage);resizeStage();
function fitText(){
 // Only measure boxes with explicit dimensions. The inner text has normal line-height;
 // never compare the glyph overflow of an inline element with a zero-sized client rect.
 document.querySelectorAll('.fit-box').forEach(box=>{
   const inner=box.querySelector('.fit-content');if(!inner||box.clientWidth<2||box.clientHeight<2)return;
   inner.style.fontSize='';
   const start=parseFloat(getComputedStyle(inner).fontSize),min=Math.min(start,box.dataset.specRole?10:(Number(box.dataset.minFont)||16));
   if(!Number.isFinite(start))return;
   let size=start;
   while(size>min&&(inner.scrollHeight>box.clientHeight+2||inner.scrollWidth>inner.clientWidth+2)){
     size=Math.max(min,size-1);inner.style.fontSize=size+'px';
   }
 });
}
function vehicleTitleParts(raw,trim){
 const parts=raw.split(/\s+-\s+/).filter(Boolean);
 if(parts.length>=3)return {title:parts.slice(0,2).join(' '),detail:parts.slice(2).join(' · ')};
 return {title:raw,detail:trim&&!raw.includes(trim)?trim:''}
}
/* The reel is independently owned by this screen; image and feature timers stay unchanged. */
var reelPlayer=null,reelKey='',reelReady=false,reelFailed=false,reelTimeout=null;
function vehicleReelUrl(){
 if(screenOptions.videoEnabled!==true||!data||!data.videoUrl)return '';
 try{const u=new URL(data.videoUrl);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch(e){return ''}
}
function clearReelTimeout(){if(reelTimeout!==null)clearTimeout(reelTimeout);reelTimeout=null}
function disposeReel(){
 clearReelTimeout();
 if(reelPlayer){const old=reelPlayer;reelPlayer=null;old.onplaying=old.onerror=old.onwaiting=old.onstalled=null;old.pause();old.removeAttribute('src');old.load();old.remove()}
 reelKey='';reelReady=false;reelFailed=false;
}
function syncReelLayout(){
 const root=document.getElementById('root');
 root.classList.toggle('has-video',reelReady&&!reelFailed&&!!reelPlayer);
 const img=document.getElementById('showroomCarImage');if(img)fitOriginalPhoto(img);
}
function failReel(player){
 if(player!==reelPlayer)return;
 clearReelTimeout();reelReady=false;reelFailed=true;
 player.pause();player.removeAttribute('src');player.load();syncReelLayout();
}
function armReelTimeout(player){clearReelTimeout();reelTimeout=setTimeout(()=>failReel(player),20000)}
function mountReel(){
 const url=vehicleReelUrl(),key=url?String(data.id||data.carUrl||'')+'|'+url:'';
 if(key!==reelKey){disposeReel();reelKey=key}
 if(!url||reelFailed){syncReelLayout();return}
 const slot=document.getElementById('reelPlayerSlot');if(!slot)return;
 if(!reelPlayer){
   const player=document.createElement('video');reelPlayer=player;
   player.className='car-reel';player.setAttribute('aria-label','فيديو السيارة');
   player.autoplay=true;player.loop=true;player.muted=true;player.defaultMuted=true;player.playsInline=true;
   player.setAttribute('muted','');player.setAttribute('playsinline','');player.setAttribute('webkit-playsinline','');
   player.preload='auto';
   player.onplaying=()=>{if(player!==reelPlayer||reelFailed)return;clearReelTimeout();reelReady=true;syncReelLayout()};
   player.onerror=()=>{if(!reelFailed)failReel(player)};
   player.onwaiting=()=>{if(player===reelPlayer&&!reelFailed)armReelTimeout(player)};
   player.onstalled=()=>{if(!reelReady||player.readyState<3)player.onwaiting()};
   slot.appendChild(player);player.src=url;armReelTimeout(player);
 }else if(reelPlayer.parentElement!==slot){slot.appendChild(reelPlayer)}
 syncReelLayout();
 const player=reelPlayer;
 // Muted autoplay is supported by normal digital signage browsers. If policy blocks it,
 // the layout returns to image-only instead of leaving a blank video panel.
 try{const promise=player.play();if(promise&&promise.catch)promise.catch(error=>{if(error&&error.name!=='AbortError'&&!reelFailed)failReel(player)})}catch(e){failReel(player)}
}
function render(){
 if(!data){empty(previewMode?'اختر سيارة لمعاينة التصميم':'لا توجد سيارة مرتبطة بهذه الشاشة حاليًا');return}
 stopImageLoop();stopFeatureLoop();
 const root=document.getElementById('root'),theme=activeThemeId(),values=primaryValues();
 const raw=cleanText(data.title||screenOptions.carName),title=vehicleTitleParts(raw,values.trim||'');
 const price=cleanText(data.price||screenOptions.carPrice).replace(/٬/g,',').replace(/\s*(?:ر\.س|ريال سعودي|ريال|SAR)\s*$/i,'');
 const metrics=[['engine',0,'سعة المحرك'],['hp',1,'القوة بالحصان'],['transmission',2,'ناقل الحركة']];
 const major=metrics.map(([key,n,label])=>values[key]?'<div data-spec-key="'+esc(key)+'">'+art(n)+textBox('b',values[key],22,'metric-value')+textBox('span',label,10,'metric-label')+'</div>':'').join('');
 const minor=[['fuel','الوقود'],['seats','المقاعد'],['body','الهيكل'],['drive','نظام الدفع']].map(([key,label],i)=>values[key]?'<div data-spec-key="'+esc(key)+'">'+art(6-i)+'<div class="minor-copy">'+textBox('small',label,10)+textBox('b',values[key],10)+'</div></div>':'').join('');
 const colors=colorsHtml(),eventHead=eventHeadingHtml();
 root.className='showroom-shell '+theme+(colors?' has-colors':'')+(eventHead?' has-event-heading':'')+(reelReady&&!reelFailed&&vehicleReelUrl()?' has-video':'');
 root.innerHTML=`
 <header class="${displaySettings.logoPosition==='right'?'reverse':''}">${mzjLogoHtml()}<div class="name">${textBox('h1',title.title,30)}${title.detail?textBox('p',title.detail,17):''}</div><b class="model">${esc(values.year||data.model||'')}</b></header>
 <section class="photo"><div class="photo-reel-label">صور السيارة</div><div class="photo-empty hidden" id="photoEmpty">لا توجد صورة متاحة</div><div class="photo-image-area"><img id="showroomCarImage" alt="${esc(raw)}"></div>${identityHtml()}</section>
 <section class="reel-panel" aria-label="فيديو السيارة"><h2>فيديو السيارة</h2><div id="reelPlayerSlot"></div></section>
 <nav><button id="imgPrev" aria-label="الصورة السابقة">‹</button><span id="footerImageCounter"></span><div id="showroomDots"></div><button id="imgNext" aria-label="الصورة التالية">›</button></nav>
 <div class="price">${price?'<strong class="fit-box" data-min-font="31"><span class="fit-content"><bdi>'+esc(price)+'</bdi> <span class="currency">ر.س</span></span></strong><small>السعر شامل ضريبة القيمة المضافة</small>':''}</div>
 <div class="scan"><div id="showroomQr"></div><span>تفاصيل السيارة<br>على جوالك</span></div>
 ${eventHead||'<h2 class="primary fit-box" dir="rtl" data-min-font="10"><span class="fit-content">المواصفات الرئيسية</span></h2>'}
 <section class="major">${major}</section><section class="minor">${minor}</section>
 <div class="warranty">${values.warranty?art(7)+textBox('b','الضمان',10)+textBox('span',values.warranty,10):''}</div>
 <div id="techSlot">${techHtml()}</div><div id="featureSlot">${featuresHtml()}</div>${colors}${freeIdentityHtml()}`;
 applyDisplaySettings();applyTypography();bindRendered();bindIdentityDrag();updateImageOnly();mountReel();renderQr();startImageLoop();startFeatureLoop();requestAnimationFrame(()=>{fitText();clampAllFree();refreshRotationHandles()});
}
if(document.fonts)document.fonts.ready.then(()=>{fitText();clampAllFree();refreshRotationHandles()});
function techHtml(){
  var groups=technicalGroups();if(!groups.length)return'';if(techIndex>=groups.length)techIndex=0;
  var g=groups[techIndex],cols=Math.max(1,Math.min(g.items.length,5));
  return'<section class="info-section tech-section">'+sectionHeading('02','المواصفات الفنية')+
    '<div class="tech-section-body"><div class="tech-nav-row"><div class="tech-tabs">'+groups.map(function(x,i){return'<button type="button" class="tech-tab '+(i===techIndex?'active':'')+'" data-tech="'+i+'"><span>'+esc(x.title)+'</span></button>';}).join('')+'</div></div>'+
    '<div class="tech-grid" style="--tech-cols:'+cols+'">'+g.items.map(function(x,i){return'<div class="tech-item" data-spec-key="'+esc(x[2])+'" data-order="'+(i+1)+'"><div class="tech-copy">'+textBox('small',x[0],15)+textBox('strong',x[1],17)+'</div></div>';}).join('')+'</div></div></section>';
}
function pagerHtml(total){if(total<=1)return'<div class="feature-pager"><strong>1 / 1</strong></div>';return'<div class="feature-pager"><button type="button" class="feature-page-btn" data-step="-1" aria-label="الصفحة السابقة">‹</button><strong>'+(featurePage+1)+' / '+total+'</strong><button type="button" class="feature-page-btn" data-step="1" aria-label="الصفحة التالية">›</button></div>';}
function featuresHtml(){
  var groups=featureData(),valid=validFeatureSections();if(!valid.length)return'';
  if(valid.indexOf(featureSection)<0){featureSection=valid[0];featurePage=0;}
  var items=groups[featureSection]||[],pageSize=featurePageSize(),columnSize=Math.ceil(pageSize/2),pages=Math.max(1,Math.ceil(items.length/pageSize));if(featurePage>=pages)featurePage=0;if(featurePage<0)featurePage=pages-1;
  var visible=items.slice(featurePage*pageSize,(featurePage+1)*pageSize),right=visible.slice(0,Math.ceil(visible.length/2)),left=visible.slice(Math.ceil(visible.length/2));
  function rows(arr){return arr.map(function(x,i){return'<div class="feature-item" data-order="'+(i+1)+'"><i class="feature-bullet"></i>'+textBox('span',x,16)+'</div>';}).join('');}
  return'<section class="info-section features-section">'+sectionHeading('03','المواصفات والمميزات')+
    '<div class="feature-nav-row"><div class="feature-tabs">'+valid.map(function(k){return'<button type="button" class="feature-tab '+(k===featureSection?'active':'')+'" data-section="'+k+'"><span>'+esc(featureTitle(k))+'</span></button>';}).join('')+'</div></div>'+
    '<div class="feature-stage"><div class="feature-columns" style="--feature-rows:'+columnSize+'"><div class="feature-column feature-column-right">'+rows(right)+'</div><div class="feature-column feature-column-left">'+rows(left)+'</div></div></div>'+pagerHtml(pages)+'</section>';
}
/* ---------- runtime interaction ---------- */
function renderQr(){var el=document.getElementById('showroomQr'),url=screenOptions.carUrl||(data&&data.carUrl)||'';if(!el||!url)return;el.innerHTML='';if(window.QRCode){try{new QRCode(el,{text:url,width:100,height:100,colorDark:'#201915',colorLight:'#ffffff',correctLevel:QRCode.CorrectLevel.M});}catch(e){}}}
function renderDots(){var el=document.getElementById('showroomDots'),arr=images(),counter=document.getElementById('footerImageCounter');if(counter)counter.textContent=(arr.length?imageIndex+1:0)+' / '+arr.length;if(!el)return;if(arr.length<2){el.innerHTML='';el.classList.add('hidden');return;}el.classList.remove('hidden');var max=Math.min(arr.length,14),active=(imageIndex%max+max)%max;el.innerHTML=Array.from({length:max}).map(function(_,i){return'<span class="image-dot '+(i===active?'active':'')+'"></span>';}).join('');}
function fitImageDimensions(w,h,maxW,maxH){
 if(!(w>0&&h>0&&maxW>0&&maxH>0))return null;
 const scale=Math.min(maxW/w,maxH/h);
 return {width:w*scale,height:h*scale};
}
function fitOriginalPhoto(img){
 const area=img.parentElement;if(!area)return;
 const fit=fitImageDimensions(img.naturalWidth,img.naturalHeight,area.clientWidth,area.clientHeight);
 if(fit){img.style.width=fit.width+'px';img.style.height='auto';}
}
function updateImageOnly(){
 const img=document.getElementById('showroomCarImage'),emptyPhoto=document.getElementById('photoEmpty'),src=currentImage();
 if(img){
   if(src){const url=compatibleImageUrl(src,true);
     if(img.dataset.originalSrc!==src||!img.getAttribute('src')){img.dataset.originalSrc=src;img.dataset.tryStep='0';img.style.width='100%';img.src=url}
     img.classList.remove('hidden');if(emptyPhoto)emptyPhoto.classList.add('hidden')
   }else{img.removeAttribute('src');delete img.dataset.originalSrc;img.classList.add('hidden');if(emptyPhoto)emptyPhoto.classList.remove('hidden')}
 }
 renderDots();renderDebug();
}
function moveImage(step){var arr=images();if(!arr.length){updateImageOnly();return;}if(arr.length===1){imageIndex=0;updateImageOnly();restartImageLoop();return;}imageIndex=(imageIndex+step+arr.length)%arr.length;updateImageOnly();restartImageLoop();}
function handleImageError(img){
 const original=img&&img.dataset?String(img.dataset.originalSrc||''):'';
 if(!original)return;
 const step=Number(img.dataset.tryStep||0);
 if(step===0){img.dataset.tryStep='1';img.src=original;return}
 if(step===1){img.dataset.tryStep='2';img.src=compatibleImageUrl(original,false);return}
 badLoaded[original]=1;const arr=images();imageIndex=arr.length?Math.min(imageIndex,arr.length-1):0;updateImageOnly()
}
function renderDebug(){if(!/[?&]debug=1(?:&|$)/.test(location.search))return;var el=document.getElementById('mzjDebug');if(!el){el=document.createElement('div');el.id='mzjDebug';el.className='debug';document.body.appendChild(el);}el.textContent='Screen '+screenId+' | theme '+activeThemeId()+' | images '+images().length+' | index '+imageIndex+' | viewport '+innerWidth+'x'+innerHeight+' | '+(currentImage()||'NO IMAGE');}
function startImageLoop(){if(images().length>1)imageTimer=setInterval(function(){moveImage(1);},6500);}
function restartImageLoop(){stopImageLoop();startImageLoop();}
function advanceFeatures(){var valid=validFeatureSections();if(!valid.length)return;var pages=featurePageCount(featureSection);if(featurePage+1<pages){featurePage++;}else{var idx=valid.indexOf(featureSection);featureSection=valid[(idx+1+valid.length)%valid.length];featurePage=0;}updateFeatures();}
function startFeatureLoop(){if(validFeatureSections().length)featureTimer=setInterval(advanceFeatures,8000);if(technicalGroups().length>1)techTimer=setInterval(function(){techIndex=(techIndex+1)%technicalGroups().length;updateTech();},12000);}
function restartFeatureLoop(){stopFeatureLoop();startFeatureLoop();}
function moveFeaturePage(step){var pages=featurePageCount(featureSection);featurePage=(featurePage+step+pages)%pages;updateFeatures();restartFeatureLoop();}
function updateTech(){var slot=document.getElementById('techSlot');if(slot){slot.innerHTML=techHtml();applyTypography();bindTechTabs();requestAnimationFrame(fitText);}}
function updateFeatures(){var slot=document.getElementById('featureSlot');if(slot){slot.innerHTML=featuresHtml();applyTypography();bindFeatureTabs();bindFeaturePager();requestAnimationFrame(fitText);}}
function bindTechTabs(){const active=document.querySelectorAll('.tech-tab.active')[0];if(active&&active.parentElement){const row=active.parentElement;const a=active.getBoundingClientRect(),r=row.getBoundingClientRect();if(a.left<r.left||a.right>r.right)row.scrollLeft+=a.left+a.width/2-r.left-r.width/2;}Array.prototype.slice.call(document.querySelectorAll('.tech-tab')).forEach(function(btn){btn.onclick=function(e){e.stopPropagation();techIndex=parseInt(btn.getAttribute('data-tech')||'0',10)||0;updateTech();};});}
function bindFeatureTabs(){Array.prototype.slice.call(document.querySelectorAll('.feature-tab')).forEach(function(btn){btn.onclick=function(e){e.stopPropagation();featureSection=btn.getAttribute('data-section')||featureSection;featurePage=0;updateFeatures();restartFeatureLoop();};});}
function bindFeaturePager(){Array.prototype.slice.call(document.querySelectorAll('.feature-page-btn')).forEach(function(btn){btn.onclick=function(e){e.stopPropagation();moveFeaturePage(parseInt(btn.getAttribute('data-step')||'0',10)||0);};});}
function bindRendered(){document.querySelectorAll('img[data-identity-drag]').forEach(img=>{img.onload=()=>{if(img.parentElement.classList.contains('identity-free'))clampFreePosition(img.parentElement);refreshRotationHandles()}});bindTechTabs();bindFeatureTabs();bindFeaturePager();var prev=document.getElementById('imgPrev'),next=document.getElementById('imgNext');if(prev)prev.onclick=function(){moveImage(-1);};if(next)next.onclick=function(){moveImage(1);};var img=document.getElementById('showroomCarImage');if(img){img.onload=function(){fitOriginalPhoto(this);};img.onerror=function(){handleImageError(this);};}}

/* ---------- data loading ---------- */
function cacheKey(){return screenOptions.carId?hash('id:'+screenOptions.carId):hash(screenOptions.carUrl);}
async function fetchFresh(){var identifier=screenOptions.carId||screenOptions.carUrl,requestedKey=lastVehicleKey;if(!identifier)throw new Error('لا يوجد ID للسيارة');var r=await fetch('/api/read-car?id='+encodeURIComponent(identifier)+'&_='+Date.now(),{cache:'no-store'}),d=await r.json().catch(function(){return{};});if(!r.ok)throw new Error(d.error||'تعذر قراءة بيانات السيارة');if(screenOptions.carId&&String(d.id||'')!==String(screenOptions.carId))throw new Error('بيانات السيارة لا تطابق ID الشاشة');if(screenOptions.carUrl&&d.carUrl&&normUrl(d.carUrl)!==normUrl(screenOptions.carUrl))throw new Error('بيانات السيارة لا تطابق رابط الشاشة');if(requestedKey!==lastVehicleKey)return;if(reelFailed)disposeReel();data=d;imageIndex=0;techIndex=0;featureSection='interior';featurePage=0;badLoaded={};render();db.collection('showroom_car_cache').doc(cacheKey()).set(d,{merge:true}).catch(function(){});return d;}
async function loadCar(){var requestedKey=lastVehicleKey;try{await fetchFresh();return;}catch(freshError){if(requestedKey!==lastVehicleKey)return;try{var doc=await db.collection('showroom_car_cache').doc(cacheKey()).get(),cached=doc.exists?(doc.data()||{}):null;if(requestedKey!==lastVehicleKey)return;if(cached&&(!screenOptions.carId||String(cached.id||'')===String(screenOptions.carId))&&(!screenOptions.carUrl||!cached.carUrl||normUrl(cached.carUrl)===normUrl(screenOptions.carUrl))){data=cached;imageIndex=0;techIndex=0;featureSection='interior';featurePage=0;badLoaded={};render();return;}}catch(ignore){}empty('تعذر تحميل بيانات نفس السيارة وسيتم إعادة المحاولة تلقائيًا');}}
function start(){db.collection('showroom_screens').doc(screenId).onSnapshot(function(doc){if(!doc.exists){lastVehicleKey='';data=null;empty();return;}var s=doc.data()||{};if(!s.carId&&!s.carUrl){lastVehicleKey='';data=null;empty();return;}screenOptions.carId=String(s.carId||'');screenOptions.carUrl=String(s.carUrl||'');screenOptions.carName=String(s.carName||'');screenOptions.carPrice=String(s.carPrice||'');screenOptions.themeId=validTheme(s.themeId);screenOptions.videoEnabled=s.videoEnabled===true;themeIdentity=normalizedIdentity(screenOptions.themeId,s.screenIdentity||{});themeTypography=normalizeTypography(s.themeTypography&&s.themeTypography[screenOptions.themeId]||{});screenOptions.imageFilterColor=s.imageFilterColor||'all';screenOptions.imageFilterLabel=s.imageFilterLabel||'';screenOptions.selectedImages=Array.isArray(s.selectedImages)?s.selectedImages:[];screenOptions.sliderImages=Array.isArray(s.sliderImages)?s.sliderImages:screenOptions.selectedImages;screenOptions.sliderMode=s.sliderMode||(screenOptions.sliderImages.length?'manual':'all');var refreshToken=Number(s.forceRefresh||0),vehicleKey=screenOptions.carId||normUrl(screenOptions.carUrl),carChanged=vehicleKey!==lastVehicleKey,forced=refreshToken!==lastForceRefresh;lastVehicleKey=vehicleKey;lastForceRefresh=refreshToken;if(carChanged||!data){data=null;empty('جاري تحميل السيارة...');loadCar();}else if(forced)fetchFresh().catch(function(){render();});else{imageIndex=0;render();}},function(){empty('جاري الاتصال وإعادة التحميل تلقائيًا');});}

if(previewMode){
 window.addEventListener('message',event=>{
   if(event.origin!==location.origin||event.source!==window.parent||!event.data||event.data.type!=='mzj-preview-state')return;
   if(identityDrag)return;
   const m=event.data;
   const oldKey=data&&(data.id||data.carUrl);
   const newKey=m.vehicle&&(m.vehicle.id||m.vehicle.carUrl);
   data=m.vehicle||{title:'لا توجد سيارة مختارة',images:[]};
   displaySettings=Object.assign({},displaySettings,m.display||{});
   screenOptions=Object.assign({},screenOptions,m.screen||{});
   screenOptions.themeId=validTheme(screenOptions.themeId);
   themeIdentity=normalizedIdentity(screenOptions.themeId,m.identity||{});
   themeTypography=normalizeTypography(m.typography||{});
   if(oldKey!==newKey){imageIndex=0;techIndex=0;featureSection='interior';featurePage=0;badLoaded={}}
   render();
 });
 window.parent.postMessage({type:'mzj-preview-ready'},location.origin);
}else{
 listenDisplaySettings();start();
 setInterval(function(){if(lastVehicleKey)fetchFresh().catch(function(){});},10*60*1000);
}