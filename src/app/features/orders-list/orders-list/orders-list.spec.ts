import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, of, throwError } from 'rxjs';
import { routes } from '../../../app.routes';
import { createOrder } from '../../../core/order.fixture';
import { Order } from '../../../core/order.model';
import { OrderRepository } from '../../../core/order-repository';
import { DemoSession } from '../../demo/demo-session';
import { applyScenario } from '../../demo/scenarios';
import { submitDecision } from '../../../core/order-status';

function configure(list: () => Observable<readonly Order[]> = () => of([createOrder()])): void {
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes, withComponentInputBinding()),
      { provide: OrderRepository, useValue: { list, get: () => of(createOrder()) } },
    ],
  });
}

async function openList(url = '/orders'): Promise<HTMLElement> {
  const harness = await RouterTestingHarness.create(url);
  await harness.fixture.whenStable();
  return harness.fixture.nativeElement as HTMLElement;
}

const textOf = (element: Element) => element.textContent.replace(/\s+/g, ' ').trim();

describe('OrdersList', () => {
  it('открывается с корневого адреса и показывает главное о заявке', async () => {
    configure();
    const text = textOf(await openList('/'));

    expect(text).toContain('Заявка №853933');
    expect(text).toContain('Подобрано 9 из 10');
    expect(text).toContain('131 786 ₽ за 9 из 10 позиций');
    expect(text).toContain('Оплата пока не требуется');
  });

  it('отмечает, что нужно действие, и ведёт на то же состояние', async () => {
    configure();
    const page = await openList('/orders?state=decision');

    expect(textOf(page)).toContain('Нужно ваше действие');
    expect(page.querySelector('a')?.getAttribute('href')).toBe('/orders/853933?state=decision');
  });

  it('показывает сумму с учётом отказа, сделанного на странице заявки', async () => {
    configure();
    const decision = applyScenario(createOrder(), 'decision');
    const answers = new Map(decision.items.map((item) => [item.id, item.id !== 8]));
    TestBed.inject(DemoSession).remember(submitDecision(decision, answers));

    expect(textOf(await openList('/orders?state=revision'))).toContain('83 086 ₽');
  });

  it('после отказа от всех товаров не показывает нулевую сумму', async () => {
    configure();
    const decision = applyScenario(createOrder(), 'decision');
    const answers = new Map(decision.items.map((item) => [item.id, false]));
    TestBed.inject(DemoSession).remember(submitDecision(decision, answers));

    const text = textOf(await openList('/orders?state=revision'));
    expect(text).toContain('Сумма появится после подбора');
    expect(text).not.toContain('₽');
  });

  it('объясняет пустой список', async () => {
    configure(() => of([]));
    expect(textOf(await openList())).toContain('Заявок пока нет');
  });

  it('сообщает об ошибке загрузки', async () => {
    configure(() => throwError(() => new Error('сеть')));
    expect(textOf(await openList())).toContain('Не удалось загрузить заявки');
  });
});
