// src/components/TabBar.js
import React from 'react';
import { Link, useLocation } from 'react-router-dom';

export default function TabBar() {
  const { pathname } = useLocation();
  const tabs = [
    { to: '/dashboard', icon: '🏠', label: 'Accueil' },
    { to: '/mealplan', icon: '🍽️', label: 'Repas' },
    { to: '/checkin/daily', icon: '📋', label: 'Journal' },
    { to: '/checkin/weekly', icon: '📅', label: 'Bilan' },
    { to: '/progress', icon: '📈', label: 'Progrès' },
    { to: '/profile', icon: '👤', label: 'Profil' },
  ];
  return (
    <nav className="tab-bar" aria-label="Navigation principale">
      {tabs.map(t => (
        <Link key={t.to} to={t.to} className={`tab-item ${pathname === t.to ? 'active' : ''}`} aria-current={pathname === t.to ? 'page' : undefined}>
          <span style={{ fontSize: 18 }}>{t.icon}</span>
          <span>{t.label}</span>
        </Link>
      ))}
    </nav>
  );
}
