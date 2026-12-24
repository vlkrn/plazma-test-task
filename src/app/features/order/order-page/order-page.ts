import {
  Component,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { Router, RouterLink } from '@angular/router';
import { Order } from '../../../core/order.model';
import { Icon } from '../../../shared/ui/icon';
import { DemoPanel } from '../../demo/demo-panel/demo-panel';
import { DEFAULT_SCENARIO, ScenarioId, parseScenario, scenarioOf } from '../../demo/scenarios';
import { CancelDialog } from '../components/cancel-dialog/cancel-dialog';
import { DecisionPanel } from '../components/decision-panel/decision-panel';
import { ItemList } from '../components/item-list/item-list';
import { OrderSummary } from '../components/order-summary/order-summary';
import { PayerDetails } from '../components/payer-details/payer-details';
import { StatusCard } from '../components/status-card/status-card';
import { canCancel, summarizeDecisions } from '../../../core/order-status';
import { ActionRequest, OrderStore } from './order.store';

@Component({
  selector: 'app-order-page',
  imports: [
    DecisionPanel,
    DemoPanel,
    Icon,
    ItemList,
    MatButton,
    OrderSummary,
    PayerDetails,
    RouterLink,
    StatusCard,
  ],
  providers: [OrderStore],
  templateUrl: './order-page.html',
  styleUrl: './order-page.scss',
})
export class OrderPage {
  /** Номер заявки из адреса. */
  readonly number = input.required<string>();
  /** Демо-состояние из параметра `?state=`. */
  readonly state = input<ScenarioId, unknown>(DEFAULT_SCENARIO, { transform: parseScenario });

  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly statusCard = viewChild(StatusCard);
  private readonly itemList = viewChild(ItemList);

  protected readonly store = inject(OrderStore);
  protected readonly cancellable = computed(() => {
    const order = this.store.order();
    return order !== null && canCancel(order);
  });
  protected readonly decisionRequest = computed(() => this.requestState('decision'));
  protected readonly cancelRequest = computed(() => this.requestState('cancel'));
  protected readonly showUnanswered = linkedSignal({
    source: this.store.order,
    computation: () => false,
  });

  constructor() {
    effect(() => {
      this.store.open(this.number(), this.state());
    });
  }

  protected reviewItems(): void {
    this.itemList()?.focusDecision();
  }

  protected async submitDecision(order: Order, comment: string): Promise<void> {
    const [firstUnanswered] = summarizeDecisions(order, this.store.decisions()).unanswered;
    if (firstUnanswered) {
      this.showUnanswered.set(true);
      this.itemList()?.focusDecision(firstUnanswered.id);
      return;
    }
    this.showResult(await this.store.submitDecision(comment));
  }

  protected confirmCancel(order: Order): void {
    // Кнопка на время отправки остаётся в фокусе, поэтому нажатия по ней всё ещё приходят.
    if (this.store.sending()) {
      return;
    }
    this.dialog
      .open<CancelDialog, string, boolean>(CancelDialog, { data: order.number })
      .afterClosed()
      .subscribe((confirmed) => {
        if (confirmed) {
          void this.cancel();
        }
      });
  }

  private requestState(action: ActionRequest['action']): ActionRequest['state'] | null {
    const request = this.store.request();
    return request?.action === action ? request.state : null;
  }

  private async cancel(): Promise<void> {
    this.showResult(await this.store.cancel());
  }

  /** Отражает новое состояние заявки в адресе, чтобы работали ссылка и «Назад». */
  private showResult(order: Order | null): void {
    if (!order) {
      return;
    }
    void this.router.navigate([], { queryParams: { state: scenarioOf(order) } });
    afterNextRender(() => this.statusCard()?.focusTitle(), { injector: this.injector });
  }
}
