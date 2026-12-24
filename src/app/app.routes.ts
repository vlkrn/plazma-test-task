import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'orders' },
  {
    path: 'orders',
    title: 'Мои заявки — Кабинет покупателя',
    loadComponent: () =>
      import('./features/orders-list/orders-list/orders-list').then((m) => m.OrdersList),
  },
  {
    path: 'orders/:number',
    title: (route) => `Заявка №${route.params['number']} — Кабинет покупателя`,
    loadComponent: () => import('./features/order/order-page/order-page').then((m) => m.OrderPage),
  },
  { path: '**', redirectTo: 'orders' },
];
