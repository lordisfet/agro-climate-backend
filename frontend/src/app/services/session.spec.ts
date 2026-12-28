import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Auth } from './auth';
import { signedInGuard, signedOutGuard } from './auth.guard';
import { BuildingsStore } from './buildings-store';
import { sessionInterceptor } from './session.interceptor';

@Component({ template: '' })
class Page {}

const ME = '/api/v1/auth/me';
const USER = { username: 'olena', role: 'ADMIN' };
const flushTasks = () => new Promise((resolve) => setTimeout(resolve));

describe('session', () => {
  let http: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([sessionInterceptor])),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'login', canActivate: [signedOutGuard], component: Page },
          { path: '', canActivate: [signedInGuard], component: Page },
          { path: 'buildings/:id', canActivate: [signedInGuard], component: Page },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });
  afterEach(() => http.verify());

  async function open(url: string, answer: 'user' | 401 | 503): Promise<void> {
    const harness = await RouterTestingHarness.create();
    const navigation = harness.navigateByUrl(url);
    await flushTasks();
    const request = http.expectOne(ME);
    if (answer === 'user') {
      request.flush(USER);
    } else {
      request.flush(null, { status: answer, statusText: 'error' });
      if (answer === 401) {
        await flushTasks();
        http.expectOne(ME).flush(null, { status: 401, statusText: 'error' });
      }
    }
    await navigation;
  }

  it('без сесії веде на вхід і запам’ятовує сторінку', async () => {
    await open('/buildings/2?zone=5', 401);
    expect(router.parseUrl(router.url).queryParams).toEqual({ returnUrl: '/buildings/2?zone=5' });
    expect(router.url.startsWith('/login')).toBe(true);
  });

  it('із сесією пускає, а зі сторінки входу веде на головну', async () => {
    await open('/buildings/2', 'user');
    expect(router.url).toBe('/buildings/2');
    await router.navigateByUrl('/login');
    expect(router.url).toBe('/');
  });

  it('недоступний сервер не вважається виходом', async () => {
    await open('/buildings/2', 503);
    expect(router.url).toBe('/buildings/2');
  });

  it('401 на запит даних завершує сесію і повертає на вхід', async () => {
    await open('/buildings/2?zone=5', 'user');
    const store = TestBed.inject(BuildingsStore);
    const refresh = store.refresh();
    http.expectOne('/api/v1/buildings').flush(null, { status: 401, statusText: 'error' });
    await refresh;
    await flushTasks();
    http.expectOne(ME).flush(null, { status: 401, statusText: 'error' });
    await flushTasks();

    expect(TestBed.inject(Auth).user()).toBeNull();
    expect(router.parseUrl(router.url).queryParams).toEqual({ returnUrl: '/buildings/2?zone=5' });
  });

  it('невдале оновлення залишає останні дані', async () => {
    const store = TestBed.inject(BuildingsStore);
    let refresh = store.refresh();
    http
      .expectOne('/api/v1/buildings')
      .flush([{ id: 1, name: 'К1', factoryId: 1, factoryName: 'Ф', zones: [] }]);
    await refresh;
    refresh = store.refresh();
    http.expectOne('/api/v1/buildings').flush(null, { status: 500, statusText: 'error' });
    await refresh;
    expect([store.failed(), store.views()?.length]).toEqual([true, 1]);
  });
});
