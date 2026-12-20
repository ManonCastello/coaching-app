// src/pages/CoachDashboard.js
import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../firebase';
import { collection, getDocs, query, where, doc, getDoc, updateDoc } from 'firebase/firestore';
import { format } from 'date-fns';
import CoachToggle from '../components/CoachToggle';
import CoachInvitations from '../components/CoachInvitations';
import CoachOverview from '../components/CoachOverview';
import { readWeeklyEntries } from '../utils/weeklyEntries';
import {auditedMutationsEnabled} from '../components/AuditedCoachAction';

export default function CoachDashboard() {
  const { currentUser, logout, coachMode, switchMode } = useAuth();
  const navigate = useNavigate();
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [consultations, setConsultations] = useState([]);
  const [weeklyReviews, setWeeklyReviews] = useState({ items: [], loading: true, partial: false });
  const [loadError, setLoadError] = useState('');
  const [consultationError, setConsultationError] = useState(false);
  const [reload, setReload] = useState(0);
  const [loadedUid, setLoadedUid] = useState(null);

  const today = format(new Date(), 'yyyy-MM-dd');

  useEffect(() => {
    let active = true;
    setWeeklyReviews({ items: [], loading: true, partial: false });
    setLoading(true); setLoadError(''); setClients([]); setConsultations([]); setConsultationError(false);
    async function load() {
      try {
        const snap = await getDocs(query(collection(db, 'clients'), where('coachIds', 'array-contains', currentUser.uid)));
        const list = await Promise.all(snap.docs.map(async d => {
          try {
            const entry = await getDoc(doc(db, 'clients', d.id, 'dailyEntries', today));
            return {...d.data(), id: d.id, lastEntry: entry.exists() ? entry.data() : null, checkedInToday: entry.exists()};
          } catch { return {...d.data(), id: d.id, entryReadFailed: true, checkedInToday: false}; }
        }));
        if(!active) return;
        list.sort((a,b) => (a.firstName || '').localeCompare(b.firstName || '', 'fr'));
        setClients(list); setLoadedUid(currentUser.uid); setLoading(false);
        loadWeeklyReviews(list);
        try {
          const consultSnap = await getDocs(query(collection(db, 'consultations'), where('coachId', '==', currentUser.uid)));
          if(active) setConsultations(consultSnap.docs.map(d => ({...d.data(), id: d.id})).sort((a,b) => (b.updatedAt?.seconds || 0) - (a.updatedAt?.seconds || 0)).slice(0,10));
        } catch { if(active) setConsultationError(true); }
      } catch { if(active) {setLoadedUid(currentUser.uid); setLoadError('Impossible de charger tes élèves. Vérifie ta connexion et réessaie.'); setLoading(false);} }
    }
    async function loadWeeklyReviews(list) {
      const results = await Promise.allSettled(list.filter(client => !client.archived).map(async client => {
        const snapshot = await getDocs(collection(db, 'clients', client.id, 'weeklyEntries'));
        return readWeeklyEntries(snapshot)
          .filter(entry => entry.coachStatus !== 'done')
          .map(({ id, bilanDate }) => ({
            id, bilanDate, clientId: client.id,
            clientName: [client.firstName, client.lastName].filter(Boolean).join(' ') || 'Élève',
          }));
      }));
      if (!active) return;
      const items = results.flatMap(result => result.status === 'fulfilled' ? result.value : []);
      items.sort((a, b) => (b.bilanDate || '').localeCompare(a.bilanDate || ''));
      setWeeklyReviews({ items, loading: false, partial: results.some(result => result.status === 'rejected') });
    }

    if(currentUser) load();
    return () => {active = false;};
  }, [currentUser, today, reload]);

  async function unarchive(clientId) {
    await updateDoc(doc(db, 'clients', clientId), {archived: false});
    setReload(value => value + 1);
  }

  function handleToggle() {
    switchMode();
    navigate('/dashboard');
  }

  return <div className="app-shell coach-workspace-shell">
    <div className="top-nav"><Link to="/coach" className="top-nav-logo">⚜️ Fitlog</Link><div className="workspace-nav-actions"><CoachToggle mode={coachMode} onSwitch={handleToggle} /><button className="btn btn-ghost btn-sm" onClick={async () => {await logout(); navigate('/login');}}>Se déconnecter</button></div></div>
    <main className="page">
      {loading || loadedUid !== currentUser?.uid ? <div className="loading" role="status"><div className="spinner" /><span className="sr-only">Chargement des élèves</span></div> : loadError ? <div className="card" role="alert"><p>{loadError}</p><button className="btn btn-secondary" onClick={() => setReload(value => value + 1)}>Réessayer</button></div> : <CoachOverview weeklyReviews={weeklyReviews} clients={clients} consultations={consultations} currentUid={currentUser?.uid} onUnarchive={unarchive} consultationError={consultationError}>{auditedMutationsEnabled && <CoachInvitations />}</CoachOverview>}
    </main>
  </div>;
}
