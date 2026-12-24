import { createOrder, orderDto } from '../../core/order.fixture';
import { Order } from '../../core/order.model';
import {
  Decisions,
  canCancel,
  cancelOrder,
  confirmPayment,
  describeInvoice,
  describeProgress,
  describeStatus,
  describeTotal,
  invoiceStatus,
  isRevision,
  paymentLabel,
  requestDecision,
  shipItems,
  stageSteps,
  startMatching,
  submitDecision,
  totalKopecks,
} from './order-status';

const FULL_TOTAL = 13_178_600;

const matching = createOrder();
const received = createOrder({
  stage: 'received',
  items: matching.items.map((item) => ({ ...item, status: 'pending', offer: null })),
});
const decision = requestDecision(matching);
const approved = submitDecision(decision, decide());
const paid = confirmPayment(approved);
const partlyShipped = shipItems(paid, [1, 2, 3, 4, 5, 6, 7]);
const completed = shipItems(partlyShipped, [8, 9]);

function decide(...rejectedIds: number[]): Decisions {
  return new Map(matching.items.map((item) => [item.id, !rejectedIds.includes(item.id)]));
}

function itemStatus(order: Order, id: number) {
  return order.items.find((item) => item.id === id)?.status;
}

describe('Данные заявки', () => {
  it('цена × количество сходится с суммой каждой строки', () => {
    const offers = matching.items.filter((item) => item.offer);

    expect(offers).toHaveLength(9);
    for (const { quantity, offer } of offers) {
      expect(quantity * (offer?.unitPriceKopecks ?? 0)).toBe(offer?.lineTotalKopecks);
    }
  });

  it('итог равен сумме девяти строк и совпадает с order.json', () => {
    expect(totalKopecks(matching)).toBe(FULL_TOTAL);
    expect(orderDto.totalKopecks).toBe(FULL_TOTAL);
  });

  it('позиция 10 без предложения и цены', () => {
    expect(matching.items.at(-1)).toMatchObject({ id: 10, status: 'pending', offer: null });
  });
});

describe('Переходы', () => {
  it('подбор начинается с полученной заявки', () => {
    const order = startMatching(received, matching.items);

    expect(order.stage).toBe('matching');
    expect(totalKopecks(order)).toBe(FULL_TOTAL);
  });

  it('после подбора позиция 10 отмечена ненайденной', () => {
    expect(decision.stage).toBe('decision');
    expect(itemStatus(decision, 10)).toBe('notFound');
  });

  it('согласие по всем позициям открывает оплату на ту же сумму', () => {
    expect(approved).toMatchObject({ stage: 'approved', payment: 'awaiting' });
    expect(itemStatus(approved, 10)).toBe('excluded');
    expect(totalKopecks(approved)).toBe(FULL_TOTAL);
  });

  it('отказ от товара возвращает заявку в подбор и убирает его сумму', () => {
    const order = submitDecision(decision, decide(1), '  Нужен другой цвет ');

    expect(isRevision(order)).toBe(true);
    expect(order.revision?.comment).toBe('Нужен другой цвет');
    expect(itemStatus(order, 1)).toBe('rejected');
    expect(totalKopecks(order)).toBe(FULL_TOTAL - 1_630_400);
  });

  it('просьба искать позицию 10 дальше не меняет сумму', () => {
    const order = submitDecision(decision, decide(10));

    expect(isRevision(order)).toBe(true);
    expect(itemStatus(order, 10)).toBe('pending');
    expect(totalKopecks(order)).toBe(FULL_TOTAL);
  });

  it('после уточнения компания возвращает прежнее предложение', () => {
    const order = requestDecision(submitDecision(decision, decide(1, 10)));

    expect(order.stage).toBe('decision');
    expect(order.items).toEqual(decision.items);
    expect(describeStatus(order).explanation).toContain('другого варианта не нашли');
  });

  it('согласие заказать без позиции 10 действует, пока ищут замену другому товару', () => {
    const order = submitDecision(decision, decide(8));

    expect(itemStatus(order, 10)).toBe('excluded');
    expect(describeStatus(order).explanation).toContain('позиция 8.');
    expect(describeTotal(order).note).toBe(
      'Позиция 8 уточняется и не входит в сумму. Итог может измениться.',
    );
  });

  it('при повторном решении можно передумать насчёт позиции 10', () => {
    const returned = requestDecision(submitDecision(decision, decide(8)));
    expect(returned.items).toEqual(decision.items);

    expect(itemStatus(submitDecision(returned, decide(10)), 10)).toBe('pending');
  });

  it('требует ответа по каждой позиции', () => {
    expect(() => submitDecision(decision, new Map([[1, true]]))).toThrow('Нет решения');
  });

  it('оплата переводит заявку в отгрузку', () => {
    expect(paid).toMatchObject({ stage: 'shipping', payment: 'paid' });
    expect(describeProgress(paid)).toBe('Отгружено 0 из 9');
  });

  it('частичная отгрузка не завершает заявку и не меняет сумму', () => {
    expect(partlyShipped.stage).toBe('shipping');
    expect(describeProgress(partlyShipped)).toBe('Отгружено 7 из 9');
    expect(describeStatus(partlyShipped).explanation).toBe(
      'Отгрузили 7 из 9. Ещё ждут отгрузки: позиции 8, 9.',
    );
    expect(totalKopecks(partlyShipped)).toBe(FULL_TOTAL);
  });

  it('последняя партия завершает заявку, хотя позиция 10 в заказ не вошла', () => {
    expect(completed).toMatchObject({ stage: 'completed', payment: 'paid' });
    expect(completed.items.at(-1)).toMatchObject({ status: 'excluded', shipped: false });
    expect(totalKopecks(completed)).toBe(FULL_TOTAL);
  });

  it('отгрузить можно только оплаченные позиции заказа и только один раз', () => {
    for (const order of [
      received,
      matching,
      decision,
      approved,
      completed,
      cancelOrder(matching),
    ]) {
      expect(() => shipItems(order, [1])).toThrow('Нельзя отгрузить');
    }
    for (const batch of [[], [10], [1, 8]]) {
      expect(() => shipItems(partlyShipped, batch)).toThrow('ждут отгрузки');
    }
  });

  it('отмена доступна только до оплаты', () => {
    for (const order of [received, matching, decision, approved]) {
      expect(cancelOrder(order)).toMatchObject({ stage: 'cancelled', payment: 'notRequired' });
    }
    for (const order of [paid, partlyShipped, completed]) {
      expect(canCancel(order)).toBe(false);
      expect(() => cancelOrder(order)).toThrow('Недопустимый переход');
    }
    expect(() => cancelOrder(cancelOrder(matching))).toThrow('Недопустимый переход');
  });

  it('запрещает остальные переходы', () => {
    const cancelled = cancelOrder(matching);

    for (const order of [matching, decision, approved, paid, completed, cancelled]) {
      expect(() => startMatching(order, matching.items)).toThrow('Недопустимый переход');
    }
    for (const order of [received, decision, approved, paid, completed, cancelled]) {
      expect(() => requestDecision(order)).toThrow('Недопустимый переход');
    }
    for (const order of [received, matching, approved, paid, completed, cancelled]) {
      expect(() => submitDecision(order, decide())).toThrow('Недопустимый переход');
    }
    for (const order of [received, matching, decision, paid, completed, cancelled]) {
      expect(() => confirmPayment(order)).toThrow('Нельзя принять оплату');
    }
  });
});

