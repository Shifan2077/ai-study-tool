import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ImpQuestionsComponent } from './ImpQuestions.component';

describe('ImpQuestionsComponent', () => {
  let component: ImpQuestionsComponent;
  let fixture: ComponentFixture<ImpQuestionsComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ImpQuestionsComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ImpQuestionsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
