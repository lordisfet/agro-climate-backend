import { Component, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { HousingCard } from './common-ui/housing-card/housing-card';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, HousingCard],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly title = signal('frontend-app');
}
