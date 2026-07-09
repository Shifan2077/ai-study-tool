import { NgClass } from '@angular/common';
import { Component, HostListener, inject, signal } from '@angular/core';
import { ThemeToggleComponent } from '../theme-toggle/theme-toggle.component';
import { AuthButtonComponent } from '../auth-button/auth-button.component';

@Component({
  selector: 'app-navbar',
  imports: [NgClass, ThemeToggleComponent, AuthButtonComponent],
  templateUrl: './navbar.component.html',
})
export class NavbarComponent {
  isScrolled = signal(false);

  @HostListener('window:scroll', [])
  onWindowScroll() {
    this.isScrolled.set(window.pageYOffset > 50); // adds transparency when scrolled
  }

  navItems = [
    { label: 'Features', path: '#features' },
    { label: 'Pricing', path: '#pricing' },
    { label: 'Chat', path: '/chat' },
    { label: 'Get IMPs', path: '/impQus' },
  ];
}
