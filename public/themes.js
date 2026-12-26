/* Theme identifiers remain compatible with existing screen documents. */
const THEMES=[
  {id:'pearl',title:'اللؤلؤي الفاخر',description:'لؤلؤي وأخضر هادئ · مواصفات مترابطة'},
  {id:'aqua',title:'الأكوا',description:'أكوا فاتح · عدادات دائرية'},
  {id:'sapphire',title:'الياقوتي',description:'أزرق فاتح · مواصفات أفقية'},
  {id:'jade',title:'اليشم',description:'أخضر فاتح · شريط أداء سفلي'},
  {id:'newyear',title:'شامبين العام الجديد',description:'كريمي وذهبي · هوية قابلة للتخصيص'}
];
function validTheme(id){return THEMES.some(t=>t.id===id)?id:'pearl'}
const THEME_POSITIONS=['spec-header','top-right','top-center','top-left','middle-right','center','middle-left','bottom-right','bottom-center','bottom-left'];
const themeDefaults=Object.fromEntries(THEMES.map(t=>[t.id,{
  caption:'',logoDataUrl:'',showLogo:true,showCaption:true,logoSize:120,captionFontSize:32,
  captionColor:t.id==='newyear'?'#775e35':'#163b3c',captionStrokeColor:'#ffffff',captionStrokeWidth:0,
  logoPosition:'spec-header',captionPosition:'spec-header'
}]));
function boundedNumber(value,min,max,fallback){const n=Number(value);return Number.isFinite(n)?Math.max(min,Math.min(max,n)):fallback}
function normalizeHexColor(value,fallback){const v=String(value||'').trim();if(/^#[0-9a-f]{6}$/i.test(v))return v.toLowerCase();if(/^#[0-9a-f]{3}$/i.test(v))return '#'+v.slice(1).split('').map(c=>c+c).join('').toLowerCase();return fallback}
function normalizeThemePosition(value,fallback='spec-header'){return THEME_POSITIONS.includes(value)?value:fallback}
function legacyThemePosition(x,y,fallback='spec-header'){
  if(x==null||y==null||!Number.isFinite(Number(x))||!Number.isFinite(Number(y)))return fallback;
  const h=Number(x)<34?'left':Number(x)>66?'right':'center',v=Number(y)<34?'top':Number(y)>66?'bottom':'middle';
  return v==='middle'&&h==='center'?'center':v+'-'+h
}
function normalizedIdentity(theme,stored={}){
  const def=themeDefaults[validTheme(theme)],s=Object.assign({},def,stored);
  s.logoPosition=normalizeThemePosition(stored.logoPosition,legacyThemePosition(stored.logoX,stored.logoY,def.logoPosition));
  s.captionPosition=normalizeThemePosition(stored.captionPosition,legacyThemePosition(stored.captionX,stored.captionY,def.captionPosition));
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
