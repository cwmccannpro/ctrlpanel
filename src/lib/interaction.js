/* Small, shared acknowledgements for click, tap and keyboard activation.
   Use individual scale so positioned controls and drag transforms stay intact. */
export function acknowledgeAction(event) {
  const control = event.target.closest?.('button, a[href], [role="button"], [role="checkbox"], [role="tab"], summary');
  if (!control || control.matches(':disabled, [aria-disabled=true], [draggable=true], [aria-pressed=true][aria-roledescription]')) return;
  if (!control.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  // Send a short highlight across glass controls without adding an overlay
  // or changing the transform used for dragging and positioning.
  if (control.matches('.btn--accent, .segmented > button, .plan-snap, .plan-check, .account-photo') &&
      control.closest('.has-glass') && !matchMedia('(prefers-reduced-transparency: reduce), (forced-colors: active)').matches) {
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
