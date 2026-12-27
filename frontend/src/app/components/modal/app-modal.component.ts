import { Component, HostListener, input, output, OnChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import * as Highcharts from 'highcharts';
import { HighchartsChartComponent } from 'highcharts-angular';

@Component({
  selector: 'app-modal',
  imports: [CommonModule, HighchartsChartComponent],
  templateUrl: './app-modal.component.html',
  styleUrl: './app-modal.component.scss',
})
export class AppModalComponent implements OnChanges {
  readonly isOpen = input<boolean>(false);
  readonly title = input<string>('Інформація про корпус');
  readonly building = input<import('../../models/climate.models').BuildingDto | null>(null);

  readonly close = output<void>();

  Highcharts: typeof Highcharts = Highcharts;
  chartOptionsList: Highcharts.Options[] = [];

  ngOnChanges(): void {
    this.updateCharts();
  }

  updateCharts(): void {
    const b = this.building();
    if (!b || !b.zones || !b.measurements) {
      this.chartOptionsList = [];
      return;
    }

    this.chartOptionsList = b.zones.map(zone => {
      const zoneMeasurements = b.measurements!.filter(m => m.zoneId === zone.id);
      
      const tempSeries = zoneMeasurements
        .filter(m => m.temperature != null)
        .map(m => [new Date(m.gatewayTime).getTime(), m.temperature]);
        
      const humSeries = zoneMeasurements
        .filter(m => m.humidity != null)
        .map(m => [new Date(m.gatewayTime).getTime(), m.humidity]);

      return {
        title: { text: `Зона: ${zone.name}` },
        xAxis: { type: 'datetime' },
        yAxis: [
          { title: { text: 'Температура (°C)' } },
          { title: { text: 'Вологість (%)' }, opposite: true }
        ],
        series: [
          { type: 'line', name: 'Температура', data: tempSeries, tooltip: { valueSuffix: ' °C' }, color: '#f59e0b', yAxis: 0 },
          { type: 'line', name: 'Вологість', data: humSeries, tooltip: { valueSuffix: ' %' }, color: '#3b82f6', yAxis: 1 }
        ],
        credits: { enabled: false }
      };
    });
  }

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
