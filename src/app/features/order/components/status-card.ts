import { Component, ElementRef, computed, input, output, viewChild } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { Order } from '../../../core/order.model';
import { Icon } from '../../../shared/ui/icon';
import { KeepUnitsPipe } from '../../../shared/ui/keep-units';
import { describeStatus, isRevision, paymentLabel, stageSteps } from '../order-status';

const STEP_STATE_LABELS = { done: 'пройден', current: 'текущий этап', upcoming: 'впереди' };

@Component({
  selector: 'app-status-card',
  imports: [Icon, KeepUnitsPipe, MatButton],
  templateUrl: './status-card.html',
  styleUrl: './status-card.scss',
  host: { '[attr.data-tone]': 'status().tone' },
})
export class StatusCard {
  readonly order = input.required<Order>();
  /** Покупатель хочет перейти к ответам по позициям. */
  readonly reviewed = output();

  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');

  protected readonly status = computed(() => describeStatus(this.order()));
  protected readonly steps = computed(() => stageSteps(this.order()));
  protected readonly payment = computed(() => paymentLabel(this.order()));
  protected readonly comment = computed(() =>
    isRevision(this.order()) ? this.order().revision?.comment : '',
  );
  protected readonly stepStateLabels = STEP_STATE_LABELS;

  /** После смены статуса сообщает о нём и программе чтения с экрана, и зрячему покупателю. */
  focusTitle(): void {
    this.title().nativeElement.focus();
  }
}
