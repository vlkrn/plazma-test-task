import { Pipe, PipeTransform } from '@angular/core';

/** Не даёт размеру оторваться от единицы при переносе: «3000 мм», «3 м», «DN110, 45°». */
export function keepUnits(name: string): string {
  return name.replace(/(\d) (?=мм|м(?![а-яё]))| (?=\d+°)/g, '$1\u00a0');
}

@Pipe({ name: 'keepUnits' })
export class KeepUnitsPipe implements PipeTransform {
  transform(name: string): string {
    return keepUnits(name);
  }
}
