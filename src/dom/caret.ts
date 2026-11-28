import type { PopupAnchor } from '../popup-store';

/**
 * Viewport position of a character offset inside a textarea or input, measured with an
 * off-screen mirror element that copies the field's text layout. Browser-only.
 */

const COPIED = [
  'direction',
  'boxSizing',
  'width',
  'overflowX',
  'overflowY',
  'borderTopWidth',
  'borderRightWidth',
  'borderBottomWidth',
  'borderLeftWidth',
  'borderStyle',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'fontStyle',
  'fontVariant',
  'fontWeight',
  'fontStretch',
  'fontSize',
  'fontSizeAdjust',
  'lineHeight',
  'fontFamily',
  'fontFeatureSettings',
  'textAlign',
  'textTransform',
  'textIndent',
  'letterSpacing',
  'wordSpacing',
  'tabSize',
  'wordBreak',
] as const;

export function caretRect(el: HTMLInputElement | HTMLTextAreaElement, pos: number): PopupAnchor {
  const cs = window.getComputedStyle(el);
  const mirror = document.createElement('div');
  const style = mirror.style;
  for (const prop of COPIED) style[prop] = cs[prop];
  style.position = 'absolute';
  style.visibility = 'hidden';
  style.top = '0';
  style.left = '-9999px';
  style.height = 'auto';
  const isInput = el instanceof HTMLInputElement;
  style.whiteSpace = isInput ? 'pre' : 'pre-wrap';
  style.overflowWrap = isInput ? 'normal' : 'break-word';
  if (isInput) style.width = 'auto';

  mirror.textContent = el.value.slice(0, pos);
  const marker = document.createElement('span');
  marker.textContent = el.value.slice(pos) || '.';
  mirror.appendChild(marker);
  document.body.appendChild(mirror);

  const box = el.getBoundingClientRect();
  const fontSize = parseFloat(cs.fontSize) || 16;
  const lineHeight = parseFloat(cs.lineHeight) || fontSize * 1.5;
  const left = box.left + (parseFloat(cs.borderLeftWidth) || 0) + marker.offsetLeft - el.scrollLeft;
  const top = box.top + (parseFloat(cs.borderTopWidth) || 0) + marker.offsetTop - el.scrollTop;
  mirror.remove();
  // Keep the anchor on the field even when its text is scrolled.
  const x = Math.min(Math.max(left, box.left), box.right);
  const y = Math.min(Math.max(top, box.top), box.bottom - lineHeight);
  return { left: x, top: y, bottom: y + lineHeight };
}
