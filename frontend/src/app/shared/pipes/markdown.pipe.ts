import { Pipe, PipeTransform, inject } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { marked } from 'marked';

@Pipe({
  name: 'markdown',
  standalone: true,
})
export class MarkdownPipe implements PipeTransform {
  private sanitizer = inject(DomSanitizer);

  constructor() {
    // Configure marked to treat single newlines as line breaks
    marked.setOptions({
      breaks: true,
      gfm: true,
    });
  }

  transform(value: string | null | undefined): SafeHtml {
    if (!value) {
      return '';
    }

    try {
      const processedValue = value.replace(/^\s*$/gm, '&nbsp;');
      let html = marked.parse(processedValue) as string;
      html = html.replace(/<p>&nbsp;<\/p>/g, '<p></p>');
      return this.sanitizer.bypassSecurityTrustHtml(html);
    } catch (error) {
      console.error('Error parsing markdown:', error);
      const escaped = this.sanitizer.sanitize(1, value) || '';
      return this.sanitizer.bypassSecurityTrustHtml(escaped);
    }
  }
}
