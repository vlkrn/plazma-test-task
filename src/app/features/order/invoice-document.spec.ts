import { createOrder } from '../../core/order.fixture';
import { ScenarioId, applyScenario } from '../demo/scenarios';
import { createInvoiceDocument } from './invoice-document';

/** Весь текст счёта по порядку, с обычными пробелами. */
function textsOf(node: unknown): string[] {
  if (typeof node === 'string') {
    return [node.replace(/\s/g, ' ')];
  }
  if (Array.isArray(node)) {
    return node.flatMap(textsOf);
  }
  if (typeof node !== 'object' || node === null) {
    return [];
  }
  const { text, stack, columns, table } = node as Record<string, unknown>;
  const body = (table as { body: unknown } | undefined)?.body;
  return [text, stack, columns, body].flatMap(textsOf);
}

const invoiceIn = (scenario: ScenarioId) =>
  textsOf(createInvoiceDocument(applyScenario(createOrder(), scenario)).content);

describe('Документ счёта', () => {
  it('содержит все подобранные позиции из таблицы и их итог', () => {
    const texts = invoiceIn('matching');

    for (const { offer } of createOrder().items) {
      if (offer) {
        expect(texts).toContain(offer.name);
      }
    }
    expect(texts).toEqual(expect.arrayContaining(['8 шт.', '2 038 ₽', '16 304 ₽']));
    expect(texts).toContain('Итого: 131 786 ₽');
  });

  it('пересчитывается вместе с таблицей', () => {
    const order = createOrder();
    const texts = textsOf(createInvoiceDocument({ ...order, items: order.items.slice(1) }).content);

    expect(texts).not.toContain('16 304 ₽');
    expect(texts).toContain('Итого: 115 482 ₽');
  });

  it('объясняет, что позиция 10 не входит в счёт', () => {
    const name = 'Позиция 10: Тройник DN160/110 45°, 4 шт.';

    expect(invoiceIn('matching')).toContain(`${name} Подбираем товар.`);
    expect(invoiceIn('paid')).toContain(`${name} Не вошла в заказ.`);
  });

  it.each([
    ['matching', 'Предварительный счёт', 'Платить пока не нужно'],
    ['approved', 'Счёт', 'Ожидает оплаты'],
    ['paid', 'Счёт', 'Оплачен'],
  ] as const)('в состоянии %s называет документ и статус верно', (scenario, title, note) => {
    const texts = invoiceIn(scenario);

    expect(texts[0]).toBe(`${title} № DEMO-853933`);
    expect(texts[1]).toContain(note);
  });

  it('не содержит пометок об учебных данных', () => {
    const { payer, invoice } = createOrder();
    const texts = invoiceIn('approved');

    expect(texts).not.toContain(payer.note);
    expect(texts).not.toContain(invoice.note);
    expect(texts.join(' ')).not.toMatch(
      /учебный (документ|счёт)|вымышлен|тестов|реальных платежей/i,
    );
  });
});
