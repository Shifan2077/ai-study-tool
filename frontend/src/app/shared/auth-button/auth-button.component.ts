import { CommonModule } from '@angular/common';
import { Component, inject, DOCUMENT, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService, User } from '@auth0/auth0-angular';
import { UserRole, UserService } from '../../core/services/user.service';

@Component({
  selector: 'app-auth-button',
  imports: [CommonModule],
  templateUrl: './auth-button.component.html',
  standalone: true,
})
export class AuthButtonComponent {
  auth = inject(AuthService);
  document = inject(DOCUMENT);
  router = inject(Router);
  userService = inject(UserService);
  readonly isSignupOpen = signal(false);

  user: User | null | undefined;

  login(): void {
    this.auth.loginWithRedirect({
      appState: { target: '/dashboard' },
    });
  }

  openSignup(): void {
    this.isSignupOpen.set(true);
  }

  closeSignup(): void {
    this.isSignupOpen.set(false);
  }

  signup(role: UserRole): void {
    this.userService.setPendingRole(role);
    this.auth.loginWithRedirect({
      appState: { target: '/dashboard' },
      authorizationParams: {
        screen_hint: 'signup',
      },
    });
  }
}
