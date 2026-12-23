import { Component, computed, input } from '@angular/core';
import { Order } from '../../../core/order.model';
import { Icon } from '../../../shared/ui/icon';
import { describeStatus, paymentLabel, stageSteps } from '../order-status';

const STEP_STATE_LABELS = { done: 'пройден', current: 'текущий этап', upcoming: 'впереди' };

@Component({
  selector: 'app-status-card',
  imports: [Icon],
  templateUrl: './status-card.html',
  styleUrl: './status-card.scss',
  host: { '[attr.data-tone]': 'status().tone' },
})
export class StatusCard {
  readonly order = input.required<Order>();

  protected readonly status = computed(() => describeStatus(this.order()));
  protected readonly steps = computed(() => stageSteps(this.order()));
  protected readonly payment = computed(() => paymentLabel(this.order()));
  protected readonly stepStateLabels = STEP_STATE_LABELS;
}
