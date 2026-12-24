import { Order } from '../../core/order.model';
import {
  cancelOrder,
  confirmPayment,
  isRevision,
  pricedItems,
  requestDecision,
  shipItems,
  submitDecision,
  waitingItems,
} from '../order/order-status';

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

export function parseScenario(value: unknown): ScenarioId {
  return SCENARIOS.find((scenario) => scenario.id === value)?.id ?? DEFAULT_SCENARIO;
}

/**
 * Приводит загруженную заявку к нужному состоянию теми же переходами, что и в реальной работе,
 * поэтому показать недостижимое состояние нельзя.
 */
export function applyScenario(loaded: Order, scenario: ScenarioId): Order {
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
      return answer(loaded, false);
    case 'approved':
      return answer(loaded, true);
    case 'paid':
      return confirmPayment(answer(loaded, true));
    case 'shipping':
      return shipNextBatch(applyScenario(loaded, 'paid'));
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

/** В одну партию попадают позиции с тем же сроком, что у первой неотгруженной. */
function shipNextBatch(order: Order): Order {
  const waiting = waitingItems(order);
  const batch = waiting.filter((item) => item.offer?.shippingEta === waiting[0].offer?.shippingEta);
  return shipItems(
    order,
    batch.map((item) => item.id),
  );
}

/** Покупатель согласен с подобранными товарами; `withoutMissing` — и с заказом без ненайденных. */
function answer(loaded: Order, withoutMissing: boolean): Order {
  const offer = requestDecision(loaded);
  return submitDecision(
    offer,
    new Map(offer.items.map((item) => [item.id, item.status === 'matched' || withoutMissing])),
  );
}
