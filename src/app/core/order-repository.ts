import { Observable } from 'rxjs';
import { Order } from './order.model';

/** Источник заявок. Экраны зависят только от него, поэтому JSON можно заменить на API. */
export abstract class OrderRepository {
  abstract list(): Observable<readonly Order[]>;

  /** Возвращает `null`, если заявки с таким номером нет. */
  abstract get(number: string): Observable<Order | null>;
}
