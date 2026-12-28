import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Auth } from './auth';

export const signedInGuard: CanActivateFn = async (_route, state) => {
  const router = inject(Router);
  // Если сервер не ответил, страница откроется и сама покажет ошибку связи
  return (await inject(Auth).check()) === 'none'
    ? router.createUrlTree(['/login'], {
        queryParams: state.url === '/' ? {} : { returnUrl: state.url },
      })
    : true;
};

export const signedOutGuard: CanActivateFn = async () => {
  const router = inject(Router);
  return (await inject(Auth).check()) === 'active' ? router.createUrlTree(['/']) : true;
};
