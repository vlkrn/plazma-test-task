import { Pipe, PipeTransform } from '@angular/core';

/** Не даёт размеру оторваться от единицы при переносе: «3000 мм», «3 м». */
@Pipe({ name: 'keepUnits' })
export class KeepUnitsPipe implements PipeTransform {
  transform(name: string): string {
    return name.replace(/(\d) (?=мм|м(?![а-яё]))/g, '$1\u00a0');
  }
}
