import { TestBed } from '@angular/core/testing';
import { CanActivateFn } from '@angular/router';

import { morningCheckInGuard } from './morning-check-in.guard';

describe('morningCheckInGuard', () => {
  const executeGuard: CanActivateFn = (...guardParameters) => 
      TestBed.runInInjectionContext(() => morningCheckInGuard(...guardParameters));

  beforeEach(() => {
    TestBed.configureTestingModule({});
  });

  it('should be created', () => {
    expect(executeGuard).toBeTruthy();
  });
});
