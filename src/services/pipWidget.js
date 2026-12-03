/**
 * Physio Hack — Layered Floating Picture-in-Picture (PiP) Mini-Widget Controller
 * Priority chain:
 * 1. Document Picture-in-Picture API (interactive native always-on-top mini-window with 1-click Reset)
 * 2. Canvas-Stream Video Picture-in-Picture API (cross-browser desktop floating video HUD at 2 FPS)
 * 3. Graceful In-App Floating Mini-Dock fallback (zero dead clicks in iframes/restricted browsers)
 */

const CANVAS_W = 360;
const CANVAS_H = 160;

class PipWidgetController {
  constructor() {
    this.mode = 'off'; // 'off' | 'document' | 'video' | 'dock'
    this.docPipWindow = null;
    this.canvasEl = null;
    this.videoEl = null;
    this.stream = null;
    this.onResetCallback = null;
    this.onCloseCallback = null;
    this.lastPayload = null;
  }

  getActiveMode() {
    return this.mode;
  }

  isExternalPipSupported() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return false;
    const hasDocPip = Boolean(window.documentPictureInPicture?.requestWindow);
    const hasVideoPip = Boolean(
      document.pictureInPictureEnabled &&
      typeof HTMLVideoElement !== 'undefined' &&
      typeof HTMLVideoElement.prototype.requestPictureInPicture === 'function'
    );
    return hasDocPip || hasVideoPip;
  }

  /**
   * Open the highest-capability Floating PiP window supported by the current browser/iframe context.
   * Always resolves with `{ mode: 'document' | 'video' | 'dock' }` so there are zero dead clicks.
   */
  async open(initialPayload = {}, { onReset = null, onClose = null } = {}) {
    this.onResetCallback = onReset;
    this.onCloseCallback = onClose;
    this.lastPayload = initialPayload;

    // Close any prior external window cleanly first
    if (this.mode !== 'off') {
      await this.close({ notify: false });
    }

    // Tier 1: Document Picture-in-Picture (interactive buttons + crisp vector typography)
    if (typeof window !== 'undefined' && window.documentPictureInPicture?.requestWindow) {
      try {
        const pipWin = await window.documentPictureInPicture.requestWindow({
          width: 320,
          height: 158,
        });
        this.docPipWindow = pipWin;
        this.mode = 'document';
        this.setupDocumentPip(pipWin, initialPayload);
        pipWin.addEventListener('pagehide', () => {
          if (this.docPipWindow === pipWin) {
            this.docPipWindow = null;
            this.mode = 'off';
            if (typeof this.onCloseCallback === 'function') {
              this.onCloseCallback();
            }
          }
        });
        return { mode: 'document' };
      } catch {
        // Fall through to Video PiP or in-app dock (common inside cross-origin iframes)
      }
    }

    // Tier 2: Canvas-Stream Video Picture-in-Picture
    if (
      typeof document !== 'undefined' &&
      document.pictureInPictureEnabled &&
      typeof HTMLCanvasElement !== 'undefined' &&
      typeof HTMLCanvasElement.prototype.captureStream === 'function'
    ) {
      try {
        this.ensureCanvasAndVideo();
        this.drawCanvasFrame(initialPayload);
        await this.videoEl.play();
        await this.videoEl.requestPictureInPicture();
        this.mode = 'video';
        return { mode: 'video' };
      } catch {
        this.cleanupVideoPip();
      }
    }

    // Tier 3: Reliable In-App Floating Mini-Dock
    this.mode = 'dock';
    return { mode: 'dock' };
  }

  setupDocumentPip(pipWin, payload) {
    const doc = pipWin.document;
    doc.title = 'Physio Hack · Posture & Eye Co-Pilot';
    doc.body.style.margin = '0';
    doc.body.style.fontFamily = "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif";
    doc.body.style.background = '#0E171C';
    doc.body.style.color = '#F1F5F9';
    doc.body.style.overflow = 'hidden';

    doc.body.innerHTML = `
      <div id="pd-pip-root" style="box-sizing:border-box;height:100vh;padding:12px 14px;display:flex;flex-direction:column;justify-content:space-between;background:#0E171C;color:#F1F5F9;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <div style="min-width:0;">
            <div style="font-size:10px;color:#94A3B8;letter-spacing:0.04em;">PHYSIO HACK CO-PILOT</div>
            <div id="pd-pip-status" style="font-size:14px;font-weight:700;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Aligned</div>
          </div>
          <div id="pd-pip-score" style="font-family:ui-monospace,SFMono-Regular,monospace;font-size:20px;font-weight:700;color:#34D399;">100%</div>
        </div>
        <div style="height:5px;border-radius:999px;background:#1E293B;overflow:hidden;">
          <div id="pd-pip-bar" style="height:100%;width:100%;background:#10B981;transition:width 180ms ease;"></div>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px;color:#CBD5E1;font-variant-numeric:tabular-nums;">
          <span id="pd-pip-meta" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Main Desk · Eye 20:00</span>
          <button id="pd-pip-reset" type="button" style="flex-shrink:0;padding:5px 10px;border-radius:8px;border:1px solid rgba(52,211,153,0.45);background:#059669;color:#FFFFFF;font-size:11px;font-weight:600;cursor:pointer;">10s Reset</button>
        </div>
      </div>
    `;

    const resetBtn = doc.getElementById('pd-pip-reset');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        if (typeof window !== 'undefined' && typeof window.focus === 'function') {
          window.focus();
        }
        if (typeof this.onResetCallback === 'function') {
          this.onResetCallback();
        }
      });
    }

    this.updateDocumentPip(payload);
  }

  updateDocumentPip(payload = {}) {
    if (!this.docPipWindow || this.docPipWindow.closed) return;
    const doc = this.docPipWindow.document;
    const score = Math.max(0, Math.min(100, Math.round(Number(payload.alignmentScore ?? 100))));
    const toneColor =
      payload.severity === 'strain'
        ? '#FB7185'
        : payload.severity === 'mild'
          ? '#FBBF24'
          : '#34D399';
    const statusEl = doc.getElementById('pd-pip-status');
    const scoreEl = doc.getElementById('pd-pip-score');
    const barEl = doc.getElementById('pd-pip-bar');
    const metaEl = doc.getElementById('pd-pip-meta');
    const resetBtn = doc.getElementById('pd-pip-reset');

    if (statusEl) {
      statusEl.textContent = payload.statusText || 'Aligned';
      statusEl.style.color = toneColor;
    }
    if (scoreEl) {
      scoreEl.textContent = `${score}%`;
      scoreEl.style.color = toneColor;
    }
    if (barEl) {
      barEl.style.width = `${score}%`;
      barEl.style.background = toneColor;
    }
    if (metaEl) {
      const parts = [payload.deskName || 'Desk'];
      if (payload.eyeCountdown) parts.push(`Eye ${payload.eyeCountdown}`);
      if (typeof payload.blinkRatePerMin === 'number') parts.push(`${payload.blinkRatePerMin}/m`);
      metaEl.textContent = parts.join(' · ');
    }
    if (resetBtn && payload.resetLabel) {
      resetBtn.textContent = payload.resetLabel;
    }
  }

  ensureCanvasAndVideo() {
    if (!this.canvasEl) {
      this.canvasEl = document.createElement('canvas');
      this.canvasEl.width = CANVAS_W;
      this.canvasEl.height = CANVAS_H;
    }
    if (!this.videoEl) {
      this.videoEl = document.createElement('video');
      this.videoEl.muted = true;
      this.videoEl.playsInline = true;
      this.videoEl.style.position = 'fixed';
      this.videoEl.style.width = '1px';
      this.videoEl.style.height = '1px';
      this.videoEl.style.opacity = '0';
      this.videoEl.style.pointerEvents = 'none';
      this.videoEl.addEventListener('leavepictureinpicture', () => {
        if (this.mode === 'video') {
          this.cleanupVideoPip();
          this.mode = 'off';
          if (typeof this.onCloseCallback === 'function') {
            this.onCloseCallback();
          }
        }
      });
      document.body.appendChild(this.videoEl);
    }
    if (!this.stream) {
      this.stream = this.canvasEl.captureStream(2);
      this.videoEl.srcObject = this.stream;
    }
  }

  drawCanvasFrame(payload = {}) {
    if (!this.canvasEl) return;
    const ctx = this.canvasEl.getContext('2d');
    if (!ctx) return;

    const score = Math.max(0, Math.min(100, Math.round(Number(payload.alignmentScore ?? 100))));
    const toneColor =
      payload.severity === 'strain'
        ? '#FB7185'
        : payload.severity === 'mild'
          ? '#FBBF24'
          : '#34D399';

    ctx.fillStyle = '#0E171C';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Subtle hairline border
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, CANVAS_W - 2, CANVAS_H - 2);

    // Header label
    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.fillText('PHYSIO HACK · CO-PILOT', 18, 28);

    // Alignment Score
    ctx.fillStyle = toneColor;
    ctx.font = '700 30px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${score}%`, CANVAS_W - 18, 42);
    ctx.textAlign = 'left';

    // Live Status Text
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '700 18px system-ui, -apple-system, sans-serif';
    ctx.fillText(String(payload.statusText || 'Aligned').slice(0, 24), 18, 62);

    // Progress Track
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(18, 82, CANVAS_W - 36, 10);
    ctx.fillStyle = toneColor;
    ctx.fillRect(18, 82, Math.round(((CANVAS_W - 36) * score) / 100), 10);

    // Bottom Metadata Row
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '500 13px ui-monospace, SFMono-Regular, monospace';
    const metaParts = [String(payload.deskName || 'Desk').slice(0, 16)];
    if (payload.eyeCountdown) metaParts.push(`Eye ${payload.eyeCountdown}`);
    if (typeof payload.blinkRatePerMin === 'number') metaParts.push(`Blink ${payload.blinkRatePerMin}/m`);
    ctx.fillText(metaParts.join(' · '), 18, 126);
  }

  update(payload = {}) {
    this.lastPayload = payload;
    if (this.mode === 'document') {
      this.updateDocumentPip(payload);
    } else if (this.mode === 'video') {
      this.drawCanvasFrame(payload);
    }
  }

  cleanupVideoPip() {
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.videoEl) {
      this.videoEl.srcObject = null;
      if (this.videoEl.parentNode) {
        this.videoEl.parentNode.removeChild(this.videoEl);
      }
      this.videoEl = null;
    }
  }

  async close({ notify = true } = {}) {
    const prevMode = this.mode;
    this.mode = 'off';

    if (this.docPipWindow && !this.docPipWindow.closed) {
      try {
        this.docPipWindow.close();
      } catch {
        // Ignore close errors
      }
    }
    this.docPipWindow = null;

    if (typeof document !== 'undefined' && document.pictureInPictureElement) {
      try {
        await document.exitPictureInPicture();
      } catch {
        // Ignore exit errors
      }
    }
    this.cleanupVideoPip();

    if (notify && prevMode !== 'off' && typeof this.onCloseCallback === 'function') {
      this.onCloseCallback();
    }
  }
}

export const pipWidget = new PipWidgetController();
