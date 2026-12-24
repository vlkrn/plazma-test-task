import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Order } from '../../../core/order.model';
import { SCENARIOS, scenarioOf } from '../scenarios';

/** Инструмент проверяющего: показывает кабинет в любом состоянии заявки. */
@Component({
  selector: 'app-demo-panel',
  imports: [RouterLink],
  templateUrl: './demo-panel.html',
  styleUrl: './demo-panel.scss',
})
export class DemoPanel {
  readonly order = input.required<Order>();

  protected readonly scenarios = SCENARIOS;
  protected readonly current = computed(() => scenarioOf(this.order()));
  protected readonly currentLabel = computed(
    () => SCENARIOS.find(({ id }) => id === this.current())?.label,
  );
}
