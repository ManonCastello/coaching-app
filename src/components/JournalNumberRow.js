import React from 'react';
import DecimalInput from './DecimalInput';

export default function JournalNumberRow({ id, label, value, onChange, unit, step = 1, placeholder = 'À renseigner' }) {
  return (
    <div className="native-row">
      <label htmlFor={id}>{label}</label>
      <div>
        {step < 1 ? (
          <DecimalInput id={id} className="input" value={value} onValueChange={onChange} placeholder={placeholder} />
        ) : (
          <input id={id} type="number" inputMode="decimal" className="input" min="0" step={step} value={value}
            onChange={event => onChange(event.target.value)} placeholder={placeholder} />
        )}
        <small>{unit}</small>
      </div>
    </div>
  );
}
