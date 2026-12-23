import { Injectable } from '@angular/core';
import { Order } from '../../core/order.model';
import { ScenarioId, applyScenario, scenarioOf } from './scenarios';

/**
 * Помнит последнее изменение заявки до перезагрузки вкладки, чтобы список и страница заявки
 * показывали одно и то же. Когда появится сервер, хранить это будет он.
 */
@Injectable({ providedIn: 'root' })
export class DemoSession {
  private latest: Order | null = null;

  remember(order: Order): void {
    this.latest = order;
  }

  /** Заявка в нужном состоянии: с ответами покупателя, если они были, иначе стандартная. */
  resolve(loaded: Order, scenario: ScenarioId): Order {
    const latest = this.latest;
    return latest?.number === loaded.number && scenarioOf(latest) === scenario
      ? latest
      : applyScenario(loaded, scenario);
  }
}
