import { computed, effect, Injectable, signal } from '@angular/core';

export type Theme = 'ai-light' | 'ai-dark';

@Injectable({
  providedIn: 'root',
})
export class ThemeService {
  private readonly DEFAULT_THEME: Theme = 'ai-light';

  // signal for reactive theme state
  private _currentTheme = signal<Theme>('ai-light');
  public readonly isDarkMode = computed(
    () => this._currentTheme() === 'ai-dark'
  );

  constructor() {
    effect(() => {
      this.applyTheme(this._currentTheme());
    });
  }

  toggleTheme(): void {
    const newTheme: Theme =
      this._currentTheme() === 'ai-light' ? 'ai-dark' : 'ai-light';
    this.setTheme(newTheme);
  }

  setTheme(theme: Theme): void {
    this._currentTheme.set(theme);
  }

  private applyTheme(theme: Theme): void {
    if (typeof document === 'undefined') return;
    // set data-theme attribute on the HTML element
    document.documentElement.setAttribute('data-theme', theme);
  }
}
