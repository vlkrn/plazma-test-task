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
import { Order } from '../../core/order.model';
import { Icon } from '../../shared/ui/icon';
import { DemoPanel } from '../demo/demo-panel';
import { DEFAULT_SCENARIO, ScenarioId, parseScenario, scenarioOf } from '../demo/scenarios';
import { CancelDialog } from './components/cancel-dialog';
import { DecisionPanel } from './components/decision-panel';
import { ItemList } from './components/item-list';
import { OrderSummary } from './components/order-summary';
import { PayerDetails } from './components/payer-details';
import { StatusCard } from './components/status-card';
import { canCancel, cancelOrder, submitDecision, summarizeDecisions } from './order-status';
import { OrderStore } from './order.store';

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

  protected submitDecision(order: Order, comment: string): void {
    const decisions = this.store.decisions();
    const [firstUnanswered] = summarizeDecisions(order, decisions).unanswered;
    if (firstUnanswered) {
      this.showUnanswered.set(true);
      this.itemList()?.focusDecision(firstUnanswered.id);
      return;
    }
    this.apply(submitDecision(order, decisions, comment));
  }

  protected confirmCancel(order: Order): void {
    this.dialog
      .open<CancelDialog, string, boolean>(CancelDialog, { data: order.number })
      .afterClosed()
      .subscribe((confirmed) => {
        if (confirmed) {
          this.apply(cancelOrder(order));
        }
      });
  }

  /** Обновляет заявку и отражает её состояние в адресе, чтобы работали ссылка и «Назад». */
  protected apply(order: Order): void {
    this.store.update(order);
    void this.router.navigate([], { queryParams: { state: scenarioOf(order) } });
    afterNextRender(() => this.statusCard()?.focusTitle(), { injector: this.injector });
  }
}
