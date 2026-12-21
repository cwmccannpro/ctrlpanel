const glassControls = [
  '.btn', '.nav-item', '.nav-subitem[href]', '.nav-folder-header', '.settings-rail a', '.segmented > :is(button,a)', '.topbar-search', '.account-photo',
  '.bubble', '.bubble-menu a', '.bubble-menu button', '.account-options a',
  '.account-options button', '.kanban-card', '.kanban-add', '.theme-card', '.pstrip-pill', '.dash2-tool',
  '.plan-row', '.dash2-task', '.inbox-row', '.widget-choice', '.crm-sheet-tab', '.dash2-check', '.widget-fold',
  '.widget-groups button', '.list-row[href]', '.kb-tree-note', '.kb-tree-folder-main', '.fitness-day', '.nutrient-box',
  '.project-service-row', '.plan-snap', '.plan-check',
].join(',');

// Let the preview settle into the final slot, including a cancelled drag
// returning to its origin. DnD Kit keeps ownership of the transform.
export function settleDrag({ active, dragOverlay }) {
  const { node, rect } = dragOverlay;
  if (!node.animate || !getComputedStyle(node).getPropertyValue('--lens') ||
      matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const x = active.rect.left - rect.left;
  const y = active.rect.top - rect.top;
  return node.animate([
    { translate: '0 0', opacity: 1 },
    { translate: `${x}px ${y}px`, opacity: 0 },
  ], { duration: 210, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'forwards' }).finished.catch(() => {});
}

// Keep the glint local to the hovered control. No React rerenders, document
// scans or ongoing animation loop while the pointer is idle.
export function trackGlassLight(event) {
  if (event.buttons || event.pointerType !== 'mouse') return;
  const control = event.target.closest?.(glassControls);
  if (!control || control.matches(':disabled, [aria-disabled=true]')) return;
  if (!control.hasAttribute('data-glint')) {
    if (!matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches ||
        !getComputedStyle(control).getPropertyValue('--lens')) return;
    control.setAttribute('data-glint', '');
    control.addEventListener('pointerleave', () => {
      control.removeAttribute('data-glint');
      control.style.removeProperty('--glint');
    }, { once: true });
  }
  const rect = control.getBoundingClientRect();
  control.style.setProperty('--glint', `${event.clientX - rect.left}px ${event.clientY - rect.top}px`);
}

// Move only the selected glass pill. Its label and hit target stay put.
function glideSelection(control) {
  if (!window.KeyframeEffect || !('pseudoElement' in KeyframeEffect.prototype)) return;
  const target = control.closest('.segmented > button, .health-jump > a, .settings-rail > a, .nav-item, .bubble');
  const group = target?.closest('.segmented, .settings-rail, .sidebar, .bubble-list');
  const previous = group?.querySelector('.segmented > .active, .health-jump > [aria-current], .settings-rail > [aria-current], .nav-item.active, .bubble.current');
  if (!previous || target === previous) return;
  const from = previous.getBoundingClientRect();
  requestAnimationFrame(() => {
    if (!target.isConnected || !target.matches('.active, .current, [aria-current]')) return;
    const to = target.getBoundingClientRect();
    if (!from.width || !to.width || !to.height) return;
    const x = from.left - to.left + (from.width - to.width) / 2;
    const y = from.top - to.top + (from.height - to.height) / 2;
    target.animate([
      { transform: `translate(${x}px,${y}px) scale(${from.width / to.width},${from.height / to.height})` },
      { transform: Math.abs(x) > Math.abs(y) ? 'scale(1.07,.96)' : 'scale(.98,1.08)', offset: .68 },
      { transform: 'none' },
    ], { pseudoElement: '::after', duration: 310, easing: 'cubic-bezier(.2,.7,.25,1)' });
  });
}

/* Small, shared acknowledgements for click, tap and keyboard activation.
   Use individual scale so positioned controls and drag transforms stay intact. */
export function acknowledgeAction(event) {
  const control = event.target.closest?.('button, a[href], [role="button"], [role="checkbox"], [role="tab"], summary');
  if (!control || control.matches(':disabled, [aria-disabled=true], [draggable=true], [aria-pressed=true][aria-roledescription]')) return;
  if (!control.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  // Send a short highlight across glass controls without adding an overlay
  // or changing the transform used for dragging and positioning.
  if (control.closest('.has-glass') && getComputedStyle(control).getPropertyValue('--lens')) {
    glideSelection(control);
    control.animate([
      { boxShadow: 'inset 0 0 0 0 var(--accent-glow)' },
      { boxShadow: 'inset 0 2px 6px var(--accent-glow), 0 0 0 2px var(--accent-dim)', offset: .3 },
      { boxShadow: 'inset 0 0 0 transparent, 0 0 0 6px transparent' },
    ], { duration: 340, easing: 'ease-out', composite: 'add' });
  }
  const icon = control.querySelector(':scope > .ti, :scope > svg');
  const target = icon || control;
  if (!icon && target.offsetWidth > 280) return;
  const amount = icon ? .84 : .974;
  const start = getComputedStyle(target).scale;
  const base = start === 'none' ? 1 : parseFloat(start);
  target.animate([
    { scale: base },
    { scale: amount, offset: .24 },
    { scale: icon ? 1.055 : 1.005, offset: .7 },
    { scale: 1 },
  ], { duration: 215, easing: 'ease-out' });
}
