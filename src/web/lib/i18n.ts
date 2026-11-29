import { createElement, Fragment, type ReactNode } from 'react';
import type { ArabicDictionary, PluralForms } from './i18n-ar';

export type UiLanguage = 'en' | 'ar';
export type UiLanguageSetting = 'auto' | UiLanguage;

const storageKey = 'nod.language';

const empty: ArabicDictionary = { strings: {}, plurals: {} };
let dictionary: ArabicDictionary = empty;

function browserLanguage(): UiLanguage {
  if (typeof navigator === 'undefined') return 'en';
  const list = [...(navigator.languages ?? []), navigator.language].filter(Boolean);
  return list.some((value) => value.toLowerCase().startsWith('ar')) ? 'ar' : 'en';
}

export function languageSetting(): UiLanguageSetting {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === 'en' || saved === 'ar' || saved === 'auto') return saved;
  } catch {}
  return 'auto';
}

let current: UiLanguage = resolve(languageSetting());

function resolve(setting: UiLanguageSetting): UiLanguage {
  return setting === 'auto' ? browserLanguage() : setting;
}

export function uiLanguage(): UiLanguage {
  return current;
}

export function uiDirection(): 'ltr' | 'rtl' {
  return current === 'ar' ? 'rtl' : 'ltr';
}

export function isRtl() {
  return current === 'ar';
}

/*
 * The Arabic dictionary is its own chunk, fetched only when the UI is Arabic. The top-level await
 * keeps every importer (including module-level labels) from evaluating before it has arrived.
 */
if (current === 'ar') {
  try {
    dictionary = (await import('./i18n-ar')).default;
  } catch {
    dictionary = empty;
  }
}

/** Translate a fixed UI string. The English text is the key; untranslated strings stay English. */
export function t(english: string): string {
  return (current === 'ar' && dictionary.strings[english]) || english;
}

const ltrRun = /[A-Za-z0-9]/;

/**
 * In Arabic, wrap an inserted value that contains Latin letters or digits in Unicode isolates
 * (FSI…PDI), so names, models and numbers next to `·`, `:` or `→` keep their order in a
 * right-to-left sentence. English output is unchanged.
 */
export function isolate(value: string): string {
  return current === 'ar' && ltrRun.test(value) && !value.startsWith('\u2068')
    ? `\u2068${value}\u2069`
    : value;
}

function fill(template: string, values: readonly unknown[]): string {
  return template.replace(/\{(\d+)\}/g, (match, index: string) =>
    Number(index) < values.length ? isolate(String(values[Number(index)])) : match,
  );
}

/** Join a list the way the UI language does: "a, b and c" / "أ، وب، وج". */
export function tlist(
  items: readonly string[],
  type: 'conjunction' | 'disjunction' = 'conjunction',
) {
  try {
    return new Intl.ListFormat(current, { style: 'long', type }).format(items.map(isolate));
  } catch {
    return items.join(current === 'ar' ? '، ' : ', ');
  }
}

/** The separator between short facts in a line: ", " in English, "، " in Arabic. */
export function tsep(): string {
  return current === 'ar' ? '، ' : ', ';
}

/** Translate a string with positional placeholders: tf('Connect {0}', name). */
export function tf(english: string, ...values: readonly unknown[]): string {
  return fill(t(english), values);
}

/**
 * Translate a string whose English is shared by two meanings: the Arabic is looked up under
 * `context|english` first, so 'Finished {0}' can be a count in one place and a time in another.
 */
export function tcf(context: string, english: string, ...values: readonly unknown[]): string {
  const template =
    (current === 'ar' &&
      (dictionary.strings[`${context}|${english}`] || dictionary.strings[english])) ||
    english;
  return fill(template, values);
}

const arabicPlurals = new Intl.PluralRules('ar');

/**
 * Translate a count. English picks `one` or `other`; Arabic picks zero/one/two/few/many/other
 * from the dictionary entry keyed by the English `other` form. `{0}` is the shown number.
 */
export function tn(
  count: number,
  one: string,
  other: string,
  shown: string | number = count,
  ...values: readonly unknown[]
): string {
  if (current === 'ar') {
    const forms: PluralForms | undefined = dictionary.plurals[other];
    if (forms) {
      const form = forms[arabicPlurals.select(count) as keyof PluralForms] ?? forms.other;
      return fill(form, [shown, ...values]);
    }
  }
  return fill(count === 1 ? one : other, [shown, ...values]);
}

/** Translate a sentence with React parts in it: tx('Open {0} or scan the code.', <strong>…</strong>). */
export function tx(english: string, ...parts: readonly ReactNode[]): ReactNode {
  const pieces: ReactNode[] = [];
  const template = t(english);
  let last = 0;
  for (const match of template.matchAll(/\{(\d+)\}/g)) {
    if (match.index > last) pieces.push(template.slice(last, match.index));
    const part = parts[Number(match[1])];
    pieces.push(
      typeof part === 'string' || typeof part === 'number'
        ? isolate(String(part))
        : (part ?? match[0]),
    );
    last = match.index + match[0].length;
  }
  if (last < template.length) pieces.push(template.slice(last));
  return createElement(Fragment, null, ...pieces);
}
export function inlineEnd(): 'left' | 'right' {
  return current === 'ar' ? 'left' : 'right';
}

export function applyLanguage(language: UiLanguage = current) {
  current = language;
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.lang = language;
  root.dir = language === 'ar' ? 'rtl' : 'ltr';
}

export function setLanguageSetting(setting: UiLanguageSetting) {
  try {
    if (setting === 'auto') localStorage.removeItem(storageKey);
    else localStorage.setItem(storageKey, setting);
  } catch {}
  const next = resolve(setting);
  if (next === current) return;
  applyLanguage(next);
  window.location.reload();
}
