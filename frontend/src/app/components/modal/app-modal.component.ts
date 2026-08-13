import { Component, HostListener, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NodeDto } from '../../models/climate.models';

@Component({
  selector: 'app-modal',
  imports: [CommonModule],
  templateUrl: './app-modal.component.html',
  styleUrl: './app-modal.component.scss',
})
export class AppModalComponent {
  readonly isOpen = input<boolean>(false);
  readonly title = input<string>('Інформація про корпус');
  readonly node = input<NodeDto | null>(null);

  readonly close = output<void>();

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.isOpen()) {
      this.close.emit();
    }
  }

  onBackdropClick(event: MouseEvent): void {
    if ((event.target as HTMLElement).classList.contains('modal-backdrop')) {
      this.close.emit();
    }
  }
}
