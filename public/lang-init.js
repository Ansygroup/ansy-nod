(() => {
  let language;
  try {
    language = localStorage.getItem('nod.language');
  } catch {}
  if (language !== 'en' && language !== 'ar')
    language = [...(navigator.languages || []), navigator.language].some((value) =>
      String(value || '')
        .toLowerCase()
        .startsWith('ar'),
    )
      ? 'ar'
      : 'en';
  document.documentElement.lang = language;
  document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
})();
