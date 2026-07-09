import { Component, AfterViewInit, ElementRef,ViewChildren, QueryList } from '@angular/core';
import { ThemeToggleComponent } from '../../shared/theme-toggle/theme-toggle.component';
import { RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';

interface Card {
  title: string;
  description: string;
  image: string;
}

@Component({
  selector: 'app-landing-page',
  standalone: true,
  imports: [
    ThemeToggleComponent,
    RouterLink,
    CommonModule
  ],
  templateUrl: './landing-page.component.html',
  styleUrls: ['./landing-page.component.css']
})
export class LandingPageComponent implements AfterViewInit {

  cardsData: Card[] =[
    { title: 'Upload Documents', description: 'Supports PDF, DOCX, and text files with automatic content extraction', image: "/features/upload.gif" },
    { title: 'Smart AI Chat', description: '24/7 access to AI tutor for clarifying concepts and answering questions', image: "/features/chat.gif" },
    { title: 'Smart Flashcards', description: 'Automatically generated flashcards with spaced repetition system', image: "/features/flash-card.gif" },
    { title: 'Smart Quizzes', description: 'Automatically generated flashcards with spaced repetition system', image: "/features/question.gif" },
    { title: 'Summaries', description: 'Automatically generated flashcards with spaced repetition system', image: "/features/summary.gif" },
    { title: 'Contextual Q&A', description: 'Automatically generated flashcards with spaced repetition system', image: "/features/Q&A.gif" },
    { title: 'Diagrams & Videos', description: 'Automatically generated flashcards with spaced repetition system', image: "/features/video-player.gif" },
  ];

  @ViewChildren('cardRef') cards!: QueryList<ElementRef>;
  visibleCards: boolean[] = Array(this.cardsData.length).fill(false);

  ngAfterViewInit(){
    const options= {threshold:0.2};

    const observer = new IntersectionObserver((entries)=>{
    entries.forEach(entry=>{
      const index= this.cards.toArray().findIndex(c => c.nativeElement === entry.target);
      if(entry.isIntersecting && index !== -1){
        this.visibleCards[index]=true;
      }
    });}, options);
    this.cards.forEach((card,i)=>{this.visibleCards[i]=false;
      observer.observe(card.nativeElement);
    });
  }  
}
