import {offsetForJournalDate} from './JournalDateNavigation';
test('calendar selection uses calendar days, including leap day and clock changes; rejects future and impossible dates',()=>{
  expect(offsetForJournalDate('2026-03-28',new Date(2026,2,30,1))).toBe(2);
  expect(offsetForJournalDate('2024-02-29',new Date(2024,2,1))).toBe(1);
  expect(offsetForJournalDate('2026-02-29',new Date(2026,2,1))).toBeNull();
  expect(offsetForJournalDate('2026-12-16',new Date(2026,11,15))).toBeNull();
  expect(offsetForJournalDate('',new Date())).toBeNull();
});
