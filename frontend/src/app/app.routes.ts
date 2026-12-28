import { Routes } from '@angular/router';
import { TextKey } from './i18n/messages';
import { signedInGuard, signedOutGuard } from './services/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    title: 'title.login' satisfies TextKey,
    canActivate: [signedOutGuard],
    loadComponent: () => import('./pages/login/login').then((m) => m.LoginPage),
  },
  {
    path: '',
    canActivate: [signedInGuard],
    loadComponent: () => import('./components/shell/shell').then((m) => m.Shell),
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'title.home' satisfies TextKey,
        loadComponent: () => import('./pages/home/home').then((m) => m.HomePage),
      },
      {
        path: 'buildings/:id',
        title: 'title.building' satisfies TextKey,
        loadComponent: () => import('./pages/building/building').then((m) => m.BuildingPage),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
