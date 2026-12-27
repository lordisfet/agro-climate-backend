import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AppHeaderComponent } from '../../components/header/app-header.component';
import { AppSidebarComponent, FactoryItem } from '../../components/sidebar/app-sidebar.component';
import { BuildingCardComponent } from '../../components/building-card/building-card.component';
import { AppModalComponent } from '../../components/modal/app-modal.component';
import { ClimateApiService } from '../../services/climate-api.service';
import { BuildingDto } from '../../models/climate.models';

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

  readonly factories = signal<FactoryItem[]>([]);
  readonly selectedFactoryId = signal<number>(0);
  
  readonly buildings = this.climateService.buildings;
  
  readonly selectedBuilding = signal<BuildingDto | null>(null);
  readonly isModalOpen = signal<boolean>(false);

  ngOnInit(): void {
    this.climateService.getFactories().subscribe((factories) => {
      this.factories.set(factories);
      if (factories.length > 0) {
        this.selectedFactoryId.set(factories[0].id);
        this.fetchData();
      }
    });

    setInterval(() => {
      if (this.selectedFactoryId() > 0) {
        this.fetchData();
      }
    }, 10000);
  }

  fetchData(): void {
    const id = this.selectedFactoryId();
    if (id > 0) {
      this.climateService.loadBuildingsForFactory(id).subscribe();
    }
  }

  onFactorySelect(factoryId: number): void {
    this.selectedFactoryId.set(factoryId);
    this.fetchData();
  }

  onBuildingClick(building: BuildingDto): void {
    this.selectedBuilding.set(building);
    this.isModalOpen.set(true);
  }

  closeModal(): void {
    this.isModalOpen.set(false);
    this.selectedBuilding.set(null);
  }
}
