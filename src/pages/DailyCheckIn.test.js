import React from 'react';import{createRoot}from'react-dom/client';import{act as legacyAct,Simulate}from'react-dom/test-utils';import{MemoryRouter}from'react-router-dom';import{getDoc,getDocFromServer,runTransaction}from'firebase/firestore';import DailyCheckIn from './DailyCheckIn';
jest.mock('../firebase',()=>({db:{}}));jest.mock('../contexts/AuthContext',()=>({useAuth:()=>({currentUser:{uid:'pupil'}})}));jest.mock('../components/AppFrame',()=>({PageHeading:()=>null}));jest.mock('../components/TabBar',()=>()=>null);jest.mock('../components/DailyValidation',()=>()=>null);jest.mock('../components/ValidatedDayBalance',()=>()=>null);jest.mock('../components/AuditedCoachAction',()=>({auditedMutationsEnabled:true}));jest.mock('../utils/getTargetsForDate',()=>({getTargetsForDate:async()=>({calories:2000,protein:100,carbs:200,fat:60,steps:8000})}));jest.mock('../utils/validatedBalance',()=>({readValidatedEntry:async()=>null}));
jest.mock('firebase/firestore',()=>({doc:(_db,...p)=>p.join('/'),collection:(_db,...p)=>p.join('/'),query:r=>r,where:jest.fn(),orderBy:jest.fn(),limit:jest.fn(),getDoc:jest.fn(),getDocFromServer:jest.fn(),runTransaction:jest.fn(),onSnapshot:(_q,cb)=>{cb({empty:true,docs:[]});return()=>{};},serverTimestamp:()=>({seconds:100}),getDocs:jest.fn(),setDoc:jest.fn()}));
const act=React.act||legacyAct;let root,el,transaction;
beforeEach(()=>{global.IS_REACT_ACT_ENVIRONMENT=true;el=document.createElement('div');document.body.appendChild(el);root=createRoot(el);jest.clearAllMocks();getDoc.mockImplementation(async ref=>({exists:()=>ref.split('/').length===2,data:()=>ref.split('/').length===2?{coachingMode:'tracking',targets:{}}:undefined}));getDocFromServer.mockResolvedValue({data:()=>({estimatedMeals:true})});transaction={get:async()=>({exists:()=>false,data:()=>undefined}),set:jest.fn()};runTransaction.mockImplementation(async(_db,fn)=>fn(transaction));});afterEach(()=>{act(()=>root.unmount());el.remove();});
test('new journal rows preserve entered values and submit the meal estimate flag through the existing guarded transaction',async()=>{
 await act(async()=>root.render(<MemoryRouter future={{v7_startTransition:true,v7_relativeSplatPath:true}}><DailyCheckIn/></MemoryRouter>));
 await act(async()=>Simulate.change(el.querySelector('#daily-calories'),{target:{value:'2100'}}));
 const weight = el.querySelector('#daily-weight');
 expect(weight.inputMode).toBe('decimal');
 await act(async()=>Simulate.change(weight,{target:{value:'72,5'}}));
 expect(weight.value).toBe('72,5');
 await act(async()=>Simulate.change(el.querySelector('#daily-sleep'),{target:{value:'7.6'}}));
 await act(async()=>Simulate.change(el.querySelector('[role=switch]'),{target:{checked:true}}));
 await act(async()=>[...el.querySelectorAll('button')].find(x=>x.textContent.includes('Enregistrer mon journal')).click());
 expect(transaction.set).toHaveBeenCalledTimes(1);const patch=transaction.set.mock.calls[0][1];expect(patch).toMatchObject({calories:2100,weight:72.5,sleep:7.6,estimatedMeals:true,dailyBalance:null,dailyTarget:null,healthManualOverrides:expect.arrayContaining(['calories','sleep'])});
});
