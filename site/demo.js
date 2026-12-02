// The demo runs the library itself (site/lib is the built dist/).
import {
  bijoyToUnicode, createLocalLearnStore, createPhoneticEngine, createPhoneticMode,
  defaultPopupStore as store, isPhoneticShortcut, looksLikeBijoy, transliterate,
} from './lib/index.js';
import { createFieldComposer } from './lib/dom/index.js';

const $ = (s) => document.querySelector(s);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- phonetic typing
const engine = createPhoneticEngine({ learn: createLocalLearnStore({ prefix: 'bangla-input-site' }) });
const mode = createPhoneticMode({ storageKey: 'bangla-input-site.mode', defaultOn: true });
const composer = createFieldComposer({ engine, isEnabled: mode.get });
const field = $('#field');
composer.attach(field);
engine.ensureDictionary();

const toggle = $('#toggle');
const showMode = () => {
  const on = mode.get();
  toggle.setAttribute('aria-pressed', String(on));
  toggle.querySelector('.lbl').textContent = on ? 'বাংলা' : 'English';
  toggle.querySelector('.lbl').lang = on ? 'bn' : 'en';
  if (!on) store.hide();
};
mode.subscribe(showMode);
showMode();
toggle.addEventListener('click', () => { mode.toggle(); field.focus(); });
document.addEventListener('keydown', (e) => { if (isPhoneticShortcut(e)) { e.preventDefault(); mode.toggle(); } });

// Phone keyboards send keydown with key "Unidentified": live typing can't work there.
field.addEventListener('keydown', (e) => { if (e.key === 'Unidentified' || e.keyCode === 229) $('#mobile-note').hidden = false; });

// The candidate popup, drawn from the popup store (what the React PhoneticPopup does).
const pop = document.createElement('div');
pop.className = 'bi-popup';
pop.hidden = true;
pop.addEventListener('mousedown', (e) => e.preventDefault()); // never take focus from the field
document.body.appendChild(pop);
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function place() {
  const m = store.get(); if (!m || pop.hidden) return;
  const a = m.anchor(); if (!a) { pop.style.visibility = 'hidden'; return; }
  const w = pop.offsetWidth, h = pop.offsetHeight;
  let top = a.bottom + 4;
  if (top + h > innerHeight - 8 && a.top - h - 4 >= 8) top = a.top - h - 4;
  pop.style.left = Math.round(Math.max(8, Math.min(a.left - 8, innerWidth - w - 8))) + 'px';
  pop.style.top = Math.round(top) + 'px';
  pop.style.visibility = 'visible';
}
store.subscribe(() => {
  const m = store.get();
  if (!m) { pop.hidden = true; return; }
  const n = m.candidates.length;
  pop.innerHTML = `<div class="bi-popup__latin" aria-hidden="true">${esc(m.latin)}</div>
    <ul id="${store.listboxId}" role="listbox" aria-label="Bangla suggestions for ${esc(m.latin)}" class="bi-popup__list" lang="bn">
    ${m.candidates.map((w, i) => `<li id="${store.optionId(i)}" role="option" aria-selected="${i === m.index}" class="bi-popup__option" data-i="${i}"><span class="bi-popup__num" aria-hidden="true">${i + 1}</span><span class="bi-popup__word">${esc(w)}</span></li>`).join('')}
    </ul>${n > 1 ? '<div class="bi-popup__hint" aria-hidden="true">↑↓ choose · Space accept · Esc raw</div>' : ''}
    <span class="bi-popup__sr" aria-live="polite" aria-atomic="true">${m.moved ? esc(`${m.candidates[m.index]}, ${m.index + 1} of ${n}`) : ''}</span>`;
  pop.hidden = false;
  pop.style.visibility = 'hidden';
  place();
});
pop.addEventListener('click', (e) => { const li = e.target.closest('[data-i]'); if (li) store.get()?.pick(+li.dataset.i); });
addEventListener('scroll', place, true);
addEventListener('resize', place);

