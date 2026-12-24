import { Component, Injector, computed, inject, input, linkedSignal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MoneyPipe, formatMoney } from '../../../../core/money';
import { Order } from '../../../../core/order.model';
import { Badge, BadgeTone } from '../../../../shared/ui/badge';
import { Icon } from '../../../../shared/ui/icon';
import { InvoiceStatus } from '../../../../core/order-status';
import { describeInvoice, describeTotal } from '../../../../core/order-texts';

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
  /** Суммы от десятков миллионов с копейками не помещаются в боковой блок крупным шрифтом. */
  protected readonly longAmount = computed(
    () => formatMoney(this.total().kopecks ?? 0).length > 12,
  );
  protected readonly invoice = computed(() => describeInvoice(this.order()));
  protected readonly invoiceTone = computed(() => INVOICE_TONES[this.invoice().status]);

  /** Новое состояние заявки сбрасывает сообщение о прежней неудаче. */
  protected readonly download = linkedSignal<Order, 'idle' | 'pending' | 'failed'>({
    source: this.order,
    computation: () => 'idle',
  });

  private readonly injector = inject(Injector);

  protected async downloadInvoice(): Promise<void> {
    if (this.download() === 'pending') {
      return;
    }
    // Пока загружается библиотека, заявка может измениться, а счёт нужен по той, что на экране.
    const order = this.order();
    this.download.set('pending');
    try {
      // Библиотека PDF большая, поэтому загружается только при скачивании. injectAsync не подходит:
      // он запоминает неудачную загрузку, и повторить её после обрыва связи нельзя.
      const { InvoicePdf } = await import('../../invoice/invoice-pdf');
      await this.injector.get(InvoicePdf).download(order);
      this.download.set('idle');
    } catch (error) {
      console.error('Не удалось сформировать счёт', error);
      this.download.set('failed');
    }
  }
}
