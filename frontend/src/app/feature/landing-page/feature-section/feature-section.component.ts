import { AfterViewInit, Component, ElementRef, viewChild } from '@angular/core';
import { NgxConnectionBeamComponent } from '@omnedia/ngx-connection-beam';
import { LucideAngularModule, Notebook, User } from 'lucide-angular';
import { NgOptimizedImage } from '@angular/common';
import { inView, animate, stagger } from 'motion';

@Component({
  selector: 'app-feature-section',
  imports: [NgxConnectionBeamComponent, LucideAngularModule, NgOptimizedImage],
  templateUrl: './feature-section.component.html',
  styleUrl: './feature-section.component.css',
})
export class FeatureSectionComponent implements AfterViewInit {
  readonly NoteBook = Notebook;
  readonly User = User;

  firstCard = viewChild<ElementRef>('firstCard');
  secondCard = viewChild<ElementRef>('secondCard');
  thirdCard = viewChild<ElementRef>('thirdCard');
  fourthCard = viewChild<ElementRef>('fourthCard');

  // to get cards elements to animate
  private getCards(): HTMLElement[] {
    return [
      this.firstCard()?.nativeElement,
      this.secondCard()?.nativeElement,
      this.thirdCard()?.nativeElement,
      this.fourthCard()?.nativeElement,
    ];
  }

  private stopInViewWatcher?: () => void;

  animateMyCard(): void {
    animate(
      this.getCards(),
      { opacity: [0, 1], y: [30, 0] },
      {
        duration: 0.3,
        ease: 'easeIn',
        delay: stagger(0.2),
      }
    );
  }
  ngAfterViewInit(): void {
    const cards = this.getCards();
    cards.forEach((card) => {
      card.style.opacity = '0';
    });
    if (this.firstCard()?.nativeElement) {
      this.stopInViewWatcher = inView(
        this.firstCard()?.nativeElement,
        () => {
          this.animateMyCard();
        },
        { amount: 0.3 }
      );
    }
  }

  ngOnDestroy(): void {
    this.stopInViewWatcher?.();
  }
}
