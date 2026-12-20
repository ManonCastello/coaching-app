import React, {useMemo, useState} from 'react';
import {Link} from 'react-router-dom';

const normalized = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const offer = value => ['platinum', 'platinium'].includes(normalized(value)) ? '💎 Platinum' : normalized(value) === 'gold' ? '🥇 Gold' : 'Formule à préciser';

/** Presentation only: all data and permissions remain owned by the connected page. */
export default function CoachOverview({clients, consultations = [], currentUid, onUnarchive, children, consultationError, weeklyReviews}) {
  const [showAllReviews, setShowAllReviews] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('active');
  const [pendingId, setPendingId] = useState(null);
  const [error, setError] = useState('');
  const counts = useMemo(() => ({
    active: clients.filter(c => !c.archived).length,
    today: clients.filter(c => !c.archived && c.checkedInToday).length,
    missing: clients.filter(c => !c.archived && !c.checkedInToday && !c.entryReadFailed).length,
    archived: clients.filter(c => c.archived).length,
  }), [clients]);
  const visible = clients.filter(c => filter === 'archived' ? c.archived : !c.archived &&
    (filter === 'today' ? c.checkedInToday : filter === 'missing' ? !c.checkedInToday && !c.entryReadFailed : true))
    .filter(c => normalized(`${c.firstName || ''} ${c.lastName || ''}`).includes(normalized(search)));
  async function restore(id) {
    if(pendingId) return;
    setPendingId(id); setError('');
    try { await onUnarchive(id); }
    catch { setError('Le rétablissement de cette fiche n’a pas été confirmé. Actualise avant de réessayer.'); }
    finally { setPendingId(null); }
  }
  return <>
    <header className="workspace-heading">
      <div><p className="journal-eyebrow">MON ESPACE COACH</p><h1>Chaque élève compte <span aria-hidden="true">✨</span></h1><p>Un regard sur la journée, puis place à l’accompagnement.</p></div>
      <Link to="/coach/consultation/new" className="btn btn-primary workspace-action">＋ Nouvelle consultation</Link>
    </header>
    <div className="coach-overview-stats" aria-label="Vue d’ensemble des élèves">
      {[['active', '👥', 'Élèves actifs'], ['today', '✍️', 'Journaux aujourd’hui'], ['missing', '🌱', 'Pas encore renseignés']].map(([key, emoji, label]) =>
        <button key={key} className={`overview-stat ${filter === key ? 'is-selected' : ''}`} onClick={() => setFilter(key)} aria-pressed={filter === key}>
          <span aria-hidden="true">{emoji}</span><strong>{counts[key]}</strong><span>{label}</span>
        </button>)}
    </div>
    {weeklyReviews && <section className="card coach-weekly-reviews" aria-labelledby="weekly-reviews-title">
      <div className="journal-history-heading">
        <h2 id="weekly-reviews-title">Bilan à traiter</h2>
        {!weeklyReviews.loading && weeklyReviews.items.length > 0 && <span className="workspace-count">{weeklyReviews.items.length}{weeklyReviews.partial ? '+' : ''}</span>}
      </div>
      {weeklyReviews.loading && <p role="status">Recherche des bilans à traiter…</p>}
      {weeklyReviews.partial && <p role="status">Certains bilans sont indisponibles. Actualise la page pour réessayer.</p>}
      {!weeklyReviews.loading && !weeklyReviews.partial && weeklyReviews.items.length === 0 && <p>Aucun bilan à traiter.</p>}
      {(showAllReviews ? weeklyReviews.items : weeklyReviews.items.slice(0, 5)).map(review =>
        <Link key={JSON.stringify([review.clientId, review.id])} to={`/coach/client/${encodeURIComponent(review.clientId)}?bilan=${encodeURIComponent(review.id)}`} className="workspace-consultation">
          <span><strong>{review.clientName}</strong><small>{review.bilanDate ? `Bilan du ${new Date(review.bilanDate + 'T12:00:00').toLocaleDateString('fr-FR')}` : 'Bilan sans date'}</small></span>
          <span aria-hidden="true">→</span>
        </Link>)}
      {weeklyReviews.items.length > 5 && <button className="journal-text-button" aria-expanded={showAllReviews} onClick={() => setShowAllReviews(value => !value)}>
        {showAllReviews ? 'Voir moins de bilans' : 'Voir tous les bilans à traiter'}
      </button>}
    </section>}
    <section className="workspace-students" aria-labelledby="students-title">
      <div className="journal-history-heading"><h2 id="students-title">Mes élèves</h2><span className="workspace-count">{visible.length} fiche{visible.length !== 1 ? 's' : ''}</span></div>
      <div className="workspace-tools"><label className="workspace-search"><span className="sr-only">Rechercher un élève</span><input type="search" className="input" value={search} onChange={e => setSearch(e.target.value)} placeholder="Rechercher un prénom ou un nom…" /></label>
        <div className="journal-filters" aria-label="Filtrer les élèves">{[['active','Actifs'],['today','Journal rempli'],['missing','À compléter'],['archived','Archives']].map(([key,label]) => <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>)}</div>
      </div>
      {error && <p className="alert alert-error" role="alert">{error}</p>}
      <div className="workspace-client-grid">
        {visible.map(client => <article key={client.id} className="card workspace-client">
          <Link className="workspace-client-link" to={`/coach/client/${client.id}`}>
            <div className="workspace-client-top"><span className="workspace-avatar" aria-hidden="true">{client.firstName?.[0]}{client.lastName?.[0]}</span><div><h3>{client.firstName} {client.lastName}{client.id === currentUid && <small> · Moi</small>}</h3><div className="workspace-tags"><span>{offer(client.formule)}</span><span>{client.coachingMode === 'intuitif' ? '🌿 Intuitif' : '📊 Avec comptage'}</span></div></div></div>
            <div className="workspace-client-status"><span className={`workspace-status-dot ${client.checkedInToday ? 'is-filled' : ''}`} />{client.entryReadFailed ? 'Journal indisponible · à actualiser' : client.checkedInToday ? 'Journal du jour renseigné' : 'Pas encore de journal aujourd’hui'}</div>
            <div className="workspace-client-footer"><span>{client.lastEntry?.steps != null ? `👟 ${Number(client.lastEntry.steps).toLocaleString('fr-FR')} pas` : '👟 Pas non renseignés'}</span><strong>Ouvrir le dossier →</strong></div>
          </Link>
          {client.archived && <button className="btn btn-secondary btn-sm" disabled={!!pendingId} onClick={() => restore(client.id)}>{pendingId === client.id ? 'Rétablissement…' : 'Réactiver la fiche'}</button>}
        </article>)}
      </div>
      {!visible.length && <div className="card journal-empty"><span aria-hidden="true">🔎</span><h3>Aucune fiche dans cette sélection</h3><p>Essaie un autre nom ou un autre filtre.</p><button className="journal-text-button" onClick={() => {setSearch(''); setFilter('active');}}>Afficher tous les élèves actifs</button></div>}
    </section>
    <section className="workspace-secondary" aria-label="Outils coach">
      <details className="card workspace-consultations"><summary>📋 Consultations récentes <span>{consultations.length}</span></summary>
        {consultationError && <p role="alert">Les consultations n’ont pas pu être chargées. Actualise pour réessayer.</p>}
        {!consultationError && !consultations.length && <p>Aucune consultation pour le moment.</p>}
        {consultations.map(c => <Link key={c.id} to={`/coach/consultation/${c.id}`} className="workspace-consultation"><span><strong>{c.firstName || 'Prospect sans nom'} {c.lastName}</strong><small>{c.date} · {c.finalized ? 'Finalisée' : 'En cours'}</small></span><span aria-hidden="true">→</span></Link>)}
        <Link to="/coach/consultation/new" className="journal-text-button">＋ Créer une consultation</Link>
      </details>
      {children}
      <Link to="/privacy" className="workspace-privacy">🛡️ Mes données et confidentialité</Link>
    </section>
  </>;
}
