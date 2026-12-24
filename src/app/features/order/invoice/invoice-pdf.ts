import { Injectable } from '@angular/core';
import pdfMake from 'pdfmake/build/pdfmake';
import vfs from 'pdfmake/build/vfs_fonts';
import { Order } from '../../../core/order.model';
import { createInvoiceDocument } from './invoice-document';

/** Формирует PDF прямо в браузере. Загружается отдельно, чтобы не утяжелять старт. */
@Injectable({ providedIn: 'root' })
export class InvoicePdf {
  constructor() {
    pdfMake.addVirtualFileSystem(vfs);
  }

  async download(order: Order): Promise<void> {
    await pdfMake.createPdf(createInvoiceDocument(order)).download(`invoice-${order.number}.pdf`);
  }
}
