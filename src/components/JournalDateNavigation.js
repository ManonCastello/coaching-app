import React from 'react';
import {differenceInCalendarDays, format, parseISO, subDays} from 'date-fns';
import {fr} from 'date-fns/locale';

export function offsetForJournalDate(value, today) {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = parseISO(value);
  if(!Number.isFinite(parsed.getTime()) || format(parsed, 'yyyy-MM-dd') !== value || value > format(today, 'yyyy-MM-dd')) return null;
  return differenceInCalendarDays(today, parsed);
}

export default function JournalDateNavigation({offset, onChange, disabled, today = new Date()}) {
  const selected = subDays(today, offset);
  return <div className="journal-date-nav" aria-label="Date du journal">
    <button className="journal-date-arrow" type="button" aria-label="Jour précédent" disabled={disabled} onClick={() => onChange(offset + 1)}>‹</button>
    <label><span>{offset === 0 ? 'Aujourd’hui' : format(selected, 'EEEE d MMMM', {locale: fr})}</span><input aria-label="Choisir la date du journal" type="date" value={format(selected, 'yyyy-MM-dd')} max={format(today, 'yyyy-MM-dd')} disabled={disabled} onChange={event => {const next = offsetForJournalDate(event.target.value, today); if(next !== null) onChange(next);}} /></label>
    <button className="journal-date-arrow" type="button" aria-label="Jour suivant" disabled={disabled || offset === 0} onClick={() => onChange(Math.max(0, offset - 1))}>›</button>
  </div>;
}
