import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { routes } from '../../../app.routes';
import { createOrder } from '../../../core/order.fixture';
import { Order, OrderItem } from '../../../core/order.model';
import { OrderRepository } from '../../../core/order-repository';
import { SCENARIOS, ScenarioId, applyScenario, scenarioOf } from '../../demo/scenarios';
import { formatMoney } from '../../../core/money';
import { submitDecision, totalKopecks } from '../../../core/order-status';
import { describeInvoice, describeStatus, describeTotal } from '../../../core/order-texts';

/** Заявка другого состава: первые `matched` позиций подобраны, остальные ещё ищут. */
function orderOf(matched: number, total: number): Order {
  const order = createOrder();
  const items = Array.from({ length: total }, (_, index): OrderItem => {
    const item = { ...order.items[index % 9], id: index + 1 };
    return index < matched ? item : { ...item, status: 'pending', offer: null };
  });
  return { ...order, items };
}

const sumOf = (order: Order) =>
  order.items
    .filter((item) => item.status === 'matched')
    .reduce((sum, { quantity, offer }) => sum + quantity * (offer?.unitPriceKopecks ?? 0), 0);

const plain = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();

async function openPage(order: Order, scenario: ScenarioId): Promise<HTMLElement> {
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes, withComponentInputBinding()),
      { provide: OrderRepository, useValue: { get: () => of(order) } },
    ],
  });
  const harness = await RouterTestingHarness.create(`/orders/853933?state=${scenario}`);
  await harness.fixture.whenStable();
  return harness.fixture.nativeElement as HTMLElement;
}

describe('Заявка другого состава', () => {
  describe.each([
    [7, 10],
    [0, 10],
    [10, 10],
    [3, 5],
    [5, 5],
    [1, 1],
    [0, 1],
    [20, 21],
    [0, 0],
  ])('подобрано %i из %i', (matched, total) => {
    it('во всех состояниях даёт верную сумму, понятные тексты и непустой счёт', () => {
      for (const { id } of SCENARIOS) {
        const order = applyScenario(orderOf(matched, total), id);
        const view = describeTotal(order);
        const { title, explanation } = describeStatus(order);
        const texts = [title, explanation, view.caption, view.note].join('; ');

        expect(totalKopecks(order)).toBe(sumOf(order));
        expect(view.kopecks).not.toBe(0);
        // Так выглядит фраза, в которую подставили пустой список позиций.
        expect(texts).not.toMatch(/позици[яюи] ([.,;]|не |пока |без )|undefined/i);
        expect(describeInvoice(order).downloadable && sumOf(order) === 0).toBe(false);
      }
    });
  });

  it.each([
    [7, 10, 'Подобрано 7 из 10'],
    [3, 5, 'Подобрано 3 из 5'],
    [5, 5, 'Подобрано 5 из 5'],
  ])('на странице видны все строки и сумма: %i из %i', async (matched, total, count) => {
    const order = orderOf(matched, total);
    const page = await openPage(order, 'matching');

    expect(page.querySelectorAll('app-item-list tbody tr')).toHaveLength(total);
    expect(page.querySelectorAll('app-item-list .sum')).toHaveLength(matched);
    expect(plain(page.querySelector('app-item-list .count')?.textContent)).toBe(count);
    expect(plain(page.querySelector('app-order-summary .amount')?.textContent)).toBe(
      plain(formatMoney(sumOf(order))),
    );
  });

  it('согласует число в «из 21 позиции»', () => {
    expect(describeTotal(orderOf(20, 21)).caption).toBe('за 20 из 21 позиции');
    expect(describeTotal(orderOf(9, 11)).caption).toBe('за 9 из 11 позиций');
  });

  it('частичная отгрузка остаётся частичной, даже если срок у всех один', () => {
    const order = applyScenario(orderOf(5, 5), 'shipping');

    expect(scenarioOf(order)).toBe('shipping');
    expect(order.items.filter((item) => item.shipped)).toHaveLength(1);
  });

  it('уточнение возможно, даже если подобрано всё', () => {
    const order = applyScenario(orderOf(5, 5), 'revision');

    expect(scenarioOf(order)).toBe('revision');
    expect(describeInvoice(order).status).toBe('outdated');
  });
});

describe('Не найдено ни одного товара', () => {
  it('согласовать пустой заказ нельзя', () => {
    const decision = applyScenario(orderOf(0, 3), 'decision');
    const accepted = new Map(decision.items.map((item) => [item.id, true]));

    expect(() => submitDecision(decision, accepted)).toThrow('нет ни одного товара');
  });

  it('страница предлагает искать дальше или отменить заявку, но не согласовать', async () => {
    const page = await openPage(orderOf(0, 2), 'decision');
    const panel = () => plain(page.querySelector('app-decision-panel')?.textContent);
    const answer = (id: number, option: number) => {
      page.querySelectorAll<HTMLInputElement>(`[data-decision="${id}"] input`)[option].click();
    };

    expect(plain(page.querySelector('app-status-card h2')?.textContent)).toBe(
      'Товары найти не удалось',
    );
    expect(plain(page.textContent)).not.toContain('Подходит всё');
    expect(page.querySelector('app-order-summary .download')).toBeNull();

    answer(1, 0);
    answer(2, 0);
    await vi.waitFor(() => {
      expect(panel()).toContain('В заказе не останется ни одного товара');
    });
    expect(page.querySelector('app-decision-panel .submit')).toBeNull();

    answer(2, 1);
    await vi.waitFor(() => {
      expect(plain(page.querySelector('app-decision-panel .submit')?.textContent)).toBe(
        'Вернуть на уточнение',
      );
    });
  });
});
