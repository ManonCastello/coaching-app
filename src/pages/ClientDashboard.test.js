import React from 'react';
import {createRoot} from 'react-dom/client';
import {act as legacyAct} from 'react-dom/test-utils';
import {MemoryRouter} from 'react-router-dom';
import {getDoc,getDocs} from 'firebase/firestore';
import {useAuth} from '../contexts/AuthContext';
import ClientDashboard from './ClientDashboard';
jest.mock('../firebase',()=>({db:{}}));
jest.mock('../contexts/AuthContext',()=>({useAuth:jest.fn()}));
jest.mock('firebase/firestore',()=>({doc:(_db,...parts)=>parts.join('/'),collection:(_db,...parts)=>parts.join('/'),query:ref=>ref,orderBy:jest.fn(),limit:jest.fn(),getDoc:jest.fn(),getDocs:jest.fn()}));
jest.mock('../hooks/useWeeklyEntries',()=>()=>({entries:[],error:'',source:'server'}));
jest.mock('../components/CoachAuditHistory',()=>()=>null);
jest.mock('../components/CoachToggle',()=>()=>null);
jest.mock('../components/AuditedCoachAction',()=>({auditedMutationsEnabled:true}));
jest.mock('../utils/validatedBalance',()=>({readValidatedEntry:jest.fn(async()=>null)}));
const act=React.act||legacyAct;
const snapshot=data=>({exists:()=>!!data,data:()=>data});
let root,container,account;
beforeEach(()=>{
  global.IS_REACT_ACT_ENVIRONMENT=true;container=document.createElement('div');document.body.appendChild(container);root=createRoot(container);jest.clearAllMocks();
  account={currentUser:{uid:'pupil-a'},userRole:'client'};useAuth.mockImplementation(()=>account);
  getDocs.mockResolvedValue({empty:true,docs:[]});
});
afterEach(()=>{act(()=>root.unmount());container.remove();});
async function render(){await act(async()=>root.render(<MemoryRouter future={{v7_startTransition:true,v7_relativeSplatPath:true}}><ClientDashboard/></MemoryRouter>));}
test('intuitive home masks nutrition and shows absent values without inventing steps or targets',async()=>{
  getDoc.mockImplementation(async ref=>snapshot(ref.split('/').length===2?{firstName:'Camille',coachingMode:'intuitif',targets:{}}:{sleep:7.56}));
  await render();expect(container.textContent).toContain('7,6');expect(container.textContent).not.toContain('kcal');expect(container.textContent).not.toContain('Calories');expect(container.textContent).not.toContain('10 000');
  const steps=[...container.querySelectorAll('.stat-card')].find(el=>el.textContent.startsWith('Pas'));
  expect(steps.textContent).toContain('—');expect(steps.querySelector('[role=progressbar]')).toBeNull();
});
test('failed load explains connection problem instead of claiming there is no pupil profile',async()=>{
  getDoc.mockRejectedValue(new Error('offline'));await render();
  expect(container.querySelector('[role=alert]').textContent).toContain('n’a pas pu être chargé');expect(container.textContent).not.toContain('Pas encore de profil élève');
});
test('a delayed response from the previous account cannot replace the current pupil home',async()=>{
  let finishOld;
  getDoc.mockImplementation(ref=>ref==='clients/pupil-a'?new Promise(resolve=>{finishOld=resolve;}):Promise.resolve(snapshot(ref==='clients/pupil-b'?{firstName:'Bob',coachingMode:'intuitif'}:null)));
  await render();account={currentUser:{uid:'pupil-b'},userRole:'client'};await render();expect(container.textContent).toContain('Bonjour, Bob');
  await act(async()=>finishOld(snapshot({firstName:'Alice',coachingMode:'tracking'})));
  expect(container.textContent).toContain('Bonjour, Bob');expect(container.textContent).not.toContain('Alice');
});
