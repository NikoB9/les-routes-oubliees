import { formatFileSize, formatIsoDay, toLocalDateTimeInput, toOffsetDateTime, todayIsoDay } from './admin-format.utils';

describe('admin format utilities', () => {
  it('formats binary file sizes', () => {
    expect(formatFileSize(2_516_582)).toBe('2.4 Mio');
    expect(formatFileSize(-1)).toBe('Taille inconnue');
  });

  it('presents a calendar day without shifting it', () => {
    expect(formatIsoDay('2026-12-31')).toBe('31 décembre 2026');
    expect(formatIsoDay('inconnu')).toBe('inconnu');
    expect(todayIsoDay(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('converts Paris local dates using the seasonal offset', () => {
    expect(toOffsetDateTime('2026-07-12T20:00', 'Europe/Paris')).toBe('2026-07-12T20:00:00+02:00');
    expect(toOffsetDateTime('2026-12-12T20:00', 'Europe/Paris')).toBe('2026-12-12T20:00:00+01:00');
    expect(toLocalDateTimeInput('2026-07-12T18:00:00Z', 'Europe/Paris')).toBe('2026-07-12T20:00');
  });
});
