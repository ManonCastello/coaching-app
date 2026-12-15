import React, {useState} from 'react';
import {format,parseISO} from 'date-fns';
import {fr} from 'date-fns/locale';
import DailyValidation from './DailyValidation';
import CoachAuditHistory from './CoachAuditHistory';

const dateLabel=day=>format(parseISO(day),'EEEE d MMMM',{locale:fr});
const number=(value,unit='')=>value==null?'Non renseigné':`${Number(value).toLocaleString('fr-FR')}${unit}`;
function Facts({entry,tracking}) {
  return <>
    <div className="journal-facts">
      {tracking&&<div><span>🍽️ Apports</span><strong>{number(entry.calories,' kcal')}</strong></div>}
      <div><span>👣 Pas</span><strong>{number(entry.steps)}</strong></div>
      <div><span>😴 Sommeil</span><strong>{number(entry.sleep,' h')}</strong></div>
      {entry.weight!=null&&<div><span>⚖️ Poids</span><strong>{number(entry.weight,' kg')}</strong></div>}
    </div>
    <div className="journal-pills">
      {tracking&&[['protein','🥚 Protéines'],['carbs','🍚 Glucides'],['fat','🫒 Lipides']].map(([key,label])=>entry[key]!=null&&<span key={key}>{label} {number(entry[key],' g')}</span>)}
      {entry.estimatedMeals&&<span>≈ Repas estimés</span>}
      {entry.didProgramSession!=null&&<span>{entry.didProgramSession?'💪 Séance effectuée':'🌱 Séance non effectuée'}</span>}
      {entry.extraActivityCal>0&&<span>🏃 Activité supplémentaire {number(entry.extraActivityCal,' kcal')}</span>}
      {entry.menstruation&&<span>🩸 Règles</span>}
    </div>
    {entry.notes&&<p className="journal-note">💬 {entry.notes}</p>}
    {entry.goalChecks&&Object.keys(entry.goalChecks).length>0&&<details className="journal-goals"><summary>Repères alimentaires de la journée</summary><div className="journal-pills">
      {['morning','lunch','dinner','snack'].map((meal,i)=>entry.goalChecks.protein?.[meal]&&<span key={meal}>🥚 Protéines · {['Matin','Midi','Soir','Collation'][i]}</span>)}
      {['lunch','dinner'].map((meal,i)=>entry.goalChecks.vegetables?.[meal]&&<span key={meal}>🥦 Légumes · {['Midi','Soir'][i]}</span>)}
      {entry.goalChecks.fruits?.done&&<span>🍎 Fruits</span>}
    </div></details>}
  </>;
}

export default function CoachJournal({clientId,entries,tracking,onRefresh,onUnlock}) {
  const [selected,setSelected]=useState(null),[completed,setCompleted]=useState([]);
  const [filter,setFilter]=useState('all'),[message,setMessage]=useState(''),[refreshing,setRefreshing]=useState(false);
  const ordered=[...entries].sort((a,b)=>a.date.localeCompare(b.date));
  const isLocked=entry=>entry.locked||completed.includes(entry.date);
  const pending=ordered.filter(entry=>!isLocked(entry));
  const review=pending.find(entry=>entry.date===selected)||pending[0];
  const history=[...ordered].reverse().filter(entry=>filter==='all'||(filter==='validated'?isLocked(entry):!isLocked(entry)));
  async function refresh() {
    setRefreshing(true);
    try { await onRefresh();setCompleted([]);setMessage('Journal actualisé.'); }
    catch { setMessage('Actualisation indisponible. Réessaie pour relire les dernières données.'); }
    finally { setRefreshing(false); }
  }
  async function saved(day) {
    setCompleted(previous=>[...previous,day]);setSelected(null);
    setMessage('Journée validée ✅');
    setRefreshing(true);
    try { await onRefresh();setCompleted(previous=>previous.filter(value=>value!==day)); }
    catch { setMessage('Journée validée ✅ La relecture du journal est indisponible. Actualise pour retrouver le solde à jour.'); }
    finally { setRefreshing(false); }
  }
  return <div className="coach-journal">
    <header className="journal-heading"><div><p className="journal-eyebrow">LE SUIVI AU QUOTIDIEN</p><h2>Le journal de ton élève</h2><p>{pending.length} journée{pending.length>1?'s':''} à valider parmi les {entries.length} chargées.</p></div><button className="btn btn-secondary btn-sm" onClick={refresh} disabled={refreshing}>{refreshing?'Actualisation…':'Actualiser'}</button></header>
    {message&&<p className="journal-feedback" role="status">{message}</p>}
    {review&&<section className="card journal-review" aria-label="Journée à vérifier">
      <div className="journal-day-heading"><div><p className="journal-eyebrow">À VÉRIFIER</p><h3>{dateLabel(review.date)}</h3></div><span className="journal-status">{pending.length} restante{pending.length>1?'s':''}</span></div>
      <Facts entry={review} tracking={tracking}/>
      <DailyValidation key={`${clientId}/${review.date}`} coachMode presentation="inline" clientId={clientId} day={review.date} onSaved={()=>saved(review.date)}/>
    </section>}
    {!pending.length&&entries.length>0&&<div className="card journal-all-done"><span aria-hidden="true">✨</span><h3>Tout est à jour</h3><p>Les journées chargées ont été validées. Le suivi reste consultable ci-dessous.</p></div>}
    <section aria-label="Journées du journal">
      <div className="journal-history-heading"><h3>Les journées</h3><div className="journal-filters" aria-label="Filtrer les journées">{[['all','Toutes'],['pending','À valider'],['validated','Validées']].map(([key,label])=><button key={key} aria-pressed={filter===key} onClick={()=>setFilter(key)}>{label}</button>)}</div></div>
      {!history.length&&<p className="journal-empty">{entries.length?'Aucune journée dans ce filtre.':'Aucune journée enregistrée pour le moment.'}</p>}
      <div className="journal-day-list">{history.map(entry=><article className={`card journal-day ${isLocked(entry)?'is-validated':''}`} key={entry.date}>
        <div className="journal-day-heading"><h4>{dateLabel(entry.date)}</h4><span className="journal-status">{isLocked(entry)?'✓ Validée':'À valider'}</span></div>
        <Facts entry={entry} tracking={tracking}/>
        <div className="journal-day-footer">
          {tracking&&entry.locked&&entry.dailyBalance!=null&&<span className="journal-balance">Solde validé · {number(entry.dailyBalance,' kcal')}</span>}
          {entry.locked?<button className="journal-text-button" onClick={()=>onUnlock(entry)}>Rouvrir la journée</button>:!completed.includes(entry.date)&&<button className="journal-text-button" aria-label={`Examiner la journée du ${dateLabel(entry.date)}`} onClick={()=>{setSelected(entry.date);document.querySelector('.journal-review')?.scrollIntoView?.({behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'center'});}}>Examiner ↑</button>}
        </div>
      </article>)}</div>
    </section>
    <CoachAuditHistory clientId={clientId}/>
  </div>;
}