describe('Счёт', () => {
  it.each([
    ['unavailable', received, false],
    ['preliminary', matching, true],
    ['preliminary', decision, true],
    ['preliminary', submitDecision(decision, decide(10)), true],
    ['outdated', submitDecision(decision, decide(1)), false],
    ['payable', approved, true],
    ['paid', paid, true],
    ['paid', partlyShipped, true],
    ['paid', completed, true],
    ['void', cancelOrder(approved), false],
  ] as const)('статус %s', (status, order, downloadable) => {
    expect(invoiceStatus(order)).toBe(status);
    expect(describeInvoice(order).downloadable).toBe(downloadable);
  });
});

describe('Тексты', () => {
  it('действие требуется только при решении и ожидании оплаты', () => {
    const required = [
      received,
      matching,
      decision,
      approved,
      paid,
      partlyShipped,
      completed,
      cancelOrder(matching),
    ].map((order) => describeStatus(order).actionRequired);

    expect(required).toEqual([false, false, true, true, false, false, false, false]);
  });

  it('объясняет, что итог может измениться', () => {
    expect(describeTotal(matching)).toEqual({
      kopecks: FULL_TOTAL,
      caption: 'за 9 из 10 позиций',
      note: 'Позиция 10 пока не оценена, итог может измениться.',
    });
  });

  it('не показывает нулевую сумму до подбора', () => {
    expect(describeTotal(received).kopecks).toBeNull();
  });

  it('согласует число, если не решено несколько позиций', () => {
    const order = submitDecision(decision, decide(3, 10));

    expect(describeTotal(order).note).toBe(
      'Позиции 3, 10 уточняются и не входят в сумму. Итог может измениться.',
    );
  });

  it('до согласования не говорит, что заявка не оплачена', () => {
    expect(paymentLabel(matching)).toBe('Оплата пока не требуется');
    expect(paymentLabel(approved)).toBe('Ожидает оплаты');
  });

  it('этапы показывают пройденное, текущее и будущее', () => {
    const states = (order: Order) => stageSteps(order).map((step) => step.state);

    expect(states(matching)).toEqual([
      'done',
      'current',
      'upcoming',
      'upcoming',
      'upcoming',
      'upcoming',
    ]);
    expect(states(approved).indexOf('current')).toBe(3);
    expect(states(paid)).toEqual(['done', 'done', 'done', 'done', 'current', 'upcoming']);
    expect(states(completed).every((state) => state === 'done')).toBe(true);
    expect(stageSteps(cancelOrder(matching)).map((step) => step.stage)).toEqual([
      'received',
      'cancelled',
    ]);
  });
});
