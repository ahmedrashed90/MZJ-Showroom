// Tests against real scripts, with isolated DOM and Firestore stand-ins (no network).
const vm=require('vm'),fs=require('fs'),assert=require('assert');
const scripts=fs.readFileSync('public/dashboard.html','utf8').match(/<script>\s*firebase.initializeApp[\s\S]*?<\/script>/)[0].replace(/^<script>|<\/script>$/g,'');
const shared=fs.readFileSync('public/themes.js','utf8'),screen=fs.readFileSync('public/screen.js','utf8');
function setup(url){
 let nodes={},writes=[],subs={};
 const element=id=>nodes[id]||(nodes[id]={id,innerHTML:'',textContent:'',style:{setProperty(){},cssText:''},classList:{add(){},remove(){},toggle(){}},dataset:{},getAttribute(){return null},removeAttribute(){},value:'',options:[],clientWidth:200,clientHeight:200,scrollWidth:100,scrollHeight:100});
 const docs={A1:{carId:'101',themeId:'aqua',screenIdentity:{font:22}},A2:{carId:'202',themeId:'jade',screenIdentity:{caption:'A2'}},A3:{themeId:'ramadan'}};
 const db={collection(name){return {doc(id){return {onSnapshot(cb){subs[name+'/'+id]=cb},async set(payload,opts){writes.push({name,id,payload,opts});if(name==='showroom_screens')docs[id]={...docs[id],...payload}},async get(){return {exists:false,data:()=>({})}}}}}}};
 const ctx=vm.createContext({console,URL,Date,Math,innerWidth:1920,innerHeight:1080,location:new URL(url),window:{MZJ_FIREBASE_CONFIG:{},addEventListener(){},open(){}},document:{getElementById:element,querySelectorAll:()=>[],documentElement:{style:{setProperty(){}}}},firebase:{initializeApp(){},auth(){return {onAuthStateChanged(){}}},firestore:Object.assign(()=>db,{FieldValue:{serverTimestamp:()=>0}})},setInterval:()=>1,clearInterval(){},requestAnimationFrame(){},fetch:async()=>{throw Error('offline')},FileReader:function(){}});
 return {ctx,run:s=>vm.runInContext(s,ctx),nodes,docs,writes,subs,element};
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
 console.log('PASS independent themes, identity and vehicle assignment; legacy fallback');
 const s=setup('https://example.test/screen?id/=A6');s.run(shared+'\n'+screen);
 assert.equal(s.ctx.screenId,'A6');
 s.ctx.data={title:'هيونداي - أكسنت - سمارت - 2026',price:'80,960',carUrl:'https://example.test/car',images:['https://example.test/1.jpg','https://example.test/2.jpg'], quickSpecs:[{label:'سعة المحرك',value:'1.5 L'},{label:'الفئة',value:'سمارت'},{label:'ناقل الحركة',value:'CVT'},{label:'الضمان',value:'5 سنوات'},{label:'نوع الوقود',value:'بنزين 91'},{label:'عدد المقاعد',value:'5'},{label:'الموديل',value:'2026'}],specGroups:[{title:'أداء',items:[{label:'الحصان الميكانيكي',value:'115'},{label:'عزم نيوتن',value:'144 N·m'}]}],featureGroups:{interior:Array.from({length:19},(_,i)=>'ميزة '+i),exterior:['جنوط'],safety:['وسائد هوائية']},availableColors:{external:[{name:'أبيض',background:'#fff',images:['https://example.test/1.jpg']}],internal:[{name:'أسود',background:'#333'}]}};
 for(const theme of ['pearl','aqua','sapphire','jade','newyear']){
 s.ctx.screenOptions.themeId=theme;s.ctx.themeIdentity={caption:'نص اختبار',font:24};s.ctx.render();
 const html=s.element('root').innerHTML;
 assert.equal(s.element('root').className,'showroom-shell '+theme);
 for(const value of ['أكسنت','سمارت','80,960','1.5 L','CVT','115','5 سنوات','بنزين 91','المواصفات الفنية','المواصفات والمميزات','الألوان المتاحة','نص اختبار','showroomCarImage','showroomQr'])assert(html.includes(value),theme+' missing '+value);
 assert.equal(html.includes('أهلاً بالعام الجديد'),theme==='newyear');
 }
 assert.equal(s.ctx.featurePageCount('interior'),3);s.ctx.moveFeaturePage(1);assert(s.element('featureSlot').innerHTML.includes('ميزة 8'));
 s.ctx.screenOptions.sliderImages=['https://example.test/2.jpg'];assert.equal(s.ctx.images().join(','),'https://example.test/2.jpg');
 s.ctx.screenOptions.themeId='eid';assert.equal(s.ctx.activeThemeId(),'pearl');
 console.log('PASS all five theme render paths, specs, images, feature pages, colors, screen ID compatibility');
}
main().catch(e=>{console.error(e);process.exitCode=1});
