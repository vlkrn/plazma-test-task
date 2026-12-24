import { Order, OrderItem } from './order.model';

/** Формат `order.json`. */
export interface OrderDto {
  readonly number: string;
  readonly paymentStatus: 'unpaid' | 'paid';
  readonly payer: {
    readonly name: string;
    readonly inn: string;
    readonly kpp: string;
    readonly address: string;
    readonly email: string;
    readonly note: string;
  };
  readonly invoice: {
    readonly number: string;
    readonly note: string;
  };
  readonly items: readonly OrderItemDto[];
}

export interface OrderItemDto {
  readonly id: number;
  readonly clientName: string;
  readonly supplierName: string | null;
  readonly supplierSku: string | null;
  readonly quantity: number;
  readonly unit: string;
  readonly unitPriceKopecks: number | null;
  readonly lineTotalKopecks: number | null;
  readonly shippingEta: string | null;
  readonly status: 'matched' | 'pending';
}

/** В `order.json` поставщика нет: название взято из счёта, приложенного к данным. */
const SUPPLIER_NAME = 'ООО Учебный поставщик';

/**
 * Переводит учебные данные в модель кабинета. В `order.json` часть позиций ещё ждёт подбора,
 * поэтому заявка находится на этапе `matching`, а `unpaid` означает, что платить пока рано.
 */
export function toOrder(dto: OrderDto): Order {
  return {
    number: dto.number,
    stage: 'matching',
    payment: 'notRequired',
    revision: null,
    items: dto.items.map(toOrderItem),
    payer: {
      name: dto.payer.name,
      inn: dto.payer.inn,
      kpp: dto.payer.kpp,
      address: dto.payer.address,
      email: dto.payer.email,
      note: dto.payer.note,
    },
    invoice: {
      number: dto.invoice.number,
      supplierName: SUPPLIER_NAME,
      note: dto.invoice.note,
    },
  };
}

function toOrderItem(dto: OrderItemDto): OrderItem {
  const item = {
    id: dto.id,
    requestedName: dto.clientName,
    quantity: dto.quantity,
    unit: dto.unit,
    shipped: false,
  };

  if (dto.status === 'pending') {
    return { ...item, status: 'pending', offer: null };
  }

  if (
    dto.supplierName === null ||
    dto.supplierSku === null ||
    dto.unitPriceKopecks === null ||
    dto.lineTotalKopecks === null
  ) {
    throw new Error(`Позиция ${dto.id} отмечена подобранной, но данные предложения неполные`);
  }

  return {
    ...item,
    status: 'matched',
    offer: {
      name: dto.supplierName,
      sku: dto.supplierSku,
      unitPriceKopecks: dto.unitPriceKopecks,
      lineTotalKopecks: dto.lineTotalKopecks,
      shippingEta: dto.shippingEta,
    },
  };
}
