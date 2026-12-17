import { GAME_CONFIG } from '../../shared/game.config.ts';
import { boxesForCandies, nextMilestone } from '../../shared/rules.ts';
import { LOGO_URL } from '../config/images.ts';
import { vi } from '../i18n/vi.ts';
import { HEART_PATH } from './icons.tsx';

const LIVES = GAME_CONFIG.collision.lives;
const TOP = GAME_CONFIG.milestones[GAME_CONFIG.milestones.length - 1].candies;

/**
 * HUD cập nhật DOM trực tiếp, không qua Preact: chỉ ghi khi giá trị đổi,
 * và mọi hiệu ứng chỉ dùng transform/opacity nên trình duyệt không phải tính lại layout lúc đang chạy.
 */
export class Hud {
  readonly el: HTMLElement;
  private num: HTMLElement;
  private next: HTMLElement;
  private bar: HTMLElement;
  private time: HTMLElement;
  private counter: HTMLElement;
  private clock: HTMLElement;
  private toast: HTMLElement;
  private toastTitle: HTMLElement;
  private toastSub: HTMLElement;
  private plus: HTMLElement;
  private flash: HTMLElement;
  private count: HTMLElement;
  private ticks: HTMLElement[];
  private livesBox: HTMLElement;
  private hearts: HTMLElement[];
  private livesShown = LIVES;
  private lastNext: number | null = -1;

  constructor(onPause: () => void) {
    const el = (this.el = document.createElement('div'));
    el.className = 'sr-hud';
    el.hidden = true;
    const ticks = GAME_CONFIG.milestones.map((m) => `<i style="left:${(m.candies / TOP) * 100}%"></i>`).join('');
    // Hai lớp tim chồng nhau: viền mờ ở dưới, tim đỏ ở trên. Mất mạng chỉ đổi transform/opacity của lớp trên.
    const heart = `<span><svg viewBox="0 0 28 26"><path d="${HEART_PATH}" fill="rgb(255 255 255 / .16)" stroke="rgb(255 255 255 / .55)" stroke-width="2"/></svg><svg viewBox="0 0 28 26" data-heart><path d="${HEART_PATH}" fill="#ef3147" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg></span>`;
    el.innerHTML = `
      <div class="sr-hud-top">
        <div class="sr-lives" role="img"${LIVES > 0 ? '' : ' hidden'}>${heart.repeat(LIVES)}</div>
        ${LOGO_URL ? `<img class="sr-hud-logo" src="${LOGO_URL}" alt="${vi.title.by}">` : ''}
        <div class="sr-counter">
          <div class="sr-counter-row">
            <svg viewBox="0 0 40 28" aria-hidden="true"><path d="M11 14 1 5q3 9 0 18zM29 14l10-9q-3 9 0 18z" fill="#ff9aa8" stroke="#8b1e30" stroke-width="1.6"/><circle cx="20" cy="14" r="11" fill="#fff" stroke="#8b1e30" stroke-width="1.6"/><path d="M20 3.6A10.4 10.4 0 0 1 30.4 14H20zM20 24.4A10.4 10.4 0 0 1 9.6 14H20z" fill="#ef3147"/></svg>
            <b data-n>0</b><span>${vi.hud.candies}</span><em data-next></em>
          </div>
          <div class="sr-track"><div class="sr-track-fill" data-bar></div>${ticks}</div>
        </div>
        <div class="sr-hud-right">
          <div class="sr-clock" role="timer" aria-label="${vi.hud.timeLabel}"><b data-time></b></div>
          <button class="sr-round sr-pause" type="button" aria-label="${vi.hud.pause}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" fill="currentColor"/></svg></button>
        </div>
      </div>
      <div class="sr-toast" role="status"><b></b><span></span></div>
      <div class="sr-plus" aria-hidden="true">${vi.hud.badge}</div>
      <div class="sr-hitflash" aria-hidden="true"></div>
      <div class="sr-count" aria-live="assertive"></div>`;
    const q = <T extends HTMLElement>(s: string): T => el.querySelector<T>(s)!;
    this.num = q('[data-n]'); this.next = q('[data-next]'); this.bar = q('[data-bar]'); this.time = q('[data-time]');
    this.counter = q('.sr-counter'); this.clock = q('.sr-clock');
    this.toast = q('.sr-toast'); this.toastTitle = q('.sr-toast b'); this.toastSub = q('.sr-toast span');
    this.plus = q('.sr-plus'); this.flash = q('.sr-hitflash'); this.count = q('.sr-count');
    this.ticks = [...el.querySelectorAll<HTMLElement>('.sr-track i')];
    this.livesBox = q('.sr-lives');
    this.hearts = [...el.querySelectorAll<HTMLElement>('[data-heart]')];
    const btn = q<HTMLButtonElement>('.sr-pause');
    btn.addEventListener('click', onPause);
    // Vuốt bắt đầu từ nút tạm dừng không được tính là thao tác chơi
    btn.addEventListener('pointerdown', (e) => e.stopPropagation());
  }

