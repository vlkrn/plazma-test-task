import { Component, computed, input, output, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MoneyPipe } from '../../../core/money';
import { Order } from '../../../core/order.model';
import { Decisions, listItems, pricedItems, summarizeDecisions } from '../order-status';

@Component({
  selector: 'app-decision-panel',
  imports: [MatButton, MoneyPipe],
  templateUrl: './decision-panel.html',
  styleUrl: './decision-panel.scss',
})
export class DecisionPanel {
  readonly order = input.required<Order>();
  readonly decisions = input.required<Decisions>();
  /** Покупатель попробовал отправить ответ, не заполнив все позиции. */
  readonly showUnanswered = input(false);
  /** Комментарий для компании; пустой, если покупатель согласен со всем. */
  readonly submitted = output<string>();

  protected readonly comment = signal('');
  protected readonly summary = computed(() => summarizeDecisions(this.order(), this.decisions()));
  protected readonly answeredCount = computed(
    () => this.order().items.length - this.summary().unanswered.length,
  );
  protected readonly unanswered = computed(() => listItems(this.summary().unanswered));
  protected readonly refused = computed(() => listItems(this.summary().refused));
  protected readonly hasOffers = computed(() => pricedItems(this.order()).length > 0);
  protected readonly hasRefusal = computed(() => this.summary().refused.length > 0);

  protected submit(): void {
    this.submitted.emit(this.hasRefusal() ? this.comment() : '');
  }
}
