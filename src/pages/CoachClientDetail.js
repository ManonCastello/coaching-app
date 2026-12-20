import {validSplit} from '../utils/mealComposition';
// src/pages/CoachClientDetail.js
import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../firebase';
import { getDocsFromServer, doc, getDoc, updateDoc, deleteDoc, collection, query, orderBy, limit, getDocs, setDoc, serverTimestamp } from 'firebase/firestore';
import { format, startOfWeek, subDays } from 'date-fns';
import { fr } from 'date-fns/locale';
import { LineChart, Line, BarChart, Bar, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from 'recharts';
import { calculateBMR, calculateTDEE, calculateAgeFromDOB, FORMULES, WEEK_DAYS } from '../utils/calculations';
import PhotoViewer from '../components/PhotoViewer';
import { summarizeWeeklyDays, summarizeWeeklySteps } from '../utils/weeklyEntries';
import useWeeklyEntries from '../hooks/useWeeklyEntries';
import AuditedCoachAction, {auditedMutationsEnabled} from '../components/AuditedCoachAction';
import CoachJournal from '../components/CoachJournal';
import {readValidatedEntry} from '../utils/validatedBalance';
import ProgressPhoto from '../components/ProgressPhoto';
import {privatePhotosEnabled,uploadPrivatePhoto} from '../utils/privatePhotos';

export default function CoachClientDetail() {
  const { currentUser } = useAuth();
  const { clientId } = useParams();
  const navigate = useNavigate();
  const [client, setClient] = useState(null);
  const [auditRequest, setAuditRequest] = useState(null);
  const [entries, setEntries] = useState([]);
  const journalRefreshScope=React.useRef(null),journalRefreshSequence=React.useRef(0);
  journalRefreshScope.current=`${currentUser?.uid||''}/${clientId}`;
  const { entries: weeklyEntries, setEntries: setWeeklyEntries, error: weeklyError,
    loading: weeklyLoading, refreshing: weeklyRefreshing, source: weeklySource,
    syncedAt: weeklySyncedAt, refresh: refreshWeekly } = useWeeklyEntries(clientId);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [editTargets, setEditTargets] = useState(false);
  const [targetsValidFrom, setTargetsValidFrom] = useState('');
  const [targetsValidTo, setTargetsValidTo] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [targets, setTargets] = useState({});
  const [searchParams] = useSearchParams();
  const linkedWeeklyId = searchParams.get('bilan');
  const [activeTab, setActiveTab] = useState(linkedWeeklyId ? 'bilans' : 'overview');
  useEffect(() => {
    if (linkedWeeklyId) setActiveTab('bilans');
  }, [linkedWeeklyId]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [photoViewer, setPhotoViewer] = useState(null); // { photoURLs, slot }
  const [editInfo, setEditInfo] = useState(false);
  const [editNotes, setEditNotes] = useState(false);
  const [notesForm, setNotesForm] = useState('');
  const [editBalance, setEditBalance] = useState(false);
  const [balanceInput, setBalanceInput] = useState('');
  const [validatedEntry,setValidatedEntry]=useState(null);
  const [editingCoachComment, setEditingCoachComment] = useState(null);
  const [coachCommentForm, setCoachCommentForm] = useState('');
  const [infoForm, setInfoForm] = useState({});
  function setI(key, val) { setInfoForm(p => ({ ...p, [key]: val })); }
  // Données de départ
  const [editStartData, setEditStartData] = useState(false);
  const [vueTab, setVueTab] = useState('stats'); // 'stats' | 'infos'
  const [startForm, setStartForm] = useState({ weight: '', waist: '', hips: '', glutes: '', thighs: '', arms: '' });
  const [startPhotos, setStartPhotos] = useState({ face: null, profile: null, back: null });
  const [uploadingSlot, setUploadingSlot] = useState(null);
  const fileRefs = { face: React.useRef(), profile: React.useRef(), back: React.useRef() };
  // Rappel + bilan day
  const [editReminder, setEditReminder] = useState(false);
  const [editBilanDay, setEditBilanDay] = useState(false);
  const [reminderHour, setReminderHour] = useState('20');
  const [reminderMin, setReminderMin] = useState('00');
  const [bilanDay, setBilanDay] = useState(1);
  const [editCoaching, setEditCoaching] = useState(false);
  const [coachingForm, setCoachingForm] = useState({ coachingStartDate: '', coachingEndDate: '', firstPaymentDate: '', lastPaymentDate: '', coachingDuration: '3m' });
  const [weekGoals, setWeekGoals] = useState(null);
  const [clientConsultation, setClientConsultation] = useState(null);
  const [savingGoals, setSavingGoals] = useState(false);
  const [mealSplit, setMealSplit] = useState({ morning: 30, lunch: 40, dinner: 30, snack: 0 });
  const [hasSnack, setHasSnack] = useState(false);
  const [savingMealSplit, setSavingMealSplit] = useState(false);
  const [mealSplitError,setMealSplitError]=useState('');
  const [customFoods, setCustomFoods] = useState({ protein: [], carbs: [], fat: [] });
  const [newFood, setNewFood] = useState({ macro: 'protein', name: '', unit: 'g', gramsPerUnit: 100, protPer100g: '', carbsPer100g: '', fatPer100g: '', visual: '', emoji: '🍽️' });
  const [showAddFood, setShowAddFood] = useState(false);
  const [goalsForm, setGoalsForm] = useState({
    protein: { active: false, includeSnack: false },
    vegetables: { active: false },
    fruits: { active: false },
    junkfood: { active: false, maxCalories: 300 },
  });


  function setT(key, val) { setTargets(p => ({ ...p, [key]: val })); }

  useEffect(() => {
    async function load() {
      setLoading(true);
      setClient(null);
      setLoadError('');
      try {
        const clientDoc = await getDoc(doc(db, 'clients', clientId));
        if (clientDoc.exists()) {
          const data = clientDoc.data();
          setClient(data);
          setTargets(data.targets || {});
          setInfoForm({ firstName: data.firstName, lastName: data.lastName, dob: data.dob || '', profession: data.profession || '', weight: data.weight, height: data.height, sex: data.sex, activityLevel: data.activityLevel, goal: data.goal });
          setMealSplit(data.mealSplit || { morning: 30, lunch: 40, dinner: 30, snack: 0 });
          setHasSnack(!!(data.mealSplit?.snack > 0));
          setCustomFoods(data.customFoods || { protein: [], carbs: [], fat: [] });
          setStartForm({ weight: data.startWeight || data.weight || '', waist: data.startMeasurements?.waist || '', hips: data.startMeasurements?.hips || '', glutes: data.startMeasurements?.glutes || '', thighs: data.startMeasurements?.thighs || '', arms: data.startMeasurements?.arms || '' });
          setStartPhotos(data.startPhotos || { face: null, profile: null, back: null });
          const [h, m] = (data.reminderTime || '20:00').split(':');
          setReminderHour(h); setReminderMin(m);
          setBilanDay(data.weeklyBilanDay ?? 1);
          setNotesForm(data.coachNotes || '');
          setCoachingForm({
            coachingStartDate: data.coachingStartDate || '',
            coachingEndDate: data.coachingEndDate || '',
            firstPaymentDate: data.firstPaymentDate || '',
            lastPaymentDate: data.lastPaymentDate || '',
            coachingDuration: data.coachingDuration || '3m',
          });
        }
        const dailyQ = query(collection(db, 'clients', clientId, 'dailyEntries'), orderBy('date', 'desc'), limit(30));
        const dailySnap = await getDocs(dailyQ);
        setEntries(dailySnap.docs.map(d => d.data()).reverse());
        if(auditedMutationsEnabled)setValidatedEntry(await readValidatedEntry(clientId,{throughDay:format(new Date(),'yyyy-MM-dd')}));
        // Charger objectifs hebdo
        const wgQ = query(collection(db, 'clients', clientId, 'weekGoals'), orderBy('weekStart', 'desc'), limit(1));
        const wgSnap = await getDocs(wgQ);
        if (!wgSnap.empty) {
          const wgData = wgSnap.docs[0].data();
          setWeekGoals(wgData);
          // Pré-remplir le formulaire avec les derniers objectifs
          const gf = {};
          (wgData.goals || []).forEach(g => { gf[g.key] = { ...g }; });
          if (Object.keys(gf).length) setGoalsForm(prev => ({ ...prev, ...gf }));
        }
        // Charger la consultation attachée à ce client
        const { collection: colC, query: qC, where: whereC, getDocs: gdC } = await import('firebase/firestore');
        const consultQ = qC(colC(db, 'consultations'), whereC('coachId', '==', currentUser.uid));
        const consultSnap = await gdC(consultQ);
        const attachedConsultation = consultSnap.docs
          .map(item => item.data())
          .find(item => item.attachedClientId === clientId);
        if (attachedConsultation) setClientConsultation(attachedConsultation);
      } catch (error) {
        console.error('Impossible de charger la fiche', error);
        setLoadError('La fiche n’a pas pu être chargée complètement. Vérifie ta connexion et tes droits d’accès.');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [clientId, currentUser]);

  async function saveTargets() {
    if (!targetsValidFrom) { alert('Merci de saisir une date de début.'); return; }
    setSaving(true);
    try {
      const newTargets = {
        calories: +targets.calories || 0,
        protein: +targets.protein || 0,
        fat: +targets.fat || 0,
        carbs: +targets.carbs || 0,
        steps: +targets.steps || 10000,
        sleep: +targets.sleep || 8,
        sessionsPerWeek: +targets.sessionsPerWeek || 3,
        kcalPer1000Steps: +targets.kcalPer1000Steps || 20,
        sessionCalorieDeficit: +targets.sessionCalorieDeficit || 300,
      };
      if (auditedMutationsEnabled) {
        setAuditRequest({action: 'setTargets', clientId, expectedRevision: client.auditRevision || 0,
          patch: newTargets, validFrom: targetsValidFrom, validTo: targetsValidTo || null});
        return;
      }
      // Save current targets on the client doc
      await updateDoc(doc(db, 'clients', clientId), { targets: newTargets });
      // Save period to targetsHistory keyed by validFrom date
      const { setDoc, serverTimestamp } = await import('firebase/firestore');
      await setDoc(doc(db, 'clients', clientId, 'targetsHistory', targetsValidFrom), {
        ...newTargets,
        validFrom: targetsValidFrom,
        validTo: targetsValidTo || null,
        updatedAt: serverTimestamp(),
      });
      setClient(p => ({ ...p, targets: newTargets }));
      setEditTargets(false); setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch(e) { console.error(e); } finally { setSaving(false); }
  }

  async function saveFormule(formule) {
    await updateDoc(doc(db, 'clients', clientId), { formule });
    setClient(p => ({ ...p, formule }));
    setSaved(true); setTimeout(() => setSaved(false), 2000);
  }


  async function recalculerBalances() {
    setSaving(true);
    try {
      const { getTargetsForDate, clearTargetsCache } = await import('../utils/getTargetsForDate');
      const { collection, query, orderBy, getDocs, setDoc, serverTimestamp } = await import('firebase/firestore');
      clearTargetsCache(clientId);
      const q = query(collection(db, 'clients', clientId, 'dailyEntries'), orderBy('date', 'asc'));
      const snap = await getDocs(q);
      const lockedEntries = snap.docs.map(d => ({ id: d.id, ref: d.ref, ...d.data() })).filter(e => e.locked && e.calories);
      for (const e of lockedEntries) {
        const t = await getTargetsForDate(clientId, e.date, client.targets || {});
        const stepBonus = Math.round(((e.steps || 0) - (t.steps || 10000)) / 1000 * (t.kcalPer1000Steps || 20));
        const sessionDef = e.didProgramSession === false ? -(t.sessionCalorieDeficit || 300) : 0;
        const extraCal = e.extraActivityCal || 0;
        const dailyTarget = (t.calories || 2000) + stepBonus + extraCal + sessionDef;
        const dailyBalance = e.calories - dailyTarget;
        await setDoc(e.ref, { dailyTarget, dailyBalance, lockedAt: serverTimestamp() }, { merge: true });
      }
      setSaved(true); setTimeout(() => setSaved(false), 2000);
      window.location.reload();
    } catch(e) { console.error(e); }
    setSaving(false);
  }

  async function refreshJournal() {
    const scope=journalRefreshScope.current,sequence=++journalRefreshSequence.current;
    const [snapshot,last] = await Promise.all([
      getDocsFromServer(query(collection(db,'clients',clientId,'dailyEntries'),orderBy('date','desc'),limit(30))),
      readValidatedEntry(clientId,{throughDay:format(new Date(),'yyyy-MM-dd')})
    ]);
    if(journalRefreshScope.current!==scope||journalRefreshSequence.current!==sequence)return;
    setEntries(snapshot.docs.map(item=>item.data()).reverse());
    setValidatedEntry(last);
  }

  async function saveCoaching() {
    setSaving(true);
    try {
      await updateDoc(doc(db, 'clients', clientId), {
        coachingStartDate: coachingForm.coachingStartDate || null,
        coachingEndDate: coachingForm.coachingEndDate || null,
        firstPaymentDate: coachingForm.firstPaymentDate || null,
        lastPaymentDate: coachingForm.lastPaymentDate || null,
        coachingDuration: coachingForm.coachingDuration,
      });
      setClient(p => ({ ...p, ...coachingForm }));
      setEditCoaching(false); setSaved(true); setTimeout(() => setSaved(false), 2000);
    } catch(e) { console.error(e); }
    setSaving(false);
  }

  function prolongerCoaching(duree) {
    const base = client.coachingEndDate ? new Date(client.coachingEndDate) : new Date();
    const mois = duree === '3m' ? 3 : duree === '6m' ? 6 : 12;
    const newEnd = new Date(base);
    newEnd.setMonth(newEnd.getMonth() + mois);
    const newEndStr = newEnd.toISOString().split('T')[0];
    const today = new Date().toISOString().split('T')[0];
    setCoachingForm(p => ({ ...p, coachingEndDate: newEndStr, lastPaymentDate: today, coachingDuration: duree }));
    setEditCoaching(true);
  }

  async function resetWeekBalance() {
    if(auditedMutationsEnabled){
      try{
        const last=await readValidatedEntry(clientId,{throughDay:format(new Date(),'yyyy-MM-dd')});
        if(!last){alert('Aucune journée validée trouvée.');return;}
        setAuditRequest({action:'resetBalance',clientId,day:last.date,expectedRevision:last.auditRevision??0});
      }catch{alert('Le solde n’a pas pu être chargé. Vérifie ta connexion avant de réessayer.');}
      return;
    }
    if (!auditedMutationsEnabled && !window.confirm('Remettre la balance à zéro ?')) return;
    const { collection, query, orderBy, limit, getDocs, doc: d, setDoc: sd, serverTimestamp: st } = await import('firebase/firestore');
    const q = query(collection(db, 'clients', clientId, 'dailyEntries'), orderBy('date', 'desc'), limit(14));
    const snap = await getDocs(q);
    const today = new Date().toISOString().split('T')[0];
    const entries = snap.docs.map(doc => ({ ref: doc.ref, ...doc.data() }));
    const lastLocked = entries.find(e => e.locked && e.date !== today);
    if (!lastLocked) {
      alert('Aucun jour verrouillé trouvé.');
      return;
    }
    await sd(lastLocked.ref, { dailyBalance: 0 }, { merge: true });
    setEntries(prev => prev.map(e => e.date === lastLocked.date ? { ...e, dailyBalance: 0 } : e));
    setSaved(true); setTimeout(() => setSaved(false), 2000);
  }


  async function saveInfo() {
    setSaving(true);
    try {
      const { calculateAgeFromDOB, calculateBMR, calculateTDEE } = await import('../utils/calculations');
      const age = calculateAgeFromDOB(infoForm.dob);
      const bmr = calculateBMR({ weight: +infoForm.weight, height: +infoForm.height, age, sex: infoForm.sex });
      const tdee = calculateTDEE({ bmr, activityLevel: infoForm.activityLevel });
      await updateDoc(doc(db, 'clients', clientId), {
        firstName: infoForm.firstName,
        lastName: infoForm.lastName,
        dob: infoForm.dob,
        profession: infoForm.profession,
        weight: +infoForm.weight,
        height: +infoForm.height,
        sex: infoForm.sex,
        activityLevel: infoForm.activityLevel,
        goal: infoForm.goal,
        bmr, tdee,
      });
      setClient(p => ({ ...p, ...infoForm, bmr, tdee }));
      setEditInfo(false);
      setSaved(true); setTimeout(() => setSaved(false), 2000);
    } catch(e) { console.error(e); }
    setSaving(false);
  }

  async function uploadStartPhoto(file, slot) {
    if(privatePhotosEnabled)return uploadPrivatePhoto(file,{clientId,category:'initial'});
    const CLOUD = 'dduaqnygn'; const PRESET = 'fitlog_photos';
    const ln = (client?.lastName || 'client').toLowerCase().replace(/\s/g, '_');
    const fn = (client?.firstName || '').toLowerCase().replace(/\s/g, '_');
    const publicId = `fitlog/start/${fn}_${ln}_start_${slot}_${Date.now()}`;
    const formData = new FormData();
    formData.append('file', file); formData.append('upload_preset', PRESET); formData.append('public_id', publicId);
    const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD}/image/upload`, { method: 'POST', body: formData });
    const data = await res.json();
    if (data.secure_url) return data.secure_url;
    throw new Error('Upload failed');
  }

  async function handleStartPhotoSelect(slot, file) {
    if (!file) return;
    const previous=startPhotos[slot];
    const reader = new FileReader();
    reader.onload = e => setStartPhotos(p => ({ ...p, [slot]: e.target.result }));
    if(!privatePhotosEnabled)reader.readAsDataURL(file);
    setUploadingSlot(slot);
    try { const url = await uploadStartPhoto(file, slot); setStartPhotos(p => ({ ...p, [slot]: url })); }
    catch (e) { setStartPhotos(p=>({...p,[slot]:previous}));alert(e.message||'La photo n’a pas été enregistrée. Réessaie.'); }
    setUploadingSlot(null);
  }

  async function saveStartData() {
    const startMeasurements = {
      waist: startForm.waist ? +startForm.waist : null,
      hips: startForm.hips ? +startForm.hips : null,
      glutes: startForm.glutes ? +startForm.glutes : null,
      thighs: startForm.thighs ? +startForm.thighs : null,
      arms: startForm.arms ? +startForm.arms : null,
    };
    await updateDoc(doc(db, 'clients', clientId), { startWeight: startForm.weight ? +startForm.weight : null, startMeasurements, startPhotos });
    setClient(p => ({ ...p, startWeight: +startForm.weight, startMeasurements, startPhotos }));
    setEditStartData(false); setSaved(true); setTimeout(() => setSaved(false), 2000);
  }

  async function saveMealSplit() {
    setMealSplitError('');
    const split={...mealSplit,snack:hasSnack?(mealSplit.snack||10):0};
    if(!validSplit(split)){setMealSplitError('La répartition doit totaliser 100 %. Ajuste les repas avant d’enregistrer.');return;}
    setSavingMealSplit(true);
    try{await updateDoc(doc(db,'clients',clientId),{mealSplit:split,hasSnack});setClient(p=>({...p,mealSplit:split,hasSnack}));setSaved(true);setTimeout(()=>setSaved(false),2000);}
    catch{setMealSplitError('La répartition n’a pas pu être enregistrée. Réessaie.');}
    finally{setSavingMealSplit(false);}
  }

  async function saveCustomFood() {
    const macro = newFood.macro;
    const food = { ...newFood };
    delete food.macro;
    const updated = { ...customFoods, [macro]: [...(customFoods[macro] || []), food] };
    setCustomFoods(updated);
    await updateDoc(doc(db, 'clients', clientId), { customFoods: updated });
    setNewFood({ macro: 'protein', name: '', unit: 'g', gramsPerUnit: 100, protPer100g: '', carbsPer100g: '', fatPer100g: '', visual: '', emoji: '🍽️' });
    setShowAddFood(false); setSaved(true); setTimeout(() => setSaved(false), 2000);
  }

  async function saveWeekGoals() {
    setSavingGoals(true);
    const weekKey = format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd');
    const goals = Object.entries(goalsForm).filter(([, val]) => val.active).map(([key, val]) => ({ key, ...val }));
    await setDoc(doc(db, 'clients', clientId, 'weekGoals', weekKey), {
      weekStart: weekKey,
      goals,
      updatedAt: serverTimestamp(),
    });
    setWeekGoals({ weekStart: weekKey, goals });
    setSavingGoals(false); setSaved(true); setTimeout(() => setSaved(false), 2000);
  }

  async function saveCoachingMode(mode) {
    await updateDoc(doc(db, 'clients', clientId), { coachingMode: mode });
    setClient(p => ({ ...p, coachingMode: mode }));
    setSaved(true); setTimeout(() => setSaved(false), 2000);
  }

  async function saveReminder() {
    await updateDoc(doc(db, 'clients', clientId), { reminderTime: `${reminderHour}:${reminderMin}` });
    setClient(p => ({ ...p, reminderTime: `${reminderHour}:${reminderMin}` }));
    setEditReminder(false); setSaved(true); setTimeout(() => setSaved(false), 2000);
  }

  async function saveBilanDay() {
    await updateDoc(doc(db, 'clients', clientId), { weeklyBilanDay: +bilanDay });
    setClient(p => ({ ...p, weeklyBilanDay: +bilanDay }));
    setEditBilanDay(false); setSaved(true); setTimeout(() => setSaved(false), 2000);
  }

  async function toggleArchive() {
    const newVal = !client.archived;
    await updateDoc(doc(db, 'clients', clientId), { archived: newVal });
    setClient(p => ({ ...p, archived: newVal }));
    setSaved(true); setTimeout(() => setSaved(false), 2000);
  }

  async function handleDelete() {
    await deleteDoc(doc(db, 'clients', clientId));
    navigate('/coach');
  }

  if (loading) return <div className="app-shell coach-client-shell"><div className="loading"><div className="spinner" /></div></div>;
  if (!client) return <div className="app-shell coach-client-shell"><div className="card" role="alert">{loadError || 'Client introuvable.'}<Link to="/coach">Retour aux clients</Link></div></div>;

  const age = calculateAgeFromDOB(client.dob);
  const bmr = calculateBMR({ weight: client.weight, height: client.height, age, sex: client.sex });
  const tdee = calculateTDEE({ bmr, activityLevel: client.activityLevel });
  const latestWeekly = weeklyEntries[weeklyEntries.length - 1];
  const prevWeekly = weeklyEntries.length >= 2 ? weeklyEntries[weeklyEntries.length - 2] : null;
  const MEAS_KEYS = [
    { key: 'waist', label: 'Taille', emoji: '👗' },
    { key: 'hips', label: 'Hanches', emoji: '🔵' },
    { key: 'glutes', label: 'Fesses', emoji: '🍑' },
    { key: 'thighs', label: 'Cuisses', emoji: '🦵' },
    { key: 'arms', label: 'Bras', emoji: '💪' },
  ];
  const menstruationDays = entries.filter(e => e.menstruation).length;
  const weights = entries.filter(e => e.weight).map(e => ({ date: e.date, weight: e.weight, label: format(new Date(e.date), 'dd/MM', { locale: fr }) }));
  const firstWeight = weights.length > 0 ? weights[0].weight : null;
  const lastWeight = weights.length > 0 ? weights[weights.length - 1].weight : null;
  const weightDelta = firstWeight && lastWeight ? Math.round((lastWeight - firstWeight) * 10) / 10 : null;
  const avgCalories = entries.length ? Math.round(entries.reduce((s, e) => s + (e.calories || 0), 0) / entries.length) : 0;
  const avgSteps = entries.length ? Math.round(entries.reduce((s, e) => s + (e.steps || 0), 0) / entries.length) : 0;
  const currentWeekStart = format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd');
  const currentWeekEnd = format(new Date(), 'yyyy-MM-dd');
  const thisWeekEntries = entries.filter(e => e.date >= currentWeekStart && e.date <= currentWeekEnd);
  const sessionsDone = thisWeekEntries.filter(e => e.didProgramSession === true).length;
  const sessionsTarget = client.targets?.sessionsPerWeek || 3;

  // Balance semaine : dailyBalance du dernier jour verrouillé (hors aujourd'hui)
  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const prevEntries = [...entries].sort((a,b) => b.date.localeCompare(a.date)).filter(e => e.date !== todayStr);
  const lastLocked = auditedMutationsEnabled?validatedEntry:prevEntries.find(e => e.locked && e.dailyBalance !== null && e.dailyBalance !== undefined);
  const coachWeekBalance = lastLocked?.balanceCalculation?.state==='pending'?null:lastLocked ? Math.round(lastLocked.dailyBalance) : 0;

  const tabs = [
    { key: 'overview', label: '📊 Vue' },
    { key: 'journal', label: '📋 Journal' },
    { key: 'bilans', label: '📅 Bilans' },
    { key: 'targets', label: '🎯 Objectifs' },
    { key: 'consultation', label: '📋 Consultation' },
  ];

  return (
    <div className="app-shell coach-client-shell">
      {auditRequest && <AuditedCoachAction command={auditRequest} onClose={() => setAuditRequest(null)} onSaved={() => window.location.reload()} />}
      <div className="top-nav">
        <Link to="/coach" style={{ textDecoration: 'none', color: 'var(--text-muted)', fontSize: 22 }}>←</Link>
        <div className="top-nav-title" style={{ fontSize: 15 }}>{client.firstName} {(client.lastName || '').toUpperCase()}</div>
        <div style={{ width: 24 }} />
      </div>

      <div className="hero-banner" style={{ margin: '0 20px 0', borderRadius: '0 0 var(--radius) var(--radius)' }}>
        <div style={{ position: 'relative', zIndex: 1, display: 'flex', gap: 12, alignItems: 'center' }}>
          <div style={{ width: 48, height: 48, borderRadius: '50%', background: 'rgba(255,255,255,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, fontWeight: 700, color: 'white', flexShrink: 0 }}>
            {client.firstName?.[0]}{client.lastName?.[0]}
          </div>
          <div style={{ flex: 1 }}>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 17, margin: 0 }}>{client.firstName} {(client.lastName || '').toUpperCase()}</h2>
            <p style={{ fontSize: 11, opacity: 0.8, marginTop: 2 }}>{client.profession} · {age ? `${age} ans` : ''} · {client.sex === 'F' ? 'Femme' : 'Homme'}</p>
            <p style={{ fontSize: 10, opacity: 0.7, marginTop: 1 }}>BMR {bmr || '—'} · TDEE {tdee || '—'} kcal</p>
          </div>
          {/* Formule selector + mode badge */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {FORMULES.map(f => (
              <button key={f.value} onClick={() => saveFormule(f.value)} style={{
                padding: '4px 10px', borderRadius: 100, border: 'none', cursor: 'pointer', fontSize: 11, fontWeight: 700,
                background: client.formule === f.value ? 'white' : 'rgba(255,255,255,0.2)',
                color: client.formule === f.value ? 'var(--primary)' : 'white',
                fontFamily: 'var(--font-body)'
              }}>{f.label}</button>
            ))}
            <div style={{
              padding: '4px 10px', borderRadius: 100, fontSize: 11, fontWeight: 700, textAlign: 'center',
              background: 'rgba(255,255,255,0.15)', color: 'white',
            }}>
              {(client.coachingMode || 'tracking') === 'intuitif' ? '🎯 Intuitif' : '📊 Tracking'}
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', borderBottom: '1px solid var(--border-light)', overflowX: 'auto', padding: '0 20px', gap: 4, marginTop: 8 }}>
        {tabs.map(t => (
          <button key={t.key} aria-pressed={activeTab === t.key} onClick={() => setActiveTab(t.key)} style={{
            padding: '10px 12px', border: 'none', background: 'none', cursor: 'pointer',
            fontFamily: 'var(--font-body)', fontWeight: 600, fontSize: 12, whiteSpace: 'nowrap',
            color: activeTab === t.key ? 'var(--primary)' : 'var(--text-muted)',
            borderBottom: `2px solid ${activeTab === t.key ? 'var(--primary)' : 'transparent'}`,
          }}>{t.label}</button>
        ))}
      </div>

      <div className="page" style={{ paddingTop: 16 }}>
        {saved && <div className="alert alert-success">✅ Mis à jour !</div>}

        {/* OVERVIEW */}
        {activeTab === 'overview' && (
          <>
            {/* Sous-onglets Vue */}
            <div style={{ display: 'flex', borderBottom: '2px solid var(--border-light)', marginBottom: 16 }}>
              {[{ key: 'stats', label: '📊 Données' }, { key: 'infos', label: '👤 Infos & Paramètres' }].map(t => (
                <button key={t.key} onClick={() => setVueTab(t.key)} style={{
                  flex: 1, padding: '9px 0', border: 'none', background: 'none', cursor: 'pointer',
                  fontFamily: 'var(--font-body)', fontSize: 13, fontWeight: vueTab === t.key ? 700 : 400,
                  color: vueTab === t.key ? 'var(--primary)' : 'var(--text-muted)',
                  borderBottom: vueTab === t.key ? '2px solid var(--primary)' : '2px solid transparent',
                  marginBottom: -2,
                }}>{t.label}</button>
              ))}
            </div>

            {vueTab === 'stats' && (
              <>
            <div className="stat-grid" style={{ marginBottom: 16 }}>
              <div className="stat-card">
                <div className="stat-label">Dernier poids</div>
                <div className="stat-value" style={{ color: 'var(--primary)' }}>{lastWeight || '—'}<span className="stat-unit">kg</span></div>
                {weightDelta !== null && <div style={{ fontSize: 12, marginTop: 4, color: weightDelta < 0 ? 'var(--success)' : 'var(--warning)', fontWeight: 700 }}>{weightDelta > 0 ? '+' : ''}{weightDelta} kg</div>}
              </div>
              <div className="stat-card"><div className="stat-label">Moy. calories</div><div className="stat-value">{avgCalories}<span className="stat-unit">kcal</span></div></div>
              <div className="stat-card"><div className="stat-label">Moy. pas</div><div className="stat-value" style={{ fontSize: 18 }}>{avgSteps.toLocaleString()}</div></div>
              <div className="stat-card"><div className="stat-label">Séances sem.</div><div className="stat-value">{sessionsDone}<span className="stat-unit">/ {sessionsTarget}</span></div></div>
            </div>

            {/* Balance semaine */}
            {client.coachingMode !== 'intuitif' && (
              <div className="card" style={{ marginBottom: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: editBalance ? 12 : 0 }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>⚖️ {auditedMutationsEnabled?'Solde validé':'Balance calorique semaine'}</div>
                    {!editBalance && (
                      <div style={{ fontSize: 22, fontWeight: 800, marginTop: 4, color: coachWeekBalance > 200 ? 'var(--warning)' : coachWeekBalance < -200 ? 'var(--danger)' : 'var(--success)' }}>
                        {coachWeekBalance===null?'En attente':`${coachWeekBalance > 0 ? '+' : ''}${coachWeekBalance} kcal`}
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button className="btn btn-secondary btn-sm" style={{ width: 'auto' }} onClick={() => { setEditBalance(!editBalance); setBalanceInput(coachWeekBalance===null?'':String(coachWeekBalance)); }}>
                      {editBalance ? 'Annuler' : '✏️ Modifier'}
                    </button>
                    {!editBalance && (
                      <button className="btn btn-secondary btn-sm" style={{ width: 'auto' }} onClick={resetWeekBalance}>
                        🔄 Zéro
                      </button>
                    )}
                  </div>
                </div>
                {editBalance && (
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8 }}>
                    <input className="input" type="number" value={balanceInput} onChange={e => setBalanceInput(e.target.value)} style={{ flex: 1 }} placeholder="ex: -200" />
                    <button className="btn btn-primary" style={{ width: 'auto' }} onClick={async () => {
                      if (!lastLocked) return;
                      if (auditedMutationsEnabled) {
                        if (!balanceInput.trim() || !Number.isFinite(Number(balanceInput))) return;
                        setAuditRequest({action: 'setBalance', clientId, day: lastLocked.date, expectedRevision: lastLocked.auditRevision || 0, patch: {dailyBalance: Number(balanceInput)}});
                        return;
                      }
                      const { doc: d, setDoc: sd } = await import('firebase/firestore');
                      await sd(d(db, 'clients', clientId, 'dailyEntries', lastLocked.date), { dailyBalance: +balanceInput }, { merge: true });
                      setEntries(prev => prev.map(e => e.date === lastLocked.date ? { ...e, dailyBalance: +balanceInput } : e));
                      setEditBalance(false);
                    }}>✅ OK</button>
                  </div>
                )}
              </div>
            )}

            {/* Progrès entre 2 bilans */}
            {latestWeekly && (
              <div className="card" style={{ marginBottom: 16 }}>
                <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 10 }}>
                  📈 Entre les bilans
                  <span style={{ fontSize: 11, fontWeight: 400, color: 'var(--text-muted)', marginLeft: 8 }}>
                    {prevWeekly
                      && prevWeekly.bilanDate && latestWeekly.bilanDate
                      ? format(new Date(prevWeekly.bilanDate), "d MMM", { locale: fr }) + ' → ' + format(new Date(latestWeekly.bilanDate), "d MMM", { locale: fr })
                      : 'depuis le début'}
                  </span>
                </div>
                {latestWeekly.avgWeight && (() => {
                  const prev = prevWeekly?.avgWeight || client.startWeight;
                  const delta = prev ? +(latestWeekly.avgWeight - prev).toFixed(1) : null;
                  return (
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', borderBottom: '1px solid var(--border-light)', fontSize: 13 }}>
                      <span style={{ color: 'var(--text-muted)' }}>⚖️ Poids moy.</span>
                      <div>
                        <span style={{ fontWeight: 700 }}>{latestWeekly.avgWeight} kg</span>
                        {delta !== null && <span style={{ marginLeft: 8, fontWeight: 700, color: delta < 0 ? 'var(--success)' : 'var(--warning)' }}>{delta > 0 ? '+' : ''}{delta} kg</span>}
                      </div>
                    </div>
                  );
                })()}
                {latestWeekly.measurements && MEAS_KEYS.map((m, idx) => {
                  const curr = latestWeekly.measurements[m.key];
                  const prev = prevWeekly?.measurements?.[m.key] || client.startMeasurements?.[m.key];
                  if (!curr) return null;
                  const delta = prev ? +(curr - prev).toFixed(1) : null;
                  return (
                    <div key={m.key} style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', borderBottom: idx < 4 ? '1px solid var(--border-light)' : 'none', fontSize: 13 }}>
                      <span style={{ color: 'var(--text-muted)' }}>{m.emoji} {m.label}</span>
                      <div>
                        <span style={{ fontWeight: 700 }}>{curr} cm</span>
                        {delta !== null && <span style={{ marginLeft: 8, fontWeight: 700, color: delta < 0 ? 'var(--success)' : 'var(--warning)' }}>{delta > 0 ? '+' : ''}{delta} cm</span>}
                      </div>
                    </div>
                  );
                })}
                {client.sex === 'F' && menstruationDays > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', fontSize: 13 }}>
                    <span style={{ color: 'var(--text-muted)' }}>🩸 Jours règles tracés</span>
                    <span style={{ fontWeight: 700 }}>{menstruationDays} j.</span>
                  </div>
                )}
              </div>
            )}

            {/* Depuis le début */}
            {(client.startWeight || client.startMeasurements) && (
              <div className="card" style={{ marginBottom: 16 }}>
                <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 10 }}>🏁 Depuis le début</div>
                {client.startWeight && lastWeight && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', borderBottom: '1px solid var(--border-light)', fontSize: 13 }}>
                    <span style={{ color: 'var(--text-muted)' }}>⚖️ Poids <span style={{ fontSize: 11 }}>(départ : {client.startWeight} kg)</span></span>
                    <div>
                      <span style={{ fontWeight: 700 }}>{lastWeight} kg</span>
                      {weightDelta !== null && <span style={{ marginLeft: 8, fontWeight: 700, color: weightDelta < 0 ? 'var(--success)' : 'var(--warning)' }}>{weightDelta > 0 ? '+' : ''}{weightDelta} kg</span>}
                    </div>
                  </div>
                )}
                {client.startMeasurements && latestWeekly?.measurements && MEAS_KEYS.map((m, idx, arr) => {
                  const curr = latestWeekly.measurements[m.key];
                  const start = client.startMeasurements[m.key];
                  if (!curr || !start) return null;
                  const delta = +(curr - start).toFixed(1);
                  return (
                    <div key={m.key} style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0', borderBottom: idx < arr.length - 1 ? '1px solid var(--border-light)' : 'none', fontSize: 13 }}>
                      <span style={{ color: 'var(--text-muted)' }}>{m.emoji} {m.label} <span style={{ fontSize: 11 }}>(départ : {start})</span></span>
                      <div>
                        <span style={{ fontWeight: 700 }}>{curr} cm</span>
                        <span style={{ marginLeft: 8, fontWeight: 700, color: delta < 0 ? 'var(--success)' : delta > 0 ? 'var(--warning)' : 'var(--text-muted)' }}>{delta > 0 ? '+' : ''}{delta} cm</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
              </>
            )}

            {vueTab === 'infos' && (
              <>
            <div className="card" style={{ marginBottom: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: editInfo ? 16 : 0 }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>👤 Informations client</div>
                <button className="btn btn-secondary btn-sm" style={{ width: "auto" }} onClick={() => setEditInfo(!editInfo)}>
                  {editInfo ? "Annuler" : "Modifier"}
                </button>
              </div>
              {!editInfo ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 12 }}>
                  {[
                    { label: 'Prénom', value: client.firstName },
                    { label: 'Nom', value: client.lastName },
                    { label: 'Date de naissance', value: client.dob ? new Date(client.dob).toLocaleDateString('fr-FR') : '—' },
                    { label: 'Âge', value: age ? `${age} ans` : '—' },
                    { label: 'Profession', value: client.profession || '—' },
                    { label: 'Poids initial', value: `${client.weight} kg` },
                    { label: 'Taille', value: `${client.height} cm` },
                    { label: 'Sexe', value: client.sex === 'F' ? 'Femme' : 'Homme' },
                    { label: 'Activité', value: client.activityLevel },
                    { label: 'Objectif', value: client.goal },
                  ].map(r => (
                    <div key={r.label} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border-light)', fontSize: 13 }}>
                      <span style={{ color: 'var(--text-muted)' }}>{r.label}</span>
                      <span style={{ fontWeight: 600 }}>{r.value}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <div className="input-group"><label className="input-label">Prénom</label><input className="input" value={infoForm.firstName || ''} onChange={e => setI('firstName', e.target.value)} /></div>
                    <div className="input-group"><label className="input-label">Nom</label><input className="input" value={infoForm.lastName || ''} onChange={e => setI('lastName', e.target.value)} /></div>
                  </div>
                  <div className="input-group"><label className="input-label">Date de naissance</label><input className="input" type="date" value={infoForm.dob || ''} onChange={e => setI('dob', e.target.value)} /></div>
                  <div className="input-group"><label className="input-label">Profession</label><input className="input" value={infoForm.profession || ''} onChange={e => setI('profession', e.target.value)} /></div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <div className="input-group"><label className="input-label">Poids (kg)</label><input className="input" type="number" value={infoForm.weight || ''} onChange={e => setI('weight', e.target.value)} step="0.1" /></div>
                    <div className="input-group"><label className="input-label">Taille (cm)</label><input className="input" type="number" value={infoForm.height || ''} onChange={e => setI('height', e.target.value)} /></div>
                  </div>
                  <div className="input-group">
                    <label className="input-label">Sexe</label>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                      {['F', 'H'].map(s => (
                        <button key={s} type="button" onClick={() => setI('sex', s)} style={{ padding: '10px', borderRadius: 'var(--radius-sm)', border: `2px solid ${infoForm.sex === s ? 'var(--primary)' : 'var(--border)'}`, background: infoForm.sex === s ? 'var(--primary-bg)' : 'white', color: infoForm.sex === s ? 'var(--primary)' : 'var(--text-muted)', fontFamily: 'var(--font-body)', fontWeight: 600, cursor: 'pointer', fontSize: 13 }}>{s === 'F' ? 'Femme' : 'Homme'}</button>
                      ))}
                    </div>
                  </div>
                  <div className="input-group">
                    <label className="input-label">Niveau d'activité</label>
                    <select className="input" value={infoForm.activityLevel || ''} onChange={e => setI('activityLevel', e.target.value)}>
                      {[{value:'sedentaire',label:'Sédentaire'},{value:'leger',label:'Légèrement actif'},{value:'actif',label:'Actif'},{value:'tres_actif',label:'Très actif'},{value:'extreme',label:'Extrêmement actif'}].map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </div>
                  <div className="input-group">
                    <label className="input-label">Objectif</label>
                    <select className="input" value={infoForm.goal || ''} onChange={e => setI('goal', e.target.value)}>
                      {[{value:'seche',label:'Sèche'},{value:'maintien',label:'Maintien'},{value:'prise',label:'Prise de masse'}].map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </div>
                  <button className="btn btn-primary" onClick={saveInfo} disabled={saving}>
                    {saving ? 'Enregistrement...' : '✅ Enregistrer les infos'}
                  </button>
                </div>
              )}
            </div>

            {latestWeekly?.photoURLs && Object.values(latestWeekly.photoURLs).some(u => u) && (
              <div className="card" style={{ marginBottom: 20 }}>
                <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 12 }}>📸 Dernières photos</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                  {[{key:'face',label:'Face'},{key:'profile',label:'Profil'},{key:'back',label:'Dos'}].map(slot =>
                    latestWeekly.photoURLs[slot.key] ? (
                      <div key={slot.key} style={{ textAlign: 'center' }}>
                        <ProgressPhoto src={latestWeekly.photoURLs[slot.key]} alt={slot.label} style={{ width: '100%', aspectRatio: '3/4', objectFit: 'cover', borderRadius: 8 }} />
                        <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>{slot.label}</div>
                      </div>
                    ) : null
                  )}
                </div>
              </div>
            )}


            {/* Notes & Pathologies */}
            <div className="card" style={{ marginBottom: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: editNotes ? 12 : 8 }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>🏥 Notes & Pathologies</div>
                <button className="btn btn-secondary btn-sm" style={{ width: 'auto' }} onClick={() => { setEditNotes(!editNotes); setNotesForm(client.coachNotes || ''); }}>
                  {editNotes ? 'Annuler' : client.coachNotes ? 'Modifier' : '+ Ajouter'}
                </button>
              </div>
              {!editNotes && client.coachNotes && (
                <div style={{ fontSize: 13, lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{client.coachNotes}</div>
              )}
              {!editNotes && !client.coachNotes && (
                <p style={{ fontSize: 12, color: 'var(--text-muted)', fontStyle: 'italic' }}>Antécédents, pathologies, allergies, contraintes particulières...</p>
              )}
              {editNotes && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <textarea className="input" rows={5} value={notesForm}
                    onChange={e => setNotesForm(e.target.value)}
                    placeholder="Antécédents médicaux, pathologies, allergies, médicaments..."
                    style={{ resize: 'vertical', lineHeight: 1.6 }}
                  />
                  <button className="btn btn-primary" onClick={async () => {
                    await updateDoc(doc(db, 'clients', clientId), { coachNotes: notesForm });
                    setClient(p => ({ ...p, coachNotes: notesForm }));
                    setEditNotes(false); setSaved(true); setTimeout(() => setSaved(false), 2000);
                  }}>✅ Enregistrer</button>
                </div>
              )}
            </div>

            {/* ── COACHING ── */}
            <div className="card" style={{ marginBottom: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>⚜️ Suivi du coaching</div>
                  <button className="btn btn-secondary btn-sm" style={{ width: 'auto' }} onClick={() => setEditCoaching(!editCoaching)}>
                    {editCoaching ? 'Annuler' : 'Modifier'}
                  </button>
                </div>
                {!editCoaching && (
                  <>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
                      {[
                        { label: '🗓️ Début', value: client.coachingStartDate ? new Date(client.coachingStartDate).toLocaleDateString('fr-FR') : '—' },
                        { label: '💳 1er paiement', value: client.firstPaymentDate ? new Date(client.firstPaymentDate).toLocaleDateString('fr-FR') : '—' },
                        { label: '📅 Fin prévue', value: client.coachingEndDate ? new Date(client.coachingEndDate).toLocaleDateString('fr-FR') : '—' },
                        { label: '💳 Dernier paiement', value: client.lastPaymentDate ? new Date(client.lastPaymentDate).toLocaleDateString('fr-FR') : '—' },
                        { label: '📋 Formule', value: client.coachingDuration === '3m' ? '3 mois' : client.coachingDuration === '6m' ? '6 mois' : client.coachingDuration === '1y' ? '1 an' : '—' },
                      ].map(r => (
                        <div key={r.label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                          <span style={{ color: 'var(--text-muted)' }}>{r.label}</span>
                          <span style={{ fontWeight: 600 }}>{r.value}</span>
                        </div>
                      ))}
                    </div>
                    {client.coachingEndDate && (() => {
                      const daysLeft = Math.ceil((new Date(client.coachingEndDate) - new Date()) / (1000 * 60 * 60 * 24));
                      const color = daysLeft <= 7 ? 'var(--danger)' : daysLeft <= 30 ? 'var(--warning)' : 'var(--success)';
                      return (
                        <div style={{ padding: '6px 10px', borderRadius: 8, background: color + '18', color, fontWeight: 700, fontSize: 12, textAlign: 'center', marginBottom: 10 }}>
                          {daysLeft > 0 ? `⏳ ${daysLeft} jour${daysLeft > 1 ? 's' : ''} restant${daysLeft > 1 ? 's' : ''}` : '⚠️ Coaching expiré'}
                        </div>
                      );
                    })()}
                    <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6 }}>Prolonger</div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {[{ k: '3m', l: '3 mois' }, { k: '6m', l: '6 mois' }, { k: '1y', l: '1 an' }].map(d => (
                        <button key={d.k} className="btn btn-secondary btn-sm" style={{ flex: 1 }} onClick={() => prolongerCoaching(d.k)}>{d.l}</button>
                      ))}
                    </div>
                  </>
                )}
                {editCoaching && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {[
                      { key: 'coachingStartDate', label: '🗓️ Début du coaching' },
                      { key: 'firstPaymentDate', label: '💳 1er paiement' },
                      { key: 'coachingEndDate', label: '📅 Fin du coaching' },
                      { key: 'lastPaymentDate', label: '💳 Dernier paiement' },
                    ].map(f => (
                      <div key={f.key} className="input-group">
                        <label className="input-label" style={{ fontSize: 11 }}>{f.label}</label>
                        <input className="input" type="date" value={coachingForm[f.key]} onChange={e => setCoachingForm(p => ({ ...p, [f.key]: e.target.value }))} />
                      </div>
                    ))}
                    <div className="input-group">
                      <label className="input-label" style={{ fontSize: 11 }}>📋 Formule</label>
                      <select className="input" value={coachingForm.coachingDuration} onChange={e => setCoachingForm(p => ({ ...p, coachingDuration: e.target.value }))}>
                        <option value="3m">3 mois</option>
                        <option value="6m">6 mois</option>
                        <option value="1y">1 an</option>
                      </select>
                    </div>
                    <button className="btn btn-primary" onClick={saveCoaching} disabled={saving}>
                      {saving ? 'Enregistrement...' : '✅ Enregistrer'}
                    </button>
                  </div>
                )}
              </div>

              {/* ── MESURES DE DÉPART ── */}
              <div className="card" style={{ marginBottom: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: editStartData ? 16 : 8 }}>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>📐 Mesures de départ</div>
                  <button className="btn btn-secondary btn-sm" style={{ width: 'auto' }} onClick={() => setEditStartData(!editStartData)}>
                    {editStartData ? 'Annuler' : client.startMeasurements ? 'Modifier' : '+ Ajouter'}
                  </button>
                </div>
              {!editStartData && (
                <>
                  {/* Progression poids */}
                  {client.startWeight && (() => {
                    const currentW = lastWeight || null;
                    const deltaW = currentW ? +(currentW - client.startWeight).toFixed(1) : null;
                    return (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 0', borderBottom: '1px solid var(--border-light)' }}>
                        <span style={{ fontSize: 13 }}>⚖️ Poids départ</span>
                        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                          <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{client.startWeight} kg</span>
                          {deltaW !== null && <span style={{ fontWeight: 800, fontSize: 13, color: deltaW < 0 ? 'var(--success)' : deltaW > 0 ? 'var(--danger)' : 'var(--text-muted)' }}>{deltaW > 0 ? '+' : ''}{deltaW} kg</span>}
                        </div>
                      </div>
                    );
                  })()}
                  {/* Progression mensurations */}
                  {client.startMeasurements && [
                    { key: 'waist', label: 'Taille', emoji: '👗' },
                    { key: 'hips', label: 'Hanches', emoji: '🔵' },
                    { key: 'glutes', label: 'Fesses', emoji: '🍑' },
                    { key: 'thighs', label: 'Cuisses', emoji: '🦵' },
                    { key: 'arms', label: 'Bras', emoji: '💪' },
                  ].map(m => {
                    const startVal = client.startMeasurements[m.key];
                    const currentVal = latestWeekly?.measurements?.[m.key];
                    if (!startVal) return null;
                    const delta = currentVal ? +(currentVal - startVal).toFixed(1) : null;
                    return (
                      <div key={m.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 0', borderBottom: '1px solid var(--border-light)' }}>
                        <span style={{ fontSize: 13 }}>{m.emoji} {m.label}</span>
                        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                          <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{startVal} cm</span>
                          {delta !== null ? (
                            <span style={{ fontWeight: 800, fontSize: 13, color: delta < 0 ? 'var(--success)' : delta > 0 ? 'var(--danger)' : 'var(--text-muted)' }}>{delta > 0 ? '+' : ''}{delta} cm</span>
                          ) : <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>pas encore de bilan</span>}
                        </div>
                      </div>
                    );
                  })}
                  {/* Photos de départ */}
                  {client.startPhotos && (client.startPhotos.face || client.startPhotos.profile || client.startPhotos.back) && (
                    <div style={{ marginTop: 12 }}>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>📸 Photos de départ</div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
                        {[{key:'face',label:'Face'},{key:'profile',label:'Profil'},{key:'back',label:'Dos'}].map(slot =>
                          client.startPhotos[slot.key] ? (
                            <div key={slot.key}>
                              <ProgressPhoto src={client.startPhotos[slot.key]} alt={slot.label} onClick={() => setPhotoViewer({ photoURLs: client.startPhotos, slot: slot.key })} style={{ width: '100%', aspectRatio: '3/4', objectFit: 'cover', borderRadius: 8, cursor: 'zoom-in' }} />
                              <p style={{ fontSize: 10, textAlign: 'center', color: 'var(--text-muted)', marginTop: 4 }}>{slot.label}</p>
                            </div>
                          ) : null
                        )}
                      </div>
                    </div>
                  )}
                  {!client.startMeasurements && !client.startWeight && (
                    <p style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', padding: '8px 0' }}>Aucune mesure de départ enregistrée</p>
                  )}
                </>
              )}
              {editStartData && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div className="input-group">
                    <label className="input-label">⚖️ Poids de départ (kg)</label>
                    <input className="input" type="number" value={startForm.weight} onChange={e => setStartForm(p => ({ ...p, weight: e.target.value }))} step="0.1" placeholder="ex: 65" />
                  </div>
                  <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--text-muted)' }}>📏 Mensurations de départ (cm)</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    {[{key:'waist',label:'Taille',emoji:'👗'},{key:'hips',label:'Hanches',emoji:'🔵'},{key:'glutes',label:'Fesses',emoji:'🍑'},{key:'thighs',label:'Cuisses',emoji:'🦵'},{key:'arms',label:'Bras',emoji:'💪'}].map(m => (
                      <div key={m.key} className="input-group">
                        <label className="input-label">{m.emoji} {m.label}</label>
                        <input className="input" type="number" value={startForm[m.key]} onChange={e => setStartForm(p => ({ ...p, [m.key]: e.target.value }))} placeholder="cm" step="0.5" />
                      </div>
                    ))}
                  </div>
                  <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--text-muted)' }}>📸 Photos de départ</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                    {[{key:'face',label:'Face'},{key:'profile',label:'Profil'},{key:'back',label:'Dos'}].map(slot => (
                      <div key={slot.key} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                        <div role="button" tabIndex={0} aria-label={`Choisir la photo ${slot.label}`} aria-disabled={!!uploadingSlot} onKeyDown={e=>{if(e.target===e.currentTarget&&!uploadingSlot&&['Enter',' '].includes(e.key)){e.preventDefault();fileRefs[slot.key].current.click();}}} onClick={() => !uploadingSlot && fileRefs[slot.key].current.click()} style={{ width: '100%', aspectRatio: '3/4', borderRadius: 8, border: `2px dashed ${startPhotos[slot.key] ? 'var(--primary)' : 'var(--border)'}`, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', overflow: 'hidden', background: 'var(--bg)' }}>
                          {uploadingSlot === slot.key ? <div className="spinner" style={{ width: 24, height: 24 }} />
                           : startPhotos[slot.key] ? <ProgressPhoto src={startPhotos[slot.key]} alt={slot.label} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                           : <div style={{ textAlign: 'center' }}><div style={{ fontSize: 24, color: 'var(--text-light)' }}>+</div><div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{slot.label}</div></div>}
                        </div>
                        <input ref={fileRefs[slot.key]} type="file" accept="image/*" style={{ display: 'none' }} onChange={e => { handleStartPhotoSelect(slot.key, e.target.files[0]); e.target.value = ''; }} />
                        <span style={{ fontSize: 11, color: startPhotos[slot.key] ? 'var(--success)' : 'var(--text-muted)', fontWeight: 600 }}>{startPhotos[slot.key] ? '✅ ' : ''}{slot.label}</span>
                      </div>
                    ))}
                  </div>
                  <button className="btn btn-primary" onClick={saveStartData} disabled={!!uploadingSlot}>
                    {uploadingSlot ? 'Upload...' : '✅ Enregistrer les mesures'}
                  </button>
                </div>
              )}
            </div>

            {/* Rappel + Bilan day */}
            <div className="card" style={{ marginBottom: 16 }}>
              <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 12 }}>⚙️ Paramètres client</div>
              {/* Rappel */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: editReminder ? 12 : 8 }}>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>🔔 Rappel quotidien</div>
                  {!editReminder && <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{client.reminderTime || '20:00'}</p>}
                </div>
                <button className="btn btn-secondary btn-sm" style={{ width: 'auto' }} onClick={() => setEditReminder(!editReminder)}>{editReminder ? 'Annuler' : 'Modifier'}</button>
              </div>
              {editReminder && (
                <div style={{ marginBottom: 16 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 10 }}>
                    <div className="input-group"><label className="input-label">Heure</label><input className="input" type="number" value={reminderHour} onChange={e => setReminderHour(e.target.value.padStart(2,'0'))} min="0" max="23" /></div>
                    <div className="input-group"><label className="input-label">Minutes</label><input className="input" type="number" value={reminderMin} onChange={e => setReminderMin(e.target.value.padStart(2,'0'))} min="0" max="59" /></div>
                  </div>
                  <button className="btn btn-primary btn-sm" style={{ width: 'auto' }} onClick={saveReminder}>Enregistrer</button>
                </div>
              )}
              {/* Bilan day */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-light)', paddingTop: 10, marginBottom: editBilanDay ? 12 : 0 }}>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>📅 Jour du bilan hebdo</div>
                  {!editBilanDay && <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{WEEK_DAYS.find(d => d.value === (client.weeklyBilanDay ?? 1))?.label || 'Lundi'}</p>}
                </div>
                <button className="btn btn-secondary btn-sm" style={{ width: 'auto' }} onClick={() => setEditBilanDay(!editBilanDay)}>{editBilanDay ? 'Annuler' : 'Modifier'}</button>
              </div>
              {editBilanDay && (
                <div style={{ marginTop: 8 }}>
                  <select className="input" value={bilanDay} onChange={e => setBilanDay(+e.target.value)} style={{ marginBottom: 10 }}>
                    {WEEK_DAYS.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
                  </select>
                  <button className="btn btn-primary btn-sm" style={{ width: 'auto' }} onClick={saveBilanDay}>Enregistrer</button>
                </div>
              )}
            </div>

            {/* Archive / Delete */}
            <div className="card" style={{ marginBottom: 16 }}>
              <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 12 }}>⚙️ Gestion du compte</div>
              <button onClick={toggleArchive} className="btn btn-secondary" style={{ marginBottom: 10 }}>
                {client.archived ? '♻️ Désarchiver le client' : '📦 Archiver le client'}
              </button>
              {!confirmDelete ? (
                <button onClick={() => setConfirmDelete(true)} className="btn btn-danger">🗑️ Supprimer définitivement</button>
              ) : (
                <div style={{ background: 'var(--danger-light)', borderRadius: 'var(--radius-sm)', padding: 16 }}>
                  <p style={{ fontSize: 13, color: 'var(--danger)', marginBottom: 12, fontWeight: 600 }}>⚠️ Cette action est irréversible. Toutes les données seront perdues.</p>
                  <div style={{ display: 'flex', gap: 10 }}>
                    <button onClick={handleDelete} className="btn btn-danger" style={{ flex: 1 }}>Confirmer</button>
                    <button onClick={() => setConfirmDelete(false)} className="btn btn-secondary" style={{ flex: 1 }}>Annuler</button>
                  </div>
                </div>
              )}
            </div>
              </>
            )}
          </>



        )}
        {/* JOURNAL */}
        {activeTab === 'journal' && (auditedMutationsEnabled ? <CoachJournal key={clientId} clientId={clientId} entries={entries} tracking={client.coachingMode!=='intuitif'} onRefresh={refreshJournal} onUnlock={entry=>setAuditRequest({action:'unlockDaily',clientId,day:entry.date,expectedRevision:entry.auditRevision||0})}/> :
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {[...entries].reverse().map(e => (
              <div key={e.date} className="card" style={{ padding: '12px 14px', border: e.locked ? '1.5px solid #22C55E' : undefined }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontWeight: 700, fontSize: 13, textTransform: 'capitalize' }}>{format(new Date(e.date), 'EEEE d MMM', { locale: fr })}</span>
                    {e.locked && <span style={{ fontSize: 10, background: '#F0FDF4', color: '#16A34A', padding: '1px 6px', borderRadius: 100, fontWeight: 700 }}>🔒 Validée</span>}
                  </div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    {e.menstruation && <span title="Règles">🩸</span>}
                    {e.weight && <span className="badge badge-primary">{e.weight} kg</span>}
                    {/* Bouton lock/unlock coach */}
                    <button
                      onClick={async () => {
                        const { doc: d, setDoc: sd, serverTimestamp: st, collection: col, query: q2, orderBy: ob, getDocs: gd, limit: lim } = await import('firebase/firestore');
                        if (e.locked) {
                          await sd(d(db, 'clients', clientId, 'dailyEntries', e.date), { locked: false, dailyBalance: null, dailyTarget: null }, { merge: true });
                        } else {
                          const { getTargetsForDate } = await import('../utils/getTargetsForDate');
                          const t = await getTargetsForDate(clientId, e.date, client.targets || {});
                          const stepBonus = Math.round(((e.steps || 0) - (t.steps || 10000)) / 1000 * (t.kcalPer1000Steps || 20));
                          const sessionDef = e.didProgramSession === false ? -(t.sessionCalorieDeficit || 300) : 0;
                          const extraCal = e.extraActivityCal || 0;
                          const dailyTarget = (t.calories || 2000) + stepBonus + extraCal + sessionDef;
                          const dailyBalance = e.calories > 0 ? e.calories - dailyTarget : null;
                          await sd(d(db, 'clients', clientId, 'dailyEntries', e.date), { locked: true, dailyTarget, dailyBalance, lockedAt: st() }, { merge: true });
                        }
                        // Mettre à jour uniquement l'entry dans le state local
                        setEntries(prev => prev.map(entry =>
                          entry.date === e.date
                            ? { ...entry, locked: !e.locked, dailyBalance: e.locked ? null : null, dailyTarget: e.locked ? null : null }
                            : entry
                        ));
                      }}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 14, padding: '2px 4px' }}
                      title={e.locked ? 'Déverrouiller' : 'Valider la journée'}
                    >
                      {e.locked ? '🔓' : '🔒'}
                    </button>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 10, marginTop: 6, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>🔥 {e.calories || 0} kcal</span>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>👟 {(e.steps || 0).toLocaleString()}</span>
                  {e.didProgramSession !== null && e.didProgramSession !== undefined && (
                    <span style={{ fontSize: 12, color: e.didProgramSession ? 'var(--success)' : 'var(--danger)' }}>
                      {e.didProgramSession ? '✅ Séance' : '❌ Séance'}
                    </span>
                  )}
                  {e.extraActivity && <span style={{ fontSize: 12, color: 'var(--primary)' }}>🏃 +{e.extraActivityCal} kcal</span>}
                  {e.dailyBalance !== null && e.dailyBalance !== undefined && (
                    <span style={{ fontSize: 12, fontWeight: 700, color: e.dailyBalance > 0 ? 'var(--warning)' : 'var(--success)' }}>
                      Balance: {e.dailyBalance > 0 ? '+' : ''}{e.dailyBalance} kcal
                    </span>
                  )}
                </div>
                {/* Macros */}
                {(e.protein > 0 || e.carbs > 0 || e.fat > 0) && (
                  <div style={{ display: 'flex', gap: 10, marginTop: 5, flexWrap: 'wrap' }}>
                    {e.protein > 0 && (
                      <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 100, background: '#FEF3C7', color: '#92400E', fontWeight: 600 }}>
                        🥩 {e.protein}g prot
                        {client.targets?.protein > 0 && (
                          <span style={{ opacity: 0.7, fontWeight: 400 }}> / {client.targets.protein}g</span>
                        )}
                      </span>
                    )}
                    {e.carbs > 0 && (
                      <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 100, background: '#EFF6FF', color: '#1D4ED8', fontWeight: 600 }}>
                        🌾 {e.carbs}g gluc
                        {client.targets?.carbs > 0 && (
                          <span style={{ opacity: 0.7, fontWeight: 400 }}> / {client.targets.carbs}g</span>
                        )}
                      </span>
                    )}
                    {e.fat > 0 && (
                      <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 100, background: '#F0FDF4', color: '#15803D', fontWeight: 600 }}>
                        🥑 {e.fat}g lip
                        {client.targets?.fat > 0 && (
                          <span style={{ opacity: 0.7, fontWeight: 400 }}> / {client.targets.fat}g</span>
                        )}
                      </span>
                    )}
                  </div>
                )}
                {/* Objectifs cochés */}
                {e.goalChecks && Object.keys(e.goalChecks).length > 0 && (
                  <div style={{ display: 'flex', gap: 5, marginTop: 5, flexWrap: 'wrap' }}>
                    {e.goalChecks.protein && ['morning','lunch','dinner','snack'].map(m => e.goalChecks.protein[m] && (
                      <span key={m} style={{ fontSize: 10, background: 'var(--success-light)', color: 'var(--success)', padding: '2px 6px', borderRadius: 100, fontWeight: 600 }}>
                        🥩 {m === 'morning' ? 'Matin' : m === 'lunch' ? 'Midi' : m === 'dinner' ? 'Soir' : 'Collation'}
                      </span>
                    ))}
                    {e.goalChecks.vegetables?.lunch && <span style={{ fontSize: 10, background: 'var(--success-light)', color: 'var(--success)', padding: '2px 6px', borderRadius: 100, fontWeight: 600 }}>🥦 Midi</span>}
                    {e.goalChecks.vegetables?.dinner && <span style={{ fontSize: 10, background: 'var(--success-light)', color: 'var(--success)', padding: '2px 6px', borderRadius: 100, fontWeight: 600 }}>🥦 Soir</span>}
                    {e.goalChecks.fruits?.done && <span style={{ fontSize: 10, background: 'var(--success-light)', color: 'var(--success)', padding: '2px 6px', borderRadius: 100, fontWeight: 600 }}>🍎 Fruits ✅</span>}
                  </div>
                )}
                {e.notes && <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4, fontStyle: 'italic' }}>"{e.notes}"</p>}

              </div>
            ))}
          </div>
        )}

        {/* BILANS */}
        {activeTab === 'bilans' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <div role="status" style={{ fontSize: 13 }}>
                <strong>Bilans · version du 11 octobre 2026 · v2</strong>
                <div style={{ color: 'var(--text-muted)', marginTop: 4 }}>
                  {weeklyRefreshing ? 'Synchronisation en cours…' : weeklySource === 'server'
                    ? `Synchronisé à ${weeklySyncedAt?.toLocaleTimeString('fr-FR')} · ${weeklyEntries.length} bilan(s)`
                    : weeklySource === 'cache' ? 'Copie locale affichée. Synchronisation non confirmée.' : 'Chargement des bilans…'}
                </div>
              </div>
              <button className="btn btn-secondary btn-sm" disabled={weeklyRefreshing} onClick={refreshWeekly} style={{ width: 'auto' }}>
                {weeklyRefreshing ? 'Actualisation…' : 'Actualiser les bilans'}
              </button>
            </div>
            {loadError && <div className="card" role="alert">{loadError}</div>}
            {weeklyError && <div className="card" role="alert">{weeklyError}</div>}
            {!weeklyLoading && !weeklyEntries.length && !weeklyError && weeklySource === 'server' &&
              <div className="card">Aucun bilan enregistré pour ce client.</div>}
            {/* Mensurations de départ pour référence */}
            {client.startMeasurements && (
              <div className="card" style={{ background: 'var(--primary-bg)', border: '1.5px solid var(--primary-light)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>📐 Mensurations de départ</div>
                  <button className="btn btn-secondary btn-sm" style={{ width: 'auto' }} onClick={() => { setActiveTab('overview'); setEditStartData(true); }}>
                    ✏️ Modifier
                  </button>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                  {client.startWeight && (
                    <div style={{ fontSize: 12, padding: '4px 10px', background: 'white', borderRadius: 100, border: '1px solid var(--primary-light)' }}>
                      ⚖️ Poids: <strong>{client.startWeight} kg</strong>
                    </div>
                  )}
                  {[
                    { key: 'waist', label: 'Taille', emoji: '👗' },
                    { key: 'hips', label: 'Hanches', emoji: '🔵' },
                    { key: 'glutes', label: 'Fesses', emoji: '🍑' },
                    { key: 'thighs', label: 'Cuisses', emoji: '🦵' },
                    { key: 'arms', label: 'Bras', emoji: '💪' },
                  ].filter(m => client.startMeasurements[m.key]).map(m => (
                    <div key={m.key} style={{ fontSize: 12, padding: '4px 10px', background: 'white', borderRadius: 100, border: '1px solid var(--primary-light)' }}>
                      {m.emoji} {m.label}: <strong>{client.startMeasurements[m.key]} cm</strong>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {[...weeklyEntries].reverse().sort((a, b) =>
              Number(b.id === linkedWeeklyId) - Number(a.id === linkedWeeklyId)
            ).map(w => {
              // Calculer stats depuis entries chargées si weekStats absent
              const wStart = w.weekStart;
              const wEnd = w.weekEnd;
              const wDays = entries.filter(e => wStart && wEnd && e.date >= wStart && e.date <= wEnd)
                .map(e => ({ ...e, label: format(new Date(e.date), 'EEE', { locale: fr }) }));
              const statsToShow = summarizeWeeklyDays(wDays.length ? wDays : w.weekStats?.days);
              const stepStats = summarizeWeeklySteps(wDays.length ? wDays : w.weekStats?.days);
              return (
              <div key={w.id} className={`card${w.id === linkedWeeklyId ? " coach-linked-weekly" : ""}`}>
                {/* Header avec statut */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>
                    Bilan {w.bilanDate ? `du ${format(new Date(w.bilanDate), 'd MMM yyyy', { locale: fr })}` : '(date indisponible)'}
                    {w.weekStart && w.weekEnd && <div style={{ fontSize: 12, fontWeight: 400 }}>Période du {format(new Date(w.weekStart), 'd MMM', { locale: fr })} au {format(new Date(w.weekEnd), 'd MMM', { locale: fr })}</div>}
                    {w.avgWeight && <span className="badge badge-primary" style={{ marginLeft: 8 }}>{w.avgWeight} kg</span>}
                  </div>
                  <button
                    onClick={async () => {
                      const { doc: d, setDoc: sd } = await import('firebase/firestore');
                      const newStatus = w.coachStatus === 'done' ? 'pending' : 'done';
                      const docKey = w.id;
                      await sd(d(db, 'clients', clientId, 'weeklyEntries', docKey), { coachStatus: newStatus }, { merge: true });
                      setWeeklyEntries(prev => prev.map(e => e.id === docKey ? { ...e, coachStatus: newStatus } : e));
                    }}
                    style={{
                      padding: '4px 12px', borderRadius: 20, border: 'none', cursor: 'pointer', fontWeight: 700, fontSize: 12,
                      background: w.coachStatus === 'done' ? 'var(--success-light)' : 'var(--warning-light)',
                      color: w.coachStatus === 'done' ? 'var(--success)' : 'var(--warning)',
                    }}>
                    {w.coachStatus === 'done' ? '✅ Traité' : '🔔 À traiter'}
                  </button>
                </div>
                {w.questionnaire && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
                    {Object.entries(w.questionnaire).filter(([,v]) => v).map(([k,v]) => (
                      <span key={k} style={{ fontSize: 11, padding: '3px 8px', borderRadius: 100, background: v >= 4 ? 'var(--success-light)' : v <= 2 ? 'var(--danger-light)' : 'var(--warning-light)', color: v >= 4 ? 'var(--success)' : v <= 2 ? 'var(--danger)' : 'var(--warning)', fontWeight: 600 }}>
                        {k === 'energy' ? '⚡' : k === 'hunger' ? '🍽️' : k === 'motivation' ? '💪' : k === 'stress' ? '🧘' : '🎯'} {v}/5
                      </span>
                    ))}
                  </div>
                )}
                {w.photoURLs && Object.values(w.photoURLs).some(u => u) && (
                  <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                    {[{key:'face'},{key:'profile'},{key:'back'}].map(slot =>
                      w.photoURLs[slot.key] ? <ProgressPhoto key={slot.key} src={w.photoURLs[slot.key]} alt={slot.key} onClick={() => setPhotoViewer({ photoURLs: w.photoURLs, slot: slot.key })} style={{ width: '30%', aspectRatio: '3/4', objectFit: 'cover', borderRadius: 6, cursor: 'zoom-in' }} /> : null
                    )}
                  </div>
                )}
                {w.weekHighlight && <div style={{ fontSize: 12, color: 'var(--success)', marginBottom: 3 }}>✨ {w.weekHighlight}</div>}
                {w.weekDifficulty && <div style={{ fontSize: 12, color: 'var(--warning)', marginBottom: 3 }}>⚠️ {w.weekDifficulty}</div>}
                {w.weekNotes && <div style={{ fontSize: 12, color: 'var(--primary)' }}>💬 {w.weekNotes}</div>}
                {w.measurements && (
                  <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border-light)' }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>📏 Mensurations</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {[
                        { key: 'waist', label: 'Taille', emoji: '👗' },
                        { key: 'hips', label: 'Hanches', emoji: '🔵' },
                        { key: 'glutes', label: 'Fesses', emoji: '🍑' },
                        { key: 'thighs', label: 'Cuisses', emoji: '🦵' },
                        { key: 'arms', label: 'Bras', emoji: '💪' },
                      ].filter(m => w.measurements[m.key]).map(m => {
                        const startVal = client.startMeasurements?.[m.key];
                        const val = w.measurements[m.key];
                        const delta = startVal ? +(val - startVal).toFixed(1) : null;
                        return (
                          <div key={m.key} style={{ fontSize: 12, padding: '4px 10px', background: 'var(--bg)', borderRadius: 100 }}>
                            {m.emoji} {m.label}: <strong>{val} cm</strong>
                            {delta !== null && (
                              <span style={{ marginLeft: 4, fontWeight: 700, color: delta < 0 ? 'var(--success)' : delta > 0 ? 'var(--danger)' : 'var(--text-muted)' }}>
                                ({delta > 0 ? '+' : ''}{delta})
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div style={{ marginTop: 12, padding: 12, borderRadius: 12, background: 'var(--bg)', border: '1px solid var(--border-light)' }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--primary)' }}>👟 Pas sur la période</div>
                  {stepStats.count > 0 ? <>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, marginTop: 8 }}>
                      <div><strong style={{ fontSize: 20 }}>{stepStats.average.toLocaleString('fr-FR')}</strong><span style={{ fontSize: 12 }}> pas / jour</span></div>
                      <div><strong>{stepStats.total.toLocaleString('fr-FR')}</strong><span style={{ fontSize: 12 }}> pas au total</span></div>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                      Moyenne sur {stepStats.count} jour{stepStats.count > 1 ? 's' : ''} renseigné{stepStats.count > 1 ? 's' : ''} · repas estimés inclus pour les pas.
                    </div>
                  </> : <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>Nombre de pas non renseigné sur cette période.</div>}
                </div>

                {/* Graphique nutritionnel */}
                {statsToShow?.days && (
                  <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border-light)' }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6 }}>
                      📊 Résumé nutritionnel · {statsToShow.count} jour{statsToShow.count > 1 ? 's' : ''}
                    </div>
                    {statsToShow.incompleteCount > 0 && <p style={{ fontSize: 12, color: 'var(--warning)' }}>
                      {statsToShow.incompleteCount} journée(s) avec calories non renseignées, exclue(s) des moyennes.
                    </p>}
                    <ResponsiveContainer width="100%" height={90}>
                      <BarChart data={statsToShow.days} barSize={14}>
                        <XAxis dataKey="label" tick={{ fontSize: 9 }} />
                        <Tooltip contentStyle={{ fontSize: 11, borderRadius: 8 }} formatter={v => [`${v} kcal`]} />
                        <Bar dataKey="calories" radius={[3,3,0,0]} fill="var(--primary)" opacity={0.8} />
                      </BarChart>
                    </ResponsiveContainer>
                    <div style={{ display: 'flex', gap: 12, marginTop: 4, flexWrap: 'wrap' }}>
                      {[
                        { label: '🔥 Cal.', val: statsToShow.avgCalories, color: 'var(--primary)' },
                        { label: '🥩 Prot.', val: statsToShow.avgProtein, color: '#F59E0B' },
                        { label: '🌾 Gluc.', val: statsToShow.avgCarbs, color: '#EC4899' },
                        { label: '🥑 Lip.', val: statsToShow.avgFat, color: '#7C3AED' },
                      ].map(m => (
                        <div key={m.label} style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {m.label} <strong style={{ color: m.color }}>{m.val ?? 'Non renseigné'}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Commentaire coach */}
                <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border-light)' }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6 }}>💬 Commentaire coach</div>
                  {editingCoachComment === w.id ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <textarea
                        className="input"
                        rows={3}
                        value={coachCommentForm}
                        onChange={e => setCoachCommentForm(e.target.value)}
                        placeholder="Feedback, conseils, points à travailler..."
                        style={{ resize: 'vertical', lineHeight: 1.5, fontSize: 13 }}
                      />
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button className="btn btn-secondary" style={{ flex: 1 }} onClick={() => setEditingCoachComment(null)}>Annuler</button>
                        <button className="btn btn-primary" style={{ flex: 1 }} onClick={async () => {
                          const { doc: d, setDoc: sd } = await import('firebase/firestore');
                          const docKey2 = w.id;
                          await sd(d(db, 'clients', clientId, 'weeklyEntries', docKey2), { coachComment: coachCommentForm }, { merge: true });
                          setWeeklyEntries(prev => prev.map(e => e.id === docKey2 ? { ...e, coachComment: coachCommentForm } : e));
                          setEditingCoachComment(null);
                        }}>✅ Enregistrer</button>
                      </div>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                      <div style={{ fontSize: 13, lineHeight: 1.6, flex: 1, fontStyle: w.coachComment ? 'normal' : 'italic', color: w.coachComment ? 'var(--text)' : 'var(--text-muted)' }}>
                        {w.coachComment || 'Aucun commentaire — clique pour ajouter'}
                      </div>
                      <button className="btn btn-secondary btn-sm" style={{ width: 'auto', flexShrink: 0 }} onClick={() => { setEditingCoachComment(w.id); setCoachCommentForm(w.coachComment || ''); }}>
                        ✏️
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          </div>
        )}

        {/* TARGETS */}
        {activeTab === 'targets' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

            {/* Mode de coaching */}
            <div className="card">
              <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 12 }}>📱 Mode de suivi</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {[
                  { value: 'tracking', label: '📊 Avec comptage', desc: 'Calories + macros via MyFitnessPal' },
                  { value: 'intuitif', label: '🎯 Sans comptage', desc: 'Objectifs par repas, sans compter les calories' },
                ].map(opt => (
                  <button key={opt.value} type="button" onClick={() => saveCoachingMode(opt.value)} style={{
                    padding: '12px 16px', borderRadius: 'var(--radius-sm)', textAlign: 'left', cursor: 'pointer',
                    border: `2px solid ${client.coachingMode === opt.value ? 'var(--primary)' : 'var(--border)'}`,
                    background: client.coachingMode === opt.value ? 'var(--primary-bg)' : 'white',
                    fontFamily: 'var(--font-body)', transition: 'all 0.2s',
                  }}>
                    <div style={{ fontWeight: 700, color: client.coachingMode === opt.value ? 'var(--primary)' : 'var(--text)', fontSize: 13 }}>{opt.label}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{opt.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Objectifs calories/macros (mode tracking) */}
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: editTargets ? 20 : 12 }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>🔢 Objectifs calories & macros</div>
                <button className="btn btn-secondary btn-sm" style={{ width: 'auto' }} onClick={() => {
                  setEditTargets(!editTargets);
                  if (!editTargets) {
                    setTargetsValidFrom(new Date().toISOString().split('T')[0]);
                    setTargetsValidTo('');
                  }
                }}>
                  {editTargets ? 'Annuler' : 'Modifier'}
                </button>
              </div>
              {!editTargets ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {[
                    { label: '🔥 Calories', value: `${targets.calories || '—'} kcal` },
                    { label: '🥩 Protéines', value: `${targets.protein || '—'} g` },
                    { label: '🌾 Glucides', value: `${targets.carbs || '—'} g` },
                    { label: '🥑 Lipides', value: `${targets.fat || '—'} g` },
                    { label: '👟 Pas', value: (targets.steps || 10000).toLocaleString() },
                    { label: '😴 Sommeil', value: `${targets.sleep || 8} h` },
                    { label: '🏋️ Séances/sem', value: targets.sessionsPerWeek || 3 },
                    { label: '⚡ kcal/1000 pas', value: `${targets.kcalPer1000Steps || 20} kcal` },
                    { label: '📉 Déficit séance', value: `${targets.sessionCalorieDeficit || 300} kcal` },
                  ].map(r => (
                    <div key={r.label} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border-light)', fontSize: 13 }}>
                      <span style={{ color: 'var(--text-muted)' }}>{r.label}</span>
                      <span style={{ fontWeight: 700 }}>{r.value}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    {[
                      { key: 'calories', label: '🔥 Calories' },
                      { key: 'protein', label: '🥩 Protéines (g)' },
                      { key: 'carbs', label: '🌾 Glucides (g)' },
                      { key: 'fat', label: '🥑 Lipides (g)' },
                      { key: 'steps', label: '👟 Pas/jour' },
                      { key: 'sleep', label: '😴 Sommeil (h)' },
                      { key: 'sessionsPerWeek', label: '🏋️ Séances/sem' },
                      { key: 'kcalPer1000Steps', label: '⚡ kcal/1000 pas' },
                      { key: 'sessionCalorieDeficit', label: '📉 Déficit séance' },
                    ].map(f => (
                      <div key={f.key} className="input-group">
                        <label className="input-label" style={{ fontSize: 11 }}>{f.label}</label>
                        <input className="input" type="number" value={targets[f.key] || ''} onChange={e => setT(f.key, e.target.value)} />
                      </div>
                    ))}
                  </div>
                  <div style={{ background: 'var(--primary-bg)', borderRadius: 10, padding: '14px', border: '1px solid var(--primary-light)' }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)', marginBottom: 10 }}>📅 Période de validité</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <div className="input-group">
                        <label className="input-label" style={{ fontSize: 11 }}>Date de début</label>
                        <input className="input" type="date" value={targetsValidFrom} onChange={e => setTargetsValidFrom(e.target.value)} />
                      </div>
                      <div className="input-group">
                        <label className="input-label" style={{ fontSize: 11 }}>Date de fin (vide = ouvert)</label>
                        <input className="input" type="date" value={targetsValidTo} onChange={e => setTargetsValidTo(e.target.value)} />
                      </div>
                    </div>
                    <p style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 8 }}>
                      Ces dates définissent sur quels jours ces objectifs s'appliquent dans la balance calorique.
                    </p>
                  </div>
                  <button className="btn btn-primary" onClick={saveTargets} disabled={saving}>
                    {saving ? 'Enregistrement...' : '✅ Enregistrer'}
                  </button>
                  <button className="btn btn-secondary" onClick={resetWeekBalance}>
                    🔄 Remettre la balance semaine à zéro
                  </button>
                  <button className="btn btn-secondary" onClick={recalculerBalances} disabled={saving || auditedMutationsEnabled}>
                    🔁 Recalculer toutes les balances (targets historiques)
                  </button>
                </div>
              )}
            </div>

            {/* Objectifs hebdo — disponibles dans tous les modes */}
            <div className="card">
              <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4 }}>🎯 Objectifs hebdo</div>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 16 }}>
                Active les objectifs de cette semaine. Ils s'affichent dans le suivi quotidien du client sous forme de cases à cocher par repas.
              </p>

              {/* Protéines */}
              <div style={{ padding: '14px 0', borderBottom: '1px solid var(--border-light)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: goalsForm.protein.active ? 10 : 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 20 }}>🥩</span>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>Protéines ≥ 30g à chaque repas</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Matin, midi, soir</div>
                    </div>
                  </div>
                  <button type="button" onClick={() => setGoalsForm(p => ({ ...p, protein: { ...p.protein, active: !p.protein.active } }))} style={{
                    padding: '6px 14px', borderRadius: 100, border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 700,
                    background: goalsForm.protein.active ? 'var(--primary)' : 'var(--border-light)',
                    color: goalsForm.protein.active ? 'white' : 'var(--text-muted)',
                    fontFamily: 'var(--font-body)',
                  }}>{goalsForm.protein.active ? '✅ Actif' : 'Inactif'}</button>
                </div>
                {goalsForm.protein.active && (
                  <button type="button" onClick={() => setGoalsForm(p => ({ ...p, protein: { ...p.protein, includeSnack: !p.protein.includeSnack } }))} style={{
                    padding: '8px 14px', borderRadius: 'var(--radius-sm)', border: `1.5px solid ${goalsForm.protein.includeSnack ? 'var(--primary)' : 'var(--border)'}`,
                    background: goalsForm.protein.includeSnack ? 'var(--primary-bg)' : 'white', cursor: 'pointer',
                    fontSize: 12, fontWeight: 600, color: goalsForm.protein.includeSnack ? 'var(--primary)' : 'var(--text-muted)',
                    fontFamily: 'var(--font-body)',
                  }}>
                    {goalsForm.protein.includeSnack ? '✅' : '○'} Inclure collation ≥ 15g
                  </button>
                )}
              </div>

              {/* Légumes */}
              <div style={{ padding: '14px 0', borderBottom: '1px solid var(--border-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 20 }}>🥦</span>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>Légumes ≥ 250g par repas</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Midi et soir</div>
                  </div>
                </div>
                <button type="button" onClick={() => setGoalsForm(p => ({ ...p, vegetables: { ...p.vegetables, active: !p.vegetables.active } }))} style={{
                  padding: '6px 14px', borderRadius: 100, border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 700,
                  background: goalsForm.vegetables.active ? 'var(--primary)' : 'var(--border-light)',
                  color: goalsForm.vegetables.active ? 'white' : 'var(--text-muted)',
                  fontFamily: 'var(--font-body)',
                }}>{goalsForm.vegetables.active ? '✅ Actif' : 'Inactif'}</button>
              </div>

              {/* Fruits */}
              <div style={{ padding: '14px 0', borderBottom: '1px solid var(--border-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 20 }}>🍎</span>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>2 fruits minimum / jour</div>
                  </div>
                </div>
                <button type="button" onClick={() => setGoalsForm(p => ({ ...p, fruits: { ...p.fruits, active: !p.fruits.active } }))} style={{
                  padding: '6px 14px', borderRadius: 100, border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 700,
                  background: goalsForm.fruits.active ? 'var(--primary)' : 'var(--border-light)',
                  color: goalsForm.fruits.active ? 'white' : 'var(--text-muted)',
                  fontFamily: 'var(--font-body)',
                }}>{goalsForm.fruits.active ? '✅ Actif' : 'Inactif'}</button>
              </div>

              {/* Malbouffe */}
              <div style={{ padding: '14px 0', borderBottom: '1px solid var(--border-light)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: goalsForm.junkfood.active ? 10 : 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 20 }}>🍕</span>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>Limite malbouffe</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Le client entre ses calories malbouffe</div>
                    </div>
                  </div>
                  <button type="button" onClick={() => setGoalsForm(p => ({ ...p, junkfood: { ...p.junkfood, active: !p.junkfood.active } }))} style={{
                    padding: '6px 14px', borderRadius: 100, border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 700,
                    background: goalsForm.junkfood.active ? 'var(--primary)' : 'var(--border-light)',
                    color: goalsForm.junkfood.active ? 'white' : 'var(--text-muted)',
                    fontFamily: 'var(--font-body)',
                  }}>{goalsForm.junkfood.active ? '✅ Actif' : 'Inactif'}</button>
                </div>
                {goalsForm.junkfood.active && (
                  <div className="input-group">
                    <label className="input-label">Limite max (kcal/jour)</label>
                    <input className="input" type="number" value={goalsForm.junkfood.maxCalories} onChange={e => setGoalsForm(p => ({ ...p, junkfood: { ...p.junkfood, maxCalories: +e.target.value } }))} placeholder="Ex: 300" />
                  </div>
                )}
              </div>

              <button className="btn btn-primary" style={{ marginTop: 16 }} onClick={saveWeekGoals} disabled={savingGoals}>
                {savingGoals ? 'Enregistrement...' : '✅ Appliquer pour cette semaine'}
              </button>
            </div>

            {/* Découpage repas & aliments personnalisés */}
            <div className="card">
              <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 4 }}>🍽️ Fiches repas — Découpage calorique</div>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 16 }}>
                Définis le % de calories par repas. Total actuel : {Object.values(mealSplit).reduce((a,b)=>a+b,0) + (hasSnack ? 0 : 0)}%.
              </p>

              {[
                { key: 'morning', label: 'Petit-déjeuner 🌅' },
                { key: 'lunch', label: 'Déjeuner ☀️' },
                { key: 'dinner', label: 'Dîner 🌙' },
              ].map(m => (
                <div key={m.key} style={{ marginBottom: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <label style={{ fontSize: 13, fontWeight: 600 }}>{m.label}</label>
                    <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--primary)' }}>{mealSplit[m.key]}%</span>
                  </div>
                  <input type="range" min="0" max="60" value={mealSplit[m.key]}
                    onChange={e => setMealSplit(p => ({ ...p, [m.key]: +e.target.value }))}
                    style={{ width: '100%', accentColor: 'var(--primary)' }} />
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    ≈ {Math.round((client.targets?.calories || 2000) * mealSplit[m.key] / 100)} kcal · {Math.round((client.targets?.protein || 130) * mealSplit[m.key] / 100)}g prot · {Math.round((client.targets?.carbs || 150) * mealSplit[m.key] / 100)}g gluc · {Math.round((client.targets?.fat || 55) * mealSplit[m.key] / 100)}g lip
                  </div>
                </div>
              ))}

              {/* Collation */}
              <div style={{ padding: '12px 0', borderTop: '1px solid var(--border-light)', marginTop: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: hasSnack ? 10 : 0 }}>
                  <label style={{ fontSize: 13, fontWeight: 600 }}>Collation 🍱</label>
                  <button type="button" onClick={() => setHasSnack(!hasSnack)} style={{
                    padding: '5px 12px', borderRadius: 100, border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 700,
                    background: hasSnack ? 'var(--primary)' : 'var(--border-light)',
                    color: hasSnack ? 'white' : 'var(--text-muted)', fontFamily: 'var(--font-body)',
                  }}>{hasSnack ? '✅ Incluse' : 'Non incluse'}</button>
                </div>
                {hasSnack && (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>% calories</span>
                      <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--primary)' }}>{mealSplit.snack || 10}%</span>
                    </div>
                    <input type="range" min="5" max="25" value={mealSplit.snack || 10}
                      onChange={e => setMealSplit(p => ({ ...p, snack: +e.target.value }))}
                      style={{ width: '100%', accentColor: 'var(--primary)' }} />
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      ≈ {Math.round((client.targets?.calories || 2000) * (mealSplit.snack || 10) / 100)} kcal
                    </div>
                  </div>
                )}
              </div>

              <p className="native-section-note">Total : {Number(mealSplit.morning||0)+Number(mealSplit.lunch||0)+Number(mealSplit.dinner||0)+(hasSnack?Number(mealSplit.snack||10):0)} % / 100 %</p>{mealSplitError&&<p role="alert" className="alert alert-error">{mealSplitError}</p>}<button className="btn btn-primary" style={{ marginTop: 16 }} onClick={saveMealSplit} disabled={savingMealSplit}>
                {savingMealSplit ? 'Enregistrement...' : '✅ Enregistrer le découpage'}
              </button>
            </div>

            {/* Aliments personnalisés */}
            <div className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>➕ Aliments personnalisés</div>
                <button className="btn btn-secondary btn-sm" style={{ width: 'auto' }} onClick={() => setShowAddFood(!showAddFood)}>
                  {showAddFood ? 'Annuler' : '+ Ajouter'}
                </button>
              </div>

              {/* Liste des aliments custom */}
              {Object.entries(customFoods).map(([macro, foods]) =>
                foods.length > 0 ? (
                  <div key={macro} style={{ marginBottom: 10 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6, textTransform: 'uppercase' }}>
                      {macro === 'protein' ? '🥩 Protéines' : macro === 'carbs' ? '🍚 Glucides' : '🥑 Lipides'}
                    </div>
                    {foods.map((f, i) => (
                      <div key={i} style={{ fontSize: 13, padding: '4px 8px', background: 'var(--bg)', borderRadius: 6, marginBottom: 4 }}>
                        {f.emoji} {f.name} — {f.visual}
                      </div>
                    ))}
                  </div>
                ) : null
              )}
              {Object.values(customFoods).every(arr => arr.length === 0) && !showAddFood && (
                <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>Aucun aliment personnalisé pour ce client.</p>
              )}

              {showAddFood && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12, padding: 14, background: 'var(--bg)', borderRadius: 10 }}>
                  <div className="input-group">
                    <label className="input-label">Macro</label>
                    <select className="input" value={newFood.macro} onChange={e => setNewFood(p => ({ ...p, macro: e.target.value }))}>
                      <option value="protein">🥩 Protéines</option>
                      <option value="carbs">🍚 Glucides</option>
                      <option value="fat">🥑 Lipides</option>
                    </select>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div className="input-group">
                      <label className="input-label">Nom</label>
                      <input className="input" value={newFood.name} onChange={e => setNewFood(p => ({ ...p, name: e.target.value }))} placeholder="Ex: Cottage cheese" />
                    </div>
                    <div className="input-group">
                      <label className="input-label">Emoji</label>
                      <input className="input" value={newFood.emoji} onChange={e => setNewFood(p => ({ ...p, emoji: e.target.value }))} />
                    </div>
                    <div className="input-group">
                      <label className="input-label">Unité</label>
                      <select className="input" value={newFood.unit} onChange={e => setNewFood(p => ({ ...p, unit: e.target.value }))}>
                        <option value="g">g</option>
                        <option value="c.s.">c.s.</option>
                        <option value="c.à.c">c.à.c</option>
                        <option value="unité">unité</option>
                        <option value="tranche">tranche</option>
                      </select>
                    </div>
                    <div className="input-group">
                      <label className="input-label">g par unité</label>
                      <input className="input" type="number" value={newFood.gramsPerUnit} onChange={e => setNewFood(p => ({ ...p, gramsPerUnit: +e.target.value }))} />
                    </div>
                    <div className="input-group">
                      <label className="input-label">
                        {newFood.macro === 'protein' ? 'Prot/100g' : newFood.macro === 'carbs' ? 'Gluc/100g' : 'Lip/100g'}
                      </label>
                      <input className="input" type="number" value={newFood.macro === 'protein' ? newFood.protPer100g : newFood.macro === 'carbs' ? newFood.carbsPer100g : newFood.fatPer100g}
                        onChange={e => setNewFood(p => ({ ...p, [`${newFood.macro === 'protein' ? 'prot' : newFood.macro === 'carbs' ? 'carbs' : 'fat'}Per100g`]: +e.target.value }))}
                        placeholder="g" />
                    </div>
                  </div>
                  <div className="input-group">
                    <label className="input-label">Repère visuel</label>
                    <input className="input" value={newFood.visual} onChange={e => setNewFood(p => ({ ...p, visual: e.target.value }))} placeholder="Ex: 1 pot = 150g" />
                  </div>
                  <button className="btn btn-primary" onClick={saveCustomFood} disabled={!newFood.name}>
                    ✅ Ajouter cet aliment
                  </button>
                </div>
              )}
            </div>

          </div>
        )}
      {/* CONSULTATION */}
        {activeTab === 'consultation' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {clientConsultation ? (
              <>
                <div className="card" style={{ background: 'var(--primary-bg)', border: '1.5px solid var(--primary-light)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 15 }}>📋 Consultation du {clientConsultation.date}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                        {clientConsultation.finalized ? '✅ Finalisée' : '⏳ En cours'}
                        {clientConsultation.offerChosen && ` · ${clientConsultation.offerChosen === 'platinum' ? '💎 Platinum' : clientConsultation.offerChosen === 'gold' ? '🥇 Gold' : clientConsultation.offerChosen === 'thinking' ? '🤔 Réflexion' : '❌ Non'}`}
                      </div>
                    </div>
                    <a href={`/coach/consultation/${clientConsultation.id}`} style={{ fontSize: 12, color: 'var(--primary)', fontWeight: 700, textDecoration: 'none' }}>Modifier →</a>
                  </div>
                </div>

                {[
                  { label: '🎯 Objectif profond', value: clientConsultation.whyNow },
                  { label: '📏 Objectif chiffré', value: clientConsultation.goalMeasurable },
                  { label: '⭐ Dans 6 mois', value: clientConsultation.in6months },
                  { label: '💪 Prête à changer', value: clientConsultation.readyToChange },
                  { label: '🏋️ Sport', value: clientConsultation.sportType ? `${clientConsultation.sportType} · ${clientConsultation.sportFreq}` : null },
                  { label: '📊 Mode suivi', value: clientConsultation.modeDecision },
                  { label: '🥂 Week-end', value: clientConsultation.weekend },
                  { label: '⚠️ Frein n°1', value: clientConsultation.mainBrake },
                  { label: '💡 Forces / leviers', value: clientConsultation.strengths },
                  { label: '📋 Stratégie', value: clientConsultation.strategy },
                  { label: '✅ Prochaine action', value: clientConsultation.nextAction },
                ].filter(item => item.value).map((item, i) => (
                  <div key={i} className="card" style={{ padding: '12px 14px' }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 4 }}>{item.label}</div>
                    <div style={{ fontSize: 14, lineHeight: 1.6 }}>{item.value}</div>
                  </div>
                ))}

                {/* Journée alimentaire */}
                {(clientConsultation.mealMorning || clientConsultation.mealLunch || clientConsultation.mealDinner) && (
                  <div className="card">
                    <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 12 }}>🍽️ Journée alimentaire type</div>
                    {[
                      { label: '🌅 Matin', val: clientConsultation.mealMorning, ctx: clientConsultation.mealMorningHunger },
                      { label: '☀️ Midi', val: clientConsultation.mealLunch, ctx: clientConsultation.mealLunchHunger },
                      { label: '🌙 Soir', val: clientConsultation.mealDinner, ctx: clientConsultation.mealDinnerHunger },
                      { label: '🥤 Boissons', val: clientConsultation.drinks, ctx: null },
                    ].filter(m => m.val).map((m, i) => (
                      <div key={i} style={{ marginBottom: 10, paddingBottom: 10, borderBottom: '1px solid var(--border-light)' }}>
                        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)' }}>{m.label}</div>
                        <div style={{ fontSize: 13, marginTop: 2 }}>{m.val}</div>
                        {m.ctx && <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2, fontStyle: 'italic' }}>{m.ctx}</div>}
                      </div>
                    ))}
                  </div>
                )}

                {/* Santé */}
                {clientConsultation.healthNotes && (
                  <div className="card">
                    <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 6 }}>🏥 Notes santé</div>
                    <div style={{ fontSize: 13, lineHeight: 1.6 }}>{clientConsultation.healthNotes}</div>
                  </div>
                )}
              </>
            ) : (
              <div className="card" style={{ textAlign: 'center', padding: 32 }}>
                <div style={{ fontSize: 36, marginBottom: 12 }}>📋</div>
                <p style={{ fontSize: 14, color: 'var(--text-muted)', marginBottom: 16 }}>Aucune consultation attachée à ce client.</p>
                <a href="/coach/consultation/new" style={{ display: 'inline-block', padding: '12px 24px', background: 'var(--primary)', color: 'white', borderRadius: 100, fontWeight: 700, fontSize: 13, textDecoration: 'none' }}>
                  + Nouvelle consultation
                </a>
              </div>
            )}
          </div>
        )}

      </div>
    {photoViewer && (
      <PhotoViewer
        photoURLs={photoViewer.photoURLs}
        initialSlot={photoViewer.slot}
        onClose={() => setPhotoViewer(null)}
      />
    )}
    </div>
  );
}
