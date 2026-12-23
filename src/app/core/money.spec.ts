import { formatMoney } from './money';

const withPlainSpaces = (text: string) => text.replace(/\s/g, ' ');

describe('formatMoney', () => {
  it('показывает целые рубли без копеек', () => {
    expect(withPlainSpaces(formatMoney(13_178_600))).toBe('131 786 ₽');
  });

  it('сохраняет копейки, если они есть', () => {
    expect(withPlainSpaces(formatMoney(100_050))).toBe('1 000,50 ₽');
  });

  it('не даёт сумме разорваться при переносе строк', () => {
    expect(formatMoney(13_178_600)).not.toContain(' ');
  });
});