// "Watch it type": feed the same keys a person would, through the composer.
let typing = 0;
document.querySelectorAll('[data-type]').forEach((chip) => chip.addEventListener('click', async () => {
  const run = ++typing;
  if (!mode.get()) mode.set(true);
  field.focus();
  const end = field.value.length;
  field.setSelectionRange(end, end);
  if (end && !/\s$/.test(field.value)) insert(' ');
  await engine.ensureDictionary();
  for (const ch of chip.dataset.type) {
    if (run !== typing) return;
    const ev = { key: ch, shiftKey: ch !== ch.toLowerCase(), ctrlKey: false, metaKey: false, altKey: false, isComposing: false, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    composer.keydown(field, ev);
    if (!ev.defaultPrevented) insert(ch); // keys the composer leaves to the browser
    await new Promise((r) => setTimeout(r, reduced ? 0 : ch === ' ' ? 260 : 85));
  }
}));
function insert(text) {
  const a = field.selectionStart, b = field.selectionEnd;
  field.setRangeText(text, a, b, 'end');
}
$('#clear-type').addEventListener('click', () => { typing++; composer.close(field); field.value = ''; field.focus(); });

// ---------- whole-text conversions
const roman = () => { $('#roman-out').value = transliterate($('#roman-in').value); };
$('#roman-in').addEventListener('input', roman); roman();
const bijoy = () => {
  const s = $('#bijoy-in').value;
  $('#bijoy-out').value = bijoyToUnicode(s);
  $('#bijoy-note').classList.toggle('warn', s.trim().length > 3 && !looksLikeBijoy(s));
  $('#bijoy-note').textContent = s.trim().length > 3 && !looksLikeBijoy(s)
    ? "This doesn't look like Bijoy text. It may already be Unicode, or plain English."
    : 'Paste text from an old document typed with the Bijoy keyboard. Vowel signs and reph that Bijoy stores in visual order are moved back into logical order.';
};
$('#bijoy-in').addEventListener('input', bijoy); bijoy();

// ---------- the chart, converted by the library
document.querySelectorAll('.chart').forEach((el) => {
  el.innerHTML = el.dataset.keys.split(' ').map((k) => `<div class="cell"><span class="bn" lang="bn">${esc(transliterate(k))}</span><code>${esc(k)}</code></div>`).join('');
});

// ---------- tabs (demo + code), with arrow keys
document.querySelectorAll('[role=tablist]').forEach((list) => {
  const tabs = [...list.querySelectorAll('[role=tab]')];
  const select = (t) => {
    tabs.forEach((x) => {
      const on = x === t;
      x.setAttribute('aria-selected', String(on)); x.tabIndex = on ? 0 : -1;
      document.getElementById(x.getAttribute('aria-controls')).hidden = !on;
    });
    store.hide();
  };
  tabs.forEach((t) => t.addEventListener('click', () => select(t)));
  list.addEventListener('keydown', (e) => {
    const i = tabs.indexOf(document.activeElement); if (i < 0) return;
    const j = e.key === 'ArrowRight' ? (i + 1) % tabs.length : e.key === 'ArrowLeft' ? (i - 1 + tabs.length) % tabs.length : -1;
    if (j >= 0) { e.preventDefault(); tabs[j].focus(); select(tabs[j]); }
  });
});
document.addEventListener('click', (e) => { const g = e.target.closest('[data-goto]'); if (g) document.getElementById(g.dataset.goto).click(); });

// ---------- copy buttons
const toast = $('#toast');
document.querySelectorAll('.copy').forEach((b) => b.addEventListener('click', async () => {
  const el = $(b.dataset.copy);
  const text = 'value' in el && el.tagName !== 'CODE' ? el.value : el.textContent;
  try { await navigator.clipboard.writeText(text); toast.textContent = 'Copied'; }
  catch { toast.textContent = 'Copy failed: select the text and copy it'; }
  toast.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => toast.classList.remove('on'), 1400);
}));
