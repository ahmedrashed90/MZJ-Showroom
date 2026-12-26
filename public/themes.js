const THEMES=[['pearl','اللؤلؤي'],['aqua','الأكوا الفاخر'],['sapphire','الأزرق الياقوتي'],['jade','اليشم الأخضر'],['newyear','اللؤلؤي 2027']].map(([id,title])=>({id,title}));
function validTheme(id){return THEMES.some(t=>t.id===id)?id:'pearl'}
const themeDefaults=Object.fromEntries(THEMES.map(t=>[t.id,{caption:'',logoDataUrl:'',logoSize:120,captionFontSize:20,captionColor:'#163b3c',captionStrokeColor:'#ffffff',captionStrokeWidth:0,logoPosition:'top-left',captionPosition:'top-left',font:0}]));
