import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, delay, map, of } from 'rxjs';
import { cancelOrder, submitDecision } from '../features/order/order-status';
import { OrderDto, toOrder } from './order.dto';
import { Decisions, Order } from './order.model';
import { OrderRepository } from './order-repository';

/** Имитация времени ответа сервера, мс. */
const RESPONSE_DELAY = 600;

/**
 * Читает единственную учебную заявку из статического файла. На действия покупателя отвечает
 * вместо сервера: применяет те же правила переходов и возвращает обновлённую заявку.
 */
@Injectable()
export class StaticOrderRepository extends OrderRepository {
  private readonly http = inject(HttpClient);

  override list(): Observable<readonly Order[]> {
    // Относительный адрес браузер разрешает от <base href>, поэтому подпапка тоже работает.
    return this.http.get<OrderDto>('materials/order.json').pipe(map((dto) => [toOrder(dto)]));
  }

  override get(number: string): Observable<Order | null> {
    return this.list().pipe(
      map((orders) => orders.find((order) => order.number === number) ?? null),
    );
  }

  override submitDecision(order: Order, decisions: Decisions, comment: string): Observable<Order> {
    return respond(() => submitDecision(order, decisions, comment));
  }

  override cancel(order: Order): Observable<Order> {
    return respond(() => cancelOrder(order));
  }
}

function respond(change: () => Order): Observable<Order> {
  return defer(() => of(change())).pipe(delay(RESPONSE_DELAY));
}
