import { Component, computed, input, output } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import { Order } from '../../core/order.model';
import { SCENARIOS, nextCompanyStep, scenarioOf } from './scenarios';

/** Инструмент проверяющего: заменяет действия компании, которых в кабинете покупателя нет. */
@Component({
  selector: 'app-demo-panel',
  imports: [MatButton, RouterLink],
  templateUrl: './demo-panel.html',
  styleUrl: './demo-panel.scss',
})
export class DemoPanel {
  readonly order = input.required<Order>();
  /** Заявка в том виде, в каком она пришла из источника данных. */
  readonly loaded = input.required<Order>();
  readonly advanced = output<Order>();

  protected readonly scenarios = SCENARIOS;
  protected readonly current = computed(() => scenarioOf(this.order()));
  protected readonly currentLabel = computed(
    () => SCENARIOS.find(({ id }) => id === this.current())?.label,
  );
  protected readonly step = computed(() => nextCompanyStep(this.order(), this.loaded()));
}
