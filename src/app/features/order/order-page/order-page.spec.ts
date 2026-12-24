import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, Subject, of, throwError } from 'rxjs';
import { routes } from '../../../app.routes';
import { createOrder } from '../../../core/order.fixture';
import { Order } from '../../../core/order.model';
import { OrderRepository } from '../../../core/order-repository';
import { InvoicePdf } from '../invoice/invoice-pdf';
import { cancelOrder, submitDecision } from '../../../core/order-status';

/** Отвечает сразу, без имитации задержки. */
const server: Pick<OrderRepository, 'submitDecision' | 'cancel'> = {
  submitDecision: (order, decisions, comment) => of(submitDecision(order, decisions, comment)),
  cancel: (order) => of(cancelOrder(order)),
};

async function openPage(
  get: () => Observable<Order | null> = () => of(createOrder()),
  url = '/orders/853933',
  actions: Partial<typeof server> = {},
): Promise<HTMLElement> {
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes, withComponentInputBinding()),
      { provide: OrderRepository, useValue: { ...server, ...actions, get, list: () => of([]) } },
    ],
  });
  const harness = await RouterTestingHarness.create(url);
  await harness.fixture.whenStable();
  return harness.fixture.nativeElement as HTMLElement;
}

const textOf = (element: Element | null | undefined) =>
  element?.textContent.replace(/\s+/g, ' ').trim() ?? '';

const buttonByText = (root: ParentNode, text: string) =>
  [...root.querySelectorAll('button')].find((button) => textOf(button) === text);

/** Выбирает ответ по позиции: первый вариант — согласие, второй — отказ. */
function answer(page: HTMLElement, itemId: number, accepted: boolean): void {
  page
    .querySelectorAll<HTMLInputElement>(`[data-decision="${itemId}"] input`)
    [accepted ? 0 : 1].click();
}

describe('OrderPage', () => {
  it('показывает итог, счёт и все позиции', async () => {
    const page = await openPage();

    expect(textOf(page.querySelector('h1'))).toBe('Заявка №853933');
    expect(textOf(page.querySelector('app-order-summary'))).toContain('131 786 ₽');
    expect(page.querySelectorAll('tbody tr')).toHaveLength(10);

    expect(buttonByText(page, 'Скачать счёт (PDF)')).toBeDefined();
    expect(textOf(page)).not.toMatch(/учебный счёт|вымышлен|реальных платежей/i);
  });

  it('не показывает позицию 10 бесплатной', async () => {
    const page = await openPage();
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

    buttonByText(page, 'Повторить')?.click();
    await vi.waitFor(() => {
      expect(textOf(page)).toContain('Подбираем товары');
    });
  });
});

describe('Демо-панель', () => {
  it('только переключает состояния и не предлагает действий за компанию', async () => {
    const page = await openPage(undefined, '/orders/853933?state=approved');
    const panel = page.querySelector('app-demo-panel');

    expect(panel?.querySelectorAll('nav a')).toHaveLength(9);
    expect(panel?.querySelectorAll('button')).toHaveLength(0);
  });
});

describe('Скачивание счёта', () => {
  const label = 'Скачать счёт (PDF)';

  it('формирует счёт по заявке в её текущем состоянии', async () => {
    const page = await openPage(undefined, '/orders/853933?state=approved');
    const download = vi.spyOn(TestBed.inject(InvoicePdf), 'download').mockResolvedValue();

    buttonByText(page, label)?.click();

    await vi.waitFor(() => {
      expect(download).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ number: '853933', stage: 'approved' }),
      );
    });
  });

  it('после ошибки сообщает о ней и позволяет повторить', async () => {
    const page = await openPage();
    const download = vi
      .spyOn(TestBed.inject(InvoicePdf), 'download')
      .mockRejectedValueOnce(new Error('сеть'))
      .mockResolvedValue();
    const log = vi.spyOn(console, 'error').mockReturnValue();
    const alert = () => page.querySelector('app-order-summary [role=alert]');

    buttonByText(page, label)?.click();
    await vi.waitFor(() => {
      expect(textOf(alert())).toContain('Не удалось подготовить счёт');
    });
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();

    buttonByText(page, label)?.click();
    await vi.waitFor(() => {
      expect(download).toHaveBeenCalledTimes(2);
      expect(alert()).toBeNull();
    });
  });
});

