import { Decisions, ItemStatus, Order, OrderItem, OrderStage } from './order.model';

// --- Переходы -------------------------------------------------------------------------------

const TRANSITIONS: Readonly<Record<OrderStage, readonly OrderStage[]>> = {
  received: ['matching', 'cancelled'],
  matching: ['decision', 'cancelled'],
  decision: ['approved', 'matching', 'cancelled'],
  approved: ['shipping', 'cancelled'],
  shipping: ['completed'],
  completed: [],
  cancelled: [],
};

function canMoveTo(order: Order, stage: OrderStage): boolean {
  return TRANSITIONS[order.stage].includes(stage);
}

export function canCancel(order: Order): boolean {
  return canMoveTo(order, 'cancelled');
}

/**
 * Компания закончила подбор и ждёт решения. Для ненайденных позиций предложения нет,
 * а отклонённые товары возвращаются в предложение: замены им не нашлось.
 * Решение принимается заново целиком, поэтому спрашиваем и о ранее исключённых позициях.
 */
export function requestDecision(order: Order): Order {
  return {
    ...moveTo(order, 'decision'),
    items: order.items.map((item): OrderItem => {
      switch (item.status) {
        case 'pending':
        case 'excluded':
          return { ...item, status: 'notFound' };
        case 'rejected':
          return { ...item, status: 'matched' };
        default:
          return item;
      }
    }),
  };
}

/** Покупатель ответил по каждой позиции. Любой отказ возвращает заявку в подбор. */
export function submitDecision(order: Order, decisions: Decisions, comment = ''): Order {
  if (order.stage !== 'decision') {
    throw transitionError(order, 'approved');
  }
  const unanswered = order.items.filter((item) => !decisions.has(item.id));
  if (unanswered.length > 0) {
    throw new Error(`Нет решения по позициям: ${unanswered.map((item) => item.id).join(', ')}`);
  }

  const items = order.items.map((item) => ({
    ...item,
    status: statusAfterDecision(item.status, decisions.get(item.id) === true),
  }));
  const allAccepted = order.items.every((item) => decisions.get(item.id));
  if (allAccepted && pricedItems(order).length === 0) {
    throw new Error('Нельзя согласовать заказ, в котором нет ни одного товара');
  }

  return allAccepted
    ? { ...moveTo(order, 'approved'), payment: 'awaiting', items }
    : { ...moveTo(order, 'matching'), revision: { comment: comment.trim() }, items };
}

/** Компания получила оплату и начинает готовить отгрузку. */
export function confirmPayment(order: Order): Order {
  if (order.stage !== 'approved' || order.payment !== 'awaiting') {
    throw new Error(`Нельзя принять оплату заявки на этапе «${order.stage}»`);
  }
  return { ...moveTo(order, 'shipping'), payment: 'paid' };
}

/** Компания отгрузила партию. С отгрузкой последней позиции заявка завершается. */
export function shipItems(order: Order, itemIds: readonly number[]): Order {
  if (order.stage !== 'shipping') {
    throw new Error(`Нельзя отгрузить товары на этапе «${order.stage}»`);
  }
  const waiting = waitingItems(order);
  if (itemIds.length === 0 || !itemIds.every((id) => waiting.some((item) => item.id === id))) {
    throw new Error('В партии должны быть только позиции, которые ждут отгрузки');
  }

  const shipped = {
    ...order,
    items: order.items.map((item) =>
      itemIds.includes(item.id) ? { ...item, shipped: true } : item,
    ),
  };
  return waitingItems(shipped).length === 0 ? moveTo(shipped, 'completed') : shipped;
}

export function cancelOrder(order: Order): Order {
  return { ...moveTo(order, 'cancelled'), payment: 'notRequired' };
}

function moveTo(order: Order, stage: OrderStage): Order {
  if (!canMoveTo(order, stage)) {
    throw transitionError(order, stage);
  }
  return { ...order, stage };
}

function transitionError(order: Order, stage: OrderStage): Error {
  return new Error(`Недопустимый переход: «${order.stage}» → «${stage}»`);
}

function statusAfterDecision(status: ItemStatus, accepted: boolean): ItemStatus {
  if (status === 'notFound') {
    return accepted ? 'excluded' : 'pending';
  }
  return accepted ? status : 'rejected';
}

// --- Расчёты --------------------------------------------------------------------------------

/** Позиции, которые входят в итог: товар предложен и не отклонён. */
export function pricedItems(order: Order): readonly OrderItem[] {
  return order.items.filter((item) => item.status === 'matched');
}

/** Позиции заказа, которые ещё не отгружены. */
export function waitingItems(order: Order): readonly OrderItem[] {
  return pricedItems(order).filter((item) => !item.shipped);
}

/** Состав согласован и больше не меняется. */
export function isAgreed(order: Order): boolean {
  return ['approved', 'shipping', 'completed'].includes(order.stage);
}

/** Заказ оплачен, и у каждой позиции важно, отгружена ли она. */
export function isShipmentTracked(order: Order): boolean {
  return order.stage === 'shipping' || order.stage === 'completed';
}

/** Позиции, по которым ещё нет ни подходящего товара, ни согласия заказать без них. */
export function unresolvedItems(order: Order): readonly OrderItem[] {
  return order.items.filter((item) => item.status !== 'matched' && item.status !== 'excluded');
}

export function totalKopecks(order: Order): number {
  return pricedItems(order).reduce((sum, item) => sum + (item.offer?.lineTotalKopecks ?? 0), 0);
}

export function isRevision(order: Order): boolean {
  return order.stage === 'matching' && order.revision !== null;
}

export interface DecisionSummary {
  readonly unanswered: readonly OrderItem[];
  readonly refused: readonly OrderItem[];
  /** Сумма заказа с учётом отказов. */
  readonly kopecks: number;
  /** Отказ от товара со счётом делает этот счёт неактуальным. */
  readonly invoiceAffected: boolean;
  /** Искать дальше не просят, а товаров в заказе нет: согласовывать нечего. */
  readonly nothingToOrder: boolean;
}

/** К чему приведут ответы, которые покупатель уже выбрал, но ещё не отправил. */
export function summarizeDecisions(order: Order, decisions: Decisions): DecisionSummary {
  const refused = order.items.filter((item) => decisions.get(item.id) === false);
  const refusedKopecks = refused.reduce(
    (sum, item) => sum + (item.offer?.lineTotalKopecks ?? 0),
    0,
  );
  const unanswered = order.items.filter((item) => !decisions.has(item.id));
  return {
    unanswered,
    refused,
    kopecks: totalKopecks(order) - refusedKopecks,
    invoiceAffected: refused.some((item) => item.status === 'matched'),
    nothingToOrder:
      unanswered.length === 0 && refused.length === 0 && pricedItems(order).length === 0,
  };
}

// --- Счёт -----------------------------------------------------------------------------------

export type InvoiceStatus =
  'unavailable' | 'preliminary' | 'outdated' | 'payable' | 'paid' | 'void';

export function invoiceStatus(order: Order): InvoiceStatus {
  switch (order.stage) {
    case 'received':
      return 'unavailable';
    case 'cancelled':
      return 'void';
    case 'approved':
      return 'payable';
    case 'shipping':
    case 'completed':
      return 'paid';
    default:
      if (order.items.some((item) => item.status === 'rejected')) {
        return 'outdated';
      }
      return pricedItems(order).length > 0 ? 'preliminary' : 'unavailable';
  }
}
