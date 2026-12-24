import { Component, computed, input, output, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MoneyPipe } from '../../../../core/money';
import { Decisions, Order } from '../../../../core/order.model';
import { listItems, pricedItems, summarizeDecisions } from '../../../../core/order-status';
import { ActionRequest } from '../../order-page/order.store';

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
  /** Действие по заявке уже отправляется: менять и отправлять ответ нельзя. */
  readonly locked = input(false);
  readonly request = input<ActionRequest | null>(null);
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

  protected readonly sendState = computed(() => {
    const request = this.request();
    return request?.action === 'decision' ? request.state : null;
  });

  protected submit(): void {
    this.submitted.emit(this.hasRefusal() ? this.comment() : '');
  }
}
