import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, computed, inject, input, output } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import { MoneyPipe } from '../../../../core/money';
import { Decisions, Order } from '../../../../core/order.model';
import { Badge } from '../../../../shared/ui/badge';
import { KeepUnitsPipe } from '../../../../shared/ui/keep-units';
import { isAgreed, isShipmentTracked, pricedItems } from '../../../../core/order-status';
import { describeItemStatus, describeProgress, formatEta } from '../../../../core/order-texts';

export interface ItemDecision {
  readonly itemId: number;
  readonly accepted: boolean;
}

@Component({
  selector: 'app-item-list',
  imports: [
    Badge,
    KeepUnitsPipe,
    MatButton,
    MatRadioButton,
    MatRadioGroup,
    MoneyPipe,
    NgTemplateOutlet,
  ],
  templateUrl: './item-list.html',
  styleUrl: './item-list.scss',
})
export class ItemList {
  readonly order = input.required<Order>();
  readonly decisions = input<Decisions>(new Map());
  /** Подсветить позиции без ответа. */
  readonly showUnanswered = input(false);
  /** Ответы отправляются, менять их уже нельзя. */
  readonly locked = input(false);
  readonly decided = output<ItemDecision>();
  readonly offersAccepted = output();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly deciding = computed(() => this.order().stage === 'decision');
  /** Нерешённые позиции выделяем, только пока по ним идёт работа. */
  private readonly highlighting = computed(() =>
    ['matching', 'decision'].includes(this.order().stage),
  );

  protected readonly hasOffers = computed(() => pricedItems(this.order()).length > 0);
  protected readonly hasMissing = computed(() =>
    this.order().items.some((item) => item.status === 'notFound'),
  );
  protected readonly progress = computed(() => describeProgress(this.order()));
  protected readonly agreed = computed(() => isAgreed(this.order()));
  protected readonly shipmentTracked = computed(() => isShipmentTracked(this.order()));
  protected readonly rows = computed(() =>
    this.order().items.map((item) => ({
      ...item,
      highlighted: this.highlighting() && item.status !== 'matched' && item.status !== 'excluded',
      view: describeItemStatus(item.status, this.order().stage),
      eta: item.offer?.shippingEta ? formatEta(item.offer.shippingEta) : null,
    })),
  );

  /** Переводит фокус на ответы по позиции; без номера — на первую. */
  focusDecision(itemId = this.order().items[0].id): void {
    this.host.nativeElement
      .querySelector<HTMLInputElement>(`[data-decision="${itemId}"] input`)
      ?.focus();
  }
}
