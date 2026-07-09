import {
  Component,
  ElementRef,
  ViewChild,
  inject,
  AfterViewInit,
  OnDestroy,
} from '@angular/core';
import { AuthService } from '@auth0/auth0-angular';
import {
  LucideAngularModule,
  SendHorizontal,
  Plus,
  Sparkles,
  User,
  Bot,
} from 'lucide-angular';
import { FileUploadService } from '../../core/services/chat/file-upload/file-upload.service';
import { Subscription } from 'rxjs';
import {
  ChatMessage,
  ChatService,
} from '../../core/services/chat/chat.service';
import { DocumentService } from '../../core/services/document/document.service';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { animate, inView } from 'motion';
import { MarkdownPipe } from '../../shared/pipes/markdown.pipe';

@Component({
  selector: 'app-ai-tutor-chat',
  imports: [LucideAngularModule, FormsModule, CommonModule, MarkdownPipe],
  templateUrl: './chat.component.html',
  styleUrls: ['./chat.component.css'],
})
export class AiTutorChatComponent implements AfterViewInit, OnDestroy {
  readonly SendHorizontal = SendHorizontal;
  readonly Plus = Plus;
  readonly Sparkles = Sparkles;
  readonly User = User;
  readonly Bot = Bot;
  @ViewChild('fileInput') fileInput!: ElementRef<HTMLInputElement>;
  @ViewChild('messageInput') messageInput!: ElementRef<HTMLTextAreaElement>;
  @ViewChild('messagesContainer')
  messagesContainer!: ElementRef<HTMLDivElement>;

  auth = inject(AuthService);
  fileUploadService = inject(FileUploadService);
  chatService = inject(ChatService);
  documentService = inject(DocumentService);

  selectedFile: File | null = null;
  isUploading = false;
  uploadProgress = 0;
  private uploadSubscription?: Subscription;
  private chatSubscription?: Subscription;
  messages: ChatMessage[] = [];
  userQuery = '';
  isSendingMessage = false;
  showWelcomeMessage = true;
  private messageObserver?: IntersectionObserver;

  ngAfterViewInit(): void {
    this.setupMessageAnimations();
  }

  ngOnDestroy(): void {
    if (this.uploadSubscription) {
      this.uploadSubscription.unsubscribe();
    }
    if (this.chatSubscription) {
      this.chatSubscription.unsubscribe();
    }
    if (this.messageObserver) {
      this.messageObserver.disconnect();
    }
  }

  private setupMessageAnimations(): void {
    // Animate messages on scroll into view
    setTimeout(() => {
      const messageElements = document.querySelectorAll('.chat-message');
      if (messageElements.length > 0) {
        inView('.chat-message', (info) => {
          animate(
            info,
            { opacity: [0, 1], y: [20, 0] },
            { duration: 0.4, ease: 'easeInOut' },
          );
        });
      }
    }, 100);
  }

  private scrollToBottom(): void {
    setTimeout(() => {
      if (this.messagesContainer?.nativeElement) {
        const container = this.messagesContainer.nativeElement;
        animate(
          container,
          { scrollTop: container.scrollHeight },
          { duration: 0.5, ease: 'easeInOut' },
        );
      }
    }, 100);
  }

  // used to change text area height dynamically
  autoResize(event: Event) {
    const textarea = event.target as HTMLTextAreaElement;
    textarea.style.height = 'auto';
    textarea.style.height = textarea.scrollHeight + 'px';
  }

