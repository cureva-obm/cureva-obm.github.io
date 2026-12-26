// QR-код и ссылка на сайт. На своём хостинге адрес берётся из строки браузера, в claude.ai страница лежит во фрейме, поэтому там он записан в STORE.url.
import { STORE, touch } from './data.js';
export const address = () => window.claude?.use ? STORE.url : location.origin + location.pathname.replace(/index\.html$/, '');
export function share() {
  const box = document.getElementById('qr'), btn = document.getElementById('copyLink'), say = document.getElementById('copySay'); if (!box) return;
  const draw = async () => {
    const { default: qrcode } = await import('../lib/qrcode.js'), q = qrcode(0, 'M'); q.addData(address()); q.make(); const n = q.getModuleCount(); let d = '';
    for (let y = 0; y < n; y++) for (let x = 0, w = 0; x <= n; x++) if (x < n && q.isDark(y, x)) w++; else if (w) { d += `M${x - w} ${y}h${w}v1h-${w}z`; w = 0; }
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', `-4 -4 ${n + 8} ${n + 8}`); s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'QR-код со ссылкой на сайт'); s.setAttribute('shape-rendering', 'crispEdges'); p.setAttribute('d', d); s.append(p); box.replaceChildren(s);
  };
  new IntersectionObserver((E, o) => { if (E.some(e => e.isIntersecting)) { o.disconnect(); draw().catch(() => { box.hidden = true; }); } }, { rootMargin: '100% 0px' }).observe(box);
  if (touch) { document.getElementById('passTitle').textContent = 'Поделитесь сайтом'; document.getElementById('passText').textContent = 'Другой телефон откроет его, если навести камеру на этот код.'; }
  btn.textContent = touch ? 'Поделиться ссылкой' : 'Скопировать ссылку';
  btn.onclick = async () => {
    const url = address(); if (touch && navigator.share) try { await navigator.share({ title: document.title, url }); return; } catch (e) { if (e.name === 'AbortError') return; } // во фрейме системное меню запрещено: копируем
    try { await navigator.clipboard.writeText(url); say.textContent = 'Ссылка скопирована'; } catch { say.textContent = url; }
  };
}
