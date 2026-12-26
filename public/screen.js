firebase.initializeApp(window.MZJ_FIREBASE_CONFIG);
var db=firebase.firestore();
var PAGE_CACHE_BUSTER=window.MZJ_PAGE_CACHE_BUSTER||String(Date.now());

function esc(s){return String(s==null?'':s).replace(/[&<>\"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c];});}
function cleanText(s){return String(s==null?'':s).replace(/\s+/g,' ').trim();}
function normalizeHexColor(value,fallback){var v=String(value||'').trim();if(/^#[0-9a-fA-F]{6}$/.test(v))return v.toLowerCase();if(/^#[0-9a-fA-F]{3}$/.test(v))return ('#'+v.slice(1).split('').map(function(c){return c+c;}).join('')).toLowerCase();return String(fallback||'#ffffff').toLowerCase();}
function normArabic(s){return cleanText(s).toLowerCase().replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[ًٌٍَُِّْـ]/g,'').replace(/[^\u0600-\u06ff0-9a-z]+/g,' ').replace(/\s+/g,' ').trim();}
function uniq(arr){var seen={};return(arr||[]).map(cleanText).filter(function(x){var k=normArabic(x);if(!x||seen[k])return false;seen[k]=1;return true;});}
function badImage(url){return /default-car|placeholder|no-image|noimage|logo|mzj-logo|favicon|icon|cropped-site-icon|cropped-logo|avatar|loader|spinner|blank/i.test(String(url||''));}
function normUrl(v){v=String(v||'').trim();if(!v)return'';try{var u=new URL(v,location.origin);u.hash='';var p=u.pathname.replace(/\/{2,}/g,'/');if(p.length>1)p=p.replace(/\/+$/,'');return(u.origin.toLowerCase()+p+u.search).toLowerCase();}catch(e){return v.replace(/\/+$/,'').toLowerCase();}}
function hash(str){var h=2166136261;str=String(str||'');for(var i=0;i<str.length;i++){h^=str.charCodeAt(i);h+=(h<<1)+(h<<4)+(h<<7)+(h<<8)+(h<<24);}return'car_'+(h>>>0).toString(16);}
function getScreenId(){var u=new URL(location.href),id=u.searchParams.get('id')||u.searchParams.get('screen')||u.searchParams.get('id/')||'';if(!id){u.searchParams.forEach(function(v,k){if(!id&&String(k).replace(/\/+$/,'').toLowerCase()==='id')id=v;});}id=cleanText(id).replace(/^\/+|\/+$/g,'').toUpperCase();return/^[A-Z]+\d+$/.test(id)?id:'A1';}

var screenId=getScreenId();
var data=null;
var screenOptions={carId:'',carUrl:'',carName:'',carPrice:'',imageFilterColor:'all',imageFilterLabel:'',selectedImages:[],sliderImages:[],sliderMode:'all',themeId:''};
var displaySettings={featureFontSize:18,logoDataUrl:'/assets/display/logo.png',logoWidth:120,logoPosition:'right',activeThemeId:'pearl'};
var themeIdentity={};
function activeThemeId(){return validTheme(screenOptions.themeId)}
var imageIndex=0,techIndex=0,featureSection='interior',featurePage=0;
var imageTimer=null,featureTimer=null,techTimer=null,badLoaded={},lastVehicleKey='',lastForceRefresh=0;

function stopImageLoop(){if(imageTimer)clearInterval(imageTimer);imageTimer=null;}
function stopFeatureLoop(){if(featureTimer)clearInterval(featureTimer);if(techTimer)clearInterval(techTimer);featureTimer=null;techTimer=null;}
function empty(msg){stopImageLoop();stopFeatureLoop();var root=document.getElementById('root');root.className='empty-state';root.innerHTML='<div><h1>الشاشة '+esc(screenId)+'</h1><p>'+esc(msg||'لا توجد سيارة مرتبطة بهذه الشاشة حاليًا')+'</p></div>';}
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
  var fs=Math.max(12,Math.min(26,parseInt(themeIdentity.font||displaySettings.featureFontSize||18,10)));
  var lw=Math.max(60,Math.min(280,parseInt(displaySettings.logoWidth||120,10)));
  document.documentElement.style.setProperty('--spec-font',fs+'px');
  document.documentElement.style.setProperty('--mzj-logo-width',lw+'px');
}

/* ---------- images ---------- */
function colorRows(){var ac=(data&&data.availableColors)||{};return{external:Array.isArray(ac.external)?ac.external:[],internal:Array.isArray(ac.internal)?ac.internal:[]};}
function selectedColorName(){if(!screenOptions.imageFilterColor||screenOptions.imageFilterColor==='all')return'';return cleanText(screenOptions.imageFilterLabel||screenOptions.imageFilterColor).replace(/\s+-\s+\d+\s+صورة.*$/,'');}
function colorImages(name){var key=normArabic(name),rows=colorRows().external,hit=null;rows.some(function(row){if(normArabic(row.name)===key){hit=row;return true;}return false;});return hit&&Array.isArray(hit.images)?uniq(hit.images).filter(function(u){return!badImage(u)&&!badLoaded[u];}):[];}
function imageKey(url){try{var u=new URL(String(url||''),location.origin);return(u.origin.toLowerCase()+u.pathname.replace(/\/{2,}/g,'/')).toLowerCase();}catch(e){return String(url||'').split('?')[0].split('#')[0].replace(/\/+$/,'').toLowerCase();}}
function vehicleImagePool(){if(!data)return[];var out=[].concat(data.images||[],data.image?[data.image]:[]),rows=colorRows().external||[];rows.forEach(function(row){out=out.concat(Array.isArray(row.images)?row.images:[]);});return uniq(out).filter(function(u){return!badImage(u);});}
function validManualImages(){var pool=vehicleImagePool(),allowed={};pool.forEach(function(u){allowed[imageKey(u)]=u;});return uniq([].concat(screenOptions.sliderImages||[],screenOptions.selectedImages||[])).map(function(u){return allowed[imageKey(u)]||'';}).filter(function(u){return u&&!badLoaded[u];});}
function images(){if(!data)return[];var manual=validManualImages();if(manual.length)return manual;var chosen=selectedColorName();if(chosen){var byColor=colorImages(chosen);if(byColor.length)return byColor;}return vehicleImagePool().filter(function(u){return!badLoaded[u];});}
function currentImage(){var arr=images();if(!arr.length)return'';if(imageIndex<0)imageIndex=arr.length-1;if(imageIndex>=arr.length)imageIndex=0;return arr[imageIndex];}
function compatibleImageUrl(url){return url?'/api/image-proxy?url='+encodeURIComponent(url)+'&cb='+encodeURIComponent(PAGE_CACHE_BUSTER):'';}

/* ---------- vehicle data ---------- */
function semanticSpecKey(label){var n=normArabic(label),map={'سعه المحرك':'engine','المحرك':'engine','ناقل الحركه':'transmission','نوع الناقل':'transmission','الدفع':'drive','نظام الدفع':'drive','نوع الوقود':'fuel','الوقود':'fuel','عدد المقاعد':'seats','الموديل':'year','السنه':'year','نوع الهيكل':'body','الهيكل':'body','الفئه':'trim','استهلاك الوقود':'fuel economy','الضمان':'warranty','عدد السرعات':'gears','الحصان الميكانيكي':'hp','عزم نيوتن':'torque','السرعه القصوي':'max speed','عدد السلندرات':'cylinders','الطول مم':'length','العرض مم':'width','الارتفاع مم':'height','قاعده العجلات مم':'wheelbase','حجم الشنطه مم':'trunk'};return map[n]||n;}
function specIcon(key){
  var icons={
    engine:'<path d="M4 8h3l2-2h6l2 2h3v8h-2v2h-3v-2H8v2H5v-2H4z"/><path d="M1 10h3m16 2h3m-12-8v2m4-2v2"/>',
    transmission:'<circle cx="6" cy="6" r="2"/><circle cx="18" cy="6" r="2"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/><path d="M6 8v8m12-8v8M8 6h8M8 18h8M12 6v12"/>',
    drive:'<circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="18" r="2"/><path d="M7 6h10M7 18h10M5 8v8m14-8v8M12 6v12"/>',
    fuel:'<path d="M5 3h9v18H5z"/><path d="M8 6h3m3 2h2l3 3v7a2 2 0 0 0 2 2V9l-2-2"/>',
    seats:'<circle cx="8" cy="5" r="2"/><circle cx="16" cy="5" r="2"/><path d="M4 11c0-2 2-3 4-3s4 1 4 3v7H4zm8 0c0-2 2-3 4-3s4 1 4 3v7h-8"/>',
    year:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18M7 14h3m4 0h3M7 18h3"/>',
    body:'<path d="M3 15l2-5 4-3h7l4 4 1 4v3H3z"/><circle cx="7" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
    trim:'<path d="M4 4h12l4 4-10 12L3 13z"/><circle cx="8" cy="9" r="1.5"/>',
    hp:'<path d="M4 14a8 8 0 1 1 16 0"/><path d="M12 14l5-5"/><circle cx="12" cy="14" r="2"/>',
    torque:'<path d="M5 7a8 8 0 1 1-1 9"/><path d="M4 7v5h5"/>',
    gears:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2"/>',
    'fuel economy':'<path d="M4 18h16"/><path d="M6 16c2-7 5-10 12-12"/><path d="M12 8l3 3"/>',
    warranty:'<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/><path d="M9 12l2 2 4-5"/>',
    cylinders:'<path d="M6 5h12v14H6z"/><path d="M9 2v3m6-3v3M9 9h6m-6 4h6"/>',
    length:'<path d="M3 12h18"/><path d="M6 9l-3 3 3 3m12-6 3 3-3 3"/>',
    width:'<path d="M12 3v18"/><path d="M9 6l3-3 3 3m-6 12 3 3 3-3"/>',
    height:'<path d="M12 2v20"/><path d="M9 5l3-3 3 3m-6 14 3 3 3-3"/>',
    wheelbase:'<path d="M3 15h18M6 12l2-5h8l2 5"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>'
  };
  var body=icons[key]||'<circle cx="12" cy="12" r="8"/><path d="M12 8v5l3 2"/>';
  return'<svg viewBox="0 0 24 24" aria-hidden="true">'+body+'</svg>';
}
function mainSpecs(){var src=(data&&Array.isArray(data.quickSpecs))?data.quickSpecs:[],seen={},out=[];src.forEach(function(x){var label=cleanText(x.label),value=cleanText(x.value),key=semanticSpecKey(label);if(!label||!value||value==='—'||seen[key])return;seen[key]=1;out.push([label,value,key]);});return out;}
function technicalGroups(){var seen={};mainSpecs().forEach(function(x){seen[x[2]+'|'+x[1]]=1;});var src=(data&&Array.isArray(data.specGroups))?data.specGroups:[],out=[];src.forEach(function(group){var items=[];(group.items||[]).forEach(function(x){var label=cleanText(x.label),value=cleanText(x.value),key=semanticSpecKey(label);if(!label||!value||value==='—'||seen[key+'|'+value])return;seen[key+'|'+value]=1;items.push([label,value,key]);});if(items.length)out.push({title:cleanText(group.title),items:items});});var extra=mainSpecs().filter(x=>!['engine','hp','transmission','fuel','seats','body','drive','year','trim','warranty'].includes(x[2]));
Object.entries((data&&data.specs)||{}).forEach(([label,value])=>{const key=semanticSpecKey(label),v=cleanText(value);if(v&&!seen[key+'|'+v]&&!extra.some(x=>x[2]===key&&x[1]===v)){extra.push([label,v,key]);seen[key+'|'+v]=1}});
if(extra.length)out.push({title:'أخرى',items:extra});return out.flatMap(g=>{const pages=[];for(let i=0;i<g.items.length;i+=5)pages.push({title:g.title+(g.items.length>5?' '+(i/5+1):''),items:g.items.slice(i,i+5)});return pages;});}
function featureData(){var fg=(data&&data.featureGroups)||{};return{interior:uniq(fg.interior||[]),exterior:uniq(fg.exterior||[]),safety:uniq(fg.safety||[])};}
function validFeatureSections(){var d=featureData();return['interior','exterior','safety'].filter(function(k){return d[k].length;});}
function featureTitle(key){return key==='interior'?'المواصفات الداخلية':key==='exterior'?'المواصفات الخارجية':'مواصفات الأمان';}
function featurePageSize(){return 8;}
function featurePageCount(section){var items=featureData()[section]||[];return Math.max(1,Math.ceil(items.length/featurePageSize()));}

/* ---------- V68 clean light information composition ---------- */
var THEME_POSITIONS=['top-right','top-center','top-left','middle-right','center','middle-left','bottom-right','bottom-center','bottom-left'];
function normalizeThemePosition(value,fallback){return THEME_POSITIONS.indexOf(String(value||''))>=0?String(value):String(fallback||'top-left');}
function legacyThemePosition(x,y,fallback){var nx=Number(x),ny=Number(y);if(!isFinite(nx)||!isFinite(ny))return normalizeThemePosition(fallback,'top-left');var h=nx<34?'left':(nx>66?'right':'center'),v=ny<34?'top':(ny>66?'bottom':'middle');if(v==='middle'&&h==='center')return'center';return v+'-'+h;}
function identityHtml(){
  var id=activeThemeId(),defaults=themeDefaults[id];
  var logo=String(themeIdentity.logoDataUrl||'');
  var size=Math.max(60,Math.min(260,parseInt(themeIdentity.logoSize||120,10)));
  var caption=cleanText(themeIdentity.caption||'');
  var captionSize=Math.max(10,Math.min(40,parseInt(themeIdentity.captionFontSize||16,10)));
  var captionColor=normalizeHexColor(themeIdentity.captionColor,defaults.captionColor||'#ffffff');
  var strokeColor=normalizeHexColor(themeIdentity.captionStrokeColor,defaults.captionStrokeColor||'#000000');
  var strokeWidth=Math.max(0,Math.min(4,Number(themeIdentity.captionStrokeWidth==null?1:themeIdentity.captionStrokeWidth)));
  var rgb=[1,3,5].map(function(i){return parseInt(captionColor.slice(i,i+2),16)/255;});
  var brightness=rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;
  if(brightness>.73){strokeWidth=Math.max(strokeWidth,1.4);strokeColor='#4a211c';}
  var logoPosition=normalizeThemePosition(themeIdentity.logoPosition,legacyThemePosition(themeIdentity.logoX,themeIdentity.logoY,defaults.logoPosition||'top-left'));
  var captionPosition=normalizeThemePosition(themeIdentity.captionPosition,legacyThemePosition(themeIdentity.captionX,themeIdentity.captionY,defaults.captionPosition||'top-left'));
  if(!logo&&!caption)return'';
  if(logo&&caption&&logoPosition===captionPosition)return '<div class="theme-identity-layer"><div class="identity-combined position-'+logoPosition+'" style="width:'+size+'px"><img src="'+esc(logo)+'" alt=""><div class="identity-caption" style="font-size:'+captionSize+'px;color:'+captionColor+';-webkit-text-stroke:'+strokeWidth+'px '+strokeColor+';paint-order:stroke fill;">'+esc(caption)+'</div></div></div>';
  var captionStyle='font-size:'+captionSize+'px;color:'+captionColor+';-webkit-text-stroke:'+strokeWidth+'px '+strokeColor+';paint-order:stroke fill;';
  return'<div class="theme-identity-layer">'+
    (logo?'<div class="identity-logo-wrap position-'+logoPosition+'" style="width:'+size+'px"><img src="'+esc(logo)+'" alt=""></div>':'')+
    ((caption)?'<div class="identity-caption-wrap position-'+captionPosition+'">'+
      (caption?'<div class="identity-caption" style="'+captionStyle+'">'+esc(caption)+'</div>':'')+

    '</div>':'')+
  '</div>';
}
function mzjLogoHtml(){if(!displaySettings.logoDataUrl)return'';var pos=displaySettings.logoPosition==='left'?'logo-left':'logo-right';return'<div class="brand-row '+pos+'"><img class="mzj-logo" src="'+esc(displaySettings.logoDataUrl)+'" alt="MZJ"></div>'; }
function colorChip(row,type){var active=type==='external'&&selectedColorName()&&normArabic(row.name)===normArabic(selectedColorName());return'<span class="color-chip '+(active?'active':'')+'"><i style="background:'+esc(row.background||'#dedede')+'"></i><b>'+esc(row.name)+'</b></span>';}
function colorsHtml(){var rows=colorRows(),parts=[];if(rows.external.length)parts.push('<div class="color-line"><span>الخارجي</span><div class="color-list">'+rows.external.map(function(r){return colorChip(r,'external');}).join('')+'</div></div>');if(rows.internal.length)parts.push('<div class="color-line"><span>الداخلي</span><div class="color-list">'+rows.internal.map(function(r){return colorChip(r,'internal');}).join('')+'</div></div>');return parts.length?'<div class="colors-ribbon"><strong>الألوان المتاحة</strong><div class="color-groups">'+parts.join('')+'</div></div>':'';}
function art(n){return '<img class="art" alt="" src="/assets/display/'+n+'.webp">'}
function sectionHeading(i,title){return '<h2>'+esc(title)+'</h2>'}
function resizeStage(){
 document.documentElement.style.setProperty('--scale',Math.min(innerWidth/1920,innerHeight/1080));
}
window.addEventListener('resize',resizeStage);resizeStage();
function fitText(){
 document.querySelectorAll('.name h1,.name p,.price strong,.major b,.minor b,.warranty span,.feature-item,.tech-copy,.colors-ribbon').forEach(function(el){
 el.style.fontSize='';
 let size=parseFloat(getComputedStyle(el).fontSize);
 while(size>13&&(el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1))el.style.fontSize=(--size)+'px';
 });
}
function render(){
 if(!data){empty();return}
 stopImageLoop();stopFeatureLoop();
 const root=document.getElementById('root'),theme=activeThemeId(),values={};
 for(const row of mainSpecs())values[row[2]]=row[1];
 for(const group of technicalGroups())for(const row of group.items)values[row[2]]=values[row[2]]||row[1];
 const raw=cleanText(data.title||screenOptions.carName),parts=raw.split(/\s+-\s+/);
 const short=parts.length>=4&&values.trim?parts.slice(0,2).join(' '):raw;
 const detail=parts.length>=4&&values.trim?parts.slice(2).join(' · '):values.trim||'';
 const price=cleanText(data.price||screenOptions.carPrice).replace(/٬/g,',').replace(/\s*(?:ر\.س|ريال سعودي|ريال|SAR)\s*$/i,'');
 const metrics=[['engine',0,'سعة المحرك'],['hp',1,'القوة بالحصان'],['transmission',2,'ناقل الحركة']];
 const major=metrics.map(([key,n,label])=>values[key]?'<div>'+art(n)+'<b dir="auto">'+esc(values[key])+'</b><span>'+label+'</span></div>':'').join('');
 const minor=[['fuel','الوقود'],['seats','المقاعد'],['body','الهيكل'],['drive','نظام الدفع']].map(([key,label],i)=>values[key]?'<div>'+art(6-i)+'<div class="minor-copy"><small>'+label+'</small><b>'+esc(values[key])+'</b></div></div>':'').join('');
 const holiday=theme==='newyear'?'<div class="holiday"><b>2027</b>أهلاً بالعام الجديد</div>':'';
 root.className='showroom-shell '+theme;
 root.innerHTML=`
 <header class="${displaySettings.logoPosition==='right'?'reverse':''}">${mzjLogoHtml()}<div class="name"><h1>${esc(short)}</h1><p>${esc(detail)}</p></div><b class="model">${esc(values.year||data.model||'')}</b></header>
 <section class="photo"><img id="showroomCarBackdrop" alt=""><img id="showroomCarImage" alt="${esc(raw)}">${identityHtml()}</section>
 <nav><button id="imgPrev" aria-label="الصورة السابقة">‹</button><span id="footerImageCounter"></span><div id="showroomDots"></div><button id="imgNext" aria-label="الصورة التالية">›</button></nav>
 <div class="price">${price?'<strong><bdi>'+esc(price)+'</bdi> ر.س</strong><small>السعر شامل ضريبة القيمة المضافة</small>':''}</div>
 <div class="scan"><div id="showroomQr"></div><span>تفاصيل السيارة<br>على جوالك</span></div>
 ${holiday||'<h2 class="primary">المواصفات الرئيسية</h2>'}
 <section class="major">${major}</section><section class="minor">${minor}</section>
 <div class="warranty">${values.warranty?art(7)+'<b>الضمان</b><span>'+esc(values.warranty)+'</span>':''}</div>
 <div id="techSlot">${techHtml()}</div><div id="featureSlot">${featuresHtml()}</div>${colorsHtml()}`;
 applyDisplaySettings();bindRendered();updateImageOnly();renderQr();startImageLoop();startFeatureLoop();requestAnimationFrame(fitText);
}
if(document.fonts)document.fonts.ready.then(fitText);
function techHtml(){
  var groups=technicalGroups();if(!groups.length)return'';if(techIndex>=groups.length)techIndex=0;
  var g=groups[techIndex],cols=Math.max(1,Math.min(g.items.length,5));
  return'<section class="info-section tech-section">'+sectionHeading('02','المواصفات الفنية')+
    '<div class="tech-section-body"><div class="tech-nav-row"><div class="tech-tabs">'+groups.map(function(x,i){return'<button type="button" class="tech-tab '+(i===techIndex?'active':'')+'" data-tech="'+i+'"><span>'+esc(x.title)+'</span></button>';}).join('')+'</div></div>'+
    '<div class="tech-grid" style="--tech-cols:'+cols+'">'+g.items.map(function(x,i){return'<div class="tech-item" data-order="'+(i+1)+'"><span class="tech-icon">'+specIcon(x[2])+'</span><div class="tech-copy"><small>'+esc(x[0])+'</small><strong>'+esc(x[1])+'</strong></div></div>';}).join('')+'</div></div></section>';
}
function pagerHtml(total){if(total<=1)return'<div class="feature-pager"><strong>1 / 1</strong></div>';return'<div class="feature-pager"><button type="button" class="feature-page-btn" data-step="-1" aria-label="الصفحة السابقة">‹</button><strong>'+(featurePage+1)+' / '+total+'</strong><button type="button" class="feature-page-btn" data-step="1" aria-label="الصفحة التالية">›</button></div>';}
function featuresHtml(){
  var groups=featureData(),valid=validFeatureSections();if(!valid.length)return'';
  if(valid.indexOf(featureSection)<0){featureSection=valid[0];featurePage=0;}
  var items=groups[featureSection]||[],pageSize=featurePageSize(),columnSize=Math.ceil(pageSize/2),pages=Math.max(1,Math.ceil(items.length/pageSize));if(featurePage>=pages)featurePage=0;if(featurePage<0)featurePage=pages-1;
  var visible=items.slice(featurePage*pageSize,(featurePage+1)*pageSize),right=visible.slice(0,columnSize),left=visible.slice(columnSize,pageSize);
  function rows(arr){return arr.map(function(x,i){return'<div class="feature-item" data-order="'+(i+1)+'"><i class="feature-bullet"></i><span>'+esc(x)+'</span></div>';}).join('');}
  return'<section class="info-section features-section">'+sectionHeading('03','المواصفات والمميزات')+
    '<div class="feature-nav-row"><div class="feature-tabs">'+valid.map(function(k){return'<button type="button" class="feature-tab '+(k===featureSection?'active':'')+'" data-section="'+k+'"><span>'+esc(featureTitle(k))+'</span></button>';}).join('')+'</div></div>'+
    '<div class="feature-stage"><div class="feature-columns" style="--feature-rows:'+columnSize+'"><div class="feature-column feature-column-right">'+rows(right)+'</div><div class="feature-column feature-column-left">'+rows(left)+'</div></div></div>'+pagerHtml(pages)+'</section>';
}
/* ---------- runtime interaction ---------- */
function renderQr(){var el=document.getElementById('showroomQr'),url=screenOptions.carUrl||(data&&data.carUrl)||'';if(!el||!url)return;el.innerHTML='';if(window.QRCode){try{new QRCode(el,{text:url,width:100,height:100,colorDark:'#201915',colorLight:'#ffffff',correctLevel:QRCode.CorrectLevel.M});}catch(e){}}}
function renderDots(){var el=document.getElementById('showroomDots'),arr=images(),counter=document.getElementById('footerImageCounter');if(counter)counter.textContent=(arr.length?imageIndex+1:0)+' / '+arr.length;if(!el)return;if(arr.length<2){el.innerHTML='';el.classList.add('hidden');return;}el.classList.remove('hidden');var max=Math.min(arr.length,14),active=(imageIndex%max+max)%max;el.innerHTML=Array.from({length:max}).map(function(_,i){return'<span class="image-dot '+(i===active?'active':'')+'"></span>';}).join('');}
function setImageSource(img,url){if(img&&img.id==='showroomCarBackdrop')return;if(!img)return;if(!url){img.removeAttribute('src');img.classList.add('hidden');return;}img.src=url;img.classList.remove('hidden');}
function fitPhoto(img){
  if(!img||!img.naturalWidth||!img.naturalHeight)return;
  img.style.cssText='';
  try{
    const c=document.createElement('canvas');c.width=96;c.height=96;const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0,96,96);const d=ctx.getImageData(0,0,96,96).data;
    const pixel=(x,y)=>Array.from(d.subarray((y*96+x)*4,(y*96+x)*4+3));
    const corners=[[2,2],[93,2],[2,93],[93,93]].map(([x,y])=>pixel(x,y));const bg=corners[0],diff=(p,q)=>Math.max(...p.map((v,i)=>Math.abs(v-q[i])));
    if(Math.min(...bg)<220||Math.max(...bg)-Math.min(...bg)>25||corners.some(p=>diff(p,bg)>25))return;
    let x0=96,y0=96,x1=0,y1=0;
    for(let y=0;y<96;y++)for(let x=0;x<96;x++)if(diff(pixel(x,y),bg)>38){x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1);}
    if(x1-x0<40||y1-y0<15||y0<8||y1>88)return;
    const pad=5;x0=Math.max(0,x0-pad);y0=Math.max(0,y0-pad);x1=Math.min(96,x1+pad+1);y1=Math.min(96,y1+pad+1);
    const box=img.parentElement,iw=img.naturalWidth,ih=img.naturalHeight,ratio=Math.min(box.clientWidth/((x1-x0)*iw/96),box.clientHeight/((y1-y0)*ih/96)),base=Math.min(box.clientWidth/iw,box.clientHeight/ih);
    const zoom=Math.min(ratio,base*1.55);if(zoom<base*1.08)return;
    img.style.width=iw*zoom+'px';img.style.height=ih*zoom+'px';img.style.left=(box.clientWidth/2-(x0+x1)/192*iw*zoom)+'px';img.style.top=(box.clientHeight/2-(y0+y1)/192*ih*zoom)+'px';
  }catch(e){/* Cross-origin or unsupported canvas: original photo remains contained. */}
}
function updateImageOnly(){
  var img=document.getElementById('showroomCarImage'),backdrop=document.getElementById('showroomCarBackdrop'),src=currentImage();
  if(img){
    img.style.cssText='';
    if(src){img.dataset.originalSrc=src;img.dataset.directTried='0';var compatible=compatibleImageUrl(src);if(img.getAttribute('src')!==compatible)img.src=compatible;img.classList.remove('hidden');if(img.complete)fitPhoto(img);setImageSource(backdrop,compatible);}
    else{img.removeAttribute('src');img.removeAttribute('data-original-src');img.classList.add('hidden');setImageSource(backdrop,'');}
  }
  renderDots();renderDebug();
}
function moveImage(step){var arr=images();if(!arr.length){updateImageOnly();return;}if(arr.length===1){imageIndex=0;updateImageOnly();restartImageLoop();return;}imageIndex=(imageIndex+step+arr.length)%arr.length;updateImageOnly();restartImageLoop();}
function handleImageError(img){var original=img&&img.dataset?String(img.dataset.originalSrc||''):'';if(original&&img.dataset.directTried!=='1'){img.dataset.directTried='1';try{var directUrl=new URL(original,location.href);directUrl.searchParams.set('_mzjcb',PAGE_CACHE_BUSTER);img.src=directUrl.toString();var b=document.getElementById('showroomCarBackdrop');}catch(e){var direct=original+(original.indexOf('?')>=0?'&':'?')+'_mzjcb='+encodeURIComponent(PAGE_CACHE_BUSTER);img.src=direct;var bb=document.getElementById('showroomCarBackdrop');}return;}if(original)badLoaded[original]=1;var arr=images();imageIndex=arr.length?Math.min(imageIndex,arr.length-1):0;updateImageOnly();}
function renderDebug(){if(!/[?&]debug=1(?:&|$)/.test(location.search))return;var el=document.getElementById('mzjDebug');if(!el){el=document.createElement('div');el.id='mzjDebug';el.className='debug';document.body.appendChild(el);}el.textContent='Screen '+screenId+' | theme '+activeThemeId()+' | images '+images().length+' | index '+imageIndex+' | viewport '+innerWidth+'x'+innerHeight+' | '+(currentImage()||'NO IMAGE');}
function startImageLoop(){if(images().length>1)imageTimer=setInterval(function(){moveImage(1);},6500);}
function restartImageLoop(){stopImageLoop();startImageLoop();}
function advanceFeatures(){var valid=validFeatureSections();if(!valid.length)return;var pages=featurePageCount(featureSection);if(featurePage+1<pages){featurePage++;}else{var idx=valid.indexOf(featureSection);featureSection=valid[(idx+1+valid.length)%valid.length];featurePage=0;}updateFeatures();}
function startFeatureLoop(){if(validFeatureSections().length)featureTimer=setInterval(advanceFeatures,8000);if(technicalGroups().length>1)techTimer=setInterval(function(){techIndex=(techIndex+1)%technicalGroups().length;updateTech();},12000);}
function restartFeatureLoop(){stopFeatureLoop();startFeatureLoop();}
function moveFeaturePage(step){var pages=featurePageCount(featureSection);featurePage=(featurePage+step+pages)%pages;updateFeatures();restartFeatureLoop();}
function updateTech(){var slot=document.getElementById('techSlot');if(slot){slot.innerHTML=techHtml();bindTechTabs();requestAnimationFrame(fitText);}}
function updateFeatures(){var slot=document.getElementById('featureSlot');if(slot){slot.innerHTML=featuresHtml();bindFeatureTabs();bindFeaturePager();requestAnimationFrame(fitText);}}
function bindTechTabs(){Array.prototype.slice.call(document.querySelectorAll('.tech-tab')).forEach(function(btn){btn.onclick=function(e){e.stopPropagation();techIndex=parseInt(btn.getAttribute('data-tech')||'0',10)||0;updateTech();};});}
function bindFeatureTabs(){Array.prototype.slice.call(document.querySelectorAll('.feature-tab')).forEach(function(btn){btn.onclick=function(e){e.stopPropagation();featureSection=btn.getAttribute('data-section')||featureSection;featurePage=0;updateFeatures();restartFeatureLoop();};});}
function bindFeaturePager(){Array.prototype.slice.call(document.querySelectorAll('.feature-page-btn')).forEach(function(btn){btn.onclick=function(e){e.stopPropagation();moveFeaturePage(parseInt(btn.getAttribute('data-step')||'0',10)||0);};});}
function bindRendered(){bindTechTabs();bindFeatureTabs();bindFeaturePager();var prev=document.getElementById('imgPrev'),next=document.getElementById('imgNext');if(prev)prev.onclick=function(){moveImage(-1);};if(next)next.onclick=function(){moveImage(1);};var img=document.getElementById('showroomCarImage');if(img){img.onerror=function(){handleImageError(this);};img.onload=function(){fitPhoto(this);};}var backdrop=document.getElementById('showroomCarBackdrop');if(backdrop)backdrop.onerror=function(){};}

/* ---------- data loading ---------- */
function cacheKey(){return screenOptions.carId?hash('id:'+screenOptions.carId):hash(screenOptions.carUrl);}
async function fetchFresh(){var identifier=screenOptions.carId||screenOptions.carUrl,requestedKey=lastVehicleKey;if(!identifier)throw new Error('لا يوجد ID للسيارة');var r=await fetch('/api/read-car?id='+encodeURIComponent(identifier)+'&_='+Date.now(),{cache:'no-store'}),d=await r.json().catch(function(){return{};});if(!r.ok)throw new Error(d.error||'تعذر قراءة بيانات السيارة');if(screenOptions.carId&&String(d.id||'')!==String(screenOptions.carId))throw new Error('بيانات السيارة لا تطابق ID الشاشة');if(screenOptions.carUrl&&d.carUrl&&normUrl(d.carUrl)!==normUrl(screenOptions.carUrl))throw new Error('بيانات السيارة لا تطابق رابط الشاشة');if(requestedKey!==lastVehicleKey)return;data=d;imageIndex=0;techIndex=0;featureSection='interior';featurePage=0;badLoaded={};render();db.collection('showroom_car_cache').doc(cacheKey()).set(d,{merge:true}).catch(function(){});return d;}
async function loadCar(){var requestedKey=lastVehicleKey;try{await fetchFresh();return;}catch(freshError){if(requestedKey!==lastVehicleKey)return;try{var doc=await db.collection('showroom_car_cache').doc(cacheKey()).get(),cached=doc.exists?(doc.data()||{}):null;if(requestedKey!==lastVehicleKey)return;if(cached&&(!screenOptions.carId||String(cached.id||'')===String(screenOptions.carId))&&(!screenOptions.carUrl||!cached.carUrl||normUrl(cached.carUrl)===normUrl(screenOptions.carUrl))){data=cached;imageIndex=0;techIndex=0;featureSection='interior';featurePage=0;badLoaded={};render();return;}}catch(ignore){}empty('تعذر تحميل بيانات نفس السيارة وسيتم إعادة المحاولة تلقائيًا');}}
function start(){db.collection('showroom_screens').doc(screenId).onSnapshot(function(doc){if(!doc.exists){lastVehicleKey='';data=null;empty();return;}var s=doc.data()||{};if(!s.carId&&!s.carUrl){lastVehicleKey='';data=null;empty();return;}screenOptions.carId=String(s.carId||'');screenOptions.carUrl=String(s.carUrl||'');screenOptions.carName=String(s.carName||'');screenOptions.carPrice=String(s.carPrice||'');screenOptions.themeId=validTheme(s.themeId);themeIdentity=Object.assign({},themeDefaults[screenOptions.themeId],s.screenIdentity||{});screenOptions.imageFilterColor=s.imageFilterColor||'all';screenOptions.imageFilterLabel=s.imageFilterLabel||'';screenOptions.selectedImages=Array.isArray(s.selectedImages)?s.selectedImages:[];screenOptions.sliderImages=Array.isArray(s.sliderImages)?s.sliderImages:screenOptions.selectedImages;screenOptions.sliderMode=s.sliderMode||(screenOptions.sliderImages.length?'manual':'all');var refreshToken=Number(s.forceRefresh||0),vehicleKey=screenOptions.carId||normUrl(screenOptions.carUrl),carChanged=vehicleKey!==lastVehicleKey,forced=refreshToken!==lastForceRefresh;lastVehicleKey=vehicleKey;lastForceRefresh=refreshToken;if(carChanged||!data){data=null;empty('جاري تحميل السيارة...');loadCar();}else if(forced)fetchFresh().catch(function(){render();});else{imageIndex=0;render();}},function(){empty('جاري الاتصال وإعادة التحميل تلقائيًا');});}

listenDisplaySettings();
start();
setInterval(function(){if(lastVehicleKey)fetchFresh().catch(function(){});},10*60*1000);