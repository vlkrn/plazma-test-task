import { createOrder } from '../../core/order.fixture';
import { invoiceStatus, submitDecision, totalKopecks } from '../order/order-status';
import { SCENARIOS, applyScenario, nextCompanyStep, parseScenario, scenarioOf } from './scenarios';

const loaded = createOrder();

describe('Демо-состояния', () => {
  it.each(SCENARIOS.map(({ id }) => id))('%s узнаётся после применения', (id) => {
    expect(scenarioOf(applyScenario(loaded, id))).toBe(id);
  });

  it('неизвестное значение открывает подбор', () => {
    expect(parseScenario('unknown')).toBe('matching');
    expect(parseScenario(undefined)).toBe('matching');
  });

  it('в полученной заявке ещё нет ни предложений, ни цен', () => {
    const order = applyScenario(loaded, 'received');
    expect(order.items.every((item) => item.offer === null)).toBe(true);
  });

  it('просьба искать позицию 10 оставляет счёт предварительным', () => {
    expect(invoiceStatus(applyScenario(loaded, 'revision'))).toBe('preliminary');
  });
});

describe('Действия компании', () => {
  it('ведут заявку от получения до решения покупателя', () => {
    const matching = nextCompanyStep(applyScenario(loaded, 'received'), loaded)?.result;
    expect(matching).toEqual(loaded);
    expect(nextCompanyStep(loaded, loaded)?.result.stage).toBe('decision');
  });

  it('отгружают заказ двумя партиями по срокам и завершают заявку', () => {
    const first = nextCompanyStep(applyScenario(loaded, 'paid'), loaded)?.result;
    expect(first?.items.filter((item) => item.shipped).map((item) => item.id)).toEqual([
      1, 2, 3, 4, 5, 6, 7,
    ]);
    expect(first && nextCompanyStep(first, loaded)?.result.stage).toBe('completed');
  });

  it('возвращают отклонённый товар и помнят комментарий', () => {
    const decision = applyScenario(loaded, 'decision');
    const answers = new Map(decision.items.map((item) => [item.id, item.id !== 1]));
    const revision = submitDecision(decision, answers, 'Нужен другой цвет');
    const returned = nextCompanyStep(revision, loaded)?.result;

    expect(returned?.revision?.comment).toBe('Нужен другой цвет');
    expect(returned && totalKopecks(returned)).toBe(13_178_600);
  });

  it('не нужны, когда решает покупатель или заявка завершена', () => {
    for (const id of ['decision', 'completed', 'cancelled'] as const) {
      expect(nextCompanyStep(applyScenario(loaded, id), loaded)).toBeNull();
    }
  });
});
