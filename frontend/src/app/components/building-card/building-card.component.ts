import { Component, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NodeDto } from '../../models/climate.models';

@Component({
  selector: 'app-building-card',
  imports: [CommonModule],
  templateUrl: './building-card.component.html',
  styleUrl: './building-card.component.scss',
})
export class BuildingCardComponent {
  readonly node = input.required<NodeDto>();
  readonly cardClick = output<NodeDto>();

  onClick(): void {
    this.cardClick.emit(this.node());
  }
}
