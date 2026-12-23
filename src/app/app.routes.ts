import { Routes } from '@angular/router';

export const routes: Routes = [
  // До появления списка заявок корень ведёт сразу на единственную учебную заявку.
  { path: '', pathMatch: 'full', redirectTo: 'orders/853933' },
  {
    path: 'orders/:number',
    title: 'Заявка — Кабинет покупателя',
    loadComponent: () => import('./features/order/order-page').then((m) => m.OrderPage),
  },
  { path: '**', redirectTo: '' },
];
