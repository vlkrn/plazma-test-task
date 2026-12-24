import { ItemStatus, Order, OrderItem, OrderStage, PaymentStatus } from '../../core/order.model';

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

/** Ответы покупателя по номерам позиций: `true` — согласен, `false` — нужно искать дальше. */
export type Decisions = ReadonlyMap<number, boolean>;

export function canMoveTo(order: Order, stage: OrderStage): boolean {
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
    throw new Error(`Нет решения: ${listItems(unanswered)}`);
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
    throw new Error(`Нельзя принять оплату заявки на этапе «${STAGE_LABELS[order.stage]}»`);
  }
  return { ...moveTo(order, 'shipping'), payment: 'paid' };
}

/** Компания отгрузила партию. С отгрузкой последней позиции заявка завершается. */
export function shipItems(order: Order, itemIds: readonly number[]): Order {
  if (order.stage !== 'shipping') {
    throw new Error(`Нельзя отгрузить товары на этапе «${STAGE_LABELS[order.stage]}»`);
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
  return new Error(
    `Недопустимый переход: «${STAGE_LABELS[order.stage]}» → «${STAGE_LABELS[stage]}»`,
  );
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
function unresolvedItems(order: Order): readonly OrderItem[] {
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

// --- Тексты для покупателя ------------------------------------------------------------------

export const STAGE_LABELS: Readonly<Record<OrderStage, string>> = {
  received: 'Получена',
  matching: 'Подбор товаров',
  decision: 'Ваше решение',
  approved: 'Согласована',
  shipping: 'Отгрузка',
  completed: 'Завершена',
  cancelled: 'Отменена',
};

export const PAYMENT_LABELS: Readonly<Record<PaymentStatus, string>> = {
  notRequired: 'Оплата пока не требуется',
  awaiting: 'Ожидает оплаты',
  paid: 'Оплачено',
};

export function paymentLabel(order: Order): string {
  return order.stage === 'cancelled' ? 'Оплата не нужна' : PAYMENT_LABELS[order.payment];
}

/** Короткий счётчик того, что сейчас происходит с позициями. */
export function describeProgress(order: Order): string {
  const priced = pricedItems(order).length;
  if (order.stage === 'received') {
    return `Позиций: ${order.items.length}`;
  }
  return isShipmentTracked(order)
    ? `Отгружено ${priced - waitingItems(order).length} из ${priced}`
    : `Подобрано ${priced} из ${order.items.length}`;
}

export type StatusTone = 'progress' | 'action' | 'success' | 'neutral';

export interface StatusView {
  readonly tone: StatusTone;
  readonly title: string;
  readonly explanation: string;
  /** Что произойдёт дальше; `null`, если заявка завершена. */
  readonly next: string | null;
  /** Что нужно от покупателя. */
  readonly action: string;
  readonly actionRequired: boolean;
}

const NO_ACTION = 'Сейчас ничего делать не нужно.';

export function describeStatus(order: Order): StatusView {
  const unresolved = unresolvedItems(order);

  switch (order.stage) {
    case 'received':
      return {
        tone: 'progress',
        title: 'Заявка получена',
        explanation: 'Мы получили ваш список товаров и скоро начнём подбор. Цен пока нет.',
        next: 'Подберём товары поставщиков и покажем цены и сроки отгрузки.',
        action: NO_ACTION,
        actionRequired: false,
      };

    case 'matching':
      if (order.revision) {
        return {
          tone: 'progress',
          title: 'Уточняем предложение',
          explanation: `Учитываем ваши замечания и продолжаем поиск: ${listItems(unresolved)}.`,
          next: 'Вернёмся с ответом и снова попросим вас проверить предложение.',
          action: NO_ACTION,
          actionRequired: false,
        };
      }
      return {
        tone: 'progress',
        title: 'Подбираем товары',
        explanation: describeMatching(order, unresolved),
        next: 'Закончим подбор и попросим вас проверить предложение.',
        action: NO_ACTION,
        actionRequired: false,
      };

    case 'decision':
      if (pricedItems(order).length === 0) {
        return {
          tone: 'action',
          title: 'Товары найти не удалось',
          explanation: order.revision
            ? 'Мы искали ещё раз, но подходящих товаров не нашли.'
            : 'Мы не нашли ни одного товара из вашей заявки.',
          next: 'Если попросите искать дальше, продолжим подбор. Если товары больше не нужны, заявку можно отменить.',
          action: 'Отметьте, какие позиции искать дальше, или отмените заявку.',
          actionRequired: true,
        };
      }
      return {
        tone: 'action',
        title: 'Проверьте предложение',
        explanation: describeOffer(order, unresolved),
        next: 'Если всё подходит, согласуем заказ и можно будет оплатить счёт. Если нет, продолжим подбор.',
        action: 'Ответьте по каждой позиции: подходит она или нет.',
        actionRequired: true,
      };

    case 'approved':
      return {
        tone: 'action',
        title: 'Заказ согласован, можно оплачивать',
        explanation: 'Состав и сумма заказа больше не изменятся.',
        next: 'После оплаты начнётся отсчёт сроков отгрузки.',
        action: 'Скачайте счёт и оплатите его.',
        actionRequired: true,
      };

    case 'shipping': {
      const ordered = pricedItems(order).length;
      const waiting = waitingItems(order);
      return waiting.length === ordered
        ? {
            tone: 'progress',
            title: 'Оплата получена, готовим отгрузку',
            explanation:
              'Сроки указаны у каждой позиции. Если они различаются, товары могут уйти частями.',
            next: 'Отгрузим товары и отметим это у каждой позиции.',
            action: NO_ACTION,
            actionRequired: false,
          }
        : {
            tone: 'progress',
            title: 'Часть заказа отгружена',
            explanation: `Отгрузили ${ordered - waiting.length} из ${ordered}. Ещё ${waiting.length > 1 ? 'ждут' : 'ждёт'} отгрузки: ${listItems(waiting)}.`,
            next: 'Отгрузим остальное, и заявка будет завершена.',
            action: NO_ACTION,
            actionRequired: false,
          };
    }

    case 'completed':
      return {
        tone: 'success',
        title: 'Заявка завершена',
        explanation: 'Заказ оплачен, все товары из него отгружены.',
        next: null,
        action: 'Больше ничего делать не нужно.',
        actionRequired: false,
      };

    case 'cancelled':
      return {
        tone: 'neutral',
        title: 'Заявка отменена',
        explanation: 'Мы остановили работу по этой заявке. Платить по счёту не нужно.',
        next: null,
        action: NO_ACTION,
        actionRequired: false,
      };
  }
}

function describeMatching(order: Order, unresolved: readonly OrderItem[]): string {
  const priced = pricedItems(order).length;
  if (priced === 0) {
    return 'Ищем все товары из вашей заявки. Пока ничего не подобрали.';
  }
  return unresolved.length === 0
    ? `Подобрали все товары (${priced}) и готовим предложение.`
    : `Уже подобрали ${priced} из ${order.items.length}. Ищем ${nameItems(unresolved)}.`;
}

function describeOffer(order: Order, unresolved: readonly OrderItem[]): string {
  const priced = pricedItems(order).length;
  if (order.revision) {
    return `Мы искали ещё раз, но другого варианта не нашли. Предложение осталось прежним: ${priced} ${outOfItems(order)}.`;
  }
  return unresolved.length === 0
    ? `Подобрали все товары из вашей заявки (${priced}).`
    : `Подобрали ${priced} из ${order.items.length}. Не удалось найти ${nameItems(unresolved)}.`;
}

export type StepState = 'done' | 'current' | 'upcoming';

export interface StageStep {
  readonly stage: OrderStage;
  readonly label: string;
  readonly state: StepState;
}

const MAIN_STAGES: readonly OrderStage[] = [
  'received',
  'matching',
  'decision',
  'approved',
  'shipping',
  'completed',
];

export function stageSteps(order: Order): readonly StageStep[] {
  // На каком этапе заявку отменили, в данных нет, поэтому показываем только достоверное.
  const stages = order.stage === 'cancelled' ? (['received', 'cancelled'] as const) : MAIN_STAGES;
  const current = stages.findIndex((stage) => stage === order.stage);

  return stages.map((stage, index) => ({
    stage,
    label: STAGE_LABELS[stage],
    state: stepState(index, current, order.stage === 'completed'),
  }));
}

function stepState(index: number, current: number, completed: boolean): StepState {
  if (index < current || (index === current && completed)) {
    return 'done';
  }
  return index === current ? 'current' : 'upcoming';
}

export interface TotalView {
  /** `null`, если показывать сумму рано или уже незачем. */
  readonly kopecks: number | null;
  readonly caption: string;
  readonly note: string | null;
}

export function describeTotal(order: Order): TotalView {
  if (order.stage === 'received') {
    return {
      kopecks: null,
      caption: 'Сумма появится после подбора',
      note: 'Покажем цены, как только подберём первые товары.',
    };
  }
  if (order.stage === 'cancelled') {
    return { kopecks: null, caption: 'Платить не нужно', note: null };
  }

  const priced = pricedItems(order).length;
  if (priced === 0) {
    // Покупатель отказался от всех товаров: «0 ₽» читалось бы как бесплатный заказ.
    return {
      kopecks: null,
      caption: 'Сумма появится после подбора',
      note: 'Покажем цены, как только подберём подходящие товары.',
    };
  }
  const others = isAgreed(order)
    ? order.items.filter((item) => item.status !== 'matched')
    : unresolvedItems(order);
  const kopecks = totalKopecks(order);
  const partial = `за ${priced} ${outOfItems(order)}`;

  if (others.length === 0) {
    return { kopecks, caption: `за все позиции (${priced})`, note: null };
  }
  const many = others.length > 1;
  const subject = capitalize(listItems(others));

  if (isAgreed(order)) {
    return {
      kopecks,
      caption: partial,
      note: `${subject} не ${many ? 'входят' : 'входит'} в заказ. Сумма окончательная.`,
    };
  }
  if (order.stage === 'decision') {
    return {
      kopecks,
      caption: partial,
      note: `${subject} без предложения и не ${many ? 'входят' : 'входит'} в сумму. Итог может измениться, если вы попросите искать дальше.`,
    };
  }
  if (others.some((item) => item.status === 'rejected')) {
    return {
      kopecks,
      caption: partial,
      note: `${subject} ${many ? 'уточняются' : 'уточняется'} и не ${many ? 'входят' : 'входит'} в сумму. Итог может измениться.`,
    };
  }
  return {
    kopecks,
    caption: partial,
    note: `${subject} пока не ${many ? 'оценены' : 'оценена'}, итог может измениться.`,
  };
}

export type InvoiceStatus =
  'unavailable' | 'preliminary' | 'outdated' | 'payable' | 'paid' | 'void';

export interface InvoiceView {
  readonly status: InvoiceStatus;
  readonly label: string;
  readonly hint: string;
  readonly downloadable: boolean;
}

const INVOICE_VIEWS: Readonly<Record<InvoiceStatus, Omit<InvoiceView, 'status'>>> = {
  unavailable: {
    label: 'Ещё не готов',
    hint: 'Счёт появится, когда мы подберём товары.',
    downloadable: false,
  },
  preliminary: {
    label: 'Предварительный',
    hint: 'Можно ознакомиться. Платить пока не нужно: состав заказа ещё не согласован.',
    downloadable: true,
  },
  outdated: {
    label: 'Неактуален',
    hint: 'Вы отказались от предложенных товаров, поэтому прежний счёт больше не подходит. Не оплачивайте его.',
    downloadable: false,
  },
  payable: {
    label: 'К оплате',
    hint: 'Состав и сумма согласованы, счёт можно оплачивать.',
    downloadable: true,
  },
  paid: { label: 'Оплачен', hint: 'Оплата по счёту получена.', downloadable: true },
  void: {
    label: 'Недействителен',
    hint: 'Заявка отменена, не оплачивайте этот счёт.',
    downloadable: false,
  },
};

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

export function describeInvoice(order: Order): InvoiceView {
  const status = invoiceStatus(order);
  return { status, ...INVOICE_VIEWS[status] };
}

export interface ItemStatusView {
  readonly label: string;
  /** Пояснение на месте цены, если позиция не входит в итог. */
  readonly priceNote: string | null;
}

const ITEM_STATUS_VIEWS: Readonly<Record<ItemStatus, ItemStatusView>> = {
  pending: { label: 'Подбираем товар', priceNote: 'Цена появится после подбора' },
  matched: { label: 'Подобрано', priceNote: null },
  notFound: { label: 'Товар не найден', priceNote: 'Не входит в сумму' },
  rejected: { label: 'Ищем замену', priceNote: 'Не входит в сумму' },
  excluded: { label: 'Не войдёт в заказ', priceNote: 'Не входит в сумму' },
};

export function describeItemStatus(status: ItemStatus, stage: OrderStage): ItemStatusView {
  if (status === 'pending' && stage === 'received') {
    return { label: 'Ждёт подбора', priceNote: 'Цена появится после подбора' };
  }
  if (status !== 'matched' && stage === 'cancelled') {
    return { label: 'Подбор остановлен', priceNote: 'Без цены' };
  }
  if (status === 'excluded' && (stage === 'shipping' || stage === 'completed')) {
    return { ...ITEM_STATUS_VIEWS.excluded, label: 'Не вошла в заказ' };
  }
  return ITEM_STATUS_VIEWS[status];
}

/** «2-3 рабочих» → «2–3 рабочих»: диапазон с тире и без разрыва перед словом. */
export function formatEta(eta: string): string {
  return eta.replace(/(\d+)-(\d+) /, '$1–$2\u00a0');
}

/** «позиция 10» или «позиции 3, 10». */
export function listItems(items: readonly OrderItem[]): string {
  const ids = items.map((item) => item.id).join(', ');
  return `${items.length > 1 ? 'позиции' : 'позиция'} ${ids}`;
}

/** «из 10 позиций» или «из 21 позиции». */
function outOfItems(order: Order): string {
  const total = order.items.length;
  const singular = total % 10 === 1 && total % 100 !== 11;
  return `из ${total} ${singular ? 'позиции' : 'позиций'}`;
}

/** Одну позицию называем полностью, несколько — перечисляем номерами. */
function nameItems(items: readonly OrderItem[]): string {
  return items.length === 1
    ? `позицию ${items[0].id} — «${items[0].requestedName}»`
    : listItems(items);
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
