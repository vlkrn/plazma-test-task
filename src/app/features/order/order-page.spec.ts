import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, of, throwError } from 'rxjs';
import { routes } from '../../app.routes';
import { createOrder } from '../../core/order.fixture';
import { Order } from '../../core/order.model';
import { OrderRepository } from '../../core/order-repository';

async function openPage(get: () => Observable<Order | null>): Promise<HTMLElement> {
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes, withComponentInputBinding()),
      { provide: OrderRepository, useValue: { get, list: () => of([]) } },
    ],
  });
  const harness = await RouterTestingHarness.create('/orders/853933');
  await harness.fixture.whenStable();
  return harness.fixture.nativeElement as HTMLElement;
}

const textOf = (element: Element | null | undefined) =>
  element?.textContent.replace(/\s+/g, ' ').trim() ?? '';

describe('OrderPage', () => {
  it('показывает итог, счёт и все позиции', async () => {
    const page = await openPage(() => of(createOrder()));

    expect(textOf(page.querySelector('h1'))).toBe('Заявка №853933');
    expect(textOf(page.querySelector('app-order-summary'))).toContain('131 786 ₽');
    expect(page.querySelectorAll('tbody tr')).toHaveLength(10);

    const link = page.querySelector<HTMLAnchorElement>('a[download]');
    expect(link?.href).toBe('https://example.com/materials/invoice-demo.pdf');
  });

  it('не показывает позицию 10 бесплатной', async () => {
    const page = await openPage(() => of(createOrder()));
    const row = textOf([...page.querySelectorAll('tbody tr')].at(-1));

    expect(row).toContain('Подбираем товар');
    expect(row).toContain('Цена появится после подбора');
    expect(row).not.toContain('₽');
  });

  it('сообщает, что заявка не найдена', async () => {
    const page = await openPage(() => of(null));
    expect(textOf(page)).toContain('Заявка не найдена');
  });

  it('после ошибки позволяет повторить загрузку', async () => {
    let attempts = 0;
    const page = await openPage(() =>
      attempts++ === 0 ? throwError(() => new Error('сеть')) : of(createOrder()),
    );
    expect(textOf(page)).toContain('Не удалось загрузить заявку');

    page.querySelector('button')?.click();
    await vi.waitFor(() => {
      expect(textOf(page)).toContain('Подбираем товары');
    });
  });
});
