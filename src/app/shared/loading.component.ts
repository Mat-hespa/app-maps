import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { LoadingState } from '../services/loading.service';

@Component({
  selector: 'app-loading',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div *ngIf="loadingState.isLoading"
         class="fixed inset-0 flex items-end justify-center pointer-events-none"
         style="z-index: 9999;">
      <div class="flex items-center gap-3 pointer-events-auto"
           style="margin-bottom: calc(2rem + env(safe-area-inset-bottom));
                  padding: 12px 20px;
                  border-radius: 20px;
                  background: rgba(17,17,28,0.95);
                  backdrop-filter: blur(24px) saturate(180%);
                  -webkit-backdrop-filter: blur(24px) saturate(180%);
                  border: 1px solid rgba(255,255,255,0.10);
                  box-shadow: 0 16px 48px rgba(0,0,0,0.65), 0 4px 12px rgba(0,0,0,0.4);">
        <!-- Spinner -->
        <div class="relative w-[18px] h-[18px] flex-shrink-0">
          <div class="absolute inset-0 rounded-full"
               style="border: 2px solid rgba(255,255,255,0.08);"></div>
          <div class="absolute inset-0 rounded-full animate-spin"
               style="border: 2px solid transparent; border-top-color: #e74c3c;"></div>
        </div>
        <span style="font-size: 0.875rem; font-weight: 500; color: rgba(255,255,255,0.9); letter-spacing: -0.01em;">
          {{ loadingState.message || 'Carregando...' }}
        </span>
      </div>
    </div>
  `
})
export class LoadingComponent {
  @Input() loadingState: LoadingState = { isLoading: false };
}
