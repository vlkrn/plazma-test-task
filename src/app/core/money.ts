import { Pipe, PipeTransform } from '@angular/core';

const wholeRubles = createFormatter(0);
const rublesWithKopecks = createFormatter(2);

/** Форматирует копейки: `13178600` → `131 786 ₽`. Копейки видны, только если они есть. */
export function formatMoney(kopecks: number): string {
  const formatter = kopecks % 100 === 0 ? wholeRubles : rublesWithKopecks;
  return formatter.format(kopecks / 100);
}

@Pipe({ name: 'money' })
export class MoneyPipe implements PipeTransform {
  transform(kopecks: number): string {
    return formatMoney(kopecks);
  }
}

function createFormatter(fractionDigits: number): Intl.NumberFormat {
  return new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: 'RUB',
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}
