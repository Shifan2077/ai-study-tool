import {
  Component,
  ElementRef,
  viewChild,
  AfterViewInit,
  OnDestroy,
} from '@angular/core';
import { LucideAngularModule, ArrowRight } from 'lucide-angular';
import { NgxWordRotationComponent } from '@omnedia/ngx-word-rotation';
import { NgxBorderBeamComponent } from '@omnedia/ngx-border-beam';
import { NgOptimizedImage } from '@angular/common';
import { inView, animate, stagger, easeIn } from 'motion';

@Component({
  selector: 'app-hero-section',
  imports: [
    LucideAngularModule,
    NgxWordRotationComponent,
    NgxBorderBeamComponent,
    NgOptimizedImage,
  ],
  templateUrl: './hero-section.component.html',
  styleUrl: './hero-section.component.css',
})
export class HeroSectionComponent implements AfterViewInit, OnDestroy {
  readonly ArrowRight = ArrowRight;

  isScreenSmall = window.innerWidth < 393;

  // viewChild references for DOM elements to animate
  featureChip = viewChild<ElementRef>('featureChip');
  heading = viewChild<ElementRef>('heading');
  subtitle = viewChild<ElementRef>('subtitle');
  ctaButton = viewChild<ElementRef>('ctaButton');
  dashboardImage = viewChild<ElementRef>('dashboardImage');

  private stopInViewWatcher?: () => void;
  private resizeListener?: () => void;

  private getHeroElements(): HTMLElement[] {
    return [
      this.featureChip()?.nativeElement,
      this.heading()?.nativeElement,
      this.subtitle()?.nativeElement,
      this.ctaButton()?.nativeElement,
    ].filter(Boolean);
  }

  private animateHeroContent(): void {
    // Animate hero elements with stagger
    animate(
      this.getHeroElements(),
      { opacity: [0, 1], y: [25, 0] },
      {
        duration: 0.5,
        ease: 'easeOut',
        delay: stagger(0.15),
      }
    );

    // separate dashboard image animation
    if (this.dashboardImage()?.nativeElement) {
      animate(
        this.dashboardImage()?.nativeElement,
        { opacity: [0, 1], scale: [0.95, 1] },
        {
          duration: 0.6,
          ease: 'easeOut',
          delay: 0.4,
        }
      );
    }
  }

  ngAfterViewInit() {
    this.getHeroElements().forEach((element) => {
      if (element) element.style.opacity = '0';
    });

    if (this.dashboardImage()?.nativeElement) {
      this.dashboardImage()!.nativeElement.style.opacity = '0';
    }

    // start animations when hero comes into view
    if (this.featureChip()?.nativeElement) {
      this.stopInViewWatcher = inView(
        this.featureChip()?.nativeElement,
        () => {
          this.animateHeroContent();
        },
        { amount: 0.2 }
      );
    }

    // handle window resize
    this.resizeListener = () => {
      this.isScreenSmall = window.innerWidth < 393;
    };
    window.addEventListener('resize', this.resizeListener);
  }

  ngOnDestroy(): void {
    this.stopInViewWatcher?.();
    if (this.resizeListener) {
      window.removeEventListener('resize', this.resizeListener);
    }
  }
}
