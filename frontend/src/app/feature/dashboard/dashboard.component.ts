import { Component } from '@angular/core';
import { AuthService } from '../../auth/auth.service';
//

@Component({
  selector: 'app-dashboard',
  imports: [],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css'
})
export class DashboardComponent {

  constructor(private authService: AuthService) {}

async logOut() {
    this.authService.logout()
  }
}