describe('Решение покупателя', () => {
  const url = '/orders/853933?state=decision';
  const status = (page: HTMLElement) => textOf(page.querySelector('app-status-card h2'));

  it('согласование открывает оплату и попадает в адрес', async () => {
    const page = await openPage(undefined, url);

    buttonByText(page, 'Подходит всё')?.click();
    answer(page, 10, true);
    await vi.waitFor(() => {
      expect(textOf(page.querySelector('app-decision-panel'))).toContain('131 786 ₽');
    });
    buttonByText(page, 'Согласовать предложение')?.click();

    await vi.waitFor(() => {
      expect(status(page)).toBe('Заказ согласован, можно оплачивать');
      expect(TestBed.inject(Router).url).toContain('state=approved');
    });
  });

  it('отказ возвращает заявку в подбор, убирает сумму и счёт', async () => {
    const page = await openPage(undefined, url);

    buttonByText(page, 'Подходит всё')?.click();
    answer(page, 1, false);
    answer(page, 10, true);
    await vi.waitFor(() => {
      expect(buttonByText(page, 'Вернуть на уточнение')).toBeDefined();
    });
    buttonByText(page, 'Вернуть на уточнение')?.click();

    await vi.waitFor(() => {
      expect(TestBed.inject(Router).url).toContain('state=revision');
    });
    const summary = textOf(page.querySelector('app-order-summary'));
    expect(status(page)).toBe('Уточняем предложение');
    expect(summary).toContain('115 482 ₽');
    expect(summary).toContain('Неактуален');
    expect(buttonByText(page, 'Скачать счёт (PDF)')).toBeUndefined();
  });

  it('при отказе от всех товаров не показывает нулевую сумму', async () => {
    const page = await openPage(undefined, url);

    for (let id = 1; id <= 10; id++) {
      answer(page, id, false);
    }
    await vi.waitFor(() => {
      expect(textOf(page.querySelector('app-decision-panel'))).toContain(
        'Новая сумма появится после подбора, а нынешний счёт станет неактуальным.',
      );
    });
    expect(textOf(page.querySelector('app-decision-panel'))).not.toContain('₽');
    buttonByText(page, 'Вернуть на уточнение')?.click();

    await vi.waitFor(() => {
      expect(status(page)).toBe('Уточняем предложение');
    });
    const summary = textOf(page.querySelector('app-order-summary'));
    expect(summary).toContain('Сумма появится после подбора');
    expect(summary).not.toContain('₽');
  });

  it('не отправляет неполный ответ и называет пропущенные позиции', async () => {
    const page = await openPage(undefined, url);

    buttonByText(page, 'Подходит всё')?.click();
    buttonByText(page, 'Согласовать предложение')?.click();

    await vi.waitFor(() => {
      expect(textOf(page.querySelector('[role=alert]'))).toBe('Осталось ответить: позиция 10.');
    });
    expect(status(page)).toBe('Проверьте предложение');
  });
});

