import catalog from './foodCatalog.json';
export const mealKeys=['morning','lunch','dinner','snack'];
const numeric = value => (typeof value==='number'||typeof value==='string'&&value.trim()!=='') && Number.isFinite(Number(value)) && Number(value)>=0;
export function validSplit(split){return !!split&&typeof split==='object'&&!Array.isArray(split)&&Object.keys(split).every(k=>mealKeys.includes(k))&&Object.values(split).every(v=>numeric(v)&&Number(v)<=100)&&Object.values(split).reduce((s,v)=>s+Number(v),0)===100;}
export function mealBudget(profile,meal){const split=profile.mealSplit;if(!validSplit(split))return null;const macroSplits=profile.macroSplits||{};if(Object.keys(macroSplits).some(k=>!['protein','carbs','fat'].includes(k)||!validSplit(macroSplits[k])||mealKeys.some(m=>!Number(split[m])&&Number(macroSplits[k][m])>0)))return null;return Object.fromEntries(['calories','protein','carbs','fat'].map(key=>[key,numeric(profile.targets?.[key])?Number(profile.targets[key])*Number((key==='calories'?split:macroSplits[key]||split)[meal]||0)/100:null]));}
export function foodOptions(custom={}){
 const extra=[];
 for(const category of ['protein','carbs','fat','plaisir']){
  for(const [i,f] of (Array.isArray(custom?.[category])?custom[category]:[]).entries()){
   if(!f)continue;const grams=f.baseGrams??f.gramsPerUnit;if(!numeric(grams)||Number(grams)<=0)continue;
   const read=(old,current)=>numeric(f[old])?Number(f[old]):numeric(f[current])?Number(f[current]):null;
   const protein=read('prot','protPer100g'),carbs=read('gluc','carbsPer100g'),fat=read('lip','fatPer100g');
   if([protein,carbs,fat].every(v=>v===null))continue;
   const calories=numeric(f.kcal)?Number(f.kcal):[protein,carbs,fat].every(v=>v!==null)?4*protein+4*carbs+9*fat:null;
   extra.push({id:`custom:${category}:${f.id||i}`,name:String(f.name||'Aliment de ma coach'),emoji:String(f.emoji||'✨'),category,visual:String(f.baseLabel||f.visual||'Portion définie par ma coach'),gramsPerPortion:Number(grams),portionUnit:'portion',per100g:{calories,protein,carbs,fat}});
  }
 }
 return [...catalog,...extra];
}
export function changePortion(current,kind){const qty=Number(current)||0;if(kind==='tile')return Math.min(100,qty+1);if(kind==='plus'&&qty===0)return 1;return Math.max(0,Math.min(100,Math.round((qty+(kind==='plus'?.5:-.5))*2)/2));}
export function nutrients(portions,foods){const result={calories:0,protein:0,carbs:0,fat:0};for(const [id,qty] of Object.entries(portions||{})){const f=foods.find(f=>f.id===id);if(!f||!numeric(qty)||Number(qty)>100)continue;for(const k of Object.keys(result))result[k]=result[k]===null||f.per100g[k]===null?null:result[k]+f.per100g[k]*f.gramsPerPortion*Number(qty)/100;}return result;}