  /**
   * Vẽ thử mọi thành phần một lần (gần như trong suốt) khi còn ở màn tải.
   * Nếu không, trình duyệt chỉ biên dịch gradient/viền chữ ở lần hiện đầu tiên,
   * gây khựng 50–150 ms đúng lúc nhặt viên kẹo đầu, đạt mốc đầu và nhặt huy hiệu đầu.
   */
  async prewarm(): Promise<void> {
    const parts = [this.toast, this.plus, this.count, this.flash];
    this.toastTitle.textContent = vi.hud.milestone(250);
    this.toastSub.textContent = vi.hud.milestoneBoxes(3);
    this.count.textContent = `3210 ${vi.hud.go} ${vi.hud.finish}`;
    this.num.textContent = '0123456789';
    this.bar.style.transform = 'none';
    this.ticks[0].classList.add('on');
    this.clock.classList.add('low');
    for (const p of parts) p.style.opacity = '1';
    this.el.classList.add('warm');
    this.el.hidden = false;
    for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r));
    // Chạy thử cả hiệu ứng: Chrome vẽ lại chữ ở tỷ lệ phóng to nhất của animation
    this.badge();
    this.milestone(GAME_CONFIG.milestones[0].candies);
    this.hit();
    this.lives(0);
    this.bigText(`3210 ${vi.hud.go} ${vi.hud.finish}`, 400);
    await new Promise((r) => setTimeout(r, 260));
    for (const a of this.running.values()) a.cancel();
    this.el.hidden = true;
    this.el.classList.remove('warm');
    for (const p of parts) p.style.opacity = '';
    this.count.textContent = '';
    this.lives(LIVES);
    this.clock.classList.remove('low');
    this.ticks[0].classList.remove('on');
    this.candies(0);
  }

  show(on: boolean): void { this.el.hidden = !on; }

  candies(n: number): void {
    this.num.textContent = String(n);
    this.bar.style.transform = `scaleX(${Math.min(1, n / TOP)})`;
    const next = nextMilestone(n);
    if (next !== this.lastNext) {
      this.lastNext = next;
      this.next.textContent = next === null ? vi.hud.allDone : vi.hud.next(next);
      GAME_CONFIG.milestones.forEach((m, i) => this.ticks[i].classList.toggle('on', n >= m.candies));
    }
    if (n > 0) this.play(this.num, [{ transform: 'scale(1.28)' }, { transform: 'scale(1)' }], 160);
  }

  seconds(s: number): void {
    this.time.textContent = String(s);
    this.clock.classList.toggle('low', s <= 10);
    if (s <= 10) this.play(this.clock, [{ transform: 'scale(1.16)' }, { transform: 'scale(1)' }], 260);
  }

  milestone(n: number): void {
    this.toastTitle.textContent = vi.hud.milestone(n);
    this.toastSub.textContent = vi.hud.milestoneBoxes(boxesForCandies(n));
    this.play(this.toast, [
      { opacity: 0, transform: 'translate(-50%, -14px) scale(0.85)' },
      { opacity: 1, transform: 'translate(-50%, 0) scale(1.04)', offset: 0.12 },
      { opacity: 1, transform: 'translate(-50%, 0) scale(1)', offset: 0.85 },
      { opacity: 0, transform: 'translate(-50%, -10px) scale(0.98)' },
    ], 1900);
  }

  badge(): void {
    this.play(this.plus, [
      { opacity: 0, transform: 'translate(-50%, 30px) scale(0.5)' },
      { opacity: 1, transform: 'translate(-50%, 0) scale(1.15)', offset: 0.2 },
      { opacity: 1, transform: 'translate(-50%, -14px) scale(1)', offset: 0.65 },
      { opacity: 0, transform: 'translate(-50%, -70px) scale(0.9)' },
    ], 1100);
    this.play(this.counter, [{ transform: 'scale(1.07)' }, { transform: 'scale(1)' }], 320);
  }

  hit(): void { this.play(this.flash, [{ opacity: 0.75 }, { opacity: 0 }], 420); }

  /** Tim mất dần từ phải sang trái. */
  lives(left: number): void {
    this.hearts.forEach((h, i) => {
      const on = i < left;
      h.style.opacity = on ? '1' : '0';
      if (!on && i < this.livesShown) {
        this.play(h, [
          { opacity: 1, transform: 'scale(1)' }, { opacity: 1, transform: 'scale(1.55)', offset: 0.3 },
          { opacity: 0, transform: 'translateY(16px) scale(0.5) rotate(-24deg)' },
        ], 620);
      } else if (on) this.running.get(h)?.cancel();
    });
    if (left > 0 && left < this.livesShown) this.play(this.livesBox, [{ transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-3px)' }, { transform: 'none' }], 320);
    this.livesShown = left;
    this.livesBox.setAttribute('aria-label', vi.hud.lives(left));
  }

  bigText(text: string, ms: number): void {
    this.count.textContent = text;
    this.play(this.count, [
      { opacity: 0, transform: 'translate(-50%, -50%) scale(1.7)' },
      { opacity: 1, transform: 'translate(-50%, -50%) scale(1)', offset: 0.3 },
      { opacity: 1, transform: 'translate(-50%, -50%) scale(1)', offset: 0.75 },
      { opacity: 0, transform: 'translate(-50%, -50%) scale(0.8)' },
    ], ms);
  }

  private running = new Map<HTMLElement, Animation>();
  private play(el: HTMLElement, frames: Keyframe[], duration: number): void {
    this.running.get(el)?.cancel();
    this.running.set(el, el.animate(frames, { duration, easing: 'cubic-bezier(.2,.8,.3,1)' }));
  }
}
