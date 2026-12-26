firebase.initializeApp(window.MZJ_FIREBASE_CONFIG);
var auth=firebase.auth(),db=firebase.firestore();
var CODES=['A1','A2','A3','A4','A5','A6','A7','A8','A9','A10'];
var screens={},stockItems=[],selectedScreen='A1',selectedCar=null,selectedCarData=null,inspectorTab='overview';

var draft={color:'all',colorLabel:'',selectedImages:[],themeId:''},draftDirty=false;
var displaySettings={featureFontSize:18,logoDataUrl:'/assets/display/logo.png',logoWidth:120,logoPosition:'right',activeThemeId:'pearl'};

var themeSettings={};var readSequence=0;

function $(id){return document.getElementById(id);}
function esc(s){return String(s||'').replace(/[&<>\"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;'}[c];});}
function cleanText(s){return String(s||'').replace(/\s+/g,' ').trim();}
function norm(s){return cleanText(s).toLowerCase().replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[ًٌٍَُِّْـ]/g,'').replace(/[^\u0600-\u06ff0-9a-z]+/g,' ').replace(/\s+/g,' ').trim();}
function hash(str){var h=2166136261;str=String(str||'');for(var i=0;i<str.length;i++){h^=str.charCodeAt(i);h+=(h<<1)+(h<<4)+(h<<7)+(h<<8)+(h<<24);}return 'car_'+(h>>>0).toString(16);}
function setMsg(text,type){var el=$('statusMsg');if(!text){el.classList.add('hidden');return;}el.className='status-msg '+(type||'info');el.textContent=text;}
function nowText(){return new Date().toLocaleString('ar-SA',{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});}
function login(){auth.signInWithEmailAndPassword($('email').value,$('pass').value).catch(function(e){$('loginMsg').innerText=e.message;});}
function logout(){auth.signOut();}

auth.onAuthStateChanged(function(user){
  $('login').classList.toggle('hidden',!!user);$('app').classList.toggle('hidden',!user);if(!user)return;
  $('userName').textContent=user.email||'MZJ Admin';$('avatar').textContent=(user.email||'M').charAt(0).toUpperCase();
  db.collection('users').doc(user.uid).get().then(function(d){if(d.exists&&d.data().name)$('userName').textContent=d.data().name;}).catch(function(){});
  init();
});

async function init(){
  await loadDisplaySettings();
  await Promise.all([loadScreens(),loadStock(false)]);
  selectScreen(selectedScreen);
}

async function loadDisplaySettings(){
  try{var d=await db.collection('showroom_settings').doc('display').get();if(d.exists){var saved=d.data()||{};if(saved.headerPosition&&!saved.logoPosition)saved.logoPosition=saved.headerPosition;displaySettings=Object.assign(displaySettings,saved);}}catch(e){}
displaySettings.activeThemeId='pearl';renderDisplaySettings();
}
function renderDisplaySettings(){
  $('fontSizeView').textContent=displaySettings.featureFontSize+'px';$('logoSizeView').textContent=displaySettings.logoWidth+'px';$('logoPosition').value=displaySettings.logoPosition||'right';
  var box=$('logoPreviewBox');if(displaySettings.logoDataUrl){box.className='logo-preview';box.innerHTML='<img src="'+esc(displaySettings.logoDataUrl)+'" alt="logo">';}else{box.className='logo-preview empty';box.innerHTML='<span>لا يوجد شعار</span>';}
  schedulePreview();
}
function changeFont(step){displaySettings.featureFontSize=Math.max(12,Math.min(26,Number(displaySettings.featureFontSize||18)+step));renderDisplaySettings();}
function changeLogoSize(step){displaySettings.logoWidth=Math.max(60,Math.min(280,Number(displaySettings.logoWidth||120)+step));renderDisplaySettings();}
function removeLogo(){displaySettings.logoDataUrl='';renderDisplaySettings();}
function chooseLogoFile(input){
  var file=input.files&&input.files[0];if(!file)return;if(file.size>900*1024){setMsg('حجم الشعار كبير. اختار ملف أقل من 900KB.','error');input.value='';return;}
  var reader=new FileReader();reader.onload=function(){displaySettings.logoDataUrl=String(reader.result||'');renderDisplaySettings();};reader.readAsDataURL(file);
}
async function saveDisplaySettings(){
  displaySettings.logoPosition=$('logoPosition').value||'right';
  try{await db.collection('showroom_settings').doc('display').set(Object.assign({featureFontSize:displaySettings.featureFontSize,logoWidth:displaySettings.logoWidth,logoDataUrl:displaySettings.logoDataUrl,logoPosition:displaySettings.logoPosition},{updatedAt:firebase.firestore.FieldValue.serverTimestamp()}),{merge:true});setMsg('تم حفظ إعدادات العرض وتطبيقها على كل الشاشات.','ok');refreshPreviewFrame();}catch(e){setMsg('تعذر حفظ إعدادات العرض: '+e.message,'error');}
}

async function loadScreens(){
  try{var snap=await db.collection('showroom_screens').get();screens={};snap.forEach(function(doc){screens[doc.id.toUpperCase()]=doc.data()||{};});}catch(e){screens={};}
  renderScreenTabs();updateMetrics();
}
function updateMetrics(){
  $('stockCount').textContent=stockItems.length;var active=CODES.filter(function(c){var s=screens[c]||{};return !!(s.carId||s.carUrl);}).length;$('activeCount').textContent=active;
}
function renderScreenTabs(){
  $('screenTabs').innerHTML=CODES.map(function(code){var s=screens[code]||{},active=!!(s.carId||s.carUrl),selected=code===selectedScreen;return '<button type="button" class="screen-tab '+(selected?'selected ':'')+(active?'active':'empty')+'" onclick="selectScreen(\''+code+'\')"><span class="screen-code">'+code+'</span><small>'+esc(active?(s.carName||'مرتبطة بسيارة'):'فارغة')+'</small><b class="tab-theme">'+esc(themeById(validTheme(s.themeId)).title)+'</b><i></i></button>';}).join('');
}

function themeById(id){return THEMES.find(function(t){return t.id===id;})||null;}
function renderThemePicker(){
  $('themeScreenCode').textContent=selectedScreen;
  $('themePicker').innerHTML=THEMES.map(t=>`<button class="design-choice" type="button" aria-pressed="${draft.themeId===t.id}" onclick="selectTheme('${t.id}')"><img src="/assets/display/${t.id}.webp" alt=""><strong>${draft.themeId===t.id?'✓ ':''}${t.title}</strong><small>${t.description}</small></button>`).join('');
  renderThemeIdentitySettings();
}
function selectTheme(id){
  if(!themeById(id))return;
  themeSettings[id]=normalizedIdentity(id,currentThemeConfig());
  draft.themeId=id;draftDirty=true;renderThemePicker();toggleDraftNotice(true);
}
function currentThemeConfig(){
  var id=validTheme(draft.themeId);
  if(!themeSettings[id])themeSettings[id]=normalizedIdentity(id,{});
  return themeSettings[id];
}
function renderThemeIdentitySettings(){
  var id=validTheme(draft.themeId),cfg=currentThemeConfig();
  $('themeConfigTitle').textContent='هوية '+themeById(id).title;
  if(document.activeElement!==$('themeCaptionInput'))$('themeCaptionInput').value=cfg.caption;
  $('themeLogoSize').value=cfg.logoSize;$('themeLogoSizeView').textContent=cfg.logoSize+'px';
  $('themeCaptionFontSize').value=cfg.captionFontSize;$('themeCaptionFontSizeView').textContent=cfg.captionFontSize+'px';
  $('themeLogoPosition').value=cfg.logoPosition;$('themeCaptionPosition').value=cfg.captionPosition;
  $('themeCaptionColor').value=cfg.captionColor;$('themeCaptionColorHex').value=cfg.captionColor;
  $('themeCaptionStrokeColor').value=cfg.captionStrokeColor;$('themeCaptionStrokeColorHex').value=cfg.captionStrokeColor;
  $('themeCaptionStrokeWidth').value=cfg.captionStrokeWidth;$('themeCaptionStrokeWidthView').textContent=cfg.captionStrokeWidth+'px';
  $('showLogo').checked=cfg.showLogo;$('showCaption').checked=cfg.showCaption;
  $('occasionLogoPreview').innerHTML=cfg.logoDataUrl?'<img src="'+esc(cfg.logoDataUrl)+'" alt="شعار المناسبة">':'<span>بدون شعار</span>';
  schedulePreview();
}
function updateThemeVisibility(key,value){
  if(!['showLogo','showCaption'].includes(key))return;currentThemeConfig()[key]=!!value;draftDirty=true;toggleDraftNotice(true);
}
function chooseThemeLogo(input){var file=input.files&&input.files[0];if(!file)return;if(file.size>450*1024){setMsg('حجم الشعار كبير. اختار ملف أقل من 450KB.','error');input.value='';return;}var code=selectedScreen,cfg=currentThemeConfig(),reader=new FileReader();reader.onload=function(){if(code!==selectedScreen)return;currentThemeConfig().logoDataUrl=String(reader.result||'');draftDirty=true;renderThemeIdentitySettings();renderThemePicker();toggleDraftNotice(true);};reader.readAsDataURL(file);}
function removeThemeLogo(){currentThemeConfig().logoDataUrl='';draftDirty=true;renderThemePicker();toggleDraftNotice(true);}
function updateThemeCaption(value){currentThemeConfig().caption=String(value||'').slice(0,160);draftDirty=true;renderThemeIdentitySettings();toggleDraftNotice(true);}
function updateThemeLogoSize(value){var v=Math.max(60,Math.min(320,Number(value||120)));currentThemeConfig().logoSize=v;draftDirty=true;renderThemeIdentitySettings();toggleDraftNotice(true);}
function updateThemeCaptionFontSize(value){var v=Math.max(10,Math.min(72,Number(value||16)));currentThemeConfig().captionFontSize=v;draftDirty=true;renderThemeIdentitySettings();toggleDraftNotice(true);}
function updateThemeLogoPosition(value){currentThemeConfig().logoPosition=normalizeThemePosition(value,'spec-header');draftDirty=true;renderThemeIdentitySettings();toggleDraftNotice(true);}
function updateThemeCaptionPosition(value){currentThemeConfig().captionPosition=normalizeThemePosition(value,'spec-header');draftDirty=true;renderThemeIdentitySettings();toggleDraftNotice(true);}
function updateThemeCaptionColor(value){var id=draft.themeId||displaySettings.activeThemeId||'pearl',cfg=currentThemeConfig();cfg.captionColor=normalizeHexColor(value,themeDefaults[id].captionColor||'#ffffff');draftDirty=true;renderThemeIdentitySettings();toggleDraftNotice(true);}
function updateThemeCaptionStrokeColor(value){var id=draft.themeId||displaySettings.activeThemeId||'pearl',cfg=currentThemeConfig();cfg.captionStrokeColor=normalizeHexColor(value,themeDefaults[id].captionStrokeColor||'#000000');draftDirty=true;renderThemeIdentitySettings();toggleDraftNotice(true);}
function updateThemeCaptionStrokeWidth(value){var v=Math.max(0,Math.min(4,Number(value||0)));currentThemeConfig().captionStrokeWidth=v;draftDirty=true;renderThemeIdentitySettings();toggleDraftNotice(true);}

function hasUnsavedVehicleDraft(){
  var s=screens[selectedScreen]||{},savedImages=Array.isArray(s.sliderImages)?s.sliderImages:Array.isArray(s.selectedImages)?s.selectedImages:[],draftImages=Array.isArray(draft.selectedImages)?draft.selectedImages:[];
  var currentCarId=selectedCar?String(selectedCar.id||''):String(s.carId||'');
  if(currentCarId!==String(s.carId||''))return true;if((draft.color||'all')!==(s.imageFilterColor||'all'))return true;if(draftImages.length!==savedImages.length)return true;
  for(var i=0;i<draftImages.length;i++){if(draftImages[i]!==savedImages[i])return true;}return false;
}
async function saveSelectedTheme(){
  if(!draft.themeId||!themeById(draft.themeId)){setMsg('اختار تصميم العرض أولًا.','error');return;}
  var cfg=Object.assign({},currentThemeConfig());
  cfg.logoPosition=normalizeThemePosition(cfg.logoPosition,'top-left');cfg.captionPosition=normalizeThemePosition(cfg.captionPosition,'top-left');
  delete cfg.logoX;delete cfg.logoY;delete cfg.captionX;delete cfg.captionY;
const code=selectedScreen,id=draft.themeId,payload={themeId:id,screenIdentity:cfg,updatedAt:firebase.firestore.FieldValue.serverTimestamp()};
 try{await db.collection('showroom_screens').doc(code).set(payload,{merge:true});
 screens[code]=Object.assign({},screens[code],payload);renderScreenTabs();
 if(code===selectedScreen){draftDirty=hasUnsavedVehicleDraft()||id!==draft.themeId||JSON.stringify(cfg)!==JSON.stringify(currentThemeConfig());toggleDraftNotice(draftDirty);refreshPreviewFrame()}
 setMsg('تم حفظ '+themeById(id).title+' للشاشة '+code,'ok');

  }catch(e){setMsg('تعذر حفظ تصميم العرض: '+e.message,'error');}
}

async function loadStock(force){
  setMsg('جاري تحميل السيارات...','info');
  try{var r=await fetch('/api/stock'+(force?'?force=1':'')+(force?'&':'?')+'_='+Date.now(),{cache:'no-store'}),d=await r.json();if(!r.ok||!d.ok)throw new Error(d.error||'تعذر تحميل السيارات');stockItems=(d.items||[]).slice().sort(function(a,b){return String(a.title||'').localeCompare(String(b.title||''),'ar');});$('lastSync').textContent=nowText();updateMetrics();renderVehicleResults();setMsg('تم تحميل السيارات بنجاح.','ok');}catch(e){setMsg('تعذر تحميل السيارات: '+e.message,'error');}
}
function carById(id){return stockItems.find(function(c){return String(c.id||'')===String(id||'');})||null;}

async function selectScreen(code){
  readSequence++;selectedScreen=String(code||'A1').toUpperCase();renderScreenTabs();
  $('selectedScreenTitle').textContent=selectedScreen;if($('previewScreenCode'))$('previewScreenCode').textContent=selectedScreen;var s=screens[selectedScreen]||{},active=!!(s.carId||s.carUrl);$('selectedScreenStatus').className='badge '+(active?'active':'empty');$('selectedScreenStatus').textContent=active?'مرتبطة':'فارغة';
  draft={color:s.imageFilterColor||'all',colorLabel:s.imageFilterLabel||'',selectedImages:Array.isArray(s.sliderImages)?s.sliderImages.slice():Array.isArray(s.selectedImages)?s.selectedImages.slice():[],themeId:validTheme(s.themeId)};draftDirty=false;toggleDraftNotice(false);themeSettings={};themeSettings[draft.themeId]=normalizedIdentity(draft.themeId,s.screenIdentity||{});
  selectedCar=s.carId?(carById(s.carId)||{id:s.carId,title:s.carName||'',price:s.carPrice||'',carUrl:s.carUrl||''}):null;selectedCarData=null;inspectorTab='overview';renderVehicleResults();renderThemePicker();renderSelectedVehicleCard();renderVehicleControls();renderInspector();refreshPreviewFrame();
  if(selectedCar)await loadSelectedCarData(selectedCar,false);
}

function renderVehicleResults(){
  var el=$('vehicleResults'),q=norm($('vehicleSearch').value),items=stockItems.filter(function(c){return !q||norm([c.title,c.price,c.model,c.id].join(' ')).indexOf(q)>=0;});
  if(!items.length){el.innerHTML='<div class="vehicle-result-empty">لا توجد نتائج.</div>';return;}
  el.innerHTML=items.map(function(c){var selected=selectedCar&&String(selectedCar.id)===String(c.id);return '<button type="button" class="vehicle-result '+(selected?'selected':'')+'" onclick="chooseVehicle(\''+esc(c.id)+'\')">'+(c.image?'<img loading="lazy" src="'+esc(c.image)+'" alt="">':'<span class="vehicle-result-placeholder">🚘</span>')+'<span><b>'+esc(c.title||('سيارة #'+c.id))+'</b><small>'+(c.price?esc(c.price)+' ر.س':'ID: '+esc(c.id))+'</small></span></button>';}).join('');
}

async function chooseVehicle(id){
  var car=carById(id);if(!car)return;
  var changed=!selectedCar||String(selectedCar.id)!==String(car.id);selectedCar=car;if(changed){selectedCarData=null;renderVehicleControls();draft={color:'all',colorLabel:'',selectedImages:[],themeId:draft.themeId};draftDirty=true;toggleDraftNotice(true);}renderVehicleResults();renderThemePicker();renderSelectedVehicleCard();renderVehicleControls();await loadSelectedCarData(car,true);
}

async function readCar(car){
  var r=await fetch('/api/read-car?id='+encodeURIComponent(car.id)+'&_='+Date.now(),{cache:'no-store'}),d=await r.json().catch(function(){return{};});if(!r.ok)throw new Error(d.error||'تعذر قراءة بيانات السيارة');if(String(d.id||'')!==String(car.id||''))throw new Error('بيانات السيارة لا تطابق السيارة المختارة');return d;
}
async function loadSelectedCarData(car,showLoading){
  if(showLoading){$('selectedVehicleCard').innerHTML='<div class="vehicle-loading">جاري قراءة كل بيانات السيارة...</div>';}
  const request=++readSequence;try{const result=await readCar(car);if(request!==readSequence||car!==selectedCar)return;selectedCarData=result;await db.collection('showroom_car_cache').doc(hash('id:'+car.id)).set(result,{merge:true}).catch(function(){});if(request!==readSequence||car!==selectedCar)return;renderSelectedVehicleCard();renderVehicleControls();renderInspector();schedulePreview();}
  catch(e){
    if(request!==readSequence||car!==selectedCar)return;
    var cached=null;
    try{var doc=await db.collection('showroom_car_cache').doc(hash('id:'+car.id)).get();if(doc.exists&&String(doc.data().id||'')===String(car.id))cached=doc.data();}catch(ignore){}
    if(request!==readSequence||car!==selectedCar)return;
    selectedCarData=cached;renderSelectedVehicleCard();renderVehicleControls();
    if(cached){renderInspector();setMsg('تعذر تحديث السيارة، تعرض المعاينة آخر بيانات محفوظة.','info');}
    else $('inspectorBody').innerHTML='<div class="center-muted error-text">تعذر قراءة السيارة: '+esc(e.message)+'</div>';
    schedulePreview();
  }
}
async function reloadSelectedVehicle(){if(selectedCar)await loadSelectedCarData(selectedCar,true);}

function renderSelectedVehicleCard(){
  var el=$('selectedVehicleCard');if(!selectedCar){el.className='selected-vehicle-card empty';el.innerHTML='<div>لم يتم اختيار سيارة لهذه الشاشة.</div>';return;}
  var d=selectedCarData||selectedCar,img=(d.images&&d.images[0])||d.image||selectedCar.image||'';el.className='selected-vehicle-card';el.innerHTML=(img?'<img src="'+esc(img)+'" alt="">':'<div class="selected-no-image">🚘</div>')+'<div class="selected-vehicle-copy"><span>السيارة المختارة</span><h3>'+esc(d.title||selectedCar.title||'')+'</h3><p>'+(d.price?esc(d.price)+' ر.س':'')+'</p><small>Post ID: '+esc(d.id||selectedCar.id||'')+'</small></div>';
}

function externalColors(){var ac=(selectedCarData&&selectedCarData.availableColors)||{};return Array.isArray(ac.external)?ac.external:[];}
function internalColors(){var ac=(selectedCarData&&selectedCarData.availableColors)||{};return Array.isArray(ac.internal)?ac.internal:[];}
function renderVehicleControls(){
  var wrap=$('vehicleControls');wrap.classList.toggle('hidden',!selectedCarData);if(!selectedCarData)return;
  var rows=externalColors(),sel=$('colorSelect');sel.innerHTML='<option value="all">كل صور السيارة</option>'+rows.map(function(r){return '<option value="'+esc(r.name)+'">'+esc(r.name)+(r.images&&r.images.length?' — '+r.images.length+' صورة':'')+'</option>';}).join('');sel.value=rows.some(function(r){return r.name===draft.color;})?draft.color:'all';
  $('colorChips').innerHTML='<div class="color-chip-group"><small>الخارجي</small>'+rows.map(function(r){return '<span class="dash-color-chip"><i style="background:'+esc(r.background||'#dedede')+'"></i>'+esc(r.name)+'</span>';}).join('')+'</div>'+(internalColors().length?'<div class="color-chip-group"><small>الداخلي</small>'+internalColors().map(function(r){return '<span class="dash-color-chip"><i style="background:'+esc(r.background||'#dedede')+'"></i>'+esc(r.name)+'</span>';}).join('')+'</div>':'');
  renderImagePicker();
}
function changeColorFilter(){var sel=$('colorSelect');draft.color=sel.value||'all';draft.colorLabel=sel.options[sel.selectedIndex]?sel.options[sel.selectedIndex].text:'';draftDirty=true;toggleDraftNotice(true);renderImagePicker();}
function galleryImages(){var all=(selectedCarData&&selectedCarData.images)||[];if(draft.color&&draft.color!=='all'){var hit=externalColors().find(function(r){return r.name===draft.color;});if(hit&&hit.images&&hit.images.length)return hit.images;}return all;}
function renderImagePicker(){
  var el=$('imagePicker'),imgs=galleryImages();if(!imgs.length){el.innerHTML='<div class="vehicle-result-empty">لا توجد صور في الاختيار الحالي.</div>';return;}
  el.innerHTML=imgs.map(function(url,i){var checked=draft.selectedImages.indexOf(url)>=0;return '<label class="dashboard-image-card '+(checked?'selected':'')+'"><input type="checkbox" '+(checked?'checked':'')+' onchange="toggleImageSelection(this)" value="'+esc(url)+'"><img src="'+esc(url)+'" alt=""><span>صورة '+(i+1)+'</span></label>';}).join('');
}
function toggleImageSelection(input){var url=input.value;if(input.checked&&draft.selectedImages.indexOf(url)<0)draft.selectedImages.push(url);if(!input.checked)draft.selectedImages=draft.selectedImages.filter(function(x){return x!==url;});draftDirty=true;toggleDraftNotice(true);renderImagePicker();}
function clearImageSelection(){draft.selectedImages=[];draftDirty=true;toggleDraftNotice(true);renderImagePicker();}

async function saveSelectedScreen(){
  if(!selectedCar||!selectedCarData){setMsg('اختار سيارة صحيحة أولًا.','error');return;}
  var old=screens[selectedScreen]||{},payload={
    screenCode:selectedScreen,title:'الشاشة '+selectedScreen,carId:selectedCarData.id,vehicleId:selectedCarData.vehicleId||'',carUrl:selectedCarData.carUrl,carName:selectedCarData.title,carPrice:selectedCarData.price||'',status:'active',
    imageFilterColor:draft.color||'all',imageFilterLabel:draft.colorLabel||draft.color||'',selectedImages:draft.selectedImages.slice(),sliderImages:draft.selectedImages.slice(),imageSelectionCarId:String(selectedCarData.id||''),sliderMode:draft.selectedImages.length?'manual':(draft.color&&draft.color!=='all'?'color':'all'),
    screenIdentity:Object.assign({},currentThemeConfig()),themeId:draft.themeId||old.themeId||'',forceRefresh:Date.now(),updatedAt:firebase.firestore.FieldValue.serverTimestamp()
  };
  const code=selectedScreen,vehicle=selectedCarData;try{await db.collection('showroom_screens').doc(code).set(payload,{merge:true});await db.collection('showroom_car_cache').doc(hash('id:'+vehicle.id)).set(vehicle,{merge:true}).catch(function(){});screens[code]=Object.assign({},old,payload);renderScreenTabs();if(code!==selectedScreen||vehicle!==selectedCarData)return;draftDirty=hasUnsavedVehicleDraft()||payload.themeId!==draft.themeId||JSON.stringify(payload.screenIdentity)!==JSON.stringify(currentThemeConfig());toggleDraftNotice(draftDirty);renderScreenTabs();updateMetrics();$('selectedScreenStatus').className='badge active';$('selectedScreenStatus').textContent='مرتبطة';refreshPreviewFrame();setMsg('تم حفظ '+selectedScreen+' وربطها بهذه السيارة فقط بنجاح.','ok');}
  catch(e){setMsg('فشل الحفظ: '+e.message,'error');}
}
async function refreshSelectedScreen(){
  const code=selectedScreen,s=screens[code]||{};if(!s.carId){setMsg('الشاشة '+code+' غير مرتبطة بسيارة.','error');return;}
  try{var car=carById(s.carId)||{id:s.carId},fresh=await readCar(car);await db.collection('showroom_car_cache').doc(hash('id:'+fresh.id)).set(fresh,{merge:true});const patch={carName:fresh.title,carPrice:fresh.price||'',carUrl:fresh.carUrl,forceRefresh:Date.now(),updatedAt:firebase.firestore.FieldValue.serverTimestamp()};await db.collection('showroom_screens').doc(code).set(patch,{merge:true});screens[code]=Object.assign({},screens[code],patch);if(code===selectedScreen){if(selectedCar&&String(selectedCar.id)===String(fresh.id)){selectedCarData=fresh;renderSelectedVehicleCard();renderVehicleControls();renderInspector();schedulePreview();}refreshPreviewFrame();}renderScreenTabs();setMsg('تم تحديث الشاشة '+code+'.','ok');}
  catch(e){setMsg('تعذر تحديث الشاشة: '+e.message,'error');}
}

function toggleDraftNotice(show){$('previewDraftNotice').classList.toggle('hidden',!show);schedulePreview();}
var previewTimer;
function schedulePreview(){clearTimeout(previewTimer);previewTimer=setTimeout(sendPreviewState,120);}
function sendPreviewState(){
  var frame=$('screenPreview');if(!frame||!frame.contentWindow)return;
  var vehicle=selectedCarData||(selectedCar&&selectedCar.image?selectedCar:null);
  var screen={themeId:validTheme(draft.themeId),carId:vehicle&&vehicle.id||'',carUrl:vehicle&&vehicle.carUrl||'',imageFilterColor:draft.color,imageFilterLabel:draft.colorLabel,selectedImages:draft.selectedImages,sliderImages:draft.selectedImages};
  frame.contentWindow.postMessage({type:'mzj-preview-state',vehicle:vehicle,display:displaySettings,screen:screen,identity:currentThemeConfig()},location.origin);
}
function refreshPreviewFrame(){
  var frame=$('screenPreview');if(!frame)return;
  if(frame.dataset.screen!==selectedScreen){
    frame.dataset.screen=selectedScreen;frame.onload=sendPreviewState;
    frame.src='/screen?id='+encodeURIComponent(selectedScreen)+'&preview=1';
  }else schedulePreview();
}
window.addEventListener('message',function(e){var frame=$('screenPreview');if(e.origin===location.origin&&frame&&e.source===frame.contentWindow&&e.data&&e.data.type==='mzj-preview-ready')sendPreviewState();});
function showPane(name){
  document.querySelectorAll('[data-pane]').forEach(el=>el.classList.toggle('hidden',el.dataset.pane!==name));
  document.querySelectorAll('[data-tab]').forEach(el=>el.setAttribute('aria-selected',String(el.dataset.tab===name)));
}
function changeLogoPosition(value){displaySettings.logoPosition=value;schedulePreview();}
function openSelectedScreen(){window.open('/screen?id='+encodeURIComponent(selectedScreen),'_blank');}

function inspectorTabs(){return [['overview','نظرة عامة'],['technical','المواصفات الفنية'],['interior','المواصفات الداخلية'],['exterior','المواصفات الخارجية'],['safety','مواصفات الأمان'],['colors','الألوان'],['images','الصور']];}
function renderInspector(){
  var tabs=$('inspectorTabs'),body=$('inspectorBody');if(!selectedCarData){tabs.innerHTML='';body.innerHTML='<div class="center-muted">لا توجد سيارة محددة.</div>';$('inspectorSub').textContent='اختار سيارة لعرض بياناتها كاملة.';return;}
  $('inspectorSub').textContent=selectedCarData.title||'';tabs.innerHTML=inspectorTabs().map(function(t){return '<button type="button" class="inspector-tab '+(inspectorTab===t[0]?'active':'')+'" onclick="setInspectorTab(\''+t[0]+'\')">'+t[1]+'</button>';}).join('');body.innerHTML=inspectorContent(inspectorTab);
}
function setInspectorTab(tab){inspectorTab=tab;renderInspector();}
function specCards(items){return '<div class="inspector-spec-grid">'+(items||[]).map(function(x){return '<div><small>'+esc(x.label||x[0])+'</small><b>'+esc(x.value||x[1])+'</b></div>';}).join('')+'</div>';}
function featureList(items){return '<div class="inspector-feature-grid">'+(items||[]).map(function(x){return '<span><i>✓</i>'+esc(x)+'</span>';}).join('')+'</div>';}
function inspectorContent(tab){
  var d=selectedCarData,fg=d.featureGroups||{};
  if(tab==='overview')return '<div class="inspector-summary"><div class="inspector-summary-head"><b>'+esc(d.title||'')+'</b><strong>'+esc(d.price||'')+(d.price?' ر.س':'')+'</strong></div>'+specCards(d.quickSpecs||[])+'</div>';
  if(tab==='technical')return (d.specGroups||[]).map(function(g){return '<section class="inspector-group"><h4>'+esc(g.title)+'</h4>'+specCards(g.items||[])+'</section>';}).join('')||'<div class="center-muted">لا توجد بيانات.</div>';
  if(tab==='interior')return featureList(fg.interior||[]);
  if(tab==='exterior')return featureList(fg.exterior||[]);
  if(tab==='safety')return featureList(fg.safety||[]);
  if(tab==='colors')return '<div class="inspector-color-groups">'+(externalColors().length?'<section><h4>الألوان الخارجية</h4><div class="inspector-colors">'+externalColors().map(function(r){return '<span><i style="background:'+esc(r.background||'#dedede')+'"></i><b>'+esc(r.name)+'</b><small>'+(r.images&&r.images.length?r.images.length+' صورة':'')+'</small></span>';}).join('')+'</div></section>':'')+(internalColors().length?'<section><h4>الألوان الداخلية</h4><div class="inspector-colors">'+internalColors().map(function(r){return '<span><i style="background:'+esc(r.background||'#dedede')+'"></i><b>'+esc(r.name)+'</b></span>';}).join('')+'</div></section>':'')+'</div>';
  if(tab==='images')return '<div class="inspector-images">'+(d.images||[]).map(function(u,i){return '<figure><img src="'+esc(u)+'" alt=""><figcaption>صورة '+(i+1)+'</figcaption></figure>';}).join('')+'</div>';
  return '';
}
