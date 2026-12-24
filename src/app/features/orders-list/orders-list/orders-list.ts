import { Component, computed, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { OrderRepository } from '../../../core/order-repository';
import { DemoSession } from '../../demo/demo-session';
import { DEFAULT_SCENARIO, ScenarioId, parseScenario } from '../../demo/scenarios';
import { OrderCard } from '../order-card/order-card';

@Component({
  selector: 'app-orders-list',
  imports: [MatButton, OrderCard],
  templateUrl: './orders-list.html',
  styleUrl: './orders-list.scss',
})
export class OrdersList {
  /** Демо-состояние из параметра `?state=`: список показывает заявку такой же, как её страница. */
  readonly state = input<ScenarioId, unknown>(DEFAULT_SCENARIO, { transform: parseScenario });

  private readonly repository = inject(OrderRepository);
  private readonly session = inject(DemoSession);

  protected readonly resource = rxResource({ stream: () => this.repository.list() });
  protected readonly orders = computed(() =>
    this.resource.hasValue()
      ? this.resource.value().map((order) => this.session.resolve(order, this.state()))
      : null,
  );
}
