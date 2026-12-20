export function showToast(message, tone = 'success') {
  window.dispatchEvent(new CustomEvent('vigil:toast', { detail: { message, tone } }));
}
