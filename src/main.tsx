import { render } from 'preact';
import { App } from './ui/app.tsx';
import './ui/styles.css';

/** Gắn game vào thẻ <div id="santa-run" data-api="…">. */
function mount(): void {
  const el = document.getElementById('santa-run');
  if (!el || el.dataset.mounted) return;
  el.dataset.mounted = '1';
  el.classList.add('sr-root');
  render(<App dataApi={el.dataset.api} />, el);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
else mount();
