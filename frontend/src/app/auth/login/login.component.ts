import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from "@angular/router";
import { AuthService } from '../auth.service';
import { ThemeToggleComponent } from '../../shared/theme-toggle/theme-toggle.component';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule, RouterLink, ThemeToggleComponent],
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.css']
})


export class LoginComponent {
  email = '';
  password = '';

  constructor(private authService: AuthService) {}

  async onSubmit() {
    if (!this.email || !this.password) {
      console.error('Email and password are required');
      return;
    }

    const success = await this.authService.login(this.email, this.password);

    if (!success) {
      console.error('Invalid login');
    }
  }

}