describe('Отправка действий покупателя', () => {
  const url = '/orders/853933?state=decision';
  const status = (page: HTMLElement) => textOf(page.querySelector('app-status-card h2'));
  const submitButton = (page: HTMLElement) =>
    page.querySelector<HTMLButtonElement>('app-decision-panel .submit');

  async function refuseFirst(page: HTMLElement): Promise<void> {
    buttonByText(page, 'Подходит всё')?.click();
    answer(page, 1, false);
    answer(page, 10, true);
    await vi.waitFor(() => {
      expect(textOf(submitButton(page))).toBe('Вернуть на уточнение');
    });
  }

  it('пока ответ отправляется, блокирует форму и не отправляет его дважды', async () => {
    const response = new Subject<Order>();
    const submit = vi.fn<OrderRepository['submitDecision']>(() => response);
    const page = await openPage(undefined, url, { submitDecision: submit });
    await refuseFirst(page);

    submitButton(page)?.click();
    submitButton(page)?.click();
    await vi.waitFor(() => {
      expect(textOf(submitButton(page))).toBe('Отправляем…');
    });
    submitButton(page)?.click();
    buttonByText(page, 'Отменить заявку')?.click();

    expect(submit).toHaveBeenCalledOnce();
    expect(document.querySelector('app-cancel-dialog')).toBeNull();
    expect(page.querySelector<HTMLInputElement>('[data-decision="1"] input')?.disabled).toBe(true);
    expect(status(page)).toBe('Проверьте предложение');

    const [order, decisions, comment] = submit.mock.calls[0];
    response.next(submitDecision(order, decisions, comment));
    await vi.waitFor(() => {
      expect(status(page)).toBe('Уточняем предложение');
    });
  });

  it('после ошибки сохраняет ответы с комментарием и позволяет повторить', async () => {
    const log = vi.spyOn(console, 'error').mockReturnValue();
    const submit = vi
      .fn(server.submitDecision)
      .mockReturnValueOnce(throwError(() => new Error('сеть')));
    const page = await openPage(undefined, url, { submitDecision: submit });
    await refuseFirst(page);
    const comment = page.querySelector('textarea');
    if (comment) {
      comment.value = 'Нужен другой цвет';
      comment.dispatchEvent(new Event('input'));
    }

    submitButton(page)?.click();
    await vi.waitFor(() => {
      expect(textOf(page.querySelector('app-decision-panel [role=alert]'))).toContain(
        'Не удалось отправить ответ',
      );
    });
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
    expect(status(page)).toBe('Проверьте предложение');

    submitButton(page)?.click();
    await vi.waitFor(() => {
      expect(status(page)).toBe('Уточняем предложение');
    });
    expect(textOf(page.querySelector('app-status-card'))).toContain('Нужен другой цвет');
    expect(submit.mock.calls[1].slice(1)).toEqual(submit.mock.calls[0].slice(1));
  });

  it('не применяет ответ, если за это время открыли другое состояние', async () => {
    const response = new Subject<Order>();
    const page = await openPage(undefined, url, { submitDecision: () => response });
    await refuseFirst(page);
    submitButton(page)?.click();

    await TestBed.inject(Router).navigateByUrl('/orders/853933?state=paid');
    await vi.waitFor(() => {
      expect(status(page)).toBe('Оплата получена, готовим отгрузку');
    });
    response.next(createOrder({ stage: 'cancelled' }));
    await TestBed.inject(ApplicationRef).whenStable();

    expect(status(page)).toBe('Оплата получена, готовим отгрузку');
    expect(TestBed.inject(Router).url).toContain('state=paid');
  });
});

describe('Отгрузка', () => {
  it('показывает, что отгружено, а что ещё ждёт', async () => {
    const page = await openPage(undefined, '/orders/853933?state=shipping');
    const rows = [...page.querySelectorAll('tbody tr')].map(textOf);

    expect(textOf(page.querySelector('app-item-list .count'))).toBe('Отгружено 7 из 9');
    expect(rows[0]).toContain('Отгружено');
    expect(rows[7]).toContain('Ожидает');
    expect(rows[7]).toContain('5–7 рабочих дней после оплаты');
    expect(rows[9]).toContain('Не вошла в заказ');
    expect(rows[9]).not.toContain('Ожидает');
  });
});

describe('Отмена заявки', () => {
  it('требует подтверждения', async () => {
    const page = await openPage();
    const heading = () => textOf(page.querySelector('app-status-card h2'));

    buttonByText(page, 'Отменить заявку')?.click();
    // До первого обновления кнопки диалога ещё не знают, что вернуть.
    await TestBed.inject(ApplicationRef).whenStable();
    expect(heading()).toBe('Подбираем товары');

    const dialog = document.querySelector('app-cancel-dialog') ?? document;
    buttonByText(dialog, 'Отменить заявку')?.click();
    await vi.waitFor(() => {
      expect(heading()).toBe('Заявка отменена');
    });
  });

  it('после ошибки оставляет заявку прежней и сообщает об этом', async () => {
    const log = vi.spyOn(console, 'error').mockReturnValue();
    const page = await openPage(undefined, undefined, {
      cancel: () => throwError(() => new Error('сеть')),
    });

    buttonByText(page, 'Отменить заявку')?.click();
    await TestBed.inject(ApplicationRef).whenStable();
    const dialog = document.querySelector('app-cancel-dialog') ?? document;
    buttonByText(dialog, 'Отменить заявку')?.click();

    await vi.waitFor(() => {
      expect(textOf(page.querySelector('.cancel [role=alert]'))).toContain(
        'Не удалось отменить заявку',
      );
    });
    expect(textOf(page.querySelector('app-status-card h2'))).toBe('Подбираем товары');
    expect(buttonByText(page, 'Отменить заявку')?.getAttribute('aria-disabled')).not.toBe('true');
    log.mockRestore();
  });

  it('недоступна после оплаты', async () => {
    const page = await openPage(undefined, '/orders/853933?state=paid');
    expect(buttonByText(page, 'Отменить заявку')).toBeUndefined();
  });
});
