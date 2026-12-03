import { TestBed } from '@angular/core/testing';
import { CanActivateFn } from '@angular/router';

import { eodPrereqGuard } from './eod-prereq.guard';

describe('eodPrereqGuard', () => {
  const executeGuard: CanActivateFn = (...guardParameters) => 
      TestBed.runInInjectionContext(() => eodPrereqGuard(...guardParameters));

  beforeEach(() => {
    TestBed.configureTestingModule({});
  });

  it('should be created', () => {
    expect(executeGuard).toBeTruthy();
  });
});
