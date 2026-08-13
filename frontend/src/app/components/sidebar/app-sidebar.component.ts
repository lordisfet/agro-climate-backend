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
  readonly factories = input<FactoryItem[]>([
    { id: 1, name: 'Poultry Factory #1' },
    { id: 2, name: 'Poultry Factory #2' },
    { id: 3, name: 'Poultry Factory #3' },
    { id: 4, name: 'Poultry Factory #4' },
  ]);

  readonly selectedFactoryId = input<number>(1);
  readonly factorySelect = output<number>();

  onSelect(id: number): void {
    this.factorySelect.emit(id);
  }
}
