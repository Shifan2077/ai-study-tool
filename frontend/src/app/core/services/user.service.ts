import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { AuthService } from '@auth0/auth0-angular';
import { firstValueFrom } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { of } from 'rxjs';

export type UserRole = 'STUDENT' | 'TEACHER';

export interface AppUser {
  userId: string;
  email: string;
  userName?: string | null;
  picture?: string | null;
  provider: string;
  role: UserRole;
}

export interface AddUserResponse {
  success: boolean;
  message: string;
  user: AppUser;
}

export interface TeacherStudent {
  userId: string;
  email: string;
  userName: string;
  role: UserRole;
  addedAt?: string;
}

export interface TeacherStudentsResponse {
  success: boolean;
  data: TeacherStudent[];
  message?: string;
}

export interface TeacherStudentMutationResponse {
  success: boolean;
  message: string;
}

export interface CurrentUserResponse {
  success: boolean;
  user: AppUser;
}

@Injectable({
  providedIn: 'root',
})
export class UserService {
  private apiUri = 'http://localhost:3000';
  private http = inject(HttpClient);
  private auth = inject(AuthService);

  readonly currentUser = signal<AppUser | null>(null);
  readonly isLoadingCurrentUser = signal(false);

  setPendingRole(role: UserRole): void {
    sessionStorage.setItem('pendingRole', role);
  }

  consumePendingRole(): UserRole | null {
    const role = sessionStorage.getItem('pendingRole');
    if (role === 'STUDENT' || role === 'TEACHER') {
      sessionStorage.removeItem('pendingRole');
      return role;
    }
    return null;
  }

  /**
   * Calls the addUser endpoint after Auth0 authentication
   */
  async addUserToDatabase(role?: UserRole): Promise<AddUserResponse | null> {
    try {
      const token = await firstValueFrom(this.auth.getAccessTokenSilently());
      const query = role ? `?role=${role}` : '';

      const headers = new HttpHeaders({
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      });

      const response = await firstValueFrom(
        this.http
          .get<AddUserResponse>(`${this.apiUri}/api/v1/addUser${query}`, { headers })
          .pipe(
            catchError((error) => {
              console.error('Error adding user to database:', error);
              return of(null);
            }),
          ),
      );

      if (response?.success) {
        console.log('User added to database successfully:', response.user);
        this.currentUser.set(response.user);
      }

      return response;
    } catch (error) {
      console.error('Failed to add user to database:', error);
      return null;
    }
  }

  async loadCurrentUser(): Promise<AppUser | null> {
    this.isLoadingCurrentUser.set(true);

    try {
      const token = await firstValueFrom(this.auth.getAccessTokenSilently());
      const headers = new HttpHeaders({
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      });

      const response = await firstValueFrom(
        this.http.get<CurrentUserResponse>(`${this.apiUri}/api/v1/me`, { headers }).pipe(
          catchError((error) => {
            console.error('Error loading current user:', error);
            return of(null);
          }),
        ),
      );

      const user = response?.success ? response.user : null;
      this.currentUser.set(user);
      return user;
    } catch (error) {
      console.error('Failed to load current user:', error);
      this.currentUser.set(null);
      return null;
    } finally {
      this.isLoadingCurrentUser.set(false);
    }
  }

  async getTeacherStudents(): Promise<TeacherStudentsResponse | null> {
    try {
      const token = await firstValueFrom(this.auth.getAccessTokenSilently());
      const headers = new HttpHeaders({
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      });

      return await firstValueFrom(
        this.http
          .get<TeacherStudentsResponse>(`${this.apiUri}/api/v1/users/teacher/students`, { headers })
          .pipe(
            catchError((error) => {
              console.error('Error loading teacher students:', error);
              return of(null);
            }),
          ),
      );
    } catch (error) {
      console.error('Failed to load teacher students:', error);
      return null;
    }
  }

  async searchAvailableStudents(query: string): Promise<TeacherStudentsResponse | null> {
    try {
      const token = await firstValueFrom(this.auth.getAccessTokenSilently());
      const headers = new HttpHeaders({
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      });
      const params = new URLSearchParams({ query, limit: '10' });

      return await firstValueFrom(
        this.http
          .get<TeacherStudentsResponse>(
            `${this.apiUri}/api/v1/users/teacher/students/search?${params.toString()}`,
            { headers },
          )
          .pipe(
            catchError((error) => {
              console.error('Error searching available students:', error);
              return of(null);
            }),
          ),
      );
    } catch (error) {
      console.error('Failed to search available students:', error);
      return null;
    }
  }

  async addTeacherStudents(studentIds: string[]): Promise<TeacherStudentMutationResponse | null> {
    try {
      const token = await firstValueFrom(this.auth.getAccessTokenSilently());
      const headers = new HttpHeaders({
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      });

      return await firstValueFrom(
        this.http
          .post<TeacherStudentMutationResponse>(
            `${this.apiUri}/api/v1/users/teacher/students`,
            { studentIds },
            { headers },
          )
          .pipe(
            catchError((error) => {
              console.error('Error adding teacher students:', error);
              return of(null);
            }),
          ),
      );
    } catch (error) {
      console.error('Failed to add teacher students:', error);
      return null;
    }
  }

  async removeTeacherStudent(studentId: string): Promise<TeacherStudentMutationResponse | null> {
    try {
      const token = await firstValueFrom(this.auth.getAccessTokenSilently());
      const headers = new HttpHeaders({
        Authorization: `Bearer ${token}`,
      });

      return await firstValueFrom(
        this.http
          .delete<TeacherStudentMutationResponse>(
            `${this.apiUri}/api/v1/users/teacher/students/${studentId}`,
            { headers },
          )
          .pipe(
            catchError((error) => {
              console.error('Error removing teacher student:', error);
              return of(null);
            }),
          ),
      );
    } catch (error) {
      console.error('Failed to remove teacher student:', error);
      return null;
    }
  }
}
