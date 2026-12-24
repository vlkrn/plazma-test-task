import { Observable } from 'rxjs';
import { Decisions, Order } from './order.model';

/**
 * Единственное место, где кабинет получает данные и отправляет действия покупателя.
 * Экраны зависят только от него, поэтому JSON можно заменить на API.
 */
export abstract class OrderRepository {
  abstract list(): Observable<readonly Order[]>;

  /** Возвращает `null`, если заявки с таким номером нет. */
  abstract get(number: string): Observable<Order | null>;

  /** Отправляет ответы по всем позициям и возвращает обновлённую заявку. */
  abstract submitDecision(order: Order, decisions: Decisions, comment: string): Observable<Order>;

  /** Отменяет заявку и возвращает её в новом состоянии. */
  abstract cancel(order: Order): Observable<Order>;
}
