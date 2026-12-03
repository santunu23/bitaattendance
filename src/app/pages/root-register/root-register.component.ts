import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-root-register',
  templateUrl: './root-register.component.html',
  styleUrls: ['./root-register.component.css']
})
export class RootRegisterComponent implements OnInit {
  registerForm!: FormGroup;
  isSubmitting = false;
  successMessage = '';
  errorMessage = '';

  departments: string[] = [
    'Administration',
    'Programs',
    'Finance',
    'Logistics',
    'Field Operations',
    'Other'
  ];

  designations: string[] = [
    'PC',
    'UM',
    'UEM',
    'UJP',
    'CM',
    'Trainer SEB',
    'Trainer EDT',
    'Trainer(Trade)',
    'CE',
    'Account and admin officer'
  ];

  areas: string[] = [
    'Chokoria',
    'Anowara',
    'Eidgha',
    'Ukhiya'
  ];

  constructor(
    private fb: FormBuilder,
    private authService: AuthService
  ) {}

  ngOnInit(): void {
    this.registerForm = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(4)]],
      fullName: ['', [Validators.required, Validators.minLength(2)]],
      department: ['', Validators.required],
      designation: ['', Validators.required],
      area: ['', Validators.required]
    });
  }

  async onSubmit(): Promise<void> {
    if (this.registerForm.invalid) {
      this.registerForm.markAllAsTouched();
      return;
    }

    this.isSubmitting = true;
    this.successMessage = '';
    this.errorMessage = '';

    const { email, password, fullName, department, designation, area } = this.registerForm.value;

    try {
      const created = await this.authService.createRootUserByColleague({
        email,
        password,
        fullName,
        department,
        designation,
        area
      });

      this.successMessage = `Root User "${created.fullName}" (${created.email}) সফলভাবে তৈরি হয়েছে। এখন তাঁকে ইমেইল ও পাসওয়ার্ড দেওয়া যাবে।`;
      this.registerForm.reset();
    } catch (error: unknown) {
      this.errorMessage =
        error instanceof Error ? error.message : 'Root User তৈরি করা যায়নি।';
    } finally {
      this.isSubmitting = false;
    }
  }
}