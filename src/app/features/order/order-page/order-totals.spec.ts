import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Content, ContentTable } from 'pdfmake/interfaces';
import { of } from 'rxjs';
import { routes } from '../../../app.routes';
import { createOrder } from '../../../core/order.fixture';
import { Order } from '../../../core/order.model';
import { OrderRepository } from '../../../core/order-repository';
import { DemoSession } from '../../demo/demo-session';
import { ScenarioId, applyScenario, scenarioOf } from '../../demo/scenarios';
import { OrderSummary } from '../components/order-summary/order-summary';
import { createInvoiceDocument } from '../invoice/invoice-document';
import { InvoicePdf } from '../invoice/invoice-pdf';
import { submitDecision, summarizeDecisions, totalKopecks } from '../../../core/order-status';

/** Номер, количество, цена и сумма: выписаны вручную, чтобы не повторять расчёты приложения. */
const EXPECTED_ROWS = [
  ['1', '8 шт.', '2 038 ₽', '16 304 ₽'],
  ['2', '32 шт.', '905 ₽', '28 960 ₽'],
  ['3', '12 шт.', '410 ₽', '4 920 ₽'],
  ['4', '10 шт.', '455 ₽', '4 550 ₽'],
  ['5', '6 шт.', '980 ₽', '5 880 ₽'],
  ['6', '14 шт.', '265 ₽', '3 710 ₽'],
  ['7', '8 шт.', '190 ₽', '1 520 ₽'],
  ['8', '10 шт.', '4 870 ₽', '48 700 ₽'],
  ['9', '2 шт.', '8 621 ₽', '17 242 ₽'],
];
const FULL_TOTAL = '131 786 ₽';

const plain = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();
const rubles = (text: string) => Number(text.replace(/[^\d,]/g, '').replace(',', '.'));
const sumOf = (rows: readonly string[][]) =>
  rows.reduce((sum, row) => sum + rubles(row.at(-1) ?? ''), 0);

async function openPage(order: Order): Promise<HTMLElement> {
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes, withComponentInputBinding()),
      { provide: OrderRepository, useValue: { get: () => of(createOrder()) } },
    ],
  });
  TestBed.inject(DemoSession).remember(order);
  const harness = await RouterTestingHarness.create(`/orders/853933?state=${scenarioOf(order)}`);
  await harness.fixture.whenStable();
  return harness.fixture.nativeElement as HTMLElement;
}

/** Строки с ценой в том виде, в каком их видит покупатель. */
function pageRows(page: HTMLElement): string[][] {
  return [...page.querySelectorAll('app-item-list tbody tr')]
    .filter((row) => row.querySelector('.sum'))
    .map((row) => [
      plain(row.querySelector('.id')?.textContent).replace('Позиция ', ''),
      ...['.offered', '.quantity .nowrap', '.price .nowrap', '.sum .nowrap'].map((selector) =>
        plain(row.querySelector(selector)?.textContent),
      ),
    ]);
}

const pageTotal = (page: HTMLElement) =>
  plain(page.querySelector('app-order-summary .amount')?.textContent);

/** Те же колонки из счёта: номер, товар, количество, цена, сумма. */
function invoiceRows(order: Order): string[][] {
  const content = createInvoiceDocument(order).content as Content[];
  const itemsTable = content.find(
    (node): node is ContentTable => typeof node === 'object' && 'table' in node,
  );
  const [, ...rows] = itemsTable?.table.body ?? [];
  return rows.map((row) => row.slice(0, 5).map((cell) => plain((cell as { text: string }).text)));
}

function invoiceTotal(order: Order): string {
  const content = createInvoiceDocument(order).content as { text?: unknown }[];
  const texts = content.map(({ text }) => (typeof text === 'string' ? plain(text) : ''));
  return texts.find((text) => text.startsWith('Итого'))?.split(': ')[1] ?? '';
}

const withoutName = (rows: readonly string[][]) =>
  rows.map((row) => row.filter((_, column) => column !== 1));

function refuse(...ids: number[]): { decision: Order; answers: Map<number, boolean> } {
  const decision = applyScenario(createOrder(), 'decision');
  return {
    decision,
    answers: new Map(decision.items.map((item) => [item.id, !ids.includes(item.id)])),
  };
}

describe('Суммы в таблице и в счёте', () => {
  it.each<ScenarioId>([
    'matching',
    'decision',
    'revision',
    'approved',
    'paid',
    'shipping',
    'completed',
  ])('совпадают в состоянии %s', async (scenario) => {
    const order = applyScenario(createOrder(), scenario);
    const page = await openPage(order);
    const rows = pageRows(page);

    expect(withoutName(rows)).toEqual(EXPECTED_ROWS);
    expect(invoiceRows(order)).toEqual(rows);

    expect(pageTotal(page)).toBe(FULL_TOTAL);
    expect(invoiceTotal(order)).toBe(FULL_TOTAL);
    expect(sumOf(rows)).toBe(rubles(FULL_TOTAL));
    expect(page.querySelector('app-order-summary .download')).not.toBeNull();
  });

  it.each<[ScenarioId, number]>([
    ['received', 0],
    ['cancelled', 9],
  ])('в состоянии %s нет ни итога, ни счёта', async (scenario, pricedRows) => {
    const page = await openPage(applyScenario(createOrder(), scenario));

    expect(pageRows(page)).toHaveLength(pricedRows);
    expect(pageTotal(page)).toBe('');
    expect(page.querySelector('app-order-summary .download')).toBeNull();
  });
});

describe('Суммы после отказа', () => {
  it.each([
    [[1], '115 482 ₽'],
    [[2], '102 826 ₽'],
    [[3], '126 866 ₽'],
    [[4], '127 236 ₽'],
    [[5], '125 906 ₽'],
    [[6], '128 076 ₽'],
    [[7], '130 266 ₽'],
    [[8], '83 086 ₽'],
    [[9], '114 544 ₽'],
    [[1, 8, 10], '66 782 ₽'],
  ])('без позиций %j итог равен сумме оставшихся строк', async (ids, total) => {
    const { decision, answers } = refuse(...ids);
    const order = submitDecision(decision, answers);
    const page = await openPage(order);
    const rows = pageRows(page);

    expect(withoutName(rows)).toEqual(EXPECTED_ROWS.filter(([id]) => !ids.includes(Number(id))));
    expect(pageTotal(page)).toBe(total);
    expect(sumOf(rows)).toBe(rubles(total));
    // Сумма, которую покупатель видел до отправки ответа, не должна отличаться от итоговой.
    expect(summarizeDecisions(decision, answers).kopecks).toBe(totalKopecks(order));
    expect(page.querySelector('app-order-summary .download')).toBeNull();
  });
});

describe('Скачивание во время смены состояния', () => {
  it('формирует счёт по заявке, которую покупатель видел при нажатии', async () => {
    const approved = applyScenario(createOrder(), 'approved');
    const download = vi.spyOn(TestBed.inject(InvoicePdf), 'download').mockResolvedValue();
    const fixture = TestBed.createComponent(OrderSummary);
    fixture.componentRef.setInput('order', approved);
    await fixture.whenStable();

    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.download')?.click();
    fixture.componentRef.setInput('order', applyScenario(createOrder(), 'cancelled'));

    await vi.waitFor(() => {
      expect(download).toHaveBeenCalledExactlyOnceWith(approved);
    });
  });
});
