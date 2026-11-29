import { useEffect } from 'react';
import { Sparkles } from '../components/icons';

const features: { name: string; command: string; description: string; arabic?: string }[] = [
  {
    name: 'Daily briefing',
    command: 'node scripts/daily-briefing.mjs --city Cairo',
    description: 'Morning summary: date, live weather (wttr.in, free) and open tasks from a notes file.',
    arabic: 'إحاطة يومية بالطقس والمهام',
  },
  {
    name: 'Prayer times',
    command: 'node scripts/prayer-times.mjs',
    description: 'Daily prayer times with the Hijri date, via the free aladhan.com API. Defaults to Cairo.',
    arabic: 'مواقيت الصلاة والتاريخ الهجري',
  },
  {
    name: 'Quran verse of the day',
    command: 'node scripts/quran-verse.mjs',
    description: 'A verse a day (Uthmani text + English translation) from the free alquran.cloud API.',
    arabic: 'آية اليوم مع الترجمة',
  },
  {
    name: 'Hijri date',
    command: 'node scripts/hijri-date.mjs',
    description: 'Offline Gregorian-to-Hijri conversion (tabular calendar, no API needed).',
    arabic: 'التاريخ الهجري بدون إنترنت',
  },
  {
    name: 'Quick note',
    command: 'node scripts/quick-note.mjs add "idea"',
    description: 'One-second note capture: add, list and search timestamped one-line notes.',
    arabic: 'التقاط سريع للملاحظات',
  },
  {
    name: 'Currency convert',
    command: 'node scripts/currency-convert.mjs --amount 100 --from USD --to EGP',
    description: 'Live exchange rates for 160+ currencies via the free open.er-api.com feed.',
    arabic: 'تحويل عملات بأسعار حية',
  },
  {
    name: 'Arabic pack',
    command: '.agents/skills/arabic-pack',
    description: 'Arabic-first answers: RTL formatting, Hijri dates, Arabic weekday names.',
    arabic: 'حزمة اللغة العربية',
  },
  {
    name: 'Context7 app',
    command: 'src/apps/context7',
    description: 'MCP app that pulls up-to-date library documentation into chats (free Context7 API).',
  },
  {
    name: 'Local voice',
    command: 'src/providers/local-voice',
    description: 'Free offline speech: whisper.cpp for speech-to-text and piper for text-to-speech.',
  },
  {
    name: 'Pomodoro',
    command: 'node scripts/pomodoro.mjs --work 25 --break 5',
    description: 'Focus session planner with work/break cycles and clock times. Fully offline.',
    arabic: 'مؤقت تركيز بومودورو',
  },
  {
    name: 'Adhkar',
    command: 'node scripts/adhkar.mjs --morning',
    description: 'Morning and evening remembrances (Hisn al-Muslim), built-in and offline.',
    arabic: 'أذكار الصباح والمساء',
  },
  {
    name: 'Habit tracker',
    command: 'node scripts/habits.mjs add "reading"',
    description: 'Daily habit check-ins with streaks, stored locally as JSON. Fully offline.',
    arabic: 'متتبع العادات اليومية',
  },
  {
    name: 'Expense tracker',
    command: 'node scripts/expenses.mjs add 250 أكل',
    description: 'Log spending with categories and totals (EGP default), stored locally as JSONL.',
    arabic: 'متتبع المصروفات',
  },
  {
    name: 'Hadith of the day',
    command: 'node scripts/hadith.mjs',
    description: 'A curated authentic hadith a day with its source. Built-in and offline.',
    arabic: 'حديث اليوم',
  },
  {
    name: 'Quick translate',
    command: 'node scripts/translate.mjs "مرحبا"',
    description: 'Arabic <-> English translation with auto-detected direction, via the free MyMemory API.',
    arabic: 'ترجمة سريعة عربي وإنجليزي',
  },
  {
    name: 'HN top',
    command: 'node scripts/hn-top.mjs --n 10',
    description: 'Top Hacker News stories with scores and links, via the official free HN API.',
    arabic: 'أهم أخبار التقنية',
  },
  {
    name: 'Upstream sync',
    command: 'node scripts/upstream-sync.sh',
    description: 'Reports how far this fork is behind n8n-io/nod and lists missing upstream commits.',
  },
];

export function Features() {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'Features · Nod';
    return () => {
      document.title = previousTitle;
    };
  }, []);
  return (
    <div style={{ padding: '32px 40px', overflowY: 'auto', height: '100%' }}>
      <h1 style={{ fontSize: 24, marginBottom: 4 }}>New in this fork</h1>
      <p style={{ color: 'var(--text-secondary)', marginTop: 0 }}>
        Features added on top of upstream n8n-io/nod. All free and local-friendly.
      </p>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
          gap: 16,
          marginTop: 20,
        }}
      >
        {features.map((feature) => (
          <div
            key={feature.name}
            style={{
              border: '1px solid var(--border)',
              borderRadius: 12,
              padding: 18,
              background: 'var(--surface)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <Sparkles size={16} />
              <strong>{feature.name}</strong>
            </div>
            {feature.arabic && (
              <div dir="rtl" style={{ fontSize: 14, color: 'var(--accent)', marginBottom: 6 }}>
                {feature.arabic}
              </div>
            )}
            <p style={{ fontSize: 14, margin: '0 0 10px' }}>{feature.description}</p>
            <code
              style={{
                fontSize: 12,
                background: 'var(--surface-subtle)',
                padding: '4px 8px',
                borderRadius: 6,
                display: 'block',
                overflowX: 'auto',
              }}
            >
              {feature.command}
            </code>
          </div>
        ))}
      </div>
    </div>
  );
}
