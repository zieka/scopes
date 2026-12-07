/** Copies text; resolves false when every method is blocked. Never throws. */
export async function copyText(text: string): Promise<boolean> {
  // NOTE: execCommand goes first. DevTools panels block the async Clipboard API by permissions policy.
  if (copyWithExecCommand(text)) return true;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function copyWithExecCommand(text: string): boolean {
  const focused = document.activeElement;
  let field: HTMLTextAreaElement | undefined;
  try {
    field = document.createElement('textarea');
    field.value = text;
    field.readOnly = true;
    field.style.position = 'fixed';
    field.style.left = '-9999px';
    document.body.appendChild(field);
    field.select();
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    field?.remove();
    if (focused instanceof HTMLElement) focused.focus();
  }
}
