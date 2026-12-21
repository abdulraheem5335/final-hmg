// Shared behaviour for the pop-ups, which are native <dialog> elements: the
// browser keeps focus inside, closes them on Escape and puts focus back on
// the button that opened them.

/** Wires the close buttons and closing by a click on the area around it. */
export function initDialog(dialog) {
  dialog.querySelectorAll('[data-modal-close]').forEach((btn) => btn.addEventListener('click', () => dialog.close()));

  // Both ends of the click must be outside, so selecting text in a field and
  // letting go outside the pop-up does not close it.
  let pressedOutside = false;
  dialog.addEventListener('pointerdown', (e) => { pressedOutside = e.target === dialog; });
  dialog.addEventListener('click', (e) => { if (pressedOutside && e.target === dialog) dialog.close(); });
}

export function openDialog(dialog) {
  if (!dialog.open) dialog.showModal();
  dialog.querySelector('.modal__body').scrollTop = 0;
}
