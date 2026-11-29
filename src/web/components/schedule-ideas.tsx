import { useState } from 'react';
import type { Connection } from '../../shared/contracts';
import { integrationServices } from '../../shared/integrations';
import { usePageData } from '../hooks/use-page-data';
import { ServiceLogo } from './service-logo';
import { t, tf } from '../lib/i18n';

type Idea = { title: string; when: string; app?: string };

const ideas: Idea[] = [
  { title: t('Remind me to plan my week'), when: t('Fridays') },
  { title: t('Recap what we worked on this week'), when: t('Fridays') },
  { title: t('Send me a short news brief on my industry'), when: t('Weekdays') },
  { title: t('Watch a product’s price and tell me when it drops'), when: t('Every day') },
  { title: t('Remind me to send my invoices'), when: t('Every month') },
  { title: t('Check my competitors’ websites for news'), when: t('Every week') },
  { title: t('Brief me on my day'), when: t('Weekday mornings'), app: 'googlecalendar' },
  { title: t('Brief me on tomorrow’s meetings'), when: t('Every evening'), app: 'googlecalendar' },
  { title: t('Show me my week and my free time'), when: t('Mondays'), app: 'googlecalendar' },
  { title: t('Prepare me for my next meeting'), when: t('Every hour'), app: 'googlecalendar' },
  { title: t('List the emails that need my reply'), when: t('Weekdays'), app: 'gmail' },
  { title: t('Summarize today’s important email'), when: t('Every evening'), app: 'gmail' },
  {
    title: t('Summarize the Slack threads that mention me'),
    when: t('Every evening'),
    app: 'slack',
  },
  { title: t('Remind me what’s still open in Notion'), when: t('Fridays'), app: 'notion' },
  { title: t('Sum up what moved in my Linear issues'), when: t('Weekdays'), app: 'linear' },
  { title: t('List the Outlook emails that need my reply'), when: t('Weekdays'), app: 'outlook' },
];
const invitations = ['googlecalendar', 'gmail', 'slack', 'notion', 'linear'];

function shuffled<T>(items: T[]) {
  const list = [...items];
  for (let index = list.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [list[index], list[other]] = [list[other]!, list[index]!];
  }
  return list;
}

export function ScheduleIdeas({ first, onAsk }: { first: boolean; onAsk(text: string): void }) {
  const { data: connections } = usePageData<Connection[]>('/api/apps');
  const { data: personal, loading } = usePageData<{ ideas: Idea[] }>('/api/schedules/ideas');
  const [order] = useState(() => shuffled(ideas));
  const connected = new Set(
    (connections ?? []).filter((item) => item.status === 'connected').map((item) => item.slug),
  );
  const missing = connections && invitations.find((app) => !connected.has(app));
  const invite = missing ? order.find((idea) => idea.app === missing) : undefined;
  const mined = (personal?.ideas ?? [])
    .filter(
      (idea) =>
        (!idea.app || connected.has(idea.app)) &&
        idea.title.toLowerCase() !== invite?.title.toLowerCase(),
    )
    .slice(0, 2);
  const titles = new Set(mined.map((idea) => idea.title.toLowerCase()));
  const fixed = order.filter((idea) => !titles.has(idea.title.toLowerCase()));
  const shown = [
    ...mined,
    ...fixed
      .filter((idea) => !idea.app || connected.has(idea.app))
      .sort((a, b) => Number(Boolean(b.app)) - Number(Boolean(a.app)))
      .slice(0, (invite ? 2 : 3) - mined.length),
    ...(invite ? [invite] : []),
  ];
  if (loading && !personal) return null;
  return (
    <section className="schedule-ideas" aria-labelledby="schedule-ideas-title">
      <h2 id="schedule-ideas-title">
        {t(first ? 'Or start from an idea' : 'Ideas for another schedule')}
      </h2>
      <div className="task-cards">
        {shown.map((idea) => {
          const app = idea.app && !connected.has(idea.app) ? idea.app : undefined;
          const name = app ? (integrationServices[app]?.name ?? app) : '';
          return (
            <button
              key={idea.title}
              type="button"
              className="task-card"
              onClick={() =>
                onAsk(
                  `${app ? `Help me connect ${name} and schedule this` : 'Help me schedule this'}: ${idea.title}, ${idea.when.toLowerCase()}. Ask me one question at a time for anything you need.`,
                )
              }
            >
              <span className="task-title">{idea.title}</span>
              <span className="task-meta">
                {idea.app && <ServiceLogo slug={idea.app} size={16} />}
                <span>{app ? tf('{0} · Connect {1}', idea.when, name) : idea.when}</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
