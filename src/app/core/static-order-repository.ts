import { HttpClient } from '@angular/common/http';
import { DOCUMENT, Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { OrderDto, toOrder } from './order.dto';
import { Order } from './order.model';
import { OrderRepository } from './order-repository';

/** Читает единственную учебную заявку из статического файла. */
@Injectable()
export class StaticOrderRepository extends OrderRepository {
  private readonly http = inject(HttpClient);
  private readonly document = inject(DOCUMENT);

  override list(): Observable<readonly Order[]> {
    // Относительный адрес браузер разрешает от <base href>, поэтому подпапка тоже работает.
    return this.http
      .get<OrderDto>('materials/order.json')
      .pipe(map((dto) => [toOrder(dto, this.document.baseURI)]));
  }

  override get(number: string): Observable<Order | null> {
    return this.list().pipe(
      map((orders) => orders.find((order) => order.number === number) ?? null),
    );
  }
}
