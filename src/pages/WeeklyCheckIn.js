import DecimalInput from '../components/DecimalInput';
import {PageHeading} from '../components/AppFrame';
// src/pages/WeeklyCheckIn.js
import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../firebase';
import { doc, setDoc, getDoc, serverTimestamp, collection, query, where, getDocsFromServer } from 'firebase/firestore';
import { format, subDays } from 'date-fns';
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Tooltip, ReferenceLine, Cell } from 'recharts';
import { fr } from 'date-fns/locale';
import TabBar from '../components/TabBar';
import PhotoViewer from '../components/PhotoViewer';
import ProgressPhoto from '../components/ProgressPhoto';
import {privatePhotosEnabled,uploadPrivatePhoto,isSavedPhoto} from '../utils/privatePhotos';
import { readWeeklyEntries, summarizeWeeklyDays } from '../utils/weeklyEntries';

const CLOUDINARY_CLOUD = 'dduaqnygn';
const CLOUDINARY_PRESET = 'fitlog_photos';

const QUESTIONNAIRE = [
  { key: 'energy', label: '⚡ Niveau d\'énergie cette semaine', min: '😴 Épuisé(e)', max: '🚀 Plein(e) d\'énergie' },
  { key: 'hunger', label: '🍽️ Gestion de la faim', min: '😫 Difficile', max: '😊 Facile' },
  { key: 'motivation', label: '💪 Motivation sportive', min: '😔 Aucune', max: '🔥 Maximale' },
  { key: 'stress', label: '🧘 Niveau de stress', min: '😰 Très stressé(e)', max: '😌 Serein(e)' },
  { key: 'adherence', label: '🎯 Respect du programme', min: '❌ Peu suivi', max: '✅ Parfaitement' },
];

const SAVE_ERRORS = new Map([
  ['permission-denied', 'Fitlog a refusé cet envoi. Garde cette page ouverte et indique le code BILAN-ACCÈS à ta coach.'],
  ['unauthenticated', 'Ta session a expiré. Copie tes réponses avant de te reconnecter. Code BILAN-SESSION.'],
  ['unavailable', 'Le serveur est temporairement inaccessible. Tes réponses sont encore dans le formulaire. Code BILAN-RÉSEAU.'],
  ['deadline-exceeded', 'Le serveur a mis trop de temps à répondre. Tes réponses sont encore dans le formulaire. Code BILAN-DÉLAI.'],
  ['invalid-argument', 'Fitlog a refusé le format de ce bilan. Garde cette page ouverte et indique le code BILAN-FORMAT à ta coach.'],
]);

const PHOTO_SLOTS = [
  { key: 'face', label: 'Face' },
  { key: 'profile', label: 'Profil' },
  { key: 'back', label: 'Dos' },
];

