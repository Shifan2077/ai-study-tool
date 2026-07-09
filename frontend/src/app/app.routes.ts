import { Routes } from '@angular/router';
import { LoginComponent } from './auth/login/login.component';
import { RegisterComponent } from './auth/register/register.component';
import { LandingPageComponent } from './feature/landing-page/landing-page.component';
import { DashboardComponent } from './feature/dashboard/dashboard.component';
import { ImpQuestionsComponent } from './feature/imp-questions/ImpQuestions.component';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./feature/landing-page/landing-page.component').then(
        (c) => c.LandingPageComponent
      ),
  },
  { path: 'login', component: LoginComponent },
  { path: 'register', component: RegisterComponent },
  { path: 'landing', component: LandingPageComponent },
  { path: 'dashboard', component: DashboardComponent },
  {path:'questions', component: ImpQuestionsComponent}
];
