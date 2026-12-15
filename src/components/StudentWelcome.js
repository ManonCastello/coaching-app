import React from 'react';
import {Link} from 'react-router-dom';

export default function StudentWelcome({hasJournal, submittedToday, bilanSource}) {
  return <section className="student-welcome" aria-label="Mon suivi">
    <div className="student-welcome-main"><span className="student-welcome-icon" aria-hidden="true">{hasJournal ? '✨' : '🌱'}</span><div><p className="journal-eyebrow">UN PAS APRÈS L’AUTRE</p><h1>{hasJournal ? 'Ton journal prend vie.' : 'Un moment pour toi.'}</h1><p>{hasJournal ? 'Merci d’avoir pris le temps de renseigner ta journée.' : 'Tes ressentis, tes repas, ton activité : chaque repère aide ta coach à t’accompagner.'}</p></div></div>
    <div className="student-actions"><Link className="btn btn-primary" to="/checkin/daily">{hasJournal ? 'Ouvrir mon journal' : 'Remplir mon journal'} <span aria-hidden="true">→</span></Link><Link className="btn btn-secondary" to="/progress">📈 Mes progrès</Link></div>
    <div className="student-weekly"><div><strong>📅 Mon bilan hebdomadaire</strong><p>{submittedToday ? bilanSource === 'server' ? 'Bilan du jour enregistré. Bravo pour ce point !' : 'Enregistrement en cours de vérification.' : 'Prends du recul sur ta semaine, au moment qui te convient.'}</p></div><Link to="/checkin/weekly">{submittedToday ? 'Consulter mon bilan' : 'Faire mon bilan'} <span aria-hidden="true">→</span></Link></div>
  </section>;
}
