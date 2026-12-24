import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MoneyPipe } from '../../../core/money';
import { Order } from '../../../core/order.model';
import { Badge } from '../../../shared/ui/badge';
import {
  STAGE_LABELS,
  describeProgress,
  describeStatus,
  describeTotal,
  paymentLabel,
} from '../../../core/order-status';

@Component({
  selector: 'app-order-card',
  imports: [Badge, MoneyPipe, RouterLink],
  templateUrl: './order-card.html',
  styleUrl: './order-card.scss',
})
export class OrderCard {
  readonly order = input.required<Order>();

  protected readonly status = computed(() => describeStatus(this.order()));
  protected readonly stage = computed(() => STAGE_LABELS[this.order().stage]);
  protected readonly payment = computed(() => paymentLabel(this.order()));
  protected readonly total = computed(() => describeTotal(this.order()));
  protected readonly progress = computed(() => describeProgress(this.order()));
}
