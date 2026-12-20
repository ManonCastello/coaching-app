import React from 'react';
import {createRoot} from 'react-dom/client';
import {act as legacyAct} from 'react-dom/test-utils';
import {httpsCallable} from 'firebase/functions';
import DailyValidation from './DailyValidation';
jest.mock('../firebase',()=>({db:{app:{}}}));
jest.mock('firebase/functions',()=>({getFunctions:jest.fn(()=>({})),httpsCallable:jest.fn()}));
const act=React.act||legacyAct;
let root,container;
beforeEach(()=>{global.IS_REACT_ACT_ENVIRONMENT=true;container=document.createElement('div');root=createRoot(container);jest.clearAllMocks();Object.defineProperty(global,'crypto',{configurable:true,value:{randomUUID:()=> 'validation-operation-00001'}});});
afterEach(()=>act(()=>root.unmount()));
const data={confirmationToken:'f'.repeat(64),breakdown:{tracking:true,carry:350,base:2000,stepsAdjustment:20,sessionAdjustment:0,extraActivity:0,target:2020,intake:2100,delta:80,total:430}};
test('shows server detail and uncertain validation retries exactly the same operation',async()=>{
  const call=jest.fn().mockResolvedValueOnce({data}).mockRejectedValueOnce({code:'functions/unavailable',message:'Réponse interrompue'}).mockResolvedValueOnce({data});
  httpsCallable.mockReturnValue(call);const saved=jest.fn();
  await act(async()=>root.render(<DailyValidation clientId="pupil" day="2026-10-26" onClose={()=>{}} onSaved={saved}/>));
  expect(container.textContent).toContain('Report précédent');expect(container.textContent).toContain('430 kcal');
  await act(async()=>container.querySelector('.btn-primary').click());
  expect(saved).not.toHaveBeenCalled();
  await act(async()=>container.querySelector('.btn-primary').click());
  expect(call.mock.calls[1][0]).toEqual(call.mock.calls[2][0]);expect(saved).toHaveBeenCalledTimes(1);
});
test('a stale confirmation cannot be resubmitted without another preview',async()=>{
  const call=jest.fn().mockResolvedValueOnce({data}).mockRejectedValueOnce({code:'functions/aborted',message:'Le journal a changé'}).mockResolvedValueOnce({data:{...data,confirmationToken:'a'.repeat(64)}});
  httpsCallable.mockReturnValue(call);
  await act(async()=>root.render(<DailyValidation clientId="pupil" day="2026-10-26" onClose={()=>{}} onSaved={()=>{}}/>));
  await act(async()=>container.querySelector('.btn-primary').click());
  expect(container.querySelector('.btn-primary').disabled).toBe(true);
  expect(container.textContent).toContain('Le journal a changé');
  await act(async()=>[...container.querySelectorAll('button')].find(b=>b.textContent==='Recalculer l’aperçu').click());
  expect(container.querySelector('.btn-primary').disabled).toBe(false);
  expect(call.mock.calls[2][0].action).toBe('previewDaily');
});
test('intuitive mode never renders the numerical breakdown',async()=>{
  httpsCallable.mockReturnValue(jest.fn().mockResolvedValue({data:{...data,breakdown:{...data.breakdown,tracking:false}}}));
  await act(async()=>root.render(<DailyValidation clientId="pupil" day="2026-10-26" onClose={()=>{}} onSaved={()=>{}}/>));
  expect(container.textContent).not.toContain('430');expect(container.textContent).not.toContain('kcal');
});
test('coach uses dedicated preview and validation with a reason, retained on uncertain retry',async()=>{
  const call=jest.fn().mockResolvedValueOnce({data}).mockRejectedValueOnce({code:'functions/unavailable',message:'Réponse interrompue'}).mockResolvedValueOnce({data});
  httpsCallable.mockReturnValue(call);const saved=jest.fn();
  await act(async()=>root.render(<DailyValidation coachMode clientId="pupil" day="2026-10-26" onClose={()=>{}} onSaved={saved}/>));
  expect(call.mock.calls[0][0].action).toBe('previewCoachDaily');
  expect(container.querySelector('.btn-primary').disabled).toBe(false);
  await act(async()=>{
    const input=container.querySelector('textarea');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(input,'Journal contrôlé avec l’élève');
    input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  expect(container.querySelector('.btn-primary').disabled).toBe(false);
  await act(async()=>container.querySelector('.btn-primary').click());
  expect(call.mock.calls[1][0]).toMatchObject({action:'validateCoachDaily',clientId:'pupil',reason:'Journal contrôlé avec l’élève'});
  expect(container.querySelector('textarea').disabled).toBe(true);
  await act(async()=>container.querySelector('.btn-primary').click());
  expect(call.mock.calls[1][0]).toEqual(call.mock.calls[2][0]);expect(saved).toHaveBeenCalledTimes(1);
});
test.each(['','OK'])('coach can confirm with optional comment %p',async reason=>{
  const call=jest.fn().mockResolvedValue({data});httpsCallable.mockReturnValue(call);const saved=jest.fn();
  await act(async()=>root.render(<DailyValidation coachMode clientId="pupil" day="2026-10-26" onClose={()=>{}} onSaved={saved}/>));
  expect(container.textContent).toContain('Commentaire (facultatif)');
  if(reason)await act(async()=>{
    const input=container.querySelector('textarea');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(input,reason);
    input.dispatchEvent(new Event('input',{bubbles:true}));
  });
  expect(container.querySelector('.btn-primary').disabled).toBe(false);
  await act(async()=>container.querySelector('.btn-primary').click());
  expect(call.mock.calls[1][0]).toMatchObject({action:'validateCoachDaily',reason});
  expect(saved).toHaveBeenCalledTimes(1);
});

test('inline coach review validates with one click after showing the server summary',async()=>{
  const call=jest.fn().mockResolvedValue({data});httpsCallable.mockReturnValue(call);const saved=jest.fn();
  await act(async()=>root.render(<DailyValidation coachMode presentation="inline" clientId="pupil" day="2026-10-26" onSaved={saved}/>));
  expect(container.querySelector('[role=dialog]')).toBeNull();
  expect(container.textContent).toContain('Solde après validation');
  expect(container.textContent).toContain('430 kcal');
  expect(call).toHaveBeenCalledTimes(1);
  expect(call.mock.calls[0][0].action).toBe('previewCoachDaily');
  expect(container.querySelector('.journal-comment').open).toBe(false);
  expect(container.querySelector('.journal-calculation').open).toBe(false);
  await act(async()=>container.querySelector('.btn-primary').click());
  expect(call.mock.calls[1][0]).toMatchObject({action:'validateCoachDaily',reason:'',confirmationToken:data.confirmationToken});
  expect(saved).toHaveBeenCalledTimes(1);
});

test('an incomplete breakdown can be confirmed without displaying a daily calorie delta', async () => {
  const incomplete = { ...data, breakdown: { ...data.breakdown, incomplete: true, intake: null, target: null, delta: 0, total: 350 } };
  const call = jest.fn().mockResolvedValue({ data: incomplete });
  httpsCallable.mockReturnValue(call);
  const onSaved = jest.fn();
  await act(async () => root.render(<DailyValidation coachMode presentation="inline" clientId="pupil" day="2026-10-26" onSaved={onSaved} />));
  expect(container.textContent).toContain('Données incomplètes');
  expect(container.textContent).not.toContain('Écart du jour');
  await act(async () => container.querySelector('.btn-primary').click());
  expect(call.mock.calls[1][0].action).toBe('validateCoachDaily');
  expect(onSaved).toHaveBeenCalledWith(incomplete);
});
