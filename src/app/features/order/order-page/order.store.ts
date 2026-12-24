import { DestroyRef, Injectable, computed, inject, linkedSignal, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, firstValueFrom } from 'rxjs';
import { Decisions, Order } from '../../../core/order.model';
import { OrderRepository } from '../../../core/order-repository';
import { DemoSession } from '../../demo/demo-session';
import { DEFAULT_SCENARIO, ScenarioId } from '../../demo/scenarios';
import { pricedItems } from '../../../core/order-status';

export type LoadState = 'loading' | 'error' | 'notFound' | 'ready';

/** Действие покупателя, которое сейчас отправляется или не дошло. */
export interface ActionRequest {
  readonly action: 'decision' | 'cancel';
  readonly state: 'pending' | 'failed';
}

/** Состояние одной открытой заявки. Создаётся вместе со страницей, изменения живут в памяти. */
@Injectable()
export class OrderStore {
  private readonly repository = inject(OrderRepository);
  private readonly session = inject(DemoSession);
  private readonly destroyRef = inject(DestroyRef);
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

  /** Относится к показанной заявке, поэтому сбрасывается вместе с ней. */
  private readonly currentRequest = linkedSignal<Order | null, ActionRequest | null>({
    source: this.order,
    computation: () => null,
  });
  readonly request = this.currentRequest.asReadonly();
  readonly sending = computed(() => this.request()?.state === 'pending');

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

  /** Возвращает обновлённую заявку или `null`, если отправить ответ не удалось. */
  submitDecision(comment: string): Promise<Order | null> {
    return this.send('decision', (order) =>
      this.repository.submitDecision(order, this.decisions(), comment),
    );
  }

  /** Возвращает отменённую заявку или `null`, если отменить её не удалось. */
  cancel(): Promise<Order | null> {
    return this.send('cancel', (order) => this.repository.cancel(order));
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

  private async send(
    action: ActionRequest['action'],
    request: (order: Order) => Observable<Order>,
  ): Promise<Order | null> {
    const order = this.order();
    if (!order || this.sending()) {
      return null;
    }
    this.currentRequest.set({ action, state: 'pending' });
    try {
      const updated = await firstValueFrom(
        request(order).pipe(takeUntilDestroyed(this.destroyRef)),
        { defaultValue: null },
      );
      // Пока ждали ответа, страницу могли закрыть или открыть на ней другое состояние.
      if (!updated || this.order() !== order) {
        return null;
      }
      // Адрес обновится следом и найдёт в памяти эту же заявку вместе с ответами покупателя.
      this.session.remember(updated);
      this.current.set(updated);
      return updated;
    } catch (error) {
      console.error('Не удалось отправить действие покупателя', error);
      if (this.order() === order) {
        this.currentRequest.set({ action, state: 'failed' });
      }
      return null;
    }
  }
}
