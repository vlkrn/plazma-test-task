import { Injectable, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { OrderRepository } from '../../core/order-repository';

export type LoadState = 'loading' | 'error' | 'notFound' | 'ready';

/** Состояние одной открытой заявки. Создаётся вместе со страницей. */
@Injectable()
export class OrderStore {
  private readonly repository = inject(OrderRepository);
  private readonly number = signal<string | undefined>(undefined);

  private readonly resource = rxResource({
    params: () => this.number(),
    stream: ({ params }) => this.repository.get(params),
  });

  readonly order = computed(() =>
    this.resource.hasValue() ? (this.resource.value() ?? null) : null,
  );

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

  open(number: string): void {
    this.number.set(number);
  }

  reload(): void {
    this.resource.reload();
  }
}
