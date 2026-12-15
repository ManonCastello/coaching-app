import React,{useEffect,useState} from 'react';
import {doc,getDoc} from 'firebase/firestore';
import {db} from '../firebase';
import {useAuth} from '../contexts/AuthContext';
import {PageHeading} from '../components/AppFrame';
import MealComposer from '../components/MealComposer';
export default function MealPlan(){const {currentUser}=useAuth();const [state,setState]=useState({uid:null,profile:null,error:'',loading:true}),[retry,setRetry]=useState(0);
 useEffect(()=>{let active=true;setState({uid:currentUser.uid,profile:null,error:'',loading:true});getDoc(doc(db,'clients',currentUser.uid)).then(s=>{if(active)setState({uid:currentUser.uid,profile:s.exists()?s.data():null,error:s.exists()?'':'Ton profil n’a pas encore été créé.',loading:false});}).catch(()=>{if(active)setState({uid:currentUser.uid,profile:null,error:'Impossible de charger tes repères. Vérifie ta connexion.',loading:false});});return()=>{active=false;};},[currentUser.uid,retry]);
 return <div className="app-shell student-workspace-shell native-meals"><div className="page"><PageHeading eyebrow="SIMPLE ET VISUEL" title="Mes repas" description="Compose ton assiette, une portion à la fois."/>{state.loading||state.uid!==currentUser.uid?<p role="status">Chargement…</p>:state.error?<div className="card" role="alert"><p>{state.error}</p><button className="btn btn-secondary" onClick={()=>setRetry(x=>x+1)}>Réessayer</button></div>:<MealComposer key={currentUser.uid} profile={state.profile}/>}</div></div>;
}
