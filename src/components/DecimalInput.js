import React from 'react';

export default function DecimalInput({ value, onValueChange, ...props }) {
  function handleChange(event) {
    const text = event.target.value.trim();
    if (!/^\d*(?:[.,]\d*)?$/.test(text)) return;

    const normalized = text.replace(',', '.');
    onValueChange(normalized.startsWith('.') ? `0${normalized}` : normalized);
  }

  return (
    <input
      {...props}
      type="text"
      inputMode="decimal"
      value={String(value ?? '').replace('.', ',')}
      onChange={handleChange}
    />
  );
}
