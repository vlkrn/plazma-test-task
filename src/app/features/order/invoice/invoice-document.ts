import type { Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';
import { formatMoney } from '../../../core/money';
import { Order, OrderItem } from '../../../core/order.model';
import { keepUnits } from '../../../shared/ui/keep-units';
import {
  InvoiceStatus,
  invoiceStatus,
  pricedItems,
  totalKopecks,
} from '../../../core/order-status';
import { describeItemStatus, formatEta } from '../../../core/order-texts';

const TEXT = '#14202e';
const TEXT_MUTED = '#4a5a6c';
const BORDER = '#d9e1ea';
const HEADER_FILL = '#e8f1fa';
/** Разделяет соседние колонки: их содержимое выровнено по разным краям. */
const COLUMN_GAP: [number, number, number, number] = [8, 0, 0, 0];

/** Описание счёта для pdfmake: те же позиции, цены и итог, что в таблице на странице. */
export function createInvoiceDocument(order: Order): TDocumentDefinitions {
  const { payer, invoice } = order;
  const status = invoiceStatus(order);
  const preliminary = status === 'preliminary';
  const title = `${preliminary ? 'Предварительный счёт' : 'Счёт'} № ${invoice.number}`;

  return {
    pageSize: 'A4',
    pageMargins: [40, 44, 40, 52],
    info: { title },
    defaultStyle: { font: 'Roboto', fontSize: 10, lineHeight: 1.2, color: TEXT },
    content: [
      { text: title, fontSize: 20, bold: true },
      { text: `К заявке № ${order.number}. ${statusNote(status)}`, margin: [0, 4, 0, 18] },
      {
        columns: [
          party('Поставщик', [invoice.supplierName]),
          party('Плательщик', [
            payer.name,
            `ИНН ${payer.inn}, КПП ${payer.kpp}`,
            payer.address,
            payer.email,
          ]),
        ],
        columnGap: 24,
        margin: [0, 0, 0, 18],
      },
      itemsTable(order),
      {
        text: `${status === 'payable' ? 'Итого к оплате' : 'Итого'}: ${formatMoney(totalKopecks(order))}`,
        fontSize: 16,
        bold: true,
        alignment: 'right',
        margin: [0, 16, 0, 2],
      },
      {
        text: 'Отдельное начисление НДС не предусмотрено.',
        color: TEXT_MUTED,
        alignment: 'right',
      },
      ...omittedItems(order),
    ],
    footer: (page, pages) => ({
      columns: [title, { text: `Страница ${page} из ${pages}`, alignment: 'right' }],
      color: TEXT_MUTED,
      fontSize: 9,
      margin: [40, 16, 40, 0],
    }),
  };
}

function statusNote(status: InvoiceStatus): string {
  switch (status) {
    case 'payable':
      return 'Ожидает оплаты.';
    case 'paid':
      return 'Оплачен.';
    default:
      return 'Платить пока не нужно: состав заказа ещё не согласован.';
  }
}

function party(label: string, lines: readonly string[]): Content {
  return {
    stack: [
      { text: label, color: TEXT_MUTED, fontSize: 9 },
      ...lines.map((text, index) => ({ text, bold: index === 0 })),
    ],
  };
}

function itemsTable(order: Order): Content {
  const header: TableCell[] = [
    { text: '№' },
    { text: 'Товар' },
    { text: 'Кол-во', alignment: 'right', margin: COLUMN_GAP },
    { text: 'Цена', alignment: 'right', margin: COLUMN_GAP },
    { text: 'Сумма', alignment: 'right', margin: COLUMN_GAP },
    { text: 'Срок отгрузки', margin: COLUMN_GAP },
  ];

  return {
    table: {
      headerRows: 1,
      dontBreakRows: true,
      // Числовые колонки подстраиваются под суммы: на фиксированной ширине крупные разрываются.
      widths: ['auto', '*', 'auto', 'auto', 'auto', 100],
      body: [
        header.map((cell) =>
          Object.assign(cell, { bold: true, noWrap: true, fillColor: HEADER_FILL }),
        ),
        ...pricedItems(order).flatMap(itemRow),
      ],
    },
    layout: {
      hLineWidth: (line) => (line === 0 ? 0 : 0.75),
      vLineWidth: () => 0,
      hLineColor: () => BORDER,
      paddingTop: () => 7,
      paddingBottom: () => 6,
    },
  };
}

function itemRow({ id, offer, quantity, unit }: OrderItem): TableCell[][] {
  if (!offer) {
    return [];
  }
  return [
    [
      { text: String(id) },
      { text: keepUnits(offer.name) },
      { text: quantityText(quantity, unit), alignment: 'right', margin: COLUMN_GAP },
      { text: formatMoney(offer.unitPriceKopecks), alignment: 'right', margin: COLUMN_GAP },
      { text: formatMoney(offer.lineTotalKopecks), alignment: 'right', margin: COLUMN_GAP },
      {
        text: offer.shippingEta ? formatEta(offer.shippingEta) : 'Уточняется',
        margin: COLUMN_GAP,
      },
    ],
  ];
}

/** Позиции без цены называем явно, чтобы покупатель не искал их в таблице счёта. */
function omittedItems(order: Order): Content[] {
  const omitted = order.items.filter((item) => item.status !== 'matched');
  if (omitted.length === 0) {
    return [];
  }
  return [
    { text: 'Не входят в счёт', bold: true, margin: [0, 18, 0, 2] },
    ...omitted.map(({ id, requestedName, quantity, unit, status }) => {
      const { label } = describeItemStatus(status, order.stage);
      return `Позиция ${id}: ${keepUnits(requestedName)}, ${quantityText(quantity, unit)} ${label}.`;
    }),
  ];
}

function quantityText(quantity: number, unit: string): string {
  return `${quantity}\u00a0${unit}`;
}
