import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { StoredUserSession } from '../../models/user.model';

@Component({
  selector: 'app-login',
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.css']
})
export class LoginComponent implements OnInit, OnDestroy {
  loginForm!: FormGroup;
  isSubmitting = false;
  errorMessage = '';
  successMessage = '';
  isOnline = navigator.onLine;
  activeUser: StoredUserSession | null = null;

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private router: Router
  ) {}

  ngOnInit(): void {
    window.addEventListener('online', this.updateNetworkStatus);
    window.addEventListener('offline', this.updateNetworkStatus);

    this.loginForm = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required]]
    });

    this.activeUser = this.authService.getCurrentUser();
    if (this.activeUser) {
      this.successMessage = `এই ফোনে "${this.activeUser.username}" (${this.activeUser.fullName}) লগিন অবস্থায় আছেন।`;
    }
  }

  ngOnDestroy(): void {
    window.removeEventListener('online', this.updateNetworkStatus);
    window.removeEventListener('offline', this.updateNetworkStatus);
  }

  private updateNetworkStatus = (): void => {
    this.isOnline = navigator.onLine;
  };

  async onSubmit(): Promise<void> {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.isSubmitting = true;
    this.errorMessage = '';
    this.successMessage = '';

    const { email, password } = this.loginForm.value;

    try {
      const session = await this.authService.loginRootUser(email, password);
      this.activeUser = session;
      this.successMessage = `স্বাগতম, ${session.fullName}! আপনার ইউজারনেম (${session.username}) ফোনে সেভ হয়েছে।`;
      await this.router.navigate(['/attendance']);
    } catch (error: unknown) {
      this.errorMessage =
        error instanceof Error ? error.message : 'লগিন করা যায়নি।';
    } finally {
      this.isSubmitting = false;
    }
  }

  onLogout(): void {
    this.authService.logout();
    this.activeUser = null;
    this.successMessage = '';
    this.errorMessage = '';
  }
}