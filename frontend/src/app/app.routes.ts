import { Routes } from '@angular/router';
import { authGuard } from './core/guards/authGuards/auth-guard.guard';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./feature/landing-page/landing-page.component').then(
        (c) => c.LandingPageComponent,
      ),
  },
  {
    path: 'quizzes',
    loadComponent: () =>
      import('./feature/quiz/quiz.component').then((c) => c.QuizPlayComponent),
    canActivate: [authGuard],
  },
  {
    path: 'flashcards',
    loadComponent: () =>
      import('./feature/flashcard/flashcard.component').then(
        (c) => c.FlashcardComponent,
      ),
    canActivate: [authGuard],
  },
  {
    path: 'shared-flashcards',
    loadComponent: () =>
      import('./feature/shared-flashcards/shared-flashcards.component').then(
        (c) => c.SharedFlashcardsComponent,
      ),
    canActivate: [authGuard],
  },
  {
    path: 'shared-quizzes',
    loadComponent: () =>
      import('./feature/shared-quizzes/shared-quizzes.component').then(
        (c) => c.SharedQuizzesComponent,
      ),
    canActivate: [authGuard],
  },
  {
    path: 'dashboard',
    loadComponent: () =>
      import('./feature/dashboard/dashboard.component').then(
        (c) => c.DashboardComponent,
      ),
    canActivate: [authGuard],
  },
  {
    path: 'chat',
    loadComponent: () =>
      import('./feature/chat/chat.component').then(
        (c) => c.AiTutorChatComponent,
      ),
    canActivate: [authGuard],
  },
  {
    path: 'impQus',
    loadComponent: () =>
      import('./feature/imp-questions/ImpQuestions.component').then(
        (c) => c.ImpQuestionsComponent,
      ),
    canActivate: [authGuard],
  },
  {
    path: 'video',
    loadComponent: () =>
      import('./feature/diagram-player/diagram-player.component').then(
        (c) => c.DiagramPlayerComponent,
      ),
    canActivate: [authGuard],
  },
  {
    path: 'diagrams',
    loadComponent: () =>
      import('./feature/diagram-generator/diagram-generator.component').then(
        (c) => c.DiagramGeneratorComponent,
      ),
    canActivate: [authGuard],
  },
  {
    path: 'podcast',
    loadComponent: () =>
      import('./feature/podcast/podcast.component').then(
        (c) => c.PodcastComponent,
      ),
    canActivate: [authGuard],
  },
];
