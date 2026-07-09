import {
  ApplicationConfig,
  importProvidersFrom,
  isDevMode,
} from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { FormsModule } from '@angular/forms';
import { HttpClientModule } from '@angular/common/http';
import { provideHttpClient } from '@angular/common/http';
import { provideAuth0 } from '@auth0/auth0-angular';
import { provideServiceWorker } from '@angular/service-worker';
import { provideMarkdown } from 'ngx-markdown';

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes),
    importProvidersFrom(FormsModule, HttpClientModule),
    provideHttpClient(),
    provideMarkdown(),
    provideAuth0({
      domain: 'dev-izpizxmj58jbz2ii.us.auth0.com',
      clientId: 'vIX9qanY0G9fMtdnL16hajyFaCD3Goz5',
      authorizationParams: {
        audience: 'https://dev-izpizxmj58jbz2ii.us.auth0.com/api/v2/',
        redirect_uri: 'http://localhost:4200/dashboard',
        scope: 'openid profile email',
      },
      httpInterceptor: {
        allowedList: [
          {
            uri: 'http://localhost:3000/api/*',
            tokenOptions: {
              authorizationParams: {
                audience: 'https://dev-izpizxmj58jbz2ii.us.auth0.com/api/v2/',
                scope: 'openid profile email',
              },
            },
          },
        ],
      },
    }),
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
  ],
};
