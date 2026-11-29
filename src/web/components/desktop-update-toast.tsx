import { useEffect, useState } from 'react';
import { ArrowUp } from './icons';
import { Button } from './ui';
import {
  desktopUpdateStatus,
  downloadDesktopUpdate,
  dismissDesktopUpdate,
  restartDesktopUpdate,
  retryDesktopUpdate,
  subscribeDesktopUpdateStatus,
  type DesktopUpdateStatus,
} from '../lib/desktop';
import { tx, t, tf } from '../lib/i18n';

export function DesktopUpdateToast() {
  const [status, setStatus] = useState<DesktopUpdateStatus>();
  const [restarting, setRestarting] = useState(false);
  const [failed, setFailed] = useState<{ key: string; message: string }>();
  const failure = status?.failure?.dismissed ? undefined : status?.failure;
  const statusKey = `${failure?.id ?? ''}:${status?.readyVersion ?? ''}`;

  useEffect(() => {
    let received = false;
    const unsubscribe = subscribeDesktopUpdateStatus((value) => {
      received = true;
      setStatus(value);
    });
    void desktopUpdateStatus()
      ?.then((value) => {
        if (!received) setStatus(value);
      })
      .catch(() => {});
    return unsubscribe;
  }, []);

  const version = status?.readyVersion ?? '';
  if (!status || (!failure && (!version || version === status.dismissedVersion))) return null;
  const title = failure
    ? {
        checking: t('Nod could not check for updates'),
        preparing: t('Nod could not prepare the update'),
        downloading: t('Nod could not download the update'),
        restart: t('Nod could not restart to update'),
      }[failure.phase]
    : tf('Nod {0} is ready', version);

  return (
    <aside className="desktop-update-toast" role="status" aria-label={t('Nod update')}>
      <span className="desktop-update-toast-icon" aria-hidden="true">
        <ArrowUp size={14} />
      </span>
      <div className="desktop-update-toast-content">
        <strong>{title}</strong>
        {failure ? (
          <>
            <p role="alert">{failure.message}</p>
            <p>{t('You can keep using Nod.')}</p>
          </>
        ) : (
          <p>
            {tx(
              'Nod will update when you quit. You can also restart now. {0}',
              <a
                href={`https://github.com/n8n-io/nod/releases/tag/nod-v${encodeURIComponent(version)}`}
                target="_blank"
                rel="noreferrer"
              >
                {t('Release notes')}
              </a>,
            )}
          </p>
        )}
        {failed?.key === statusKey && <p role="alert">{failed.message}</p>}
        <div className="desktop-update-toast-actions">
          <Button
            type="button"
            size="sm"
            disabled={restarting || status.checking || (!failure && status.phase !== 'ready')}
            onClick={() => {
              setRestarting(true);
              setFailed(undefined);
              void (failure ? retryDesktopUpdate(failure.id) : restartDesktopUpdate())
                .catch((error) => setFailed({ key: statusKey, message: error.message }))
                .finally(() => setRestarting(false));
            }}
          >
            {restarting
              ? t('Please wait…')
              : failure
                ? failure.phase === 'restart'
                  ? t('Retry restart')
                  : t('Try again')
                : t('Restart to update')}
          </Button>
          {failure && (
            <Button asChild variant="outline" size="sm">
              <a
                href="https://nod.n8n.io/docs/get-started/install-desktop/"
                target="_blank"
                rel="noreferrer"
                onClick={(event) => {
                  event.preventDefault();
                  void downloadDesktopUpdate().catch((error) =>
                    setFailed({ key: statusKey, message: error.message }),
                  );
                }}
              >
                {t('Download Nod')}
              </a>
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={restarting}
            onClick={() => {
              setFailed(undefined);
              void dismissDesktopUpdate(failure ? failure.id : version).catch((error) =>
                setFailed({ key: statusKey, message: error.message }),
              );
            }}
          >
            {failure ? t('Dismiss') : t('Later')}
          </Button>
        </div>
      </div>
    </aside>
  );
}
