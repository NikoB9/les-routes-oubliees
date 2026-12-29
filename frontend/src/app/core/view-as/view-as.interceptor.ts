import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { tap } from 'rxjs';

import { isHumanApiRequest } from '../api/cloudflare-access.interceptor';
import { ViewAsStore } from './view-as.store';

const VIEW_AS_HEADER = 'X-LRO-View-As';
const VIEW_AS_REFUSED = 'view-as-refused';

/** Désigne au backend la personne à la place de laquelle traiter chaque appel de cet onglet. */
export const viewAsInterceptor: HttpInterceptorFn = (request, next) => {
  const viewAs = inject(ViewAsStore);
  const person = viewAs.person();
  if (!person || !isHumanApiRequest(request.url)) {
    return next(request);
  }
  return next(request.clone({ setHeaders: { [VIEW_AS_HEADER]: person.id } })).pipe(
    tap({
      error: (error: unknown) => {
        if (
          error instanceof HttpErrorResponse &&
          error.status === 403 &&
          (error.error as { code?: unknown } | null)?.code === VIEW_AS_REFUSED
        ) {
          viewAs.refused.set(true);
        }
      },
    }),
  );
};
