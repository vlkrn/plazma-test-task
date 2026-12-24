import { createOrder } from '../../core/order.fixture';
import { invoiceStatus, waitingItems } from '../../core/order-status';
import { SCENARIOS, applyScenario, parseScenario, scenarioOf } from './scenarios';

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

  it('частично отгруженный заказ ждёт позиции с более долгим сроком', () => {
    const waiting = waitingItems(applyScenario(loaded, 'shipping'));
    expect(waiting.map((item) => item.id)).toEqual([8, 9]);
  });
});
