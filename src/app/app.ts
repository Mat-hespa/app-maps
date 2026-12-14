import { Component, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { CommonModule } from '@angular/common';
import { LoadingComponent } from './shared/loading.component';
import { LoadingService } from './services/loading.service';
import { UiHostComponent } from './shared/ui-host.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, CommonModule, LoadingComponent, UiHostComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss'
})
export class App {
  protected readonly title = signal('map-app');

  constructor(public loadingService: LoadingService) {}
}
