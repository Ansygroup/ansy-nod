export type UiLanguage = 'en' | 'ar';
export type UiLanguageSetting = 'auto' | UiLanguage;

const storageKey = 'nod.language';

const ar: Record<string, string> = {
  Chat: 'المحادثة',
  Scheduled: 'المجدولة',
  Apps: 'التطبيقات',
  Channels: 'القنوات',
  Usage: 'الاستخدام',
  Vault: 'الخزنة',
  Features: 'الميزات',
  Settings: 'الإعدادات',
  Sidebar: 'الشريط الجانبي',
  'Main navigation': 'التنقل الرئيسي',
  'Navigation menu': 'قائمة التنقل',
  Sections: 'الأقسام',
  'Light theme': 'الوضع الفاتح',
  'Dark theme': 'الوضع الداكن',
  Back: 'رجوع',
  'Report bug': 'الإبلاغ عن مشكلة',
  'Message Nod…': 'اكتب رسالة إلى Nod…',
  'Send another message to Nod…': 'أرسل رسالة أخرى إلى Nod…',
  'Message Nod': 'رسالة إلى Nod',
  General: 'عام',
  Notifications: 'الإشعارات',
  Models: 'النماذج',
  'Voice & audio': 'الصوت',
  Memory: 'الذاكرة',
  'Computer use': 'استخدام الحاسوب',
  'Privacy & data': 'الخصوصية والبيانات',
  Appearance: 'المظهر',
  Theme: 'السمة',
  System: 'النظام',
  Light: 'فاتح',
  Dark: 'داكن',
  Language: 'اللغة',
  'Interface language. Chat replies follow the language you write in.':
    'لغة الواجهة. ردود المحادثة تتبع اللغة التي تكتب بها.',
  Automatic: 'تلقائي',
  'Date & time': 'التاريخ والوقت',
  Region: 'المنطقة',
  'Date and number formatting.': 'تنسيق التاريخ والأرقام.',
  Clock: 'الساعة',
  '12-hour': '12 ساعة',
  '24-hour': '24 ساعة',
  'Time zone': 'المنطقة الزمنية',
  'Used for schedules and quiet hours.': 'تُستخدم للجدولة وساعات الهدوء.',
  Community: 'المجتمع',
  'Your first schedule': 'أول مهمة مجدولة',
  'Set up a reminder, a regular summary or a check-in. Nod will help you work out what to do and when.':
    'أنشئ تذكيرًا أو ملخصًا دوريًا أو متابعة. سيساعدك Nod في تحديد ما يجب فعله ومتى.',
  'New schedule': 'جدولة جديدة',
  'Start with a conversation.': 'ابدأ بمحادثة.',
  'Or start from an idea': 'أو ابدأ من فكرة',
  Rules: 'القواعد',
};

const dictionaries: Record<UiLanguage, Record<string, string>> = { en: {}, ar };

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
export function t(english: string): string {
  return dictionaries[current][english] ?? english;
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
