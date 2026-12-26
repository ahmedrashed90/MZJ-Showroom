/* Theme identifiers remain compatible with existing screen documents. */
const THEMES=[
  {id:'pearl',title:'اللؤلؤي الفاخر',description:'لؤلؤي وأخضر هادئ · مواصفات مترابطة'},
  {id:'aqua',title:'الأكوا',description:'أكوا فاتح · عدادات دائرية'},
  {id:'sapphire',title:'الياقوتي',description:'أزرق فاتح · مواصفات أفقية'},
  {id:'jade',title:'اليشم',description:'أخضر فاتح · شريط أداء سفلي'},
  {id:'newyear',title:'شامبين العام الجديد',description:'كريمي وذهبي · هوية قابلة للتخصيص'}
];
function validTheme(id){return THEMES.some(t=>t.id===id)?id:'pearl'}
const THEME_POSITIONS=['custom','spec-header','top-right','top-center','top-left','middle-right','center','middle-left','bottom-right','bottom-center','bottom-left'];
const themeDefaults=Object.fromEntries(THEMES.map(t=>[t.id,{
  caption:'',logoDataUrl:'',showLogo:true,showCaption:true,logoSize:120,captionFontSize:32,
  captionColor:t.id==='newyear'?'#775e35':'#163b3c',captionStrokeColor:'#ffffff',captionStrokeWidth:0,
  logoPosition:'spec-header',captionPosition:'spec-header',logoRotation:0,captionRotation:0
}]));
function boundedNumber(value,min,max,fallback){const n=Number(value);return Number.isFinite(n)?Math.max(min,Math.min(max,n)):fallback}
function normalizeHexColor(value,fallback){const v=String(value||'').trim();if(/^#[0-9a-f]{6}$/i.test(v))return v.toLowerCase();if(/^#[0-9a-f]{3}$/i.test(v))return '#'+v.slice(1).split('').map(c=>c+c).join('').toLowerCase();return fallback}
function normalizeThemePosition(value,fallback='spec-header'){return THEME_POSITIONS.includes(value)?value:fallback}
function legacyThemePosition(x,y,fallback='spec-header'){
  if(x==null||y==null||!Number.isFinite(Number(x))||!Number.isFinite(Number(y)))return fallback;
  const h=Number(x)<34?'left':Number(x)>66?'right':'center',v=Number(y)<34?'top':Number(y)>66?'bottom':'middle';
  return v==='middle'&&h==='center'?'center':v+'-'+h
}
function normalizeRotation(value){const n=Number(value);return Number.isFinite(n)?((Math.round(n)%360)+360)%360:0}
function normalizedIdentity(theme,stored={}){
  const def=themeDefaults[validTheme(theme)],s=Object.assign({},def,stored);
  s.logoPosition=normalizeThemePosition(stored.logoPosition,legacyThemePosition(stored.logoX,stored.logoY,def.logoPosition));
  s.captionPosition=normalizeThemePosition(stored.captionPosition,legacyThemePosition(stored.captionX,stored.captionY,def.captionPosition));
  const l=freePosition(stored.logoFreeX,stored.logoFreeY),c=freePosition(stored.captionFreeX,stored.captionFreeY);
  s.logoFreeX=l.x;s.logoFreeY=l.y;s.captionFreeX=c.x;s.captionFreeY=c.y;
  s.logoRotation=normalizeRotation(stored.logoRotation);s.captionRotation=normalizeRotation(stored.captionRotation);
  s.captionFont=validateSpecFont(stored.captionFont)||'tajawal';
  s.logoSize=boundedNumber(s.logoSize,60,320,def.logoSize);
  s.captionFontSize=boundedNumber(s.captionFontSize,10,72,def.captionFontSize);
  s.captionStrokeWidth=boundedNumber(s.captionStrokeWidth,0,4,0);
  s.captionColor=normalizeHexColor(s.captionColor,def.captionColor);
  s.captionStrokeColor=normalizeHexColor(s.captionStrokeColor,def.captionStrokeColor);
  s.caption=String(s.caption||'').slice(0,160);
  s.logoDataUrl=String(s.logoDataUrl||'');
  s.showLogo=s.showLogo!==false;s.showCaption=s.showCaption!==false;
  delete s.logoX;delete s.logoY;delete s.captionX;delete s.captionY;
  return s
}

/* Per-theme typography and free position data. Only allow known selectors and local fonts. */
const SPEC_FONTS=[
 {id:'tajawal',title:'Tajawal · تجوال',family:'Tajawal'},
 {id:'cairo-play',title:'Cairo Play · كايرو بلاي',family:'Cairo Play'},
 {id:'noto-sans',title:'Noto Sans Arabic',family:'Noto Sans Arabic'},
 {id:'noto-kufi',title:'Noto Kufi Arabic',family:'Noto Kufi Arabic'}
];
const SPEC_TEXT_ROLES=[
 {id:'mainTitle',title:'عنوان المواصفات الرئيسية',selector:'.primary',min:12,max:46},
 {id:'mainLabel',title:'المواصفات الرئيسية · المسميات',selector:'.metric-label',min:12,max:38},
 {id:'mainValue',title:'المواصفات الرئيسية · القيم والأرقام',selector:'.major .metric-value',min:12,max:64},
 {id:'minorLabel',title:'الوقود والمقاعد والهيكل والدفع · المسميات',selector:'.minor-copy small',min:10,max:32},
 {id:'minorValue',title:'الوقود والمقاعد والهيكل والدفع · القيم',selector:'.minor-copy b',min:10,max:46},
 {id:'warrantyTitle',title:'عنوان الضمان',selector:'.warranty>b',min:12,max:38},
 {id:'warrantyValue',title:'تفاصيل الضمان',selector:'.warranty>span',min:12,max:42},
 {id:'techTitle',title:'عنوان المواصفات الفنية',selector:'.tech-section h2',min:12,max:46},
 {id:'techTab',title:'تبويبات المواصفات الفنية',selector:'.tech-tab',min:11,max:30},
 {id:'techLabel',title:'المواصفات الفنية · المسميات',selector:'.tech-copy small',min:10,max:34},
 {id:'techValue',title:'المواصفات الفنية · القيم والأرقام',selector:'.tech-copy strong',min:10,max:46},
 {id:'featureTitle',title:'عنوان المواصفات والمميزات',selector:'.features-section h2',min:12,max:46},
 {id:'featureTab',title:'تبويبات المواصفات والمميزات',selector:'.feature-tab',min:11,max:30},
 {id:'featureText',title:'نصوص المواصفات والمميزات',selector:'.feature-item .fit-box',min:10,max:40},
 {id:'featurePager',title:'عداد صفحات المواصفات',selector:'.feature-pager strong',min:10,max:28}
];
const PRIMARY_FIELDS=[['engine','سعة المحرك'],['hp','القوة بالحصان'],['transmission','ناقل الحركة']];
const SECONDARY_FIELDS=[['fuel','الوقود'],['seats','المقاعد'],['body','الهيكل'],['drive','نظام الدفع']];
const TECH_FIELDS=[...PRIMARY_FIELDS,...SECONDARY_FIELDS,['torque','عزم الدوران'],['gears','عدد السرعات'],['cylinders','عدد السلندرات'],['fuel economy','استهلاك الوقود'],['length','الطول'],['width','العرض'],['height','الارتفاع'],['wheelbase','قاعدة العجلات'],['trunk','حجم الشنطة'],['max speed','السرعة القصوى']];
function addDetailRoles(group,fields,selector,labelParent,valueParent){
 for(const [key,title] of fields){
  const card=selector(key),slug=key.replace(/ /g,'_');
  for(const [part,parent] of [['label',labelParent],['value',valueParent]]){
   const ref=SPEC_TEXT_ROLES.find(r=>r.id===parent);
   const target=group==='main'?(part==='label'?'.metric-label':'.metric-value'):group==='minor'?(part==='label'?'.minor-copy small':'.minor-copy b'):(part==='label'?'.tech-copy small':'.tech-copy strong');
   SPEC_TEXT_ROLES.push({id:group+'_'+slug+'_'+part,title:title+' · '+(part==='label'?'المسمى':'القيمة'),selector:card+' '+target,min:ref.min,max:ref.max,inherits:parent,group});
  }
 }
}
addDetailRoles('main',PRIMARY_FIELDS,k=>'.major [data-spec-key="'+k+'"]','mainLabel','mainValue');
addDetailRoles('minor',SECONDARY_FIELDS,k=>'.minor [data-spec-key="'+k+'"]','minorLabel','minorValue');
addDetailRoles('tech',TECH_FIELDS,k=>'.tech-item[data-spec-key="'+k+'"]','techLabel','techValue');
SPEC_TEXT_ROLES.push({id:'techTabActive',title:'التبويب الفني المحدد',selector:'.tech-tab.active',min:11,max:30,inherits:'techTab',group:'tech'});
SPEC_TEXT_ROLES.push({id:'featureTabActive',title:'تبويب المميزات المحدد',selector:'.feature-tab.active',min:11,max:30,inherits:'featureTab',group:'feature'});
function validateSpecFont(id){return SPEC_FONTS.some(f=>f.id===id)?id:null}
function normalizeTypography(stored={}){
 const result={font:validateSpecFont(stored&&stored.font),roles:{}};
 for(const role of SPEC_TEXT_ROLES){
  const src=stored&&stored.roles&&stored.roles[role.id]||{};
  result.roles[role.id]={
   size:src.size==null||src.size===''?null:boundedNumber(src.size,role.min,role.max,null),
   color:normalizeHexColor(src.color,null),
   font:validateSpecFont(src.font)
  };
 }
 return result;
}
function fontFamily(id){const font=SPEC_FONTS.find(f=>f.id===id);return font?'"'+font.family+'", Tajawal, Arial, sans-serif':''}
function freePosition(x,y){return {x:boundedNumber(x==null?50:x,0,100,50),y:boundedNumber(y==null?50:y,0,100,50)}}
