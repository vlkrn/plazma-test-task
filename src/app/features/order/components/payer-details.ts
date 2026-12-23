import { Component, input } from '@angular/core';
import { Payer } from '../../../core/order.model';

@Component({
  selector: 'app-payer-details',
  template: `
    <h2 class="title">Плательщик</h2>
    <p class="name">{{ payer().name }}</p>
    <dl class="details">
      <div>
        <dt>ИНН</dt>
        <dd>{{ payer().inn }}</dd>
      </div>
      <div>
        <dt>КПП</dt>
        <dd>{{ payer().kpp }}</dd>
      </div>
      <div>
        <dt>Адрес</dt>
        <dd>{{ payer().address }}</dd>
      </div>
      <div>
        <dt>Почта</dt>
        <dd>{{ payer().email }}</dd>
      </div>
    </dl>
    <p class="note">{{ payer().note }}</p>
  `,
  styles: `
    :host {
      display: block;
    }

    .title {
      font-size: 1.25rem;
      font-weight: 700;
      line-height: 1.4;
    }

    .name {
      margin-top: var(--space-3);
      font-weight: 600;
    }

    .details {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(12rem, 100%), 1fr));
      gap: var(--space-3) var(--space-5);
      margin-top: var(--space-3);
    }

    dt,
    .note {
      color: var(--color-text-muted);
      font-size: var(--font-small);
    }

    dd {
      overflow-wrap: anywhere;
    }

    .note {
      margin-top: var(--space-4);
    }
  `,
})
export class PayerDetails {
  readonly payer = input.required<Payer>();
}
