const probeLength = 60;

function squash(value: string): string {
  return value.replace(/\s+/g, ' ').trim().toLowerCase();
}

// After fill or type, the page read back must show the text. A page that does not show it proves
// Nothing either way, so the output says "NOT VERIFIED" and why, and never calls it a failure.
export function typedNotice(action: string, typed: string | undefined, pageText: string): string {
  if (action !== 'fill' && action !== 'type') return '';
  const probe = squash(typed ?? '').slice(0, probeLength);
  if (!probe) return '';
  if (squash(pageText).includes(probe)) return '';
  return `NOT VERIFIED: the text just entered is not on the page read back after the ${action}. The field may have rejected it, or the page may not show field values. Check the field before relying on it.\n`;
}
