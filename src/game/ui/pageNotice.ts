/**
 * A notice over the whole page with one button, for what the player must not miss: "please reload" (the colony has
 * been saved by a newer version of the game than this page is), and a save that could not be read. A page element
 * rather than a canvas sheet, so it can be shown from any screen, loading included, and a screen reader and the
 * keyboard get it as it stands. The rest of the page is made inert under it.
 */
import { t } from '../../i18n';
import { readSetting } from '../settings';
import { FONT_FAMILY } from './theme';

const ID = 'page-notice';

export const showUpdateNotice = (): void =>
  showNotice('ui.update.title', 'ui.update.text', 'ui.update.reload', () =>
    window.location.reload(),
  );

export const showSetAsideNotice = (): void =>
  showNotice('ui.aside.title', 'ui.aside.text', 'ui.aside.ok', (close) => close());

function showNotice(
  titleKey: string,
  textKey: string,
  buttonKey: string,
  onPress: (close: () => void) => void,
): void {
  if (document.getElementById(ID)) return;
  const others = [...document.body.children].filter((o) => !o.hasAttribute('inert'));
  for (const other of others) other.setAttribute('inert', '');
  const scale = readSetting('textSize');
  const el = (tag: string, parent: HTMLElement, css: string, text = ''): HTMLElement => {
    const node = document.createElement(tag);
    node.style.cssText = css;
    node.textContent = text;
    parent.appendChild(node);
    return node;
  };
  const cover = el(
    'div',
    document.body,
    'position:fixed;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;' +
      'padding:16px;background:rgba(11,14,18,0.92);overflow:auto',
  );
  cover.id = ID;
  // the game behind must not hear the keys meant for this
  for (const type of ['keydown', 'keyup']) cover.addEventListener(type, (e) => e.stopPropagation());
  cover.setAttribute('role', 'alertdialog');
  cover.setAttribute('aria-modal', 'true');
  cover.setAttribute('aria-labelledby', `${ID}-title`);
  cover.setAttribute('aria-describedby', `${ID}-text`);
  const card = el(
    'div',
    cover,
    'max-width:420px;margin:auto;padding:20px;background:#12171d;border:2px solid #d89a3c;border-radius:6px;' +
      `color:#e6e8ea;text-align:center;line-height:1.45;font-size:${16 * scale}px`,
  );
  card.style.fontFamily = FONT_FAMILY;
  el('h2', card, 'margin:0 0 12px;font-size:1.25em', t(titleKey)).id = `${ID}-title`;
  el('p', card, 'margin:0 0 16px', t(textKey)).id = `${ID}-text`;
  const button = el(
    'button',
    card,
    'min-height:48px;min-width:160px;padding:8px 24px;font:inherit;font-weight:600;color:#14100a;' +
      'background:#d89a3c;border:0;border-radius:4px;cursor:pointer;touch-action:manipulation',
    t(buttonKey),
  );
  const close = () => {
    cover.remove();
    for (const other of others) other.removeAttribute('inert');
  };
  button.addEventListener('click', () => onPress(close));
  button.focus();
}
