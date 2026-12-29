import { Pipe, PipeTransform } from '@angular/core';

import { formatEuroCents } from './euro';

@Pipe({ name: 'euro' })
export class EuroPipe implements PipeTransform {
  transform(cents: number): string {
    return formatEuroCents(cents);
  }
}
