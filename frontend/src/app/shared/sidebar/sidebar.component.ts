import {
  Component,
  computed,
  viewChild,
  ElementRef,
  OnDestroy,
  inject,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { ThemeToggleComponent } from '../theme-toggle/theme-toggle.component';
import {
  LucideAngularModule,
  Menu,
  X,
  LayoutDashboard,
  MessageSquare,
  FileQuestion,
  CircleHelp,
  BookMarked,
  Users,
  Share2,
  Network,
  Headphones,
  Video,
  Crown,
  type LucideIconData,
} from 'lucide-angular';
import { animate, stagger } from 'motion';
import { UserService } from '../../core/services/user.service';

export interface SidebarItem {
  label: string;
  route?: string;
  icon: LucideIconData;
  action?: () => void;
  badge?: { label: string; icon: LucideIconData; color: string, background: string };
}

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    ThemeToggleComponent,
    LucideAngularModule,
  ],
  templateUrl: './sidebar.component.html',
})
export class SidebarComponent implements OnDestroy {
  private userService = inject(UserService);

  // Lucide icons
  readonly Menu = Menu;
  readonly X = X;
  readonly LayoutDashboard = LayoutDashboard;
  readonly MessageSquare = MessageSquare;
  readonly FileQuestion = FileQuestion;
  readonly CircleHelp = CircleHelp;
  readonly BookMarked = BookMarked;
  readonly Users = Users;
  readonly Share2 = Share2;
  readonly Network = Network;
  readonly Headphones = Headphones;
  readonly Video = Video;
  readonly Crown = Crown;

  // ViewChild references
  drawerCheckbox = viewChild<ElementRef<HTMLInputElement>>('drawerCheckbox');
  sidebarAside = viewChild<ElementRef>('sidebarAside');
  sidebarHeader = viewChild<ElementRef>('sidebarHeader');
  sidebarNav = viewChild<ElementRef>('sidebarNav');
  sidebarFooter = viewChild<ElementRef>('sidebarFooter');

  private readonly studentItems: SidebarItem[] = [
    {
      label: 'Dashboard',
      route: '/dashboard',
      icon: LayoutDashboard,
    },
    {
      label: 'Chat',
      route: '/chat',
      icon: MessageSquare,
    },
    {
      label: 'Diagrams',
      route: '/diagrams',
      icon: Network,
    },
    {
      label: 'Imp Questions',
      route: '/impQus',
      icon: FileQuestion,
    },
    {
      label: 'Quizzes',
      route: '/quizzes',
      icon: CircleHelp,
    },
    {
      label: 'Shared Quizzes',
      route: '/shared-quizzes',
      icon: Share2,
    },
    {
      label: 'Flashcards',
      route: '/flashcards',
      icon: BookMarked,
    },
    {
      label: 'Shared Flashcards',
      route: '/shared-flashcards',
      icon: Users,
    },
    {
      label: 'Podcast',
      route: '/podcast',
      icon: Headphones,
    },
    {
      label: 'Video',
      route: '/video',
      icon: Video,
      badge: { label: 'Pro',icon: Crown, color: 'text-yellow-400' , background: 'bg-yellow-100' },
    },
  ];

  private readonly teacherItems: SidebarItem[] = [...this.studentItems];

  readonly items = computed(() =>
    this.userService.currentUser()?.role === 'TEACHER'
      ? this.teacherItems
      : this.studentItems,
  );

  drawerTitle: string = 'AI Study Tool';

  constructor(public router: Router) {}

  toggleSidebar(): void {
    const checkbox = this.drawerCheckbox()?.nativeElement;
    if (checkbox) {
      checkbox.checked = !checkbox.checked;
      this.animateSidebarOpen();
    }
  }

  closeSidebar(): void {
    const checkbox = this.drawerCheckbox()?.nativeElement;
    if (checkbox) {
      checkbox.checked = false;
    }
  }

  private animateSidebarOpen(): void {
    const checkbox = this.drawerCheckbox()?.nativeElement;
    if (!checkbox?.checked) return;

    requestAnimationFrame(() => {
      // Animate sidebar slide in from left
      if (this.sidebarAside()?.nativeElement) {
        animate(
          this.sidebarAside()!.nativeElement,
          { x: [-256, 0], opacity: [0, 1] },
          { duration: 0.25, ease: 'easeOut' },
        );
      }

      // Animate nav items with subtle stagger
      const navItems =
        this.sidebarNav()?.nativeElement?.querySelectorAll('li') || [];
      if (navItems.length > 0) {
        animate(
          Array.from(navItems),
          { opacity: [0, 1], x: [-10, 0] },
          {
            duration: 0.3,
            ease: 'easeOut',
            delay: stagger(0.04),
          },
        );
      }
    });
  }

  ngOnDestroy(): void {
    // Cleanup if needed
  }
}
