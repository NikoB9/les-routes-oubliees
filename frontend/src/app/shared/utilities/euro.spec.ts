import { formatEuroCents, parseEuroCents, toEuroInput } from './euro';

describe('montants en euros', () => {
  it.each([
    ['12,50', 1250],
    ['12.5', 1250],
    ['12', 1200],
    ['0,07', 7],
    [' 45,00 ', 4500],
    ['1 234,50', 123450],
    ['1\u00a0234,50', 123450],
    ['1\u202f234\u202f567,89', 123456789],
    ['12,50 €', 1250],
    // Ces valeurs dérivent dès qu'elles passent par un flottant.
    ['0,29', 29],
    ['1,15', 115],
    ['4,35', 435],
    ['1000000,00', 100_000_000],
  ])('lit « %s »', (input, cents) => {
    expect(parseEuroCents(input)).toBe(cents);
  });

  it.each([
    '',
    ' ',
    '-5',
    '+5',
    '12,505',
    '12,',
    ',50',
    '12,5,0',
    '1.234,50',
    '1,234.50',
    '12 34',
    '1  234',
    'douze',
    '12abc',
    '1e3',
    '0x10',
    '€',
    '99999999999999999999',
  ])('refuse « %s »', (input) => {
    expect(parseEuroCents(input)).toBeNull();
  });

  it.each([
    [0, '0,00\u00a0€'],
    [7, '0,07\u00a0€'],
    [1250, '12,50\u00a0€'],
    [123450, '1\u202f234,50\u00a0€'],
    [-1250, '-12,50\u00a0€'],
  ])('présente %i centimes à la française', (cents, text) => {
    expect(formatEuroCents(cents)).toBe(text);
  });

  it('relit sans perte ce qu’il affiche et ce qu’il propose à la modification', () => {
    for (const cents of [1, 29, 115, 99999, 123456, 100_000_000]) {
      expect(parseEuroCents(formatEuroCents(cents))).toBe(cents);
      expect(parseEuroCents(toEuroInput(cents))).toBe(cents);
    }
  });
});
