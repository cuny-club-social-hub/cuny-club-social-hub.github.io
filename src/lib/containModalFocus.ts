// React 19 callback ref. Keep the original backdrop clickable while disabling
// content underneath it, including for assistive technology and pointer users.
export function containModalFocus(dialog: HTMLDivElement | null) {
  if (!dialog) return;
  const opener = document.activeElement;
  const disabled: HTMLElement[] = [];
  for (let node: HTMLElement = dialog; node.parentElement; node = node.parentElement) {
    for (const sibling of Array.from(node.parentElement.children)) {
      if (sibling !== node && sibling instanceof HTMLElement && !sibling.inert) {
        sibling.inert = true;
        disabled.push(sibling);
      }
    }
    if (node.parentElement === document.body) break;
  }

  function controls() {
    return Array.from(dialog!.querySelectorAll<HTMLElement>(
      'a[href], button, input, select, textarea, video[controls], [tabindex], [contenteditable="true"]'
    )).filter(el => el.tabIndex >= 0 && !el.matches(':disabled') &&
      !el.closest('[inert]') && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
  }

  const initial = requestAnimationFrame(() => {
    if (!dialog.contains(document.activeElement)) controls()[0]?.focus();
  });
  const wrap = (event: KeyboardEvent) => {
    if (event.key !== 'Tab' || event.defaultPrevented || dialog.closest('[inert]')) return;
    const items = controls();
    const first = items[0];
    const last = items.at(-1);
    // Let the browser handle the video player's internal controls.
    if (!first || !last || document.activeElement instanceof HTMLVideoElement) return;
    if (!dialog.contains(document.activeElement) ||
        document.activeElement === (event.shiftKey ? first : last)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  };
  document.addEventListener('keydown', wrap);
  return () => {
    cancelAnimationFrame(initial);
    document.removeEventListener('keydown', wrap);
    for (const element of disabled) element.inert = false;
    if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
  };
}
