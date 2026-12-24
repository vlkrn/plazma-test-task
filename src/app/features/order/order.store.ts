import { Injectable, computed, inject, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Order } from '../../core/order.model';
import { OrderRepository } from '../../core/order-repository';
import { DemoSession } from '../demo/demo-session';
import { DEFAULT_SCENARIO, ScenarioId } from '../demo/scenarios';
import { Decisions, pricedItems } from './order-status';

export type LoadState = 'loading' | 'error' | 'notFound' | 'ready';

/** Состояние одной открытой заявки. Создаётся вместе со страницей, изменения живут в памяти. */
@Injectable()
export class OrderStore {
  private readonly repository = inject(OrderRepository);
  private readonly session = inject(DemoSession);
  private readonly number = signal<string | undefined>(undefined);
  private readonly scenario = signal<ScenarioId>(DEFAULT_SCENARIO);

  private readonly resource = rxResource({
    params: () => this.number(),
    stream: ({ params }) => this.repository.get(params),
  });

  /** Заявка из источника данных, без изменений покупателя и демо-панели. */
  private readonly loaded = computed(() =>
    this.resource.hasValue() ? (this.resource.value() ?? null) : null,
  );

  private readonly current = linkedSignal<
    { loaded: Order | null; scenario: ScenarioId },
    Order | null
  >({
    source: () => ({ loaded: this.loaded(), scenario: this.scenario() }),
    computation: ({ loaded, scenario }) => (loaded ? this.session.resolve(loaded, scenario) : null),
  });
  readonly order = this.current.asReadonly();

  /** Черновик ответов покупателя; сбрасывается, когда заявка меняется. */
  private readonly draft = linkedSignal<Order | null, Decisions>({
    source: this.order,
    computation: () => new Map(),
  });
  readonly decisions = this.draft.asReadonly();

  readonly loadState = computed((): LoadState => {
    if (this.order()) {
      return 'ready';
    }
    switch (this.resource.status()) {
      case 'error':
        return 'error';
      case 'resolved':
      case 'local':
        return 'notFound';
      default:
        return 'loading';
    }
  });

  open(number: string, scenario: ScenarioId): void {
    this.number.set(number);
    this.scenario.set(scenario);
  }

  reload(): void {
    this.resource.reload();
  }

  update(order: Order): void {
    // Адрес обновится следом и найдёт в памяти эту же заявку вместе с ответами покупателя.
    this.session.remember(order);
    this.current.set(order);
  }

  decide(itemId: number, accepted: boolean): void {
    this.draft.update((decisions) => new Map(decisions).set(itemId, accepted));
  }

  /** Принимает все предложенные товары. По ненайденным позициям нужен отдельный ответ. */
  acceptOffers(): void {
    const order = this.order();
    if (order) {
      const accepted = pricedItems(order).map((item) => [item.id, true] as const);
      this.draft.update((decisions) => new Map([...decisions, ...accepted]));
    }
  }
}
