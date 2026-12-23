import { KeepUnitsPipe } from './keep-units';

describe('KeepUnitsPipe', () => {
  const pipe = new KeepUnitsPipe();

  it('связывает число с единицей длины', () => {
    expect(pipe.transform('Труба SN4, 3000 мм')).toBe('Труба SN4, 3000\u00a0мм');
    expect(pipe.transform('Труба Ду110, 3 м')).toBe('Труба Ду110, 3\u00a0м');
  });

  it('не трогает обычные слова после числа', () => {
    expect(pipe.transform('DN110 муфта')).toBe('DN110 муфта');
  });
});
