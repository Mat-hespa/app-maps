import { Component, inject } from '@angular/core';
import { UiService } from './ui.service';

@Component({
  selector: 'app-ui-host',
  standalone: true,
  template: `
    <div class="toasts">
      @for (t of ui.toasts(); track t.id) {
        <div class="toast" [class.error]="t.kind === 'error'">
          <span class="dot"></span>{{ t.text }}
        </div>
      }
    </div>

    @if (ui.confirmRequest(); as req) {
      <div class="backdrop" (click)="req.resolve(false)">
        <div class="dialog" (click)="$event.stopPropagation()" role="alertdialog" aria-modal="true">
          <h3>{{ req.title }}</h3>
          @if (req.text) { <p>{{ req.text }}</p> }
          <div class="actions">
            <button class="ghost" (click)="req.resolve(false)">Cancelar</button>
            <button class="primary" [class.danger]="req.danger" (click)="req.resolve(true)">
              {{ req.confirmLabel || 'Confirmar' }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [`
    .toasts { position: fixed; left: 0; right: 0; top: calc(14px + env(safe-area-inset-top)); z-index: 10000;
      display: flex; flex-direction: column; align-items: center; gap: 8px; pointer-events: none; }
    .toast { display: flex; align-items: center; gap: 10px; padding: 11px 16px; border-radius: 16px;
      background: rgba(22,22,34,0.96); border: 1px solid rgba(255,255,255,0.1); color: #fff; font-size: 14px;
      font-weight: 500; box-shadow: 0 16px 40px rgba(0,0,0,0.5); backdrop-filter: blur(20px);
      animation: drop .3s cubic-bezier(.2,.9,.3,1.2) both; max-width: calc(100vw - 32px); }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: #34d399; flex-shrink: 0; }
    .toast.error .dot { background: #f87171; }
    @keyframes drop { from { opacity: 0; transform: translateY(-12px) scale(.96); } }
    .backdrop { position: fixed; inset: 0; bottom: calc(0px - var(--app-gap, 0px)); z-index: 10001; background: rgba(0,0,0,0.55);
      backdrop-filter: blur(6px); display: grid; place-items: center; padding: 24px; animation: fade .2s both; }
    .dialog { width: 100%; max-width: 340px; background: #16161f; border: 1px solid rgba(255,255,255,0.1);
      border-radius: 24px; padding: 22px 20px 16px; box-shadow: 0 30px 80px rgba(0,0,0,0.6);
      animation: pop .25s cubic-bezier(.2,.9,.3,1.15) both; }
    h3 { margin: 0 0 6px; font-size: 17px; font-weight: 700; color: #fff; letter-spacing: -0.02em; }
    p { margin: 0; font-size: 14px; line-height: 1.45; color: rgba(255,255,255,0.55); }
    .actions { display: flex; gap: 10px; margin-top: 20px; }
    button { flex: 1; padding: 12px; border-radius: 14px; font-size: 15px; font-weight: 600; border: none; cursor: pointer; }
    .ghost { background: rgba(255,255,255,0.07); color: rgba(255,255,255,0.8); }
    .primary { background: #fff; color: #111; }
    .primary.danger { background: #ef4444; color: #fff; }
    @keyframes fade { from { opacity: 0; } }
    @keyframes pop { from { opacity: 0; transform: scale(.94); } }
  `]
})
export class UiHostComponent {
  ui = inject(UiService);
}
