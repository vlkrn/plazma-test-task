/** Этап обработки заявки. Оплата сюда не входит: это отдельная ось. */
export type OrderStage =
  'received' | 'matching' | 'decision' | 'approved' | 'shipping' | 'completed' | 'cancelled';

export type PaymentStatus = 'notRequired' | 'awaiting' | 'paid';

export type ItemStatus = 'pending' | 'matched' | 'notFound' | 'rejected' | 'excluded';

/** Товар поставщика, предложенный на позицию заявки. Все суммы — в копейках. */
export interface Offer {
  readonly name: string;
  readonly sku: string;
  readonly unitPriceKopecks: number;
  readonly lineTotalKopecks: number;
  readonly shippingEta: string | null;
}

export interface OrderItem {
  readonly id: number;
  readonly requestedName: string;
  readonly quantity: number;
  readonly unit: string;
  /** Результат подбора. Отгрузка сюда не входит: подобранный товар может ещё ждать отправки. */
  readonly status: ItemStatus;
  /** Позиция отгружается целиком; заказ может уходить частями. */
  readonly shipped: boolean;
  readonly offer: Offer | null;
}

export interface Payer {
  readonly name: string;
  readonly inn: string;
  readonly kpp: string;
  readonly address: string;
  readonly email: string;
}

export interface Invoice {
  readonly number: string;
  readonly supplierName: string;
}

/** Возврат предложения на уточнение. */
export interface Revision {
  readonly comment: string;
}

/** Ответы покупателя по номерам позиций: `true` — согласен, `false` — нужно искать дальше. */
export type Decisions = ReadonlyMap<number, boolean>;

export interface Order {
  readonly number: string;
  readonly stage: OrderStage;
  readonly payment: PaymentStatus;
  /** Заполнено, если покупатель уже возвращал предложение; сохраняется при повторном решении. */
  readonly revision: Revision | null;
  readonly items: readonly OrderItem[];
  readonly payer: Payer;
  readonly invoice: Invoice;
}
