import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { toOrder } from './order.dto';
import { orderDto } from './order.fixture';
import { OrderRepository } from './order-repository';
import { StaticOrderRepository } from './static-order-repository';

describe('StaticOrderRepository', () => {
  let repository: OrderRepository;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClientTesting(),
        { provide: OrderRepository, useClass: StaticOrderRepository },
      ],
    });
    repository = TestBed.inject(OrderRepository);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  it('находит заявку по номеру', async () => {
    const order = firstValueFrom(repository.get('853933'));
    http.expectOne('materials/order.json').flush(orderDto);

    expect(await order).toMatchObject({
      number: '853933',
      stage: 'matching',
      payment: 'notRequired',
    });
  });

  it('возвращает null для неизвестного номера', async () => {
    const order = firstValueFrom(repository.get('1'));
    http.expectOne('materials/order.json').flush(orderDto);

    expect(await order).toBeNull();
  });
});

describe('Действия покупателя без сервера', () => {
  it('возвращают обновлённую заявку, а недопустимое действие — ошибку', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClientTesting(),
        { provide: OrderRepository, useClass: StaticOrderRepository },
      ],
    });
    const repository = TestBed.inject(OrderRepository);
    const order = toOrder(orderDto);

    await expect(firstValueFrom(repository.cancel(order))).resolves.toMatchObject({
      stage: 'cancelled',
    });
    await expect(firstValueFrom(repository.submitDecision(order, new Map(), ''))).rejects.toThrow(
      'Недопустимый переход',
    );
  });
});

describe('Преобразование order.json', () => {
  it('не принимает подобранную позицию без цены', () => {
    const broken = {
      ...orderDto,
      items: [{ ...orderDto.items[0], unitPriceKopecks: null }],
    };

    expect(() => toOrder(broken)).toThrow('Позиция 1');
  });
});
