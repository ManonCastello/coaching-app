import React from 'react';
import {createRoot} from 'react-dom/client';
import {act as legacyAct, Simulate} from 'react-dom/test-utils';
import {MemoryRouter} from 'react-router-dom';
import CoachOverview from './CoachOverview';
const act=React.act || legacyAct;
let root, container;
const clients = [
  {id:'a',firstName:'Élodie',lastName:'Martin',formule:'platinium',checkedInToday:true,lastEntry:{steps:0}},
  {id:'b',firstName:'Thomas',lastName:'Durand',coachingMode:'intuitif'},
  {id:'c',firstName:'Anna',lastName:'Test',entryReadFailed:true},
  {id:'d',firstName:'Ancienne',lastName:'Fiche',archived:true},
];
beforeEach(()=>{global.IS_REACT_ACT_ENVIRONMENT=true;container=document.createElement('div');document.body.appendChild(container);root=createRoot(container);});
afterEach(()=>{act(()=>root.unmount());container.remove();});
async function render(props={}){await act(async()=>root.render(<MemoryRouter future={{v7_startTransition:true,v7_relativeSplatPath:true}}><CoachOverview clients={clients} currentUid="a" onUnarchive={jest.fn()} {...props}/></MemoryRouter>));}
const button = label => [...container.querySelectorAll('button')].find(el=>el.textContent===label);
const cards = () => container.querySelectorAll('.workspace-client');
test('filters distinguish saved journals, missing journals and unavailable reads without leaking archived pupils',async()=>{
  await render();expect(cards()).toHaveLength(3);
  expect(container.textContent).toContain('💎 Platinum');expect(container.textContent).toContain('0 pas');
  await act(async()=>button('À compléter').click());expect(cards()).toHaveLength(1);expect(cards()[0].textContent).toContain('Thomas');
  await act(async()=>button('Journal rempli').click());expect(cards()).toHaveLength(1);expect(cards()[0].textContent).toContain('Élodie');
  expect(container.querySelector('.workspace-client-link').getAttribute('href')).toBe('/coach/client/a');
  await act(async()=>button('Archives').click());expect(cards()).toHaveLength(1);expect(cards()[0].textContent).toContain('Ancienne');
});
test('search ignores accents and casing; empty selection can be reset',async()=>{
  await render();const input=container.querySelector('input');
  await act(async()=>Simulate.change(input,{target:{value:'ELODIE'}}));expect(cards()).toHaveLength(1);
  await act(async()=>Simulate.change(input,{target:{value:'absente'}}));expect(cards()).toHaveLength(0);
  await act(async()=>button('Afficher tous les élèves actifs').click());expect(cards()).toHaveLength(3);expect(input.value).toBe('');
});
test('failed unarchive stays visible with an error; consultation paths use document IDs',async()=>{
  const restore=jest.fn().mockRejectedValue(new Error('offline'));
  await render({onUnarchive:restore,consultations:[{id:'actual-document',firstName:'Prospect',date:'2026-12-15'}]});
  expect(container.querySelector('.workspace-consultations').open).toBe(false);
  expect(container.querySelector('.workspace-consultation').getAttribute('href')).toBe('/coach/consultation/actual-document');
  await act(async()=>button('Archives').click());await act(async()=>button('Réactiver la fiche').click());
  expect(restore).toHaveBeenCalledWith('d');expect(container.querySelector('[role=alert]').textContent).toContain('n’a pas été confirmé');expect(cards()).toHaveLength(1);
});

test('a pending weekly review opens the exact bilan on its pupil’s page', async () => {
  await render({ weeklyReviews: { loading: false, partial: false, items: [
    { clientId: 'a', id: 'bilan-1', clientName: 'Élodie Martin', bilanDate: '2026-12-19' },
  ] } });
  const list = container.querySelector('[aria-labelledby="weekly-reviews-title"]');
  expect(list.querySelector('h2').textContent).toBe('Bilan à traiter');
  expect(list.querySelector('a').getAttribute('href')).toBe('/coach/client/a?bilan=bilan-1');
  expect(list.textContent).toContain('Élodie Martin');
});
