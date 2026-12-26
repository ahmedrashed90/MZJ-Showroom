// Tests against real scripts, with isolated DOM and Firestore stand-ins (no network).
const vm=require('vm'),fs=require('fs'),assert=require('assert');
const scripts=fs.readFileSync('public/dashboard.js','utf8');
const shared=fs.readFileSync('public/themes.js','utf8'),screen=fs.readFileSync('public/screen.js','utf8');
function setup(url){
 let nodes={},writes=[],subs={},listeners={};
 const element=id=>nodes[id]||(nodes[id]={id,innerHTML:'',textContent:'',style:{setProperty(){},cssText:''},classList:{add(){},remove(){},toggle(){}},dataset:{},getAttribute(){return null},removeAttribute(){},value:'',options:[],clientWidth:200,clientHeight:200,scrollWidth:100,scrollHeight:100});
 const docs={A1:{carId:'101',themeId:'aqua',screenIdentity:{font:22}},A2:{carId:'202',themeId:'jade',screenIdentity:{caption:'A2'}},A3:{themeId:'ramadan'}};
 const db={collection(name){return {doc(id){return {onSnapshot(cb){subs[name+'/'+id]=cb},async set(payload,opts){writes.push({name,id,payload,opts});if(name==='showroom_screens')docs[id]={...docs[id],...payload}},async get(){return {exists:false,data:()=>({})}}}}}}};
 const ctx=vm.createContext({console,URL,Date,Math,innerWidth:1920,innerHeight:1080,location:new URL(url),window:{MZJ_FIREBASE_CONFIG:{},addEventListener(event,cb){listeners[event]=cb},open(){}},document:{getElementById:element,querySelectorAll:()=>[],documentElement:{style:{setProperty(){}}}},firebase:{initializeApp(){},auth(){return {onAuthStateChanged(){}}},firestore:Object.assign(()=>db,{FieldValue:{serverTimestamp:()=>0}})},setInterval:()=>1,clearInterval(){},setTimeout:()=>1,clearTimeout(){},requestAnimationFrame(){},fetch:async()=>{throw Error('offline')},FileReader:function(){}});
 return {ctx,run:s=>vm.runInContext(s,ctx),nodes,docs,writes,subs,element,listeners};
}
async function main(){
 const d=setup('https://example.test/dashboard');d.run(shared+'\n'+scripts);
 d.ctx.screens=d.docs;
 await d.ctx.selectScreen('A1');
 assert.equal(d.run('draft.themeId'),'aqua');
 assert.equal(d.run('currentThemeConfig().font'),22);
 d.ctx.selectTheme('sapphire');d.ctx.updateThemeCaption('عنوان الشاشة الأولى');
 await d.ctx.saveSelectedTheme();
 assert.equal(d.writes.length,1);assert.equal(d.writes[0].id,'A1');assert.deepEqual(Object.keys(d.writes[0].payload).sort(),['screenIdentity','themeId','updatedAt']);
 assert.equal(d.docs.A1.carId,'101');assert.equal(d.docs.A2.themeId,'jade');assert.equal(d.docs.A2.screenIdentity.caption,'A2');
 await d.ctx.selectScreen('A2');assert.equal(d.run('draft.themeId'),'jade');assert.equal(d.run('currentThemeConfig().caption'),'A2');
 await d.ctx.selectScreen('A3');assert.equal(d.run('draft.themeId'),'pearl');d.ctx.selectTheme('newyear');await d.ctx.saveSelectedTheme();assert.equal(d.docs.A3.themeId,'newyear');
 d.ctx.selectedCar={id:'333',title:'سيارة الاختبار'};d.ctx.selectedCarData={id:'333',title:'سيارة الاختبار',carUrl:'https://example.test/car',images:['https://example.test/p.jpg']};d.run("draft.selectedImages=['https://example.test/p.jpg']");
 await d.ctx.saveSelectedScreen();assert.equal(d.docs.A3.carId,'333');assert.equal(d.docs.A3.themeId,'newyear');assert.equal(d.docs.A1.carId,'101');
 d.ctx.changeFont(2);d.ctx.changeLogoPosition('left');await d.ctx.saveDisplaySettings();
 const general=d.writes.at(-1);assert.equal(general.name,'showroom_settings');assert.equal(general.id,'display');assert.equal(general.payload.featureFontSize,20);
 assert.equal(d.docs.A1.carId,'101');assert.equal(d.docs.A2.screenIdentity.caption,'A2');
 console.log('PASS independent themes, identity and vehicle assignment; legacy fallback');
 const s=setup('https://example.test/screen?id/=A6');s.run(shared+'\n'+screen);
 assert.equal(s.ctx.screenId,'A6');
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
 const parent={postMessage(m,o){assert.equal(m.type,'mzj-preview-ready');assert.equal(o,'https://example.test')}};
 preview.ctx.window.parent=parent;preview.run(shared+'\n'+screen);
 assert.equal(Object.keys(preview.subs).length,0);assert.equal(preview.writes.length,0);
 const payload={type:'mzj-preview-state',vehicle:s.ctx.data,screen:{themeId:'newyear'},identity:{caption:'معاينة مخصصة'},display:{featureFontSize:22}};
 preview.listeners.message({source:parent,origin:'https://other.test',data:payload});assert.equal(preview.ctx.data,null);
 preview.listeners.message({source:parent,origin:'https://example.test',data:payload});assert(preview.element('root').innerHTML.includes('معاينة مخصصة'));
 assert.equal(preview.writes.length,0);
 console.log('PASS isolated unsaved preview and same-origin message check');
 console.log('PASS original aspect ratios, safe bounds, custom identity visibility and header for every theme');
console.log('PASS all five theme render paths, specs, images, feature pages, colors, screen ID compatibility');
}
main().catch(e=>{console.error(e);process.exitCode=1});