export default function WeeklyCheckIn({ coachMode }) {
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const selectedBilanId = params.get('bilan');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [weekStats, setWeekStats] = useState(null);
  const [saved, setSaved] = useState(false);
  const [uploadingSlots, setUploadingSlots] = useState(new Set());
  const uploadingSlot = uploadingSlots.size > 0 ? [...uploadingSlots][0] : null;
  const [photoViewer, setPhotoViewer] = useState(null);
  const [profile, setProfile] = useState(null);
  const [weekOffset, setWeekOffset] = useState(0);
  const existingBilansRef = useRef([]); // ref = pas de re-render
  const [existingBilansCount, setExistingBilansCount] = useState(0);
  const [weightDaysCount, setWeightDaysCount] = useState(0);
  const [currentWeekKey, setCurrentWeekKey] = useState('');
  const [currentWeekEnd, setCurrentWeekEnd] = useState('');
  const [photoURLs, setPhotoURLs] = useState({ face: null, profile: null, back: null });
  const fileRefs = { face: useRef(), profile: useRef(), back: useRef() };

  // Seven completed days; the day of submission is not included.
  // Pour les semaines passées : naviguer dans les bilans existants
  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const isCurrentWeek = !selectedBilanId && weekOffset === 0;
  // Navigation : semaine en cours = aujourd'hui, passées = bilans existants
  const pastBilan = selectedBilanId ? existingBilansRef.current.find(b => b.id === selectedBilanId) : weekOffset > 0 ? existingBilansRef.current[weekOffset - 1] : null;
  // weekKey = date de saisie (aujourd'hui pour le nouveau, date du bilan existant pour les anciens)
  const weekKey = isCurrentWeek ? todayStr : (pastBilan?.id || pastBilan?.weekKey || pastBilan?.weekStart || todayStr);
  const weekStart = isCurrentWeek ? format(subDays(new Date(), 7), 'yyyy-MM-dd') : pastBilan?.weekStart;
  const weekEnd = isCurrentWeek ? format(subDays(new Date(), 1), 'yyyy-MM-dd') : pastBilan?.weekEnd;
  const weekLabel = weekStart && weekEnd
    ? format(new Date(weekStart), "d MMM", { locale: fr }) + ' → ' + format(new Date(weekEnd), "d MMM yyyy", { locale: fr })
    : 'Période non renseignée';
  const [prevMeasurements, setPrevMeasurements] = useState(null);

  const [form, setForm] = useState({
    waist: '', hips: '', glutes: '', thighs: '', arms: '',
    energy: '', hunger: '', motivation: '', stress: '', adherence: '',
    weekNotes: '', weekHighlight: '', weekDifficulty: '',
    avgWeight: '',
  });

  function set(key, val) { setForm(p => ({ ...p, [key]: val })); }

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setLoadError('');
      setSaveError('');
      try {
        // Profil
        const profileDoc = await getDoc(doc(db, 'clients', currentUser.uid));
        if (!active) return;
        if (!profileDoc.exists()) { setLoadError('Profil introuvable.'); return; }
        const p = profileDoc.data();
        setProfile(p);

        // Charger tous les bilans existants
        const bilanSnap = await getDocsFromServer(collection(db, 'clients', currentUser.uid, 'weeklyEntries'));
        if (!active) return;
        const allBilans = readWeeklyEntries(bilanSnap).reverse();
        existingBilansRef.current = allBilans;
        setExistingBilansCount(allBilans.length);

        // Déterminer weekKey selon offset
        const isNow = !selectedBilanId && weekOffset === 0;
        const past = selectedBilanId ? allBilans.find(b => b.id === selectedBilanId) : weekOffset > 0 ? allBilans[weekOffset - 1] : null;
        if (!isNow && !past) { setLoadError('Ce bilan n’existe plus. Reviens au bilan actuel.'); return; }
        const wKey = isNow ? format(new Date(), 'yyyy-MM-dd') : (past?.id || past?.weekKey || past?.weekStart || format(new Date(), 'yyyy-MM-dd'));
        const wEnd = isNow ? format(subDays(new Date(), 1), 'yyyy-MM-dd') : past.weekEnd;
        const wStart = isNow ? format(subDays(new Date(), 7), 'yyyy-MM-dd') : past.weekStart;
        setCurrentWeekKey(wKey);
        setCurrentWeekEnd(wEnd);

        // Bilan de la semaine affichée
        const savedBilan = allBilans.find(bilan => bilan.id === wKey);
        const previous = isNow ? allBilans.find(bilan => bilan.bilanDate < todayStr) : allBilans[allBilans.findIndex(b => b.id === past?.id) + 1];
        setPrevMeasurements(previous?.measurements || null);
        if (savedBilan) {
          const d = savedBilan;
          setForm({
            waist: d.measurements?.waist || '', hips: d.measurements?.hips || '',
            glutes: d.measurements?.glutes || '', thighs: d.measurements?.thighs || '',
            arms: d.measurements?.arms || '', energy: d.questionnaire?.energy || '',
            hunger: d.questionnaire?.hunger || '', motivation: d.questionnaire?.motivation || '',
            stress: d.questionnaire?.stress || '', adherence: d.questionnaire?.adherence || '',
            weekNotes: d.weekNotes || '', weekHighlight: d.weekHighlight || '',
            weekDifficulty: d.weekDifficulty || '', avgWeight: d.avgWeight || '',
          });
          setPhotoURLs(d.photoURLs || { face: null, profile: null, back: null });
        } else {
          setForm({ waist:'', hips:'', glutes:'', thighs:'', arms:'', energy:'', hunger:'', motivation:'', stress:'', adherence:'', weekNotes:'', weekHighlight:'', weekDifficulty:'', avgWeight:'' });
          setPhotoURLs({ face: null, profile: null, back: null });
        }

        // Stats nutritionnelles
        const snap = wStart && wEnd ? await getDocsFromServer(query(
          collection(db, 'clients', currentUser.uid, 'dailyEntries'),
          where('date', '>=', wStart), where('date', '<=', wEnd),
        )) : null;
        if (!active) return;
        const entries = (snap?.docs || []).map(d => d.data()).sort((a, b) => a.date.localeCompare(b.date));
        if (entries.length > 0) {
          const days = entries.map(e => ({ date: e.date, label: format(new Date(e.date), 'EEE', { locale: fr }), steps: e.steps ?? null, estimatedMeals: e.estimatedMeals ?? false, birthdayExcluded: e.birthdayExcluded ?? false, calories: e.calories || 0, protein: e.protein || 0, carbs: e.carbs || 0, fat: e.fat || 0 }));
          setWeekStats(summarizeWeeklyDays(days));
        } else {
          setWeekStats(summarizeWeeklyDays(savedBilan?.weekStats?.days));
        }

        // Poids moyen
        const weightEntries = entries.filter(e => e.weight);
        setWeightDaysCount(weightEntries.length);
        if (weightEntries.length > 0 && !savedBilan) {
          const avgW = weightEntries.reduce((s,e) => s + e.weight, 0) / weightEntries.length;
          setForm(prev => ({ ...prev, avgWeight: +avgW.toFixed(1) }));
        }

      } catch (error) {
        if (!active) return;
        console.error('Impossible de charger le bilan', error);
        setLoadError('Impossible de charger le bilan. Vérifie ta connexion et tes droits d’accès, puis recharge la page.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, [currentUser.uid, weekOffset, todayStr]);
  async function uploadToCloudinary(file, slot, clientProfile) {
    if(privatePhotosEnabled)return uploadPrivatePhoto(file,{clientId:currentUser.uid,category:'weekly'});
    const lastName = (clientProfile?.lastName || 'client').toLowerCase().replace(/\s/g, '_');
    const firstName = (clientProfile?.firstName || '').toLowerCase().replace(/\s/g, '_');
    const publicId = `fitlog/${currentUser.uid}/${weekKey}_${lastName}_${firstName}_${slot}_${Date.now()}`;

    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', CLOUDINARY_PRESET);
    formData.append('public_id', publicId);

    const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD}/image/upload`, {
      method: 'POST',
      body: formData,
    });
    const data = await res.json();
    if (data.secure_url) return data.secure_url;
    throw new Error('Upload failed');
  }

  async function compressImage(file, maxSizeMB = 1) {
    return new Promise(resolve => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let w = img.width, h = img.height;
        const maxPx = 1600;
        if (w > maxPx || h > maxPx) {
          if (w > h) { h = Math.round(h * maxPx / w); w = maxPx; }
          else { w = Math.round(w * maxPx / h); h = maxPx; }
        }
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        canvas.toBlob(blob => resolve(new File([blob], file.name, { type: 'image/jpeg' })), 'image/jpeg', 0.82);
        URL.revokeObjectURL(url);
      };
      img.src = url;
    });
  }

  async function handlePhotoSelect(slot, file) {
    if (!file) return;
    const previous=photoURLs[slot];
    // Preview immédiat
    const reader = new FileReader();
    reader.onload = e => setPhotoURLs(p => ({ ...p, [slot]: e.target.result }));
    if(!privatePhotosEnabled)reader.readAsDataURL(file);

    // Upload Cloudinary avec compression
    setUploadingSlots(prev => new Set([...prev, slot]));
    try {
      const compressed = privatePhotosEnabled?file:await compressImage(file);
      const profileDoc = await getDoc(doc(db, 'clients', currentUser.uid));
      const profile = profileDoc.exists() ? profileDoc.data() : {};
      const url = await uploadToCloudinary(compressed, slot, profile);
      setPhotoURLs(p => ({ ...p, [slot]: url }));
    } catch (e) {
      setPhotoURLs(p=>({...p,[slot]:previous}));
      console.error('Upload error', e);
      alert('Erreur upload photo. Réessaie ou passe à une photo plus légère.');
    }
    setUploadingSlots(prev => { const s = new Set(prev); s.delete(slot); return s; });
  }

  async function handleSave() {
    if (uploadingSlot) {
      alert('Une photo est encore en cours d\'upload, attends quelques secondes.');
      return;
    }
    setSaveError('');
    setSaving(true);
    try {
      const saveKey = currentWeekKey || weekKey;
      const saveEnd = currentWeekEnd || weekEnd;
      // Filtrer les URLs non-Cloudinary (base64 preview, blob...)
      const safePhotoURLs = {};
      Object.entries(photoURLs).forEach(([k, v]) => {
        if (isSavedPhoto(v)) safePhotoURLs[k] = v;
      });
      await setDoc(doc(db, 'clients', currentUser.uid, 'weeklyEntries', saveKey), {
        weekKey: saveKey,
        ...(weekStart ? { weekStart } : {}),
        ...(saveEnd ? { weekEnd: saveEnd } : {}),
        bilanDate: isCurrentWeek ? todayStr : (pastBilan?.bilanDate || saveKey),
        avgWeight: form.avgWeight ? +form.avgWeight : null,
        measurements: {
          waist: form.waist ? +form.waist : null,
          hips: form.hips ? +form.hips : null,
          glutes: form.glutes ? +form.glutes : null,
          thighs: form.thighs ? +form.thighs : null,
          arms: form.arms ? +form.arms : null,
        },
        questionnaire: {
          energy: form.energy ? +form.energy : null,
          hunger: form.hunger ? +form.hunger : null,
          motivation: form.motivation ? +form.motivation : null,
          stress: form.stress ? +form.stress : null,
          adherence: form.adherence ? +form.adherence : null,
        },
        photoURLs: safePhotoURLs,
        weekNotes: form.weekNotes,
        weekHighlight: form.weekHighlight,
        weekDifficulty: form.weekDifficulty,
        weekStats: weekStats || null,
        updatedAt: serverTimestamp(),
      }, { merge: true });
      setSaved(true);
      setTimeout(() => {
        if (coachMode) navigate('/coach');
        else navigate('/dashboard');
      }, 1400);
    } catch (e) {
      setSaveError(SAVE_ERRORS.get(e?.code) ||
        'Fitlog n’a pas pu enregistrer le bilan. Garde cette page ouverte et indique le code BILAN-ENVOI à ta coach.');
    } finally {
      setSaving(false);
    }
  }

  const backUrl = coachMode ? '/coach' : '/dashboard';

  if (loading) return <div className="app-shell student-workspace-shell native-weeklycheckin"><div className="loading"><div className="spinner" /></div></div>;

  if (loadError) return <div className="app-shell student-workspace-shell native-weeklycheckin"><div className="card" role="alert">{loadError}<Link to={backUrl}>Retour</Link></div></div>;

  return (
    <div className="app-shell student-workspace-shell native-weeklycheckin">
      <div className="top-nav">
        <Link to={backUrl} style={{ textDecoration: 'none', color: 'var(--text-muted)', fontSize: 22 }}>←</Link>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button onClick={() => setWeekOffset(w => Math.min(w + 1, existingBilansCount))} disabled={weekOffset >= existingBilansCount} style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer', color: 'var(--text-muted)', padding: '0 4px' }}>←</button>
          <div style={{ textAlign: 'center' }}>
            <div className="top-nav-title" style={{ fontSize: 13 }}>{isCurrentWeek ? 'Cette semaine' : weekLabel}</div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{weekLabel}</div>
          </div>
          <button onClick={() => setWeekOffset(w => Math.max(0, w - 1))} disabled={isCurrentWeek} style={{ background: 'none', border: 'none', fontSize: 18, cursor: isCurrentWeek ? 'default' : 'pointer', color: isCurrentWeek ? 'var(--border)' : 'var(--text-muted)', padding: '0 4px' }}>→</button>
        </div>
        <div style={{ width: 24 }} />
      </div>

      <div className="page">
        <PageHeading eyebrow="MON RENDEZ-VOUS AVEC MOI" title="Mon bilan" description="Ta semaine dans son ensemble, au jour qui te convient."/><Link className="native-history-link" to="/bilans">📚 Mon journal des bilans →</Link><div className="native-week-selector"><label htmlFor="weekly-choice">📓 Choisir un bilan</label><select className="input" id="weekly-choice" value={selectedBilanId || ''} disabled={saving || !!uploadingSlot} onChange={e=>navigate(e.target.value?`/checkin/weekly?bilan=${encodeURIComponent(e.target.value)}`:'/checkin/weekly')}><option value="">Mon bilan actuel</option>{existingBilansRef.current.map(b=><option key={b.id} value={b.id}>{b.bilanDate?`Bilan du ${b.bilanDate}`:'Bilan sans date'}</option>)}</select></div>

        <p style={{ fontSize: 14, color: 'var(--text-muted)', marginBottom: 24 }}>📅 {weekLabel} · Bilan du {format(new Date(isCurrentWeek ? todayStr : pastBilan?.bilanDate || todayStr), 'd MMM yyyy', { locale: fr })}</p>
        {saved && <div className="alert alert-success">✅ Bilan enregistré !</div>}

        {/* Weight */}
        <div className="card" style={{ marginBottom: 16 }}>
          <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 12 }}>⚖️ Poids moyen de la semaine</div>
          <DecimalInput className="input" value={form.avgWeight} onValueChange={value => set('avgWeight', value)} placeholder="ex: 63,8" />
        </div>

        {/* Measurements */}
        <div className="card" style={{ marginBottom: 16 }}>
          <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 4 }}>📏 Mensurations (cm)</div>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 16 }}>Le matin, à jeun, toujours au même endroit.</p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            {[
              { key: 'waist', label: 'Taille', emoji: '👗' },
              { key: 'hips', label: 'Hanches', emoji: '🔵' },
              { key: 'glutes', label: 'Fesses', emoji: '🍑' },
              { key: 'thighs', label: 'Cuisses', emoji: '🦵' },
              { key: 'arms', label: 'Bras', emoji: '💪' },
            ].map(m => {
              const current = form[m.key] ? +form[m.key] : null;
              const prev = prevMeasurements?.[m.key] ?? null;
              const start = profile?.startMeasurements?.[m.key] ?? null;
              const deltaWeek = current !== null && prev !== null ? +(current - prev).toFixed(1) : null;
              const deltaStart = current !== null && start !== null ? +(current - start).toFixed(1) : null;
              return (
                <div key={m.key} className="input-group">
                  <label className="input-label">{m.emoji} {m.label}</label>
                  <input className="input" type="number" value={form[m.key]} onChange={e => set(m.key, e.target.value)} placeholder="cm" step="0.5" />
                  {(deltaWeek !== null || deltaStart !== null) && (
                    <div style={{ display: 'flex', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                      {deltaWeek !== null && (
                        <span style={{ fontSize: 11, fontWeight: 700, color: deltaWeek < 0 ? 'var(--success)' : deltaWeek > 0 ? 'var(--danger)' : 'var(--text-muted)' }}>
                          {deltaWeek > 0 ? '+' : ''}{deltaWeek} vs S-1
                        </span>
                      )}
                      {deltaStart !== null && (
                        <span style={{ fontSize: 11, fontWeight: 700, color: deltaStart < 0 ? 'var(--success)' : deltaStart > 0 ? 'var(--danger)' : 'var(--text-muted)', opacity: 0.75 }}>
                          {deltaStart > 0 ? '+' : ''}{deltaStart} vs départ
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Photos */}
        <div className="card" style={{ marginBottom: 16 }}>
          <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 4 }}>📸 Photos de progression</div>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 16 }}>{privatePhotosEnabled?'Photos facultatives, accessibles à toi et aux coachs rattachés à ton suivi.':'Photos facultatives pour suivre ta progression.'}</p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
            {PHOTO_SLOTS.map(slot => (
              <div key={slot.key} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                <div
                  role="button" tabIndex={0} aria-label={`Choisir la photo ${slot.label}`} aria-disabled={uploadingSlots.has(slot.key)}
                  onKeyDown={e=>{if(e.target===e.currentTarget&&!uploadingSlots.has(slot.key)&&['Enter',' '].includes(e.key)){e.preventDefault();fileRefs[slot.key].current.click();}}}
                  onClick={() => !uploadingSlots.has(slot.key) && fileRefs[slot.key].current.click()}
                  style={{
                    width: '100%', aspectRatio: '3/4', borderRadius: 'var(--radius-sm)',
                    border: `2px dashed ${photoURLs[slot.key] ? 'var(--primary)' : 'var(--border)'}`,
                    background: photoURLs[slot.key] ? 'transparent' : 'var(--bg)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    cursor: uploadingSlots.has(slot.key) ? 'wait' : 'pointer', overflow: 'hidden',
                  }}>
                  {uploadingSlots.has(slot.key) ? (
                    <div style={{ textAlign: 'center' }}>
                      <div className="spinner" style={{ width: 24, height: 24, margin: '0 auto' }} />
                      <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 6 }}>Upload...</div>
                    </div>
                  ) : photoURLs[slot.key] ? (
                    <ProgressPhoto src={photoURLs[slot.key]} alt={slot.label} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: 28, color: 'var(--text-light)' }}>+</div>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{slot.label}</div>
                    </div>
                  )}
                </div>
                <input
                  ref={fileRefs[slot.key]}
                  type="file" accept="image/*"
                  style={{ display: 'none' }}
                  onChange={e => { handlePhotoSelect(slot.key, e.target.files[0]); e.target.value = ''; }}
                />
                <span style={{ fontSize: 11, color: photoURLs[slot.key] ? 'var(--success)' : 'var(--text-muted)', fontWeight: 600 }}>
                  {photoURLs[slot.key] ? '✅ ' : ''}{slot.label}
                </span>
              </div>
            ))}
          </div>
        </div>


        {/* Week nutrition summary */}
        {profile?.coachingMode !== 'intuitif' && weekStats && weekStats.count > 0 && (
          <div className="card" style={{ marginBottom: 16 }}>
            <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 4 }}>📊 Résumé nutritionnel de la semaine</div>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 16 }}>Basé sur {weekStats.count} jour{weekStats.count > 1 ? 's' : ''} avec apports renseignés, hors repas estimés et journées exclues.</p>
            {weekStats.incompleteCount > 0 && <p style={{ fontSize: 12, color: 'var(--warning)' }}>
              {weekStats.incompleteCount} journée(s) incomplète(s), exclue(s) des moyennes.
            </p>}

            {/* Bar chart */}
            <ResponsiveContainer width="100%" height={140}>
              <BarChart data={weekStats.days} barSize={20}>
                <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} width={30} />
                <Tooltip contentStyle={{ background: 'white', border: '1px solid var(--border)', borderRadius: 8, fontSize: 11 }} formatter={(v, n) => [`${v} kcal`, 'Calories']} />
                <Bar dataKey="calories" radius={[4,4,0,0]}>
                  {weekStats.days.map((d, i) => (
                    <Cell key={i} fill={d.calories >= (profile?.targets?.calories || 2000) * 0.9 ? '#7C3AED' : '#C4B5FD'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>

            {/* Averages vs targets */}
            <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
              {[
                { label: '🔥 Calories moy.', avg: weekStats.avgCalories, target: profile?.targets?.calories, unit: 'kcal', color: 'var(--primary)' },
                { label: '🥩 Protéines moy.', avg: weekStats.avgProtein, target: profile?.targets?.protein, unit: 'g', color: '#F59E0B' },
                { label: '🌾 Glucides moy.', avg: weekStats.avgCarbs, target: profile?.targets?.carbs, unit: 'g', color: '#EC4899' },
                { label: '🥑 Lipides moy.', avg: weekStats.avgFat, target: profile?.targets?.fat, unit: 'g', color: '#7C3AED' },
              ].map(m => {
                const pct = m.target ? Math.round((m.avg / m.target) * 100) : null;
                const ok = pct && pct >= 85 && pct <= 115;
                return (
                  <div key={m.label}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4, fontSize: 13 }}>
                      <span style={{ color: 'var(--text-muted)' }}>{m.label}</span>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <span style={{ fontWeight: 700, color: m.color }}>{m.avg} {m.unit}</span>
                        {pct && <span style={{ fontSize: 11, fontWeight: 700, color: ok ? 'var(--success)' : pct < 85 ? 'var(--danger)' : 'var(--warning)' }}>
                          {pct > 100 ? '+' : ''}{pct - 100}% vs obj.
                        </span>}
                      </div>
                    </div>
                    {m.target && (
                      <div className="progress-bar" style={{ height: 5 }}>
                        <div style={{ height: '100%', borderRadius: 100, background: m.color, width: `${Math.min(100, pct)}%`, opacity: 0.7 }} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Questionnaire */}
        <div className="card" style={{ marginBottom: 16 }}>
          <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 4 }}>🎯 Ressenti de la semaine</div>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 20 }}>Note de 1 à 5 pour chaque critère.</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {QUESTIONNAIRE.map(q => (
              <div key={q.key}>
                <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 8 }}>{q.label}</div>
                <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginBottom: 6 }}>
                  {[1,2,3,4,5].map(n => (
                    <button key={n} type="button" onClick={() => set(q.key, n)} style={{
                      flex: 1, height: 44, borderRadius: 'var(--radius-sm)',
                      border: `2px solid ${+form[q.key] === n ? 'var(--primary)' : 'var(--border)'}`,
                      background: +form[q.key] === n ? n <= 2 ? 'var(--danger-light)' : n === 3 ? 'var(--warning-light)' : 'var(--success-light)' : 'white',
                      color: +form[q.key] === n ? n <= 2 ? 'var(--danger)' : n === 3 ? 'var(--warning)' : 'var(--success)' : 'var(--text-muted)',
                      fontWeight: 700, fontSize: 16, cursor: 'pointer', transition: 'all 0.2s', fontFamily: 'var(--font-body)'
                    }}>{n}</button>
                  ))}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-light)' }}>
                  <span>{q.min}</span><span>{q.max}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Free text */}
        <div className="card" style={{ marginBottom: 16 }}>
          <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 16 }}>💬 Questions ouvertes</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="input-group">
              <label className="input-label">🌟 Point positif de la semaine</label>
              <textarea className="input" value={form.weekHighlight} onChange={e => set('weekHighlight', e.target.value)} placeholder="Ce qui s'est bien passé..." rows={2} style={{ resize: 'none' }} />
            </div>
            <div className="input-group">
              <label className="input-label">⚠️ Difficulté rencontrée</label>
              <textarea className="input" value={form.weekDifficulty} onChange={e => set('weekDifficulty', e.target.value)} placeholder="Ce qui a été difficile..." rows={2} style={{ resize: 'none' }} />
            </div>
            <div className="input-group">
              <label className="input-label">📝 Notes pour ta coach</label>
              <textarea className="input" value={form.weekNotes} onChange={e => set('weekNotes', e.target.value)} placeholder="Tout ce que tu veux partager..." rows={3} style={{ resize: 'none' }} />
            </div>
          </div>
        </div>

        {saveError && <p className="card" role="alert">{saveError}</p>}
        <button className="btn btn-gold native-weekly-submit" onClick={handleSave} disabled={saving || !!uploadingSlot} style={{ marginBottom: 16 }}>
          {saving ? 'Enregistrement...' : uploadingSlot ? 'Upload en cours...' : '✅ Envoyer le bilan'}
        </button>
      </div>

{!coachMode && <TabBar />}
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
