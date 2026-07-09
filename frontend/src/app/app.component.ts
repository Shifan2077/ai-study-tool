import { Component, inject, OnInit } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { SidebarComponent } from './shared/sidebar/sidebar.component';
import { AuthService, User } from '@auth0/auth0-angular';
import { AsyncPipe } from '@angular/common';
import { map, Observable, startWith } from 'rxjs';
import { UserService } from './core/services/user.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, SidebarComponent, AsyncPipe],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent implements OnInit {
  title = 'ai-study-tool';

  auth = inject(AuthService);
  router = inject(Router);
  userService = inject(UserService);

  user: User | null | undefined;
  isProtectedRoute$!: Observable<boolean>;

  ngOnInit(): void {
    this.auth.user$.subscribe(async (user) => {
      console.log('User Profile:', user); // printing user info
      this.user = user;

      // Call addUser endpoint when user logs in
      if (user) {
        const pendingRole = this.userService.consumePendingRole() ?? undefined;
        const response = await this.userService.addUserToDatabase(pendingRole);
        if (!response?.success) {
          await this.userService.loadCurrentUser();
        }
      } else {
        this.userService.currentUser.set(null);
      }
    });

    this.isProtectedRoute$ = this.router.events.pipe(
      startWith(null),
      map(() => {
        const protectedRoutes = [
          '/dashboard',
          '/chat',
          '/diagrams',
          '/impQus',
          '/quizzes',
          '/flashcards',
          '/shared-flashcards',
          '/shared-quizzes',
          '/podcast',
          '/video',
        ];
        return protectedRoutes.some((route) =>
          this.router.url.startsWith(route),
        );
      }),
    );

    // following callback is used to redirect to /dashboard route after login
    this.auth.handleRedirectCallback().subscribe({
      next: (result) => {
        const targetRoute = result.appState?.target || '/';
        this.router.navigateByUrl(targetRoute);
      },
      error: (err) => console.error(err),
    });
  }
}
