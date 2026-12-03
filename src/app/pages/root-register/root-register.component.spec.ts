import { ComponentFixture, TestBed } from '@angular/core/testing';

import { RootRegisterComponent } from './root-register.component';

describe('RootRegisterComponent', () => {
  let component: RootRegisterComponent;
  let fixture: ComponentFixture<RootRegisterComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [RootRegisterComponent]
    });
    fixture = TestBed.createComponent(RootRegisterComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
