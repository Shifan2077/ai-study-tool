import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private supabase: SupabaseClient;

  constructor(private router: Router) {
    this.supabase = createClient(environment.supabaseUrl, environment.supabaseKey);
  }

  async login(email: string, password: string) {
    const { data, error } = await this.supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      console.error('Login error:', error.message);
      return { error };
    }

    // redirect after login
    this.router.navigate(['/dashboard']);
    console.log("Success")
    return { data };
  }

  async register(username: string,email: string, password: string) {
    const { data, error } = await this.supabase.auth.signUp({
      email,
      password,
      options: {
    data: { username }   // 👈 this goes into raw_user_meta_data
  }
    });

    if (error) {
      console.error('Registration error:', error.message);
      return { error };
    }

    // redirect to login page after sign up
    this.router.navigate(['/dashboard']);
    return { data };
  }

  async logout() {
    const { error } = await this.supabase.auth.signOut();
    if (error) console.error('Logout error:', error.message);
    this.router.navigate(['/login']);
  }

  async getUser() {
    const { data } = await this.supabase.auth.getUser();
    return data?.user;
  }
}
