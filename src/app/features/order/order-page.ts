import { Component, effect, inject, input } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { ItemList } from './components/item-list';
import { OrderSummary } from './components/order-summary';
import { PayerDetails } from './components/payer-details';
import { StatusCard } from './components/status-card';
import { OrderStore } from './order.store';

@Component({
  selector: 'app-order-page',
  imports: [ItemList, MatButton, OrderSummary, PayerDetails, StatusCard],
  providers: [OrderStore],
  templateUrl: './order-page.html',
  styleUrl: './order-page.scss',
})
export class OrderPage {
  /** Номер заявки из адреса. */
  readonly number = input.required<string>();

  protected readonly store = inject(OrderStore);

  constructor() {
    effect(() => {
      this.store.open(this.number());
    });
  }
}
