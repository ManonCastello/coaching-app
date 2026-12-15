import {PageHeading} from '../components/AppFrame';
// src/pages/ClientDashboard.js
import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../firebase';
import { doc, getDoc, collection, query, orderBy, limit, getDocs } from 'firebase/firestore';
import { format } from 'date-fns';
import { fr } from 'date-fns/locale';
import TabBar from '../components/TabBar';
import StudentWelcome from '../components/StudentWelcome';
import CoachToggle from '../components/CoachToggle';
import useWeeklyEntries from '../hooks/useWeeklyEntries';
import { wasSubmittedToday } from '../utils/weeklyEntries';
import CoachAuditHistory from '../components/CoachAuditHistory';
import { auditedMutationsEnabled } from '../components/AuditedCoachAction';
import {readValidatedEntry} from '../utils/validatedBalance';

export default function ClientDashboard() {
  const { currentUser, logout, userRole, coachMode, switchMode } = useAuth();
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);
  const [todayEntry, setTodayEntry] = useState(null);
  const [weekBalance, setWeekBalance] = useState(null);
  const [balancePending,setBalancePending]=useState(false);
  const [weekGoals, setWeekGoals] = useState(null);
  const [todayGoalChecks, setTodayGoalChecks] = useState(null);
  const [allEntries, setAllEntries] = useState([]);
  const [journalLimit, setJournalLimit] = useState(7);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('today');
  const [loadError, setLoadError] = useState('');
  const [reload, setReload] = useState(0);
  const [loadedUid, setLoadedUid] = useState(null);

  const today = format(new Date(), 'yyyy-MM-dd');
  const { entries: bilans, error: bilanError, source: bilanSource } = useWeeklyEntries(currentUser.uid);
  const submittedToday = wasSubmittedToday(bilans, today);
  const todayLabel = format(new Date(), "EEEE d MMMM yyyy", { locale: fr });

  useEffect(() => {
    let active = true;
    setLoading(true); setLoadError(''); setProfile(null); setTodayEntry(null); setTodayGoalChecks(null); setAllEntries([]); setWeekGoals(null); setWeekBalance(null); setBalancePending(false);
    async function loadData() {
    try {
      const profileDoc = await getDoc(doc(db, 'clients', currentUser.uid));
      if(!active) return;
      if (!profileDoc.exists()) return;
      const p = profileDoc.data();
      setProfile(p);

      const [todayDoc, entriesSnap, wgSnap] = await Promise.all([
        getDoc(doc(db, 'clients', currentUser.uid, 'dailyEntries', today)),
        getDocs(query(collection(db, 'clients', currentUser.uid, 'dailyEntries'), orderBy('date', 'desc'), limit(90))),
        getDocs(query(collection(db, 'clients', currentUser.uid, 'weekGoals'), orderBy('weekStart', 'desc'), limit(1))),
      ]);

      if(!active) return;
      if (todayDoc.exists()) {
        setTodayEntry(todayDoc.data());
        setTodayGoalChecks(todayDoc.data().goalChecks || null);
      }

      const entries = entriesSnap.docs.map(d => d.data());
      setAllEntries(entries);

      if (!wgSnap.empty) setWeekGoals(wgSnap.docs[0].data());

      if ((p.coachingMode || 'tracking') !== 'intuitif') {
        if(auditedMutationsEnabled){
          const last=await readValidatedEntry(currentUser.uid,{throughDay:today});
          if(!active) return;
          const pending=last?.balanceCalculation?.state==='pending';
          setBalancePending(pending);setWeekBalance(pending?null:Math.round(last?.dailyBalance??0));
        }else{
        const todayStr = format(new Date(), 'yyyy-MM-dd');
        const prevEntries = entries.filter(e => e.date !== todayStr);
        const lastLocked = prevEntries.find(e => e.locked && e.dailyBalance !== null && e.dailyBalance !== undefined);
        setWeekBalance(lastLocked ? Math.round(lastLocked.dailyBalance) : 0);
        }
      }
    } catch { if(active) setLoadError('Ton suivi n’a pas pu être chargé. Vérifie ta connexion et réessaie.'); }
    finally { if(active) {setLoadedUid(currentUser.uid); setLoading(false);} }
    }
    loadData();
    return () => {active = false;};
  }, [currentUser.uid, today, reload]);

  function handleToggle() { switchMode(); navigate('/coach'); }

  if (loading || loadedUid !== currentUser.uid) return <div className="app-shell student-workspace-shell"><div className="loading"><div className="spinner" /></div></div>;

  if(loadError) return <div className="app-shell student-workspace-shell"><div className="page"><div className="card" role="alert"><p>{loadError}</p><button className="btn btn-secondary" onClick={() => setReload(value => value + 1)}>Réessayer</button></div></div><TabBar /></div>;

  if (!profile) return (
    <div className="app-shell student-workspace-shell" style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '40px 24px', textAlign: 'center' }}>
      <div style={{ fontSize: 64, marginBottom: 20 }}>⚜️</div>
      <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700, marginBottom: 12 }}>Pas encore de profil élève</h2>
      <Link to="/register" style={{ textDecoration: 'none' }}>
        <button className="btn btn-primary">Créer mon profil élève</button>
      </Link>
      {userRole === 'coach' && (
        <button className="btn btn-ghost" style={{ marginTop: 12 }} onClick={handleToggle}>← Retour espace coach</button>
      )}
    </div>
  );

  const { targets } = profile;
  const todayCalories = todayEntry?.calories ?? null;
  const todaySteps = todayEntry?.steps ?? null;
  const todayWeight = todayEntry?.weight || null;
  const baseCalories = targets?.calories > 0 ? targets.calories : null;
  const caloriePct = baseCalories && todayCalories !== null ? Math.min(100, Math.max(0, Math.round((todayCalories / baseCalories) * 100))) : null;
  const stepPct = targets?.steps > 0 && todaySteps !== null ? Math.min(100, Math.max(0, Math.round((todaySteps / targets.steps) * 100))) : null;
  const balanceColor = weekBalance === null ? 'var(--text-muted)'
    : weekBalance > 200 ? 'var(--warning)'
    : weekBalance < -200 ? 'var(--danger)'
    : 'var(--success)';

  const TABS = [
    { key: 'today', label: "Aujourd'hui" },
    { key: 'objectives', label: 'Mes objectifs' },
  ];

  return (
    <div className="app-shell student-workspace-shell">
      <div className="top-nav">
        <div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'capitalize' }}>{todayLabel}</div>
          <div className="top-nav-title">Bonjour, {profile.firstName} 👋</div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {userRole === 'coach' && <CoachToggle mode={coachMode} onSwitch={handleToggle} />}
          <Link to="/profile" style={{ textDecoration: 'none' }}>
            <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'linear-gradient(135deg, var(--primary), var(--accent))', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontWeight: 700, fontSize: 13 }}>
              {profile.firstName?.[0]}{profile.lastName?.[0]}
            </div>
          </Link>
        </div>
      </div>

      <div className="page">
        <PageHeading eyebrow={todayLabel} title={`Bonjour ${profile.firstName || ''}`} description="Un pas à la fois."/>

        <StudentWelcome hasJournal={!!todayEntry} submittedToday={submittedToday} bilanSource={bilanSource} />
        {bilanError && <div className="card" role="alert">{bilanError}</div>}

        {/* Onglets */}
        <div style={{ display: 'flex', borderBottom: '2px solid var(--border-light)', marginBottom: 20 }}>
          {TABS.map(t => (
            <button key={t.key} onClick={() => setActiveTab(t.key)} style={{
              flex: 1, padding: '10px 0', border: 'none', background: 'none', cursor: 'pointer',
              fontFamily: 'var(--font-body)', fontSize: 14, fontWeight: activeTab === t.key ? 700 : 400,
              color: activeTab === t.key ? 'var(--primary)' : 'var(--text-muted)',
              borderBottom: activeTab === t.key ? '2px solid var(--primary)' : '2px solid transparent',
              marginBottom: -2, transition: 'all 0.15s',
            }}>{t.label}</button>
          ))}
        </div>

        {/* ══════════ ONGLET AUJOURD'HUI ══════════ */}
        {activeTab === 'today' && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 className="section-title" style={{ margin: 0 }}>Aujourd'hui</h2>
              {todayEntry && <Link to="/checkin/daily" style={{ textDecoration: 'none', fontSize: 13, color: 'var(--primary)', fontWeight: 600 }}>Modifier ✏️</Link>}
            </div>

            <div className="stat-grid" style={{ marginBottom: 20 }}>
              {(profile.coachingMode || 'tracking') !== 'intuitif' && (
                <div className="stat-card">
                  <div className="stat-label">Calories</div>
                  <div className="stat-value">{todayCalories === null ? '—' : Number(todayCalories).toLocaleString('fr-FR')}<span className="stat-unit">{baseCalories ? ` / ${Number(baseCalories).toLocaleString('fr-FR')}` : ' kcal'}</span></div>
                  {caloriePct !== null && <div className="progress-bar" role="progressbar" aria-label="Calories renseignées" aria-valuenow={caloriePct} aria-valuemin={0} aria-valuemax={100} style={{ marginTop: 8 }}><div className="progress-fill" style={{ width: `${caloriePct}%` }} /></div>}
                </div>
              )}
              <div className="stat-card">
                <div className="stat-label">Pas</div>
                <div className="stat-value">{todaySteps === null ? '—' : Number(todaySteps).toLocaleString('fr-FR')}<span className="stat-unit">{targets?.steps > 0 ? ` / ${Number(targets.steps).toLocaleString('fr-FR')}` : ' pas'}</span></div>
                {stepPct !== null && <div className="progress-bar" role="progressbar" aria-label="Pas renseignés" aria-valuenow={stepPct} aria-valuemin={0} aria-valuemax={100} style={{ marginTop: 8 }}><div className="progress-fill" style={{ width: `${stepPct}%` }} /></div>}
              </div>
              <div className="stat-card">
                <div className="stat-label">⚖️ Poids du jour</div>
                <div className="stat-value" style={{ color: 'var(--primary)' }}>{todayWeight || '—'}<span className="stat-unit">kg</span></div>
              </div>
              <div className="stat-card"><div className="stat-label">😴 Sommeil</div><div className="stat-value">{todayEntry?.sleep != null && todayEntry.sleep !== '' ? Number(todayEntry.sleep).toLocaleString('fr-FR', {maximumFractionDigits: 1}) : '—'}<span className="stat-unit"> h</span></div></div>
              {(profile.coachingMode || 'tracking') !== 'intuitif' && (weekBalance !== null||balancePending) && (
                <div className="stat-card student-balance-card">
                  <div className="stat-label">{auditedMutationsEnabled?'Solde validé':'Balance semaine'}</div>
                  <div className="stat-value" style={{ color: balanceColor, fontSize: 20 }}>
                    {balancePending?'En attente':<>{weekBalance > 0 ? '+' : ''}{weekBalance}<span className="stat-unit">kcal</span></>}
                  </div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 3 }}>
                    {balancePending?'Une journée précédente a été rouverte.':weekBalance > 200 ? 'Au-dessus' : weekBalance < -200 ? 'En dessous' : '✅ Dans la cible'}
                  </div>
                </div>
              )}
            </div>

            {/* Objectifs de la semaine */}
            {weekGoals?.goals?.some(g => g.active) && (
              <>
                <h2 className="section-title">Objectifs de la semaine</h2>
                <div className="card" style={{ marginBottom: 20 }}>
                  {weekGoals.goals.filter(g => g.active).map((goal, i, arr) => {
                    let label = '', status = '';
                    if (goal.key === 'protein') {
                      const meals = ['morning', 'lunch', 'dinner'];
                      if (goal.includeSnack) meals.push('snack');
                      const done = meals.filter(m => todayGoalChecks?.protein?.[m]).length;
                      label = '🥩 Protéines ≥ 30g';
                      status = `${done}/${meals.length} repas`;
                    } else if (goal.key === 'vegetables') {
                      const done = ['lunch','dinner'].filter(m => todayGoalChecks?.vegetables?.[m]).length;
                      label = '🥦 Légumes ≥ 250g';
                      status = `${done}/2 repas`;
                    } else if (goal.key === 'fruits') {
                      label = '🍎 2 fruits min.';
                      status = todayGoalChecks?.fruits?.done ? 'Atteint ✅' : 'Pas encore';
                    } else if (goal.key === 'junkfood') {
                      const cal = todayGoalChecks?.junkfood?.calories;
                      label = `🍕 Aliments plaisir (max ${goal.maxCalories || 300} kcal)`;
                      status = cal ? `${cal} kcal` : 'Non renseigné';
                    }
                    return (
                      <div key={goal.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: i < arr.length - 1 ? '1px solid var(--border-light)' : 'none' }}>
                        <span style={{ fontSize: 13, fontWeight: 600 }}>{label}</span>
                        <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-muted)' }}>{status}</span>
                      </div>
                    );
                  })}
                  <div style={{ marginTop: 12, textAlign: 'center' }}>
                    <a href="/checkin/daily" style={{ fontSize: 13, color: 'var(--primary)', fontWeight: 600, textDecoration: 'none' }}>✏️ Remplir mon journal →</a>
                  </div>
                </div>
              </>
            )}

            {/* Journal */}
            {allEntries.length > 0 && (
              <>
                <h2 className="section-title">Mon journal</h2>
                <div className="card" style={{ marginBottom: 20 }}>
                  {allEntries.slice(0, journalLimit).map((entry, i) => (
                    <div key={entry.date} style={{ padding: '12px 0', borderBottom: i < Math.min(journalLimit, allEntries.length) - 1 ? '1px solid var(--border-light)' : 'none' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <div style={{ fontWeight: 700, fontSize: 13, textTransform: 'capitalize' }}>
                          {new Date(entry.date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'short' })}
                        </div>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          {entry.menstruation && <span title="Règles">🩸</span>}
                          {entry.didProgramSession === true && <span style={{ fontSize: 11, background: 'var(--success-light)', color: 'var(--success)', padding: '2px 7px', borderRadius: 100, fontWeight: 600 }}>🏋️ Séance</span>}
                          {entry.didProgramSession === false && <span style={{ fontSize: 11, background: 'var(--danger-light)', color: 'var(--danger)', padding: '2px 7px', borderRadius: 100, fontWeight: 600 }}>❌ Séance</span>}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                        {entry.weight && <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>⚖️ <strong>{entry.weight} kg</strong></span>}
                        {entry.steps > 0 && <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>👟 <strong>{(+entry.steps).toLocaleString()}</strong> pas</span>}
                        {profile.coachingMode !== 'intuitif' && entry.calories > 0 && <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>🔥 <strong>{entry.calories}</strong> kcal</span>}
                        {entry.sleep && <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>😴 <strong>{entry.sleep}h</strong></span>}
                        {entry.extraActivity && <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>🏃 {entry.extraActivity}</span>}
                      </div>
                      {profile.coachingMode !== 'intuitif' && (entry.protein > 0 || entry.carbs > 0 || entry.fat > 0) && (
                        <div style={{ display: 'flex', gap: 8, marginTop: 5, flexWrap: 'wrap' }}>
                          {entry.protein > 0 && <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 100, background: '#FEF3C7', color: '#92400E', fontWeight: 600 }}>🥩 {entry.protein}g{profile.targets?.protein > 0 ? ` / ${profile.targets.protein}g` : ''}</span>}
                          {entry.carbs > 0 && <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 100, background: '#EFF6FF', color: '#1D4ED8', fontWeight: 600 }}>🌾 {entry.carbs}g{profile.targets?.carbs > 0 ? ` / ${profile.targets.carbs}g` : ''}</span>}
                          {entry.fat > 0 && <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 100, background: '#F0FDF4', color: '#15803D', fontWeight: 600 }}>🥑 {entry.fat}g{profile.targets?.fat > 0 ? ` / ${profile.targets.fat}g` : ''}</span>}
                        </div>
                      )}
                      {entry.goalChecks && Object.keys(entry.goalChecks).length > 0 && (
                        <div style={{ display: 'flex', gap: 5, marginTop: 5, flexWrap: 'wrap' }}>
                          {entry.goalChecks.protein && ['morning','lunch','dinner','snack'].map(m => entry.goalChecks.protein[m] && (
                            <span key={m} style={{ fontSize: 10, background: 'var(--success-light)', color: 'var(--success)', padding: '2px 6px', borderRadius: 100, fontWeight: 600 }}>
                              🥩 {m === 'morning' ? 'Matin' : m === 'lunch' ? 'Midi' : m === 'dinner' ? 'Soir' : 'Collation'}
                            </span>
                          ))}
                          {entry.goalChecks.vegetables?.lunch && <span style={{ fontSize: 10, background: 'var(--success-light)', color: 'var(--success)', padding: '2px 6px', borderRadius: 100, fontWeight: 600 }}>🥦 Midi</span>}
                          {entry.goalChecks.vegetables?.dinner && <span style={{ fontSize: 10, background: 'var(--success-light)', color: 'var(--success)', padding: '2px 6px', borderRadius: 100, fontWeight: 600 }}>🥦 Soir</span>}
                          {entry.goalChecks.fruits?.done && <span style={{ fontSize: 10, background: 'var(--success-light)', color: 'var(--success)', padding: '2px 6px', borderRadius: 100, fontWeight: 600 }}>🍎 Fruits ✅</span>}
                        </div>
                      )}
                      {entry.notes && <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6, fontStyle: 'italic' }}>"{entry.notes}"</p>}
                    </div>
                  ))}
                  {allEntries.length > journalLimit && (
                    <button onClick={() => setJournalLimit(l => l + 14)} style={{ width: '100%', padding: '12px', marginTop: 8, background: 'none', border: 'none', color: 'var(--primary)', fontWeight: 700, fontSize: 13, cursor: 'pointer', fontFamily: 'var(--font-body)' }}>
                      Voir plus ({allEntries.length - journalLimit} entrées) ↓
                    </button>
                  )}
                </div>
              </>
            )}

            <button className="btn btn-ghost" onClick={async () => { await logout(); navigate('/login'); }} style={{ marginBottom: 16 }}>
              Se déconnecter
            </button>
          </>
        )}

        {/* ══════════ ONGLET MES OBJECTIFS ══════════ */}
        {activeTab === 'objectives' && (
          <>
            {/* Calories & macros */}
            <h2 className="section-title">Mes objectifs</h2>
            <div className="card" style={{ marginBottom: 20 }}>
              {[
                ...(profile.coachingMode !== 'intuitif' ? [
                  { icon: '🔥', label: 'Calories cibles', value: `${targets?.calories || '—'} kcal`, color: 'var(--primary)' },
                  { icon: '🥩', label: 'Protéines', value: `${targets?.protein || '—'} g`, color: '#F59E0B' },
                  { icon: '🌾', label: 'Glucides', value: `${targets?.carbs || '—'} g`, color: '#EC4899' },
                  { icon: '🥑', label: 'Lipides', value: `${targets?.fat || '—'} g`, color: '#7C3AED' },
                ] : []),
                { icon: '👟', label: 'Pas / jour', value: targets?.steps != null ? Number(targets.steps).toLocaleString('fr-FR') : '—', color: 'var(--success)' },
                { icon: '🏋️', label: 'Séances / semaine', value: targets?.sessionsPerWeek ?? '—', color: 'var(--primary)' },
              ].map(t => (
                <div key={t.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid var(--border-light)' }}>
                  <span style={{ fontSize: 14, color: 'var(--text-muted)' }}>{t.icon} {t.label}</span>
                  <span style={{ fontWeight: 700, color: t.color }}>{t.value}</span>
                </div>
              ))}
            </div>

            {/* Répartition conseillée */}
            {profile.coachingMode !== 'intuitif' && targets?.calories > 0 && (
              <div className="card" style={{ marginBottom: 20 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.07em', marginBottom: 12 }}>RÉPARTITION CONSEILLÉE POUR TOI</div>
                {[
                  { label: '🌅 Matin', r: 0.25 },
                  { label: '☀️ Midi', r: 0.35 },
                  { label: '🌙 Soir', r: 0.30 },
                  { label: '🍎 Collation', r: 0.10 },
                ].map(m => (
                  <div key={m.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', marginBottom: 6, border: '1px solid var(--border-light)', borderRadius: 10, background: 'var(--bg)' }}>
                    <span style={{ fontSize: 14, fontWeight: 600 }}>{m.label}</span>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ fontSize: 14, fontWeight: 700 }}>~{Math.round(targets.calories * m.r)} kcal</span>
                      {targets.protein > 0 && <div style={{ fontSize: 12, fontWeight: 700, color: '#E8906A' }}>{Math.round(targets.protein * m.r)}g protéines</div>}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Assiette type */}
            <div className="card" style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.07em', marginBottom: 12 }}>L'ASSIETTE TYPE</div>
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 16 }}>
                <svg width="180" height="180" viewBox="0 0 180 180">
                  <circle cx="90" cy="90" r="88" fill="#fafaf8" stroke="#ccc9c0" strokeWidth="5"/>
                  <circle cx="90" cy="90" r="80" fill="#fafaf8" stroke="#e8e3dc" strokeWidth="1"/>
                  <path d="M90,90 L90,10 A80,80 0 0,1 90,170 Z" fill="#82C97E"/>
                  <path d="M90,90 L90,170 A80,80 0 0,1 10,90 Z" fill="#E8C56A"/>
                  <path d="M90,90 L10,90 A80,80 0 0,1 90,10 Z" fill="#E8906A"/>
                  <circle cx="90" cy="90" r="22" fill="#9B8FD4" stroke="#fafaf8" strokeWidth="2"/>
                  <text x="90" y="90" textAnchor="middle" dominantBaseline="central" fontSize="18">🥑</text>
                  <text x="133" y="90" textAnchor="middle" dominantBaseline="central" fontSize="22">🥦</text>
                  <text x="57" y="133" textAnchor="middle" dominantBaseline="central" fontSize="22">🌾</text>
                  <text x="57" y="47" textAnchor="middle" dominantBaseline="central" fontSize="22">🥩</text>
                </svg>
              </div>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.07em', marginBottom: 8 }}>LÉGENDE</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                {[
                  { color: '#E8906A', emoji: '🥩', label: 'Protéines', part: "¼ de l'assiette" },
                  { color: '#82C97E', emoji: '🥦', label: 'Légumes', part: "½ de l'assiette" },
                  { color: '#E8C56A', emoji: '🌾', label: 'Glucides', part: "¼ de l'assiette" },
                  { color: '#9B8FD4', emoji: '🥑', label: 'Lipides', part: 'petite quantité' },
                ].map(item => (
                  <div key={item.label} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ width: 28, height: 28, borderRadius: 6, background: item.color, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>{item.emoji}</div>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>{item.label}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{item.part}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

      </div>
      {auditedMutationsEnabled && <div className="page">
        <CoachAuditHistory clientId={currentUser.uid} audience="student" hideValues={profile.coachingMode === 'intuitif'} />
      </div>}
      <TabBar />
    </div>
  );
}
