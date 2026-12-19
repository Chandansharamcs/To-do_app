import assert from 'node:assert/strict';
import { cleanWidgetSettings, widgetSummary, WIDGET_VIEWS } from './src/lib/widgetSettings.mjs';
import { defaultShop, buy, canBuy, normalizeShop } from './src/lib/shop.mjs';
import { SKINS, resolveSkins } from './src/lib/skins.mjs';
let n=0; const test=(name,f)=>{f();n++;console.log('  ✓ '+name)};
test('unknown setting falls back to routine widget',()=>{
  assert.deepEqual(cleanWidgetSettings({view:'unknown'}),{view:'routines'});
  for (const [view] of WIDGET_VIEWS) assert.equal(cleanWidgetSettings({view}).view,view);
});
test('free terminal is default and unowned skins cannot be equipped',()=>{
  assert.equal(resolveSkins(defaultShop()).widget,'terminal');
  assert.equal(resolveSkins(normalizeShop({equip:{widget:'amber'}})).widget,'terminal');
});
test('purchase equips the skin once and survives normalization',()=>{
  const item={...SKINS.find(s=>s.slot==='widget'&&s.id==='amber'),kind:'skin'};
  assert.equal(canBuy(defaultShop(),0,item).ok,false);
  const result=buy(defaultShop(),500,item); assert.equal(result.cost,180);
  assert.equal(resolveSkins(normalizeShop(result.shop)).widget,'amber');
  assert.equal(canBuy(result.shop,500,item).ok,false);
});
test('summary uses real history, distinguishes slipped marks, and aggregates seven days',()=>{
  const s=widgetSummary({today:'2026-10-20',routines:[{history:['2026-10-19','2026-10-20']}],habits:[{history:[{d:'2026-10-18',t:'slip'},{d:'2026-10-17',t:'done'}]}],inventory:[{history:['2026-10-15']}],level:4,totalXP:705});
  assert.equal(s.bestStreak,2); assert.equal(s.level,4); assert.equal(s.totalXP,705);
  assert.deepEqual(s.days.filter(x=>x.done).map(x=>x.date),['2026-10-15','2026-10-17','2026-10-19','2026-10-20']);
});
test('empty model contains no invented activity',()=>{
  const s=widgetSummary({today:'2026-10-20'});assert.equal(s.bestStreak,0);assert.ok(s.days.every(x=>!x.done));
});
console.log(`widgetsettings.test.mjs — ${n} passed`);
