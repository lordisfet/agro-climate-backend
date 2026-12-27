import { Component, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { BuildingDto } from '../../models/climate.models';

@Component({
  selector: 'app-building-card',
  imports: [CommonModule],
  templateUrl: './building-card.component.html',
  styleUrl: './building-card.component.scss',
})
export class BuildingCardComponent {
  readonly building = input.required<BuildingDto>();
  readonly cardClick = output<BuildingDto>();

  onClick(): void {
    this.cardClick.emit(this.building());
  }

  getAvgTemp(): string {
    const zones = this.building().zones || [];
    const valid = zones.filter(z => z.temperature != null);
    if (valid.length === 0) return '--';
    const sum = valid.reduce((acc, z) => acc + z.temperature!, 0);
    return (sum / valid.length).toFixed(1) + '°C';
  }

  getAvgHum(): string {
    const zones = this.building().zones || [];
    const valid = zones.filter(z => z.humidity != null);
    if (valid.length === 0) return '--';
    const sum = valid.reduce((acc, z) => acc + z.humidity!, 0);
    return (sum / valid.length).toFixed(1) + '%';
  }
}
