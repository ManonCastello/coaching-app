import React from 'react';import {createRoot} from 'react-dom/client';import {act as legacyAct,Simulate} from 'react-dom/test-utils';import MealComposer from './MealComposer';
const act=React.act||legacyAct;let root,el;const profile={coachingMode:'intuitif',mealSplit:{morning:25,lunch:35,dinner:30,snack:10},targets:{calories:2000,protein:100,carbs:200,fat:60}};
beforeEach(()=>{global.IS_REACT_ACT_ENVIRONMENT=true;el=document.createElement('div');document.body.appendChild(el);root=createRoot(el);});afterEach(()=>{act(()=>root.unmount());el.remove();});
const button=label=>el.querySelector(`button[aria-label="${label}"]`);
test('tile adds a whole portion, half controls are separate, compositions survive switching meals and intuitive numbers stay hidden',()=>{
 act(()=>root.render(<MealComposer profile={profile}/>));act(()=>button('Ajouter une portion : Poulet / dinde').click());expect(el.querySelector('output[aria-label="Portions : Poulet / dinde"]').textContent).toBe('1 portion');
 act(()=>button('Ajouter une demi-portion : Poulet / dinde').click());expect(el.querySelector('output').textContent).toBe('1,5 portions');
 act(()=>[...el.querySelectorAll('.native-meal-tabs button')].find(x=>x.textContent.includes('Matin')).click());expect(el.querySelector('output').textContent).toBe('0 portion');
 act(()=>[...el.querySelectorAll('.native-meal-tabs button')].find(x=>x.textContent.includes('Midi')).click());expect(el.querySelector('output').textContent).toBe('1,5 portions');expect(el.textContent).not.toContain('kcal');expect(el.textContent).toContain('%');
});
test('tracking mode shows calculated remainder; search and favorite filter work',()=>{
 act(()=>root.render(<MealComposer profile={{...profile,coachingMode:'tracking'}}/>));act(()=>button('Ajouter une portion : Poulet / dinde').click());expect(el.textContent).toContain('573 restants');
 act(()=>button('Ajouter aux favoris : Poulet / dinde').click());act(()=>[...el.querySelectorAll('.native-category-tabs button')].find(x=>x.textContent.includes('Favoris')).click());expect(el.querySelectorAll('.native-food-tile')).toHaveLength(1);
 act(()=>Simulate.change(el.querySelector('input'),{target:{value:'absent'}}));expect(el.querySelectorAll('.native-food-tile')).toHaveLength(0);
});
