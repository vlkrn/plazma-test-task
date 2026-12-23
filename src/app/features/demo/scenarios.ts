import { Order } from '../../core/order.model';
import {
  cancelOrder,
  confirmPayment,
  isRevision,
  requestDecision,
  startMatching,
  submitDecision,
} from '../order/order-status';

/** Состояния для показа, доступные по ссылке `?state=`. */
export const SCENARIOS = [
  { id: 'received', label: 'Получена' },
  { id: 'matching', label: 'Подбор' },
  { id: 'decision', label: 'Решение' },
  { id: 'revision', label: 'Уточнение' },
  { id: 'approved', label: 'Согласована' },
  { id: 'paid', label: 'Оплачена' },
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
    case 'cancelled':
      return cancelOrder(loaded);
  }
}

export function scenarioOf(order: Order): ScenarioId {
  if (order.stage === 'approved' && order.payment === 'paid') {
    return 'paid';
  }
  return isRevision(order) ? 'revision' : order.stage;
}

export interface CompanyStep {
  readonly label: string;
  readonly result: Order;
}

/** Следующее действие компании. В отличие от готовых состояний, сохраняет ответы покупателя. */
export function nextCompanyStep(order: Order, loaded: Order): CompanyStep | null {
  switch (scenarioOf(order)) {
    case 'received':
      return { label: 'Начать подбор', result: startMatching(order, loaded.items) };
    case 'matching':
      return { label: 'Отправить предложение', result: requestDecision(order) };
    case 'revision':
      return { label: 'Вернуть предложение: замены нет', result: requestDecision(order) };
    case 'approved':
      return { label: 'Подтвердить оплату', result: confirmPayment(order) };
    default:
      return null;
  }
}

/** Покупатель согласен с подобранными товарами; `withoutMissing` — и с заказом без ненайденных. */
function answer(loaded: Order, withoutMissing: boolean): Order {
  const offer = requestDecision(loaded);
  return submitDecision(
    offer,
    new Map(offer.items.map((item) => [item.id, item.status === 'matched' || withoutMissing])),
  );
}
