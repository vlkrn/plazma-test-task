import { createOrder } from './order.fixture';
import { Decisions, Order } from './order.model';
import {
  cancelOrder,
  confirmPayment,
  requestDecision,
  shipItems,
  submitDecision,
} from './order-status';
import {
  describeInvoice,
  describeProgress,
  describeStatus,
  describeTotal,
  paymentLabel,
  stageSteps,
} from './order-texts';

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

describe('Тексты для покупателя', () => {
  it('после повторного поиска говорит, что предложение прежнее', () => {
    const order = requestDecision(submitDecision(decision, decide(1, 10)));

    expect(describeStatus(order).explanation).toContain('другого варианта не нашли');
  });

  it('при уточнении называет только позиции, которые ещё ищут', () => {
    const order = submitDecision(decision, decide(8));

    expect(describeStatus(order).explanation).toContain('позиция 8.');
    expect(describeTotal(order).note).toBe(
      'Позиция 8 уточняется и не входит в сумму. Итог может измениться.',
    );
  });

  it('считает отгруженные позиции и называет оставшиеся', () => {
    expect(describeProgress(paid)).toBe('Отгружено 0 из 9');
    expect(describeProgress(partlyShipped)).toBe('Отгружено 7 из 9');
    expect(describeStatus(partlyShipped).explanation).toBe(
      'Отгрузили 7 из 9. Ещё ждут отгрузки: позиции 8, 9.',
    );
  });

  it.each([
    ['ещё не готов', received, false],
    ['предварительный', matching, true],
    ['предварительный при решении', decision, true],
    ['предварительный при уточнении', submitDecision(decision, decide(10)), true],
    ['неактуален', submitDecision(decision, decide(1)), false],
    ['к оплате', approved, true],
    ['оплачен', paid, true],
    ['оплачен, часть отгружена', partlyShipped, true],
    ['оплачен, всё отгружено', completed, true],
    ['недействителен', cancelOrder(approved), false],
  ] as const)('можно ли скачать счёт: %s', (_, order, downloadable) => {
    expect(describeInvoice(order).downloadable).toBe(downloadable);
  });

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
