import React from 'react';
import {createRoot} from 'react-dom/client';
import {act as legacyAct} from 'react-dom/test-utils';
import {MemoryRouter} from 'react-router-dom';
import StudentWelcome from './StudentWelcome';
const act=React.act || legacyAct;
test('keeps journal and weekly actions available and only confirms server-acknowledged submission',()=>{
  global.IS_REACT_ACT_ENVIRONMENT=true;const el=document.createElement('div');const root=createRoot(el);
  const render=props=>act(()=>root.render(<MemoryRouter future={{v7_startTransition:true,v7_relativeSplatPath:true}}><StudentWelcome {...props}/></MemoryRouter>));
  render({hasJournal:false,submittedToday:false});expect(el.textContent).toContain('Remplir mon journal');expect(el.textContent).toContain('Faire mon bilan');
  render({hasJournal:true,submittedToday:true,bilanSource:'cache'});expect(el.textContent).toContain('Ouvrir mon journal');expect(el.textContent).toContain('en cours de vérification');expect(el.textContent).not.toContain('Bilan du jour enregistré');
  render({hasJournal:true,submittedToday:true,bilanSource:'server'});expect(el.textContent).toContain('Bilan du jour enregistré');expect(el.querySelector('a[href="/checkin/weekly"]')).not.toBeNull();
  act(()=>root.unmount());
});
