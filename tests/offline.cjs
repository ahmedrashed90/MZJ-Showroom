// Tests against real scripts, with isolated DOM and Firestore stand-ins (no network).
const vm=require('vm'),fs=require('fs'),assert=require('assert');
const scripts=fs.readFileSync('public/dashboard.js','utf8');
const shared=fs.readFileSync('public/themes.js','utf8'),screen=fs.readFileSync('public/screen.js','utf8');
function setup(url){
 let nodes={},writes=[],subs={},listeners={};
 const element=id=>nodes[id]||(nodes[id]={id,innerHTML:'',textContent:'',style:{setProperty(){},cssText:''},classList:{add(){},remove(){},toggle(){}},dataset:{},getAttribute(){return null},removeAttribute(){},value:'',options:[],clientWidth:200,clientHeight:200,scrollWidth:100,scrollHeight:100});
 const root=element('root');root.classList.toggle=(name,force)=>{const names=new Set(String(root.className||'').split(/\s+/).filter(Boolean));if(force)names.add(name);else names.delete(name);root.className=[...names].join(' ')};
 const players=[];
 function createElement(tag){
   if(tag!=='video')return element(tag);
   const player={paused:true,readyState:4,currentTime:0,setAttribute(){},removeAttribute(name){if(name==='src')this.src=''},play(){this.paused=false;return Promise.resolve()},pause(){this.paused=true},load(){},remove(){this.parentElement=null}};
   players.push(player);return player;
 }
 element('reelPlayerSlot').appendChild=function(player){player.parentElement=this};
 const docs={A1:{carId:'101',themeId:'aqua',screenIdentity:{font:22}},A2:{carId:'202',themeId:'jade',screenIdentity:{caption:'A2'}},A3:{themeId:'ramadan'}};
 let batchCommits=0,ruleNodes={};
 const db={
  collection(name){return {doc(id){return {name,id,onSnapshot(cb){subs[name+'/'+id]=cb},async set(payload,opts){writes.push({name,id,payload,opts});if(name==='showroom_screens'){const old=docs[id]||{};docs[id]={...old,...payload,themeTypography:{...old.themeTypography,...payload.themeTypography}}}},async get(){return {exists:false,data:()=>({})}}}}}},
  batch(){const pending=[];return {set(ref,payload,opts){pending.push([ref,payload,opts])},async commit(){batchCommits++;for(const [ref,payload,opts] of pending)await ref.set(payload,opts)}}}
 };
 const ctx=vm.createContext({console,URL,Date,Math,innerWidth:1920,innerHeight:1080,location:new URL(url),window:{MZJ_FIREBASE_CONFIG:{},addEventListener(event,cb){listeners[event]=cb},open(){},confirm(){return true}},document:{createElement,getElementById:element,querySelectorAll:s=>ruleNodes[s]||[],documentElement:{style:{setProperty(){}}}},firebase:{initializeApp(){},auth(){return {onAuthStateChanged(){}}},firestore:Object.assign(()=>db,{FieldValue:{serverTimestamp:()=>0}})},setInterval:()=>1,clearInterval(){},setTimeout:()=>1,clearTimeout(){},requestAnimationFrame(){},fetch:async()=>{throw Error('offline')},FileReader:function(){}});
 return {ctx,run:s=>vm.runInContext(s,ctx),players,nodes,docs,writes,subs,element,listeners,ruleNodes,getBatchCommits:()=>batchCommits};
}
async function main(){
 const d=setup('https://example.test/dashboard');d.run(shared+'\n'+scripts);
 d.ctx.screens=d.docs;
 await d.ctx.selectScreen('A1');
 assert.equal(d.run('draft.themeId'),'aqua');
 assert.equal(d.run('currentThemeConfig().font'),22);
 d.ctx.selectTheme('sapphire');d.ctx.updateThemeCaption('عنوان الشاشة الأولى');
 d.ctx.updateSpecFont('cairo-play');d.ctx.selectSpecRole('mainValue');d.ctx.updateSpecRole('size','48');d.ctx.updateSpecRole('color','#123456');
 d.ctx.selectSpecRole('main_hp_value');d.ctx.updateSpecRole('font','noto-kufi');
 d.ctx.updateFreePosition('caption',37.5,61.2);d.ctx.updateIdentityRotation('logo',45);d.ctx.updateIdentityRotation('caption',-20);
 assert.equal(d.run('currentThemeConfig().captionPosition'),'custom');
 await d.ctx.saveSelectedTheme();
 assert.equal(d.writes.length,1);assert.equal(d.writes[0].id,'A1');assert.deepEqual(Object.keys(d.writes[0].payload).sort(),['screenIdentity','themeId','themeTypography','updatedAt']);
 assert.equal(d.docs.A1.screenIdentity.logoRotation,45);assert.equal(d.docs.A1.screenIdentity.captionRotation,340);assert.equal(d.docs.A1.themeTypography.sapphire.roles.mainValue.size,48);assert.equal(d.docs.A1.themeTypography.sapphire.roles.main_hp_value.font,'noto-kufi');assert.equal(d.docs.A1.carId,'101');assert.equal(d.docs.A2.themeId,'jade');assert.equal(d.docs.A2.screenIdentity.caption,'A2');
 await d.ctx.selectScreen('A2');assert.equal(d.run('draft.themeId'),'jade');assert.equal(d.run('currentThemeConfig().caption'),'A2');
 await d.ctx.selectScreen('A3');assert.equal(d.run('draft.themeId'),'pearl');d.ctx.selectTheme('newyear');await d.ctx.saveSelectedTheme();assert.equal(d.docs.A3.themeId,'newyear');
 d.ctx.selectedCar={id:'333',title:'سيارة الاختبار'};d.ctx.selectedCarData={id:'333',title:'سيارة الاختبار',carUrl:'https://example.test/car',images:['https://example.test/p.jpg']};d.run("draft.selectedImages=['https://example.test/p.jpg']");
 await d.ctx.saveSelectedScreen();assert.equal(d.docs.A3.carId,'333');assert.equal(d.docs.A3.themeId,'newyear');assert.equal(d.docs.A1.carId,'101');
 d.ctx.changeFont(2);d.ctx.changeLogoPosition('left');await d.ctx.saveDisplaySettings();
 const general=d.writes.at(-1);assert.equal(general.name,'showroom_settings');assert.equal(general.id,'display');assert.equal(general.payload.featureFontSize,20);
 assert.equal(d.docs.A1.carId,'101');assert.equal(d.docs.A2.screenIdentity.caption,'A2');
 console.log('PASS independent themes, identity and vehicle assignment; legacy fallback');
 await d.ctx.selectScreen('A1');assert.equal(d.run('currentTypography().font'),'cairo-play');assert.equal(d.run('currentThemeConfig().captionFreeX'),37.5);
 d.docs.A2.sliderImages=['https://example.test/other.jpg'];d.docs.A2.imageFilterColor='أبيض';
 const prevWrites=d.writes.length;await d.ctx.saveSelectedTheme(true);
 assert.equal(d.getBatchCommits(),1);assert.equal(d.writes.length-prevWrites,10);
 for(const w of d.writes.slice(prevWrites)){assert.deepEqual(Object.keys(w.payload).sort(),['screenIdentity','themeId','themeTypography','updatedAt']);assert.equal(w.payload.themeId,'sapphire');}
 assert.equal(d.docs.A2.carId,'202');assert.equal(d.docs.A2.sliderImages[0],'https://example.test/other.jpg');assert.equal(d.docs.A2.imageFilterColor,'أبيض');
 assert.equal(d.docs.A2.themeTypography.sapphire.roles.mainValue.color,'#123456');assert.equal(d.docs.A2.screenIdentity.captionFreeY,61.2);assert.equal(d.docs.A2.screenIdentity.logoRotation,45);assert.equal(d.docs.A2.screenIdentity.captionRotation,340);
 await d.ctx.selectScreen('A1');d.ctx.selectTheme('jade');assert.equal(d.run('currentTypography().font'),null);d.ctx.selectTheme('sapphire');assert.equal(d.run('currentTypography().font'),'cairo-play');
 // Drag events from the iframe must match the active screen, theme and origin.
 const frame=d.element('screenPreview');frame.contentWindow={postMessage(){}};
 d.listeners.message({origin:'https://other.test',source:frame.contentWindow,data:{type:'mzj-identity-moved',kind:'logo',x:12,y:25,screenId:'A1',themeId:'sapphire'}});
 assert.notEqual(d.run('currentThemeConfig().logoFreeX'),12);
 d.listeners.message({origin:'https://example.test',source:frame.contentWindow,data:{type:'mzj-identity-moved',kind:'logo',x:12,y:25,screenId:'A1',themeId:'sapphire'}});
 assert.equal(d.run('currentThemeConfig().logoFreeX'),12);assert.equal(d.run('currentThemeConfig().logoPosition'),'custom');
 d.listeners.message({origin:'https://other.test',source:frame.contentWindow,data:{type:'mzj-identity-rotated',kind:'logo',angle:90,screenId:'A1',themeId:'sapphire'}});
 assert.equal(d.run('currentThemeConfig().logoRotation'),45);
 d.listeners.message({origin:'https://example.test',source:frame.contentWindow,data:{type:'mzj-identity-rotated',kind:'logo',angle:90,screenId:'A1',themeId:'sapphire'}});
 assert.equal(d.run('currentThemeConfig().logoRotation'),90);assert.equal(d.run('currentThemeConfig().captionRotation'),340);

 console.log('PASS bulk design batch preserves car assignments and image choices, per-theme typography, position messaging');

 // Independent switch must not write to vehicle, image selections, or theme fields.
 await d.ctx.selectScreen('A1');assert.equal(d.run('videoDraft'),false);
 d.ctx.changeVideoEnabled(true);
 assert.equal(d.run('videoDraft'),true);
 let n=d.writes.length;await d.ctx.saveVideoSetting();
 assert.equal(d.writes.length,n+1);assert.equal(d.writes.at(-1).id,'A1');
 assert.deepEqual(Object.keys(d.writes.at(-1).payload),['videoEnabled']);
 assert.equal(d.docs.A1.videoEnabled,true);assert.equal(d.docs.A2.videoEnabled,undefined);
 await d.ctx.selectScreen('A2');assert.equal(d.run('videoDraft'),false);
 d.ctx.changeVideoEnabled(true);n=d.writes.length;await d.ctx.saveVideoSetting(true);
 assert.equal(d.writes.length-n,10);for(const w of d.writes.slice(n))assert.deepEqual(Object.keys(w.payload),['videoEnabled']);
 assert.equal(d.docs.A2.carId,'202');assert.equal(d.docs.A2.sliderImages[0],'https://example.test/other.jpg');
 assert.equal(d.docs.A2.videoEnabled,true);assert.equal(d.docs.A2.themeId,'sapphire');
 d.ctx.changeVideoEnabled(false);await d.ctx.saveVideoSetting();
 assert.equal(d.docs.A2.videoEnabled,false);assert.equal(d.docs.A1.videoEnabled,true);
 console.log('PASS independent video switches and batch updates, no existing car or theme fields overwritten');
 const s=setup('https://example.test/screen?id/=A6');s.run(shared+'\n'+screen);
 assert.equal(s.ctx.screenId,'A6');
 assert.equal(s.ctx.displaySpec('الحصان الميكانيكي','حصان 194')[1],'194 حصان');
 assert.equal(s.ctx.displaySpec('نوع الوقود','بنزين 91')[1],'بنزين 91');
 assert(s.ctx.textBox('b','194 حصان',12,'metric-value').includes('dir="rtl"'));
 const hp=s.element('mock-horsepower');
 s.ruleNodes['.major .metric-value']=[hp];s.ruleNodes['.major [data-spec-key="hp"] .metric-value']=[hp];
 s.ctx.themeTypography={font:'cairo-play',roles:{mainValue:{size:48,color:'#123456'},main_hp_value:{font:'noto-kufi'}}};s.ctx.applyTypography();
 assert.equal(hp.style.fontSize,'48px');assert.equal(hp.style.color,'#123456');assert(hp.style.fontFamily.includes('Noto Kufi Arabic'));
 assert(s.run('SPEC_FONTS.length')===4);

 s.ctx.data={title:'هيونداي - أكسنت - سمارت - 2026',price:'80,960',carUrl:'https://example.test/car',images:['https://example.test/1.jpg','https://example.test/2.jpg'], quickSpecs:[{label:'سعة المحرك',value:'1.5 L'},{label:'الفئة',value:'سمارت'},{label:'ناقل الحركة',value:'CVT'},{label:'الضمان',value:'5 سنوات'},{label:'نوع الوقود',value:'بنزين 91'},{label:'عدد المقاعد',value:'5'},{label:'الموديل',value:'2026'}],specGroups:[{title:'أداء',items:[{label:'الحصان الميكانيكي',value:'115'},{label:'عزم نيوتن',value:'144 N·m'}]}],featureGroups:{interior:Array.from({length:19},(_,i)=>'ميزة '+i),exterior:['جنوط'],safety:['وسائد هوائية']},availableColors:{external:[{name:'أبيض',background:'#fff',images:['https://example.test/1.jpg']}],internal:[{name:'أسود',background:'#333'}]}};
 for(const theme of ['pearl','aqua','sapphire','jade','newyear']){
 s.ctx.screenOptions.themeId=theme;s.ctx.themeIdentity={caption:'نص اختبار',font:24};s.ctx.render();
 const html=s.element('root').innerHTML;
 assert(s.element('root').className.split(' ').includes(theme));
 for(const value of ['أكسنت','سمارت','80,960','1.5 L','CVT','115','5 سنوات','بنزين 91','المواصفات الفنية','المواصفات والمميزات','الألوان المتاحة','نص اختبار','showroomCarImage','showroomQr'])assert(html.includes(value),theme+' missing '+value);
 assert.equal(html.includes('أهلاً بالعام الجديد'),false);
 }
 assert.equal(s.ctx.featurePageCount('interior'),3);s.ctx.moveFeaturePage(1);assert(s.element('featureSlot').innerHTML.includes('ميزة 8'));
 s.ctx.screenOptions.sliderImages=['https://example.test/2.jpg'];assert.equal(s.ctx.images().join(','),'https://example.test/2.jpg');
 s.ctx.screenOptions.themeId='eid';assert.equal(s.ctx.activeThemeId(),'pearl');
 for(const [w,h] of [[1080,1080],[1920,1080],[1080,1920],[2000,1500],[500,100],[100,500]]){
 const fit=s.ctx.fitImageDimensions(w,h,1031,785);
 assert(fit.width<=1031.001&&fit.height<=785.001);
 assert(Math.abs(fit.width/fit.height-w/h)<1e-9);
}
assert(s.ctx.compatibleImageUrl('https://example.test/1.jpg').includes('original=1'));
for(const theme of ['pearl','aqua','sapphire','jade','newyear']){
 s.ctx.screenOptions.themeId=theme;s.ctx.themeIdentity={caption:'نبذة مناسبة',captionPosition:'spec-header',showCaption:true};s.ctx.render();
 assert(s.element('root').innerHTML.includes('occasion-header'));assert(s.element('root').innerHTML.includes('نبذة مناسبة'));
 s.ctx.themeIdentity.showCaption=false;s.ctx.render();assert(!s.element('root').innerHTML.includes('نبذة مناسبة'));
}
const preview=setup('https://example.test/screen?id=A1&preview=1');
 const messages=[];const parent={postMessage(m,o){messages.push(m);assert.equal(o,'https://example.test')}};
 preview.ctx.window.parent=parent;preview.run(shared+'\n'+screen);
 assert.equal(Object.keys(preview.subs).length,0);assert.equal(preview.writes.length,0);
 const payload={type:'mzj-preview-state',vehicle:s.ctx.data,screen:{themeId:'newyear'},identity:{caption:'معاينة مخصصة'},display:{featureFontSize:22}};
 preview.listeners.message({source:parent,origin:'https://other.test',data:payload});assert.equal(preview.ctx.data,null);
 preview.listeners.message({source:parent,origin:'https://example.test',data:payload});assert(preview.element('root').innerHTML.includes('معاينة مخصصة'));
 assert.equal(preview.writes.length,0);
 // Simulated pointer-down/move/up over the iframe's normalized canvas.
 const root=preview.element('root');root.getBoundingClientRect=()=>({left:0,top:0,width:960,height:540});root.appendChild=()=>{};
 root.setPointerCapture=()=>{};root.hasPointerCapture=()=>true;root.releasePointerCapture=()=>{};
 const source={tagName:'DIV',dataset:{identityDrag:'caption'},style:{},getBoundingClientRect:()=>({left:100,top:100,width:100,height:30}),cloneNode:()=>({style:{},classList:{remove(){}},removeAttribute(){}})};
 preview.ctx.document.createElement=()=>({style:{},appendChild(){},getBoundingClientRect:()=>({width:100,height:30}),remove(){}});
 root.onpointerdown({target:{closest:()=>source},button:0,pointerId:1,clientX:150,clientY:115,preventDefault(){},stopPropagation(){}});
 root.onpointermove({pointerId:1,clientX:480,clientY:270});
 root.onpointerup({pointerId:1,clientX:480,clientY:270});
 const moved=messages.find(m=>m.type==='mzj-identity-moved');
 assert(moved);assert.equal(moved.kind,'caption');assert.equal(moved.x,50);assert.equal(moved.y,50);
 assert(preview.element('root').innerHTML.includes('data-free-kind="caption"'));
 // A quarter-turn around the identity's center: top point to right point.
 const turnSource={dataset:{identityDrag:'caption'},style:{transform:'rotate(0deg)'},getBoundingClientRect:()=>({left:400,top:220,width:160,height:100})};
 root.querySelector=selector=>selector.includes('caption')?turnSource:null;
 const handle={dataset:{identityRotate:'caption'}};
 root.onpointerdown({target:{closest:sel=>sel==='[data-identity-rotate]'?handle:null},button:0,pointerId:2,clientX:480,clientY:190,preventDefault(){},stopPropagation(){}});
 root.onpointermove({pointerId:2,clientX:560,clientY:270});
 assert.equal(turnSource.style.transform,'rotate(90deg)');
 root.onpointerup({pointerId:2,clientX:560,clientY:270});
 const rotated=messages.find(m=>m.type==='mzj-identity-rotated');
 assert(rotated);assert.equal(rotated.kind,'caption');assert.equal(rotated.angle,90);
 assert(preview.element('root').innerHTML.includes('transform:rotate(90deg)'));
 assert.equal(preview.run('themeIdentity.captionFreeX'),50);assert.equal(preview.run('themeIdentity.captionFreeY'),50);
 assert.equal(preview.run('normalizeRotation(-90)'),270);assert.equal(preview.run('normalizeRotation(360)'),0);
 // Cancelled rotation must not change the stored angle.
 turnSource.style.transform='rotate(90deg)';
 root.onpointerdown({target:{closest:sel=>sel==='[data-identity-rotate]'?handle:null},button:0,pointerId:3,clientX:480,clientY:190,preventDefault(){},stopPropagation(){}});
 root.onpointermove({pointerId:3,clientX:560,clientY:270});
 root.onpointercancel({pointerId:3});
 assert.equal(turnSource.style.transform,'rotate(90deg)');assert.equal(preview.run('themeIdentity.captionRotation'),90);
 for(const theme of ['pearl','aqua','sapphire','jade','newyear']){
  s.ctx.screenOptions.themeId=theme;s.ctx.themeIdentity={logoDataUrl:'/test.png',logoRotation:35,caption:'نص',captionRotation:270,logoPosition:'top-left',captionPosition:'custom'};
  s.ctx.render();const html=s.element('root').innerHTML;
  assert.equal((html.match(/transform:rotate\(35deg\)/g)||[]).length,1);assert(html.includes('transform:rotate(270deg)'));assert(!html.includes('identity-rotate-handle'));
 }
 console.log('PASS pointer rotation, cancellation, independent angles, legacy default and batch persistence for all themes');

 assert.equal(preview.writes.length,0);
 console.log('PASS RTL horsepower, role inheritance, local font ids, pointer drag and normalized coordinates');
 console.log('PASS isolated unsaved preview and same-origin message check');
 console.log('PASS original aspect ratios, safe bounds, custom identity visibility and header for every theme');
 // Scoped direct-video parser (no remote fetch).
 const {parseCarVideo,parseCanonicalCarPage}=require('../api/_shared');
 const base='https://mzjcars.com/cars/demo/';
 const reel='<section class="mzjpan-car-video"><div class="mzjpan-reel-frame"><video controls playsinline><source src="/wp-content/uploads/2026/11/النترا.mp4?x=1&amp;y=2" type="video/mp4"></video></div></section>';
 const unrelated='<section class="advert"><video src="https://example.test/advert.mp4"></video></section>';
 const expected=new URL('/wp-content/uploads/2026/11/النترا.mp4?x=1&y=2',base).href;
 assert.equal(parseCarVideo(unrelated+reel,base),expected);
 assert.equal(parseCanonicalCarPage(reel,base).videoUrl,expected);
 assert.equal(parseCarVideo(unrelated,base),'');
 assert.equal(parseCarVideo('<section class="mzjpan-car-video"><video src="javascript:alert(1)"></video></section>',base),'');
 assert.equal(parseCarVideo('<section class="mzjpan-car-video"><video src="https://example.test/photo.jpg"></video></section>',base),'');
 // No player is created for legacy, disabled or missing-video screens.
 assert.equal(s.players.length,0);s.ctx.data.videoUrl=expected;
 s.ctx.screenOptions.videoEnabled=false;s.ctx.render();assert.equal(s.players.length,0);
 s.ctx.screenOptions.videoEnabled=true;
 for(const theme of ['pearl','aqua','sapphire','jade','newyear']){
   s.ctx.screenOptions.themeId=theme;s.ctx.render();
   const player=s.players.at(-1);
   assert(player.autoplay&&player.loop&&player.muted&&player.playsInline);
   assert.equal(player.src,expected);assert.equal(player.paused,false);
   assert.equal(s.players.length,1);
   player.onplaying();assert(s.element('root').className.includes('has-video'));
   assert(s.element('root').innerHTML.includes('reelPlayerSlot'));
 }
 const player=s.players.at(-1);player.currentTime=1.5;s.ctx.moveImage(1);
 assert.equal(s.players.length,1);assert.equal(player.currentTime,1.5);assert.equal(player.paused,false);
 // Error returns full photo and does not endlessly create new players.
 player.onerror();assert(!s.element('root').className.includes('has-video'));assert(player.paused);
 s.ctx.render();assert.equal(s.players.length,1);
 s.ctx.screenOptions.videoEnabled=false;s.ctx.render();assert.equal(s.ctx.reelPlayer,null);
 s.ctx.screenOptions.videoEnabled=true;s.ctx.render();assert.equal(s.players.length,2);
 const second=s.players.at(-1);second.onplaying();assert(s.element('root').className.includes('has-video'));
 s.ctx.data.videoUrl='';s.ctx.render();assert(!s.element('root').className.includes('has-video'));assert(second.paused);assert.equal(s.ctx.reelPlayer,null);
 s.ctx.data.videoUrl=expected;s.ctx.render();assert.equal(s.players.length,3);
 s.ctx.data.videoUrl='https://mzjcars.com/new.mp4';s.ctx.data.id='new';s.ctx.render();assert.equal(s.players.length,4);assert(s.players[2].paused);assert.equal(s.players[3].src,'https://mzjcars.com/new.mp4');
 console.log('PASS scoped MP4 parsing, autoplay/mute/loop flags, five theme paths, independent carousel, failure/disable/missing-video fallback, and vehicle replacement');
console.log('PASS all five theme render paths, specs, images, feature pages, colors, screen ID compatibility');
}
main().catch(e=>{console.error(e);process.exitCode=1});
