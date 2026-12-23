import { Component, input } from '@angular/core';

export type BadgeTone = 'progress' | 'action' | 'success' | 'neutral';

@Component({
  selector: 'app-badge',
  template: '<ng-content />',
  styles: `
    :host {
      display: inline-block;
      padding: 0.125rem 0.625rem;
      border-radius: 1rem;
      background: var(--color-neutral-soft);
      color: var(--color-text);
      font-size: var(--font-small);
      font-weight: 600;
      line-height: 1.5;
    }

    :host([data-tone='progress']) {
      background: var(--color-accent-soft);
      color: var(--color-accent-strong);
    }

    :host([data-tone='action']) {
      background: var(--color-action-soft);
      color: var(--color-action);
    }

    :host([data-tone='success']) {
      background: var(--color-success-soft);
      color: var(--color-success);
    }
  `,
  host: { '[attr.data-tone]': 'tone()' },
})
export class Badge {
  readonly tone = input<BadgeTone>('neutral');
}
