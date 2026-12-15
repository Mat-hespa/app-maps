import { Component, Input } from '@angular/core';
import { LoadingState } from '../services/loading.service';

/** Aviso de "salvando/removendo", no mesmo lugar e estilo dos toasts. */
@Component({
  selector: 'app-loading',
  standalone: true,
  template: `
    @if (loadingState.isLoading) {
      <div class="wrap" role="status">
        <div class="pill">
          <span class="pin">
            <svg viewBox="0 0 24 24"><path d="M12 21s-7-4.6-9.3-9C1.2 8.9 3 5 6.7 5c2 0 3.4 1.1 4.3 2.4h2C13.9 6.1 15.3 5 17.3 5 21 5 22.8 8.9 21.3 12 19 16.4 12 21 12 21z" /></svg>
          </span>
          {{ loadingState.message || 'Carregando…' }}
        </div>
      </div>
    }
  `,
  styles: [`
    .wrap { position: fixed; left: 0; right: 0; top: calc(14px + env(safe-area-inset-top)); z-index: 9999;
      display: flex; justify-content: center; pointer-events: none; }
    /* o atraso evita piscar quando a resposta é imediata */
    .pill { display: flex; align-items: center; gap: 10px; padding: 8px 16px 8px 9px; border-radius: 16px;
      background: rgba(22,22,34,0.96); border: 1px solid rgba(255,255,255,0.1); color: #fff; font-size: 14px;
      font-weight: 500; box-shadow: 0 16px 40px rgba(0,0,0,0.5); animation: drop .3s .15s ease both; }
    .pin { width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center;
      background: linear-gradient(135deg, #ff7b7b, #e0443a); animation: beat 1s ease-in-out infinite; }
    svg { width: 13px; height: 13px; fill: #fff; }
    @keyframes drop { from { opacity: 0; transform: translateY(-12px); } }
    @keyframes beat { 50% { transform: scale(.84); } }
    @media (prefers-reduced-motion: reduce) { .pin { animation: none; } }
  `]
})
export class LoadingComponent {
  @Input() loadingState: LoadingState = { isLoading: false };
}
