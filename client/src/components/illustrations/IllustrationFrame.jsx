import { useLayoutEffect, useRef } from 'react';

const cache = new Map();
document.fonts.addEventListener('loading', () => cache.clear());

function sample(svg) {
  const group = svg.querySelector('[data-drawing]');
  const duration = parseFloat(getComputedStyle(svg).getPropertyValue('--scene-duration'));
  // Group bounds include the transforms of all descendants.
  const frames = Array.from({ length: 8 }, (_, i) => {
    svg.style.setProperty('--scene-delay', -i * duration / 8 + 's');
    return group.getBBox();
  });
  const x = Math.min(...frames.map(b => b.x));
  const y = Math.min(...frames.map(b => b.y));
  const width = Math.max(...frames.map(b => b.x + b.width)) - x;
  const height = Math.max(...frames.map(b => b.y + b.height)) - y;
  return { x, y, width, height, frames };
}

function apply(svg, { box, font }) {
  svg.setAttribute('viewBox', box.join(' '));
  svg.style.setProperty('--label-size', font + 'px');
}

function fit(svg) {
  // A paused copy preserves the live animation's phase and scrub position.
  const probe = svg.cloneNode(true);
  probe.classList.add('fit-probe');
  probe.setAttribute('aria-hidden', 'true');
  svg.after(probe);
  try {
    let font = 12;
    for (let pass = 0; pass < 10; pass++) {
      probe.style.setProperty('--label-size', font + 'px');
      const bounds = sample(probe);
      const { x, y, width, height } = bounds;
      const box = [x - 20, y - 20, width + 40, height + 40];
      apply(probe, { box, font });
      const minimum = 12.05 / probe.getScreenCTM().a;
      if (font >= minimum || pass === 9) return { box, bounds, font };
      font = minimum;
    }
  } finally {
    probe.remove();
  }
}

function report(svg, { bounds }, label) {
  const box = svg.viewBox.baseVal;
  const { x, y, width, height, frames } = bounds;
  const frame = svg.parentElement;
  const rect = frame.getBoundingClientRect();
  const matrix = svg.getScreenCTM();
  const center = new DOMPoint(x + width / 2, y + height / 2).matrixTransform(matrix);
  const dx = Math.abs((center.x - rect.left) / rect.width - .5) * 100;
  const dy = Math.abs((center.y - rect.top) / rect.height - .5) * 100;
  const fill = Math.max(width / rect.width, height / rect.height) * matrix.a * 100;
  const overflow = frames.some(b => b.x < box.x || b.y < box.y ||
    b.x + b.width > box.x + box.width || b.y + b.height > box.y + box.height);
  const ok = dx <= 3 && dy <= 3 && fill >= 80 && !overflow;
  const message = 'x ' + dx.toFixed(1) + '% / y ' + dy.toFixed(1) + '% / fill ' + fill.toFixed(1) + '% / overflow ' + (overflow ? 'yes' : 'no');
  if (!ok) console.warn(label, message);
  frame.dataset.fit = message;
  const badge = frame.nextElementSibling;
  if (badge?.matches('.fit-report')) {
    badge.dataset.ok = String(ok);
    badge.textContent = message;
    const outline = svg.querySelector('.fit-outline');
    for (const key of ['x', 'y', 'width', 'height']) outline.setAttribute(key, bounds[key]);
  }
}

function useAutoViewBox(label) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const svg = ref.current;
    const root = svg.closest('[data-reduced]') ?? svg;
    function update() {
      if (!svg.isConnected) return;
      const { width, height } = svg.getBoundingClientRect();
      if (!width || !height) return;
      const key = [label, width, height, root.dataset.reduced].join('|');
      const result = (document.fonts.status === 'loaded' && cache.get(key)) || fit(svg);
      if (document.fonts.status === 'loaded') {
        if (cache.size >= 128) cache.delete(cache.keys().next().value);
        cache.set(key, result);
      }
      apply(svg, result);
      if (import.meta.env.DEV) report(svg, result, label);
    }
    const observer = new ResizeObserver(update);
    observer.observe(svg);
    const motion = new MutationObserver(update);
    motion.observe(root, { attributes: true, attributeFilter: ['data-reduced'] });
    document.fonts.ready.then(update);
    document.fonts.addEventListener('loadingdone', update);
    update();
    return () => {
      observer.disconnect();
      motion.disconnect();
      document.fonts.removeEventListener('loadingdone', update);
    };
  }, [label]);
  return ref;
}

export default function IllustrationFrame({ label, children, ratio = '4 / 3' }) {
  const ref = useAutoViewBox(label);
  const gallery = import.meta.env.DEV && location.pathname === '/design/illustrations';
  return <>
    <div className="illustration-frame" style={{ aspectRatio: ratio }}>
      <svg ref={ref} width="100%" height="100%" role="img" aria-label={label} preserveAspectRatio="xMidYMid meet">
        <defs><marker id="iso-arrow" refX="8" refY="5" markerWidth="10" markerHeight="10" orient="auto"><path d="M0 0 10 5 0 10z" className="iso-arrowhead"/></marker></defs>
        <g data-drawing="">{children}</g>
        {gallery && <rect className="fit-outline"/>}
      </svg>
    </div>
    {gallery && <output className="fit-report"/>}
  </>;
}
