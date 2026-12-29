import {
  ExpenseDraft,
  allocate,
  previewSplit,
  readExpense,
  readSettlement,
  remainingCents,
} from './ledger-drafts';

const row = (participantId: string, overrides = {}) => ({
  participantId,
  selected: true,
  shares: 1,
  amount: '',
  ...overrides,
});

const DRAFT: ExpenseDraft = {
  label: ' Auberge ',
  amount: '10,00',
  paidBy: 'a',
  spentOn: '2026-12-20',
  splitMode: 'EQUAL',
  rows: [row('a'), row('b'), row('c'), row('d', { selected: false, shares: null, amount: 'x' })],
};

function errorsOf(draft: Partial<ExpenseDraft>) {
  const reading = readExpense({ ...DRAFT, ...draft });
  if (reading.ok) {
    throw new Error('La saisie aurait dû être refusée.');
  }
  return reading.errors;
}

describe('allocate', () => {
  it('distribue les centimes restants aux plus forts restes, puis dans l’ordre', () => {
    expect(allocate(1000, [1, 1, 1])).toEqual([334, 333, 333]);
    expect(allocate(100, [3, 2, 1])).toEqual([50, 33, 17]);
    expect(allocate(2, [1, 1, 1])).toEqual([1, 1, 0]);
  });

  it('répartit toujours exactement le total', () => {
    for (const total of [1, 7, 99, 1001, 99_999_999, 100_000_000]) {
      for (const weights of [[1], [1, 1, 1, 1, 1, 1, 1], [1000, 1, 999], [3, 7, 11, 13]]) {
        const owed = allocate(total, weights);
        expect(owed.reduce((sum, cents) => sum + cents, 0)).toBe(total);
        expect(owed.every((cents) => Number.isInteger(cents) && cents >= 0)).toBe(true);
      }
    }
  });
});

describe('readExpense', () => {
  it('n’envoie ni parts ni montants en répartition égale', () => {
    expect(readExpense(DRAFT)).toEqual({
      ok: true,
      payload: {
        label: 'Auberge',
        amountCents: 1000,
        paidBy: 'a',
        spentOn: '2026-12-20',
        splitMode: 'EQUAL',
        splits: ['a', 'b', 'c'].map((participantId) => ({
          participantId,
          shares: null,
          amountCents: null,
        })),
      },
    });
  });

  it('n’envoie que le champ du mode choisi', () => {
    const rows = [row('a', { shares: 2, amount: '4' }), row('b', { shares: 1, amount: '6,00' })];
    const shares = readExpense({ ...DRAFT, splitMode: 'SHARES', rows });
    const amounts = readExpense({ ...DRAFT, splitMode: 'AMOUNTS', rows });

    expect(shares.ok && shares.payload.splits).toEqual([
      { participantId: 'a', shares: 2, amountCents: null },
      { participantId: 'b', shares: 1, amountCents: null },
    ]);
    expect(amounts.ok && amounts.payload.splits).toEqual([
      { participantId: 'a', shares: null, amountCents: 400 },
      { participantId: 'b', shares: null, amountCents: 600 },
    ]);
  });

  it('nomme chaque champ en défaut', () => {
    const errors = errorsOf({ label: ' ', amount: '-3', paidBy: '', spentOn: '', rows: [] });

    expect(Object.keys(errors).sort()).toEqual(['amount', 'label', 'paidBy', 'rows', 'spentOn', 'split']);
  });

  it.each(['0', '1000000,01', '12,505', 'abc'])('refuse un montant de « %s »', (amount) => {
    expect(errorsOf({ amount }).amount).toContain('Saisissez un montant');
  });

  it.each([null, 0, 1.5, 1001])('refuse %s part(s)', (shares) => {
    expect(errorsOf({ splitMode: 'SHARES', rows: [row('a', { shares }), row('b')] }).rows).toEqual({
      a: expect.stringContaining('nombre entier de parts'),
    });
  });

  it('refuse des montants dont la somme diffère du total', () => {
    const rows = [row('a', { amount: '4,00' }), row('b', { amount: '5,99' })];

    expect(errorsOf({ splitMode: 'AMOUNTS', rows }).split).toContain('égal au montant');
  });
});

describe('remainingCents', () => {
  const withAmounts = (...amounts: string[]) =>
    remainingCents({
      ...DRAFT,
      splitMode: 'AMOUNTS',
      rows: amounts.map((amount, index) => row(`p${index}`, { amount })),
    });

  it('suit la saisie, dépassement compris', () => {
    expect(withAmounts('', '')).toBe(1000);
    expect(withAmounts('4,00', '2,5')).toBe(350);
    expect(withAmounts('4,00', '6,00')).toBe(0);
    expect(withAmounts('4,00', '7,00')).toBe(-100);
  });

  it('ne concerne que les montants exacts et un total lisible', () => {
    expect(remainingCents(DRAFT)).toBeNull();
    expect(remainingCents({ ...DRAFT, splitMode: 'AMOUNTS', amount: '' })).toBeNull();
  });
});

describe('previewSplit', () => {
  it('ignore les personnes décochées', () => {
    expect([...previewSplit(DRAFT)]).toEqual([
      ['a', 334],
      ['b', 333],
      ['c', 333],
    ]);
  });

  it('se tait tant qu’une part ou le total est illisible', () => {
    expect(previewSplit({ ...DRAFT, amount: '' }).size).toBe(0);
    expect(
      previewSplit({ ...DRAFT, splitMode: 'SHARES', rows: [row('a', { shares: null })] }).size,
    ).toBe(0);
  });
});

describe('readSettlement', () => {
  it('convertit une saisie valide', () => {
    expect(readSettlement({ from: 'a', to: 'b', amount: '1 234,50', settledOn: '2026-12-22' })).toEqual({
      ok: true,
      payload: { from: 'a', to: 'b', amountCents: 123450, settledOn: '2026-12-22' },
    });
  });

  it('refuse de se rembourser soi-même', () => {
    const reading = readSettlement({ from: 'a', to: 'a', amount: '1', settledOn: '2026-12-22' });

    expect(reading).toEqual({ ok: false, errors: { to: 'Choisissez deux personnes différentes.' } });
  });
});
