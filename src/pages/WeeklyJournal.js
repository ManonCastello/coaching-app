import React from 'react';
import {Link} from 'react-router-dom';
import {useAuth} from '../contexts/AuthContext';
import useWeeklyEntries from '../hooks/useWeeklyEntries';
import {PageHeading} from '../components/AppFrame';
import ProgressPhoto from '../components/ProgressPhoto';
const date=value=>value?new Date(value+'T12:00:00').toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric'}):'Date non renseignée';
export default function WeeklyJournal(){
 const {currentUser}=useAuth();const {entries,loading,error,refresh,refreshing,source}=useWeeklyEntries(currentUser.uid);
 return <div className="app-shell student-workspace-shell native-weekly-journal"><div className="page"><PageHeading eyebrow="MON SUIVI DANS LA DURÉE" title="Mes bilans" description="Un moment pour regarder ta semaine et partager ce qui compte."/>
 <section className="card native-weekly-start"><span className="native-feature-icon">📅</span><div><h2>Comment s’est passée ta semaine ?</h2><p>Le jour du rappel ne t’empêche jamais de remplir ton bilan en décalé.</p></div><Link className="btn btn-gold" to="/checkin/weekly">Faire mon bilan →</Link></section>
 <div className="journal-history-heading"><h2>📚 Mon journal des bilans</h2><button className="journal-text-button" onClick={refresh} disabled={refreshing}>{refreshing?'Actualisation…':'Actualiser'}</button></div>
 {loading && <p role="status">Chargement de tes bilans…</p>}{error && <p className="alert alert-error" role="alert">{error}</p>}
 {!loading&&!entries.length&&!error&&<div className="card native-empty"><span>🌱</span><h3>Ton histoire commence ici</h3><p>Ton premier bilan apparaîtra après son enregistrement.</p></div>}
 <div className="native-weekly-list">{[...entries].reverse().map(w=><article className="card native-weekly-card" key={w.id}><div className="native-weekly-title"><span className="native-calendar-icon">📓</span><div><h3>Bilan du {date(w.bilanDate)}</h3><p>{w.weekStart&&w.weekEnd?`${date(w.weekStart)} → ${date(w.weekEnd)}`:'Période non renseignée'}</p></div><span className="native-status-pill">{w.coachStatus==='done'?'✓ Retour de la coach':source==='server'?'💌 Envoyé':'À synchroniser'}</span></div>
 <div className="native-weekly-highlights">{w.avgWeight>0&&<span>⚖️ {Number(w.avgWeight).toLocaleString('fr-FR')} kg</span>}{w.questionnaire?.energy&&<span>⚡ Énergie {w.questionnaire.energy}/5</span>}{w.weekHighlight&&<p>✨ {w.weekHighlight}</p>}</div>
 {w.photoURLs&&<div className="native-weekly-photos">{[['face','Face'],['profile','Profil'],['back','Dos']].map(([key,label])=>w.photoURLs[key]?<ProgressPhoto key={key} src={w.photoURLs[key]} alt={label}/>:null)}</div>}
 {w.coachComment&&<p className="journal-feedback">💬 {w.coachComment}</p>}
 <Link to={`/checkin/weekly?bilan=${encodeURIComponent(w.id)}`} className="native-open-link">Consulter ce bilan →</Link></article>)}</div></div></div>;
}
