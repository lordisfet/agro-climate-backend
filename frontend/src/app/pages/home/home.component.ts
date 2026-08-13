import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppHeaderComponent } from '../../components/header/app-header.component';
import { AppSidebarComponent, FactoryItem } from '../../components/sidebar/app-sidebar.component';
import { BuildingCardComponent } from '../../components/building-card/building-card.component';
import { AppModalComponent } from '../../components/modal/app-modal.component';
import { ClimateApiService } from '../../services/climate-api.service';
import { NodeDto } from '../../models/climate.models';

@Component({
  selector: 'app-home',
  imports: [
    CommonModule,
    AppHeaderComponent,
    AppSidebarComponent,
    BuildingCardComponent,
    AppModalComponent,
  ],
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss',
})
export class HomeComponent implements OnInit {
  readonly climateService = inject(ClimateApiService);

  readonly factories: FactoryItem[] = [
    { id: 1, name: 'Poultry Factory #1' },
    { id: 2, name: 'Poultry Factory #2' },
    { id: 3, name: 'Poultry Factory #3' },
    { id: 4, name: 'Poultry Factory #4' },
  ];

  readonly selectedFactoryId = signal<number>(1);
  readonly selectedNode = signal<NodeDto | null>(null);
  readonly isModalOpen = signal<boolean>(false);

  // Nodes strictly fetched from backend PostgreSQL database
  readonly nodes = this.climateService.nodes;

  ngOnInit(): void {
    this.fetchData();

    // Auto-sync telemetry every 10 seconds directly from the database
    setInterval(() => {
      this.fetchData();
    }, 10000);
  }

  fetchData(): void {
    this.climateService.loadNodesWithMeasurements().subscribe();
  }

  onFactorySelect(factoryId: number): void {
    this.selectedFactoryId.set(factoryId);
    this.fetchData();
  }

  onNodeClick(node: NodeDto): void {
    this.selectedNode.set(node);
    this.isModalOpen.set(true);
  }
}
