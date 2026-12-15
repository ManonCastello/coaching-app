// src/App.js
import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';

import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ClientDashboard from './pages/ClientDashboard';
import DailyCheckIn from './pages/DailyCheckIn';
import WeeklyCheckIn from './pages/WeeklyCheckIn';
import ClientProfile from './pages/ClientProfile';
import CoachDashboard from './pages/CoachDashboard';
import CoachClientDetail from './pages/CoachClientDetail';
import ProgressPage from './pages/ProgressPage';
import MealPlan from './pages/MealPlan';
import ConsultationForm from './pages/ConsultationForm';
import InvitationPage from './pages/InvitationPage';

import AppFrame from './components/AppFrame';
import PrivacyContact from './pages/PrivacyContact';
import WeeklyJournal from './pages/WeeklyJournal';
import StudentGuide from './pages/StudentGuide';
import CoachConsultations from './pages/CoachConsultations';
import './styles/global.css';
import './styles/native-web.css';

function PrivateRoute({ children, requireCoach }) {
  const { currentUser, userRole } = useAuth();
  if (!currentUser) return <Navigate to="/login" />;
  if (requireCoach && userRole !== 'coach') return <Navigate to="/dashboard" />;
  return <AppFrame key={currentUser.uid}>{children}</AppFrame>;
}

function AppRoutes() {
  const { currentUser, userRole, coachMode } = useAuth();

  // Coach in athlete mode uses client pages
  const isCoachAsAthlete = userRole === 'coach' && coachMode === 'athlete';

  return (
    <Routes>
      <Route path="/login" element={
        currentUser
          ? <Navigate to={userRole === 'coach' ? '/coach' : '/dashboard'} />
          : <LoginPage />
      } />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/invitation/:token" element={<InvitationPage />} />

      {/* Client / Coach-as-athlete routes */}
      <Route path="/dashboard" element={<PrivateRoute><ClientDashboard /></PrivateRoute>} />
      <Route path="/checkin/daily" element={<PrivateRoute><DailyCheckIn /></PrivateRoute>} />
      <Route path="/checkin/weekly" element={<PrivateRoute><WeeklyCheckIn /></PrivateRoute>} />
      <Route path="/profile" element={<PrivateRoute><ClientProfile /></PrivateRoute>} />
      <Route path="/privacy" element={<PrivateRoute><PrivacyContact /></PrivateRoute>} />
      <Route path="/bilans" element={<PrivateRoute><WeeklyJournal /></PrivateRoute>} />
      <Route path="/guide" element={<PrivateRoute><StudentGuide /></PrivateRoute>} />
      <Route path="/progress" element={<PrivateRoute><ProgressPage /></PrivateRoute>} />
      <Route path="/mealplan" element={<PrivateRoute><MealPlan /></PrivateRoute>} />
      <Route path="/coach/consultation/:consultId" element={<PrivateRoute requireCoach><ConsultationForm /></PrivateRoute>} />

      {/* Coach-only routes */}
      <Route path="/coach" element={<PrivateRoute requireCoach><CoachDashboard /></PrivateRoute>} />
      <Route path="/coach/consultations" element={<PrivateRoute requireCoach><CoachConsultations /></PrivateRoute>} />
      <Route path="/coach/guide" element={<PrivateRoute requireCoach><StudentGuide coach /></PrivateRoute>} />
      <Route path="/coach/client/:clientId" element={<PrivateRoute requireCoach><CoachClientDetail /></PrivateRoute>} />

      <Route path="*" element={
        currentUser
          ? <Navigate to={userRole === 'coach' && coachMode === 'coach' ? '/coach' : '/dashboard'} />
          : <Navigate to="/login" />
      } />
    </Routes>
  );
}

export default function App() {
  return (
    <Router>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </Router>
  );
}
