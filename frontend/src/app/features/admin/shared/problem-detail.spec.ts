import { HttpErrorResponse } from '@angular/common/http';

import { problemDetail } from './problem-detail';

describe('problemDetail', () => {
  const refusal = (status: number, error: unknown) => new HttpErrorResponse({ status, error });

  it('relaie le détail d’un refus 4xx', () => {
    expect(problemDetail(refusal(409, { detail: ' Déjà utilisé. ' }), 'Repli')).toBe('Déjà utilisé.');
  });

  it.each([
    ['une erreur serveur', refusal(500, { detail: 'secret' })],
    ['une coupure réseau', refusal(0, null)],
    ['un refus sans détail', refusal(400, {})],
    ['un détail qui n’est pas un texte', refusal(400, { detail: 12 })],
    ['une erreur non HTTP', new Error('secret')],
  ])('retombe sur le message générique pour %s', (_case, error) => {
    expect(problemDetail(error, 'Repli')).toBe('Repli');
  });
});
