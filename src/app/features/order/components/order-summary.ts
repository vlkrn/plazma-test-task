import { Component, computed, input } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MoneyPipe } from '../../../core/money';
import { Order } from '../../../core/order.model';
import { Badge, BadgeTone } from '../../../shared/ui/badge';
import { Icon } from '../../../shared/ui/icon';
import { InvoiceStatus, describeInvoice, describeTotal } from '../order-status';

const INVOICE_TONES: Readonly<Record<InvoiceStatus, BadgeTone>> = {
  unavailable: 'neutral',
  preliminary: 'progress',
  outdated: 'neutral',
  payable: 'action',
  paid: 'success',
  void: 'neutral',
};

@Component({
  selector: 'app-order-summary',
  imports: [Badge, Icon, MatButton, MoneyPipe],
  templateUrl: './order-summary.html',
  styleUrl: './order-summary.scss',
})
export class OrderSummary {
  readonly order = input.required<Order>();

  protected readonly total = computed(() => describeTotal(this.order()));
  protected readonly invoice = computed(() => describeInvoice(this.order()));
  protected readonly invoiceTone = computed(() => INVOICE_TONES[this.invoice().status]);
}