  onKeyPress(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.sendMessage();
    }
  }

  // managing selected file
  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      const file = input.files[0];
      // allow pdf type file only
      if (file.type !== 'application/pdf') {
        alert('Please select a PDF file only');
        return;
      }

      // allow only pdf with upto size 10 mb
      const maxSize = 10 * 1024 * 1024;
      if (file.size > maxSize) {
        alert('File size should be less that 10 mb');
        return;
      }

      this.selectedFile = file;
      this.uploadFile();
    }
  }

  uploadFile(): void {
    if (!this.selectedFile) return;
    this.auth.user$.subscribe((user) => {
      if (!user?.sub) {
        alert('Please login to upload files');
        this.clearFileInput();
        return;
      }

      this.isUploading = true;
      this.uploadProgress = 0;

      if (this.uploadSubscription) {
        this.uploadSubscription.unsubscribe();
      }

      this.uploadSubscription = this.fileUploadService
        .uploadPDF(this.selectedFile!)
        .subscribe({
          next: (response) => {
            console.log('File uploaded successfully:', response);
            this.handleUploadSuccess(response);
          },
          error: (error) => {
            console.error('File upload failed:', error);
            this.handleUploadError(error);
          },
        });
    });
  }

  private handleUploadError(error: any): void {
    this.isUploading = false;
    this.clearFileInput();

    // Better error handling based on error type
    if (error.status === 0) {
      alert(
        'Connection failed. Please check if the server is running and try again.',
      );
    } else if (error.status === 400) {
      alert('Bad request. Please check the file format and try again.');
    } else if (error.status === 413) {
      alert('File too large. Please upload a smaller file.');
    } else if (error.status === 500) {
      alert('Server error. Please try again later.');
    } else {
      alert(
        `Upload failed: ${error.message || 'Unknown error'}. Please try again.`,
      );
    }
  }

  private handleUploadSuccess(response: any): void {
    this.isUploading = false;
    this.selectedFile = null;
    this.clearFileInput();
    this.showWelcomeMessage = false;

    // Store the documentId for future chat requests
    if (response.data?.documentId) {
      this.documentService.setDocument(
        response.data.documentId,
        response.data.originalName || response.data.fileName,
        response.data.uploadedAt,
      );
    }

    // Add system message for successful upload
    const systemMessage: ChatMessage = {
      id: `system-${Date.now()}`,
      content: `✓ Successfully uploaded ${'your document'}. You can now ask questions about it!`,
      role: 'assistant',
      timestamp: new Date(),
    };
    this.messages.push(systemMessage);
    this.scrollToBottom();
  }

  private clearFileInput(): void {
    this.selectedFile = null;
    if (this.fileInput?.nativeElement) {
      this.fileInput.nativeElement.value = '';
    }
  }

  triggerFileUpload(): void {
    if (this.fileInput) {
      this.fileInput.nativeElement.click();
    }
  }

  // Send message to chat API
  sendMessage(): void {
    const query = this.userQuery.trim();

    if (!query || this.isSendingMessage) {
      return;
    }

    // Hide welcome message on first message
    if (this.showWelcomeMessage) {
      this.showWelcomeMessage = false;
    }

    // Add user message to chat
    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      content: query,
      role: 'user',
      timestamp: new Date(),
    };
    this.messages.push(userMessage);
    this.scrollToBottom();

    // Clear input and reset textarea height
    this.userQuery = '';
    if (this.messageInput?.nativeElement) {
      this.messageInput.nativeElement.style.height = 'auto';
    }

    // Set loading state
    this.isSendingMessage = true;

    // Add temporary loading message
    const loadingMessage: ChatMessage = {
      id: 'loading',
      content: '...',
      role: 'assistant',
      timestamp: new Date(),
    };
    this.messages.push(loadingMessage);

    // Send to API
    if (this.chatSubscription) {
      this.chatSubscription.unsubscribe();
    }

    this.chatSubscription = this.chatService
      .sendMessage(query, this.documentService.documentId())
      .subscribe({
        next: (response) => {
          // Remove loading message
          this.messages = this.messages.filter((m) => m.id !== 'loading');

          // Add assistant response
          const assistantMessage: ChatMessage = {
            id: `assistant-${Date.now()}`,
            content: response.data.answer,
            role: 'assistant',
            timestamp: new Date(),
          };
          this.messages.push(assistantMessage);
          this.isSendingMessage = false;
          this.scrollToBottom();
          this.setupMessageAnimations();
          setTimeout(() => {
            this.messageInput?.nativeElement.focus();
          }, 0);
        },
        error: (error) => {
          console.error('Chat error:', error);
          // Remove loading message
          this.messages = this.messages.filter((m) => m.id !== 'loading');

          // Add error message
          const errorMessage: ChatMessage = {
            id: `error-${Date.now()}`,
            content: 'Sorry, I encountered an error. Please try again.',
            role: 'assistant',
            timestamp: new Date(),
          };
          this.messages.push(errorMessage);
          this.isSendingMessage = false;
          this.scrollToBottom();
          setTimeout(() => {
            this.messageInput?.nativeElement?.focus();
          }, 100);
        },
      });
  }
}
