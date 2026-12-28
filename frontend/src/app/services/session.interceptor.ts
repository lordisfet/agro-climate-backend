import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { tap } from 'rxjs';
import { Auth } from './auth';
import { BuildingsStore } from './buildings-store';
import { API } from './climate-api';

/** 401 на любой запрос данных: сессия закончилась, после входа вернёмся на ту же страницу. */
export const sessionInterceptor: HttpInterceptorFn = (request, next) => {
  // На /auth/* 401 обрабатывают страница входа и guard
  if (request.url.startsWith(`${API}/auth/`)) {
    return next(request);
  }
  const auth = inject(Auth);
  const store = inject(BuildingsStore);
  const router = inject(Router);

  return next(request).pipe(
    tap({
      error: (error: unknown) => {
        if (
          error instanceof HttpErrorResponse &&
          error.status === 401 &&
          !router.url.startsWith('/login')
        ) {
          auth.forget();
          store.clear();
          void router.navigate(['/login'], { queryParams: { returnUrl: router.url } });
        }
      },
    }),
  );
};
