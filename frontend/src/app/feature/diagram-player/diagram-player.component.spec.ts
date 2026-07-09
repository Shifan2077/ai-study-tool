import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DiagramPlayerComponent } from './diagram-player.component';

describe('DiagramPlayerComponent', () => {
  let component: DiagramPlayerComponent;
  let fixture: ComponentFixture<DiagramPlayerComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DiagramPlayerComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(DiagramPlayerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
