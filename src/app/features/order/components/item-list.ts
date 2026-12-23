import { Component, computed, input } from '@angular/core';
import { MoneyPipe } from '../../../core/money';
import { Order } from '../../../core/order.model';
import { Badge } from '../../../shared/ui/badge';
import { KeepUnitsPipe } from '../../../shared/ui/keep-units';
import { ITEM_STATUS_VIEWS, pricedItems } from '../order-status';

@Component({
  selector: 'app-item-list',
  imports: [Badge, KeepUnitsPipe, MoneyPipe],
  templateUrl: './item-list.html',
  styleUrl: './item-list.scss',
})
export class ItemList {
  readonly order = input.required<Order>();

  protected readonly matchedCount = computed(() => pricedItems(this.order()).length);
  protected readonly rows = computed(() =>
    this.order().items.map((item) => ({
      ...item,
      view: ITEM_STATUS_VIEWS[item.status],
      eta: item.offer?.shippingEta ? formatEta(item.offer.shippingEta) : null,
    })),
  );
}

/** «2-3 рабочих» → «2–3 рабочих»: диапазон с тире и без разрыва перед словом. */
function formatEta(eta: string): string {
  return eta.replace(/(\d+)-(\d+) /, '$1–$2\u00a0');
}
