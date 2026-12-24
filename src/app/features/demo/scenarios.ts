import { Order, OrderItem } from '../../core/order.model';
import {
  cancelOrder,
  confirmPayment,
  isRevision,
  pricedItems,
  requestDecision,
  shipItems,
  submitDecision,
  waitingItems,
} from '../../core/order-status';

/** Состояния для показа, доступные по ссылке `?state=`. */
export const SCENARIOS = [
  { id: 'received', label: 'Получена' },
  { id: 'matching', label: 'Подбор' },
  { id: 'decision', label: 'Решение' },
  { id: 'revision', label: 'Уточнение' },
  { id: 'approved', label: 'Согласована' },
  { id: 'paid', label: 'Оплачена' },
  { id: 'shipping', label: 'Отгружена частично' },
  { id: 'completed', label: 'Завершена' },
  { id: 'cancelled', label: 'Отменена' },
] as const;

export type ScenarioId = (typeof SCENARIOS)[number]['id'];

export const DEFAULT_SCENARIO: ScenarioId = 'matching';

const AGREED_SCENARIOS: readonly ScenarioId[] = ['approved', 'paid', 'shipping', 'completed'];

export function parseScenario(value: unknown): ScenarioId {
  return SCENARIOS.find((scenario) => scenario.id === value)?.id ?? DEFAULT_SCENARIO;
}

/**
 * Приводит загруженную заявку к нужному состоянию теми же переходами, что и в реальной работе,
 * поэтому показать недостижимое состояние нельзя: вместо него будет ближайшее возможное.
 */
export function applyScenario(loaded: Order, scenario: ScenarioId): Order {
  // Без подобранных товаров согласовывать, оплачивать и отгружать нечего.
  if (AGREED_SCENARIOS.includes(scenario) && pricedItems(loaded).length === 0) {
    return requestDecision(loaded);
  }
  switch (scenario) {
    case 'received':
      return {
        ...loaded,
        stage: 'received',
        items: loaded.items.map((item) => ({ ...item, status: 'pending', offer: null })),
      };
    case 'matching':
      return loaded;
    case 'decision':
      return requestDecision(loaded);
    case 'revision':
      return refuseSomething(loaded);
    case 'approved':
      return answer(loaded, () => true);
    case 'paid':
      return confirmPayment(answer(loaded, () => true));
    case 'shipping':
      return shipPart(applyScenario(loaded, 'paid'));
    case 'completed': {
      const paid = applyScenario(loaded, 'paid');
      return shipItems(
        paid,
        waitingItems(paid).map((item) => item.id),
      );
    }
    case 'cancelled':
      return cancelOrder(loaded);
  }
}

export function scenarioOf(order: Order): ScenarioId {
  if (order.stage === 'shipping' && waitingItems(order).length === pricedItems(order).length) {
    return 'paid';
  }
  return isRevision(order) ? 'revision' : order.stage;
}

/**
 * Первыми уходят позиции с тем же сроком, что у первой. Если срок у всех один, отгружаем только
 * её, а заказ из одной позиции частями отгрузить нельзя.
 */
function shipPart(order: Order): Order {
  const waiting = waitingItems(order);
  if (waiting.length === 1) {
    return order;
  }
  const sameEta = waiting.filter(
    (item) => item.offer?.shippingEta === waiting[0].offer?.shippingEta,
  );
  const batch = sameEta.length < waiting.length ? sameEta : [waiting[0]];
  return shipItems(
    order,
    batch.map((item) => item.id),
  );
}

/** Покупатель просит искать ненайденное дальше, а если найдено всё, отказывается от последнего. */
function refuseSomething(loaded: Order): Order {
  const allFound = pricedItems(loaded).length === loaded.items.length;
  const lastId = loaded.items.at(-1)?.id;
  if (lastId === undefined) {
    return loaded;
  }
  return answer(loaded, (item) => (allFound ? item.id !== lastId : item.status === 'matched'));
}

function answer(loaded: Order, accepts: (item: OrderItem) => boolean): Order {
  const offer = requestDecision(loaded);
  return submitDecision(offer, new Map(offer.items.map((item) => [item.id, accepts(item)])));
}
