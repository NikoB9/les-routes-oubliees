const EURO_INPUT = /^(\d+|\d{1,3}(?: \d{3})+)(?:[.,](\d{1,2}))?(?: ?€)?$/;
const FRENCH_INTEGER = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });

/**
 * Lit un montant saisi à la française et le rend en centimes, ou `null` s'il est illisible.
 * Euros et centimes restent deux entiers : aucun flottant n'intervient.
 */
export function parseEuroCents(input: string): number | null {
  // `\s` couvre les espaces insécables, dont l'espace fine que produisent les tableurs.
  const match = EURO_INPUT.exec(input.trim().replace(/\s/g, ' '));
  if (!match) {
    return null;
  }
  const [, euros, decimals = ''] = match;
  const cents = Number(euros.replaceAll(' ', '')) * 100 + Number(decimals.padEnd(2, '0'));
  return Number.isSafeInteger(cents) ? cents : null;
}

export function formatEuroCents(cents: number): string {
  const { sign, euros, decimals } = split(cents);
  return `${sign}${FRENCH_INTEGER.format(euros)},${decimals}\u00a0€`;
}

/** Forme éditable, sans séparateur de milliers ni symbole : `1234,50`. */
export function toEuroInput(cents: number): string {
  const { sign, euros, decimals } = split(cents);
  return `${sign}${euros},${decimals}`;
}

function split(cents: number) {
  const absolute = Math.abs(cents);
  const remainder = absolute % 100;
  return {
    sign: cents < 0 ? '-' : '',
    euros: (absolute - remainder) / 100,
    decimals: remainder.toString().padStart(2, '0'),
  };
}
