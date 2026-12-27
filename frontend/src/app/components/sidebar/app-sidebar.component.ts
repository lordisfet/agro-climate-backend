import { Component, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';

export interface FactoryItem {
  id: number;
  name: string;
}

@Component({
  selector: 'app-sidebar',
  imports: [CommonModule],
  templateUrl: './app-sidebar.component.html',
  styleUrl: './app-sidebar.component.scss',
})
export class AppSidebarComponent {
  readonly factories = input<FactoryItem[]>([]);
  readonly selectedFactoryId = input<number>(0);
  readonly factorySelect = output<number>();

  onSelect(id: number): void {
    this.factorySelect.emit(id);
  }
}
