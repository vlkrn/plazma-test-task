import orderJson from '../../../public/materials/order.json';
import { OrderDto, toOrder } from './order.dto';
import { Order } from './order.model';

/** Те же данные, что видит приложение: тесты проверяют настоящую заявку, а не её копию. */
export const orderDto = orderJson as OrderDto & { readonly totalKopecks: number };

export function createOrder(changes: Partial<Order> = {}): Order {
  return { ...toOrder(orderDto, 'https://example.com/'), ...changes };
}
