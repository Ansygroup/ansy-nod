import { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import type { ChannelLinkStatus, ChannelSetupSummary } from '../../shared/contracts';
import { api, errorMessage } from '../lib/api';
import { Button, Checkbox, Notice } from './ui';
import { tx, t } from '../lib/i18n';

export function WhatsAppSetup({
  setup,
  busy,
  ready,
  error,
  onSave,
  onRefresh,
  onCloud,
  onDone,
  onDisconnect,
  onPhone,
}: {
  setup?: ChannelSetupSummary;
  busy: boolean;
  ready: boolean;
  error: string;
  onSave(input: { mode: 'linked'; policyConfirmed: true }): Promise<boolean>;
  onRefresh(): Promise<unknown>;
  onCloud?(): void;
  onDone(): void;
  onDisconnect?(): void;
  onPhone?(): Promise<string | null>;
}) {
  const [policy, setPolicy] = useState(false);
  const [phoneUrl, setPhoneUrl] = useState<string | null>(null);
  const [link, setLink] = useState<ChannelLinkStatus>();
  const [failure, setFailure] = useState('');
  const [restarting, setRestarting] = useState(false);
  const currentLink = useRef<ChannelLinkStatus | undefined>(undefined);
  const visible = useRef(false);
  const restartPending = useRef(false);
  const revision = useRef(0);
  const saved = Boolean(setup?.enabled && setup.mode === 'linked');
  async function cancel(link?: ChannelLinkStatus) {
    if (setup?.managed) return;
    if (!link?.pairingId || link.state === 'connected') return;
    await api('/api/channel-settings/whatsapp/pairing', {
      method: 'DELETE',
      body: JSON.stringify({ pairingId: link.pairingId }),
    })
      .then(() => onRefresh())
      .catch(() => {});
  }
  useEffect(() => {
    if (!saved) return;
    visible.current = true;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      const version = revision.current;
      try {
        if (restartPending.current) return;
        const next = await api<ChannelLinkStatus>('/api/channel-settings/whatsapp/pairing', {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]),
          cache: 'no-store',
        });
        if (controller.signal.aborted || restartPending.current || version !== revision.current)
          return;
        setLink(next);
        setFailure('');
        if (next.state === 'connected' && currentLink.current?.state !== 'connected')
          void onRefresh();
        currentLink.current = next;
      } catch (cause) {
        if (!controller.signal.aborted && !restartPending.current && version === revision.current) {
          setLink((current) => (current ? { ...current, qr: undefined } : current));
          setFailure(errorMessage(cause));
        }
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(() => void poll(), 2000);
      }
    }
    void poll();
    return () => {
      visible.current = false;
      controller.abort();
      clearTimeout(timer);
      void cancel(currentLink.current);
    };
  }, [saved]);

  useEffect(() => {
    const expiresAt = link?.expiresAt;
    if (!link?.qr || !expiresAt) return;
    const timer = setTimeout(
      () => {
        setLink((current) =>
          current?.expiresAt === expiresAt ? { ...current, qr: undefined } : current,
        );
      },
      Math.max(0, Date.parse(expiresAt) - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [link?.qr, link?.expiresAt]);

  async function restart() {
    const pairingId = currentLink.current?.pairingId;
    if (busy || restartPending.current || !pairingId) return;
    restartPending.current = true;
    revision.current++;
    setRestarting(true);
    setLink((current) => (current ? { ...current, qr: undefined } : current));
    try {
      const next = await api<ChannelLinkStatus>('/api/channel-settings/whatsapp/pairing', {
        method: 'POST',
        body: JSON.stringify({ pairingId }),
      });
      currentLink.current = next;
      if (!visible.current) {
        await cancel(next);
        return;
      }
      setLink(next);
      setFailure('');
      await onRefresh();
    } catch (cause) {
      if (visible.current) setFailure(errorMessage(cause));
    } finally {
      restartPending.current = false;
      if (visible.current) setRestarting(false);
    }
  }

  const state = link?.state ?? setup?.connectionState ?? 'connecting';
  const hasAccount = state === 'connected' || Boolean(link?.accountHandle || setup?.accountHandle);
  const canRestart = state === 'failed' || state === 'expired' || state === 'logged_out';
  const linkedNumber = (link?.accountHandle ?? setup?.accountHandle)?.replace(/^\+/, '');
  const chatUrl =
    linkedNumber && /^\d{7,15}$/.test(linkedNumber) ? `https://wa.me/${linkedNumber}` : undefined;
  const waitingPhone = Boolean(
    setup?.pairingExpiresAt && Date.parse(setup.pairingExpiresAt) > Date.now(),
  );
  return (
    <div className="channel-wizard-step" data-analytics-private>
      {(error || failure) && <Notice>{error || failure}</Notice>}
      {!saved ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (policy) void onSave({ mode: 'linked', policyConfirmed: true });
          }}
        >
          <p>
            {tx(
              'Scan the code with the phone whose WhatsApp Nod will use. Then write to Nod in {0}.',
              <strong>{t('Message yourself')}</strong>,
            )}
          </p>
          <p>
            {t(
              'WhatsApp doesn’t officially support this connection, so there’s a small risk of account restrictions. Nod only messages you. A separate number keeps your own chats safe.',
            )}
          </p>
          <label className="channel-policy">
            <Checkbox
              checked={policy}
              required
              disabled={busy}
              onChange={(event) => setPolicy(event.target.checked)}
            />
            <span>
              {tx(
                'I understand this risk and have checked the {0}.',
                <a
                  href="https://www.whatsapp.com/legal/terms-of-service"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t('WhatsApp terms')}
                </a>,
              )}
            </span>
          </label>
          <div className="channel-wizard-actions">
            <Button type="submit" disabled={busy || !ready || !policy}>
              {busy ? t('Preparing connection…') : t('Show QR code')}
            </Button>
          </div>
          {onCloud && (
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onCloud}>
              {t('Use Meta Cloud API instead')}
            </Button>
          )}
        </form>
      ) : (
        <>
          <div className="whatsapp-setup-status" role="status" aria-live="polite">
            {state === 'connected' ? (
              <>
                <div className="whatsapp-connected-identity">
                  <strong>
                    {link?.accountName || setup?.accountName || t('Your WhatsApp account')}
                  </strong>
                  {(link?.accountHandle || setup?.accountHandle) && (
                    <span>{link?.accountHandle || setup?.accountHandle}</span>
                  )}
                </div>
                <p>
                  {chatUrl ? (
                    <a
                      className="channel-external-link"
                      href={chatUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {t('Open WhatsApp')}
                    </a>
                  ) : (
                    t('Open WhatsApp')
                  )}
                  {t(', select')} <strong>{t('Message yourself')}</strong>
                  {t(', and send Nod a message.')}
                </p>
                {phoneUrl && waitingPhone ? (
                  <div className="whatsapp-setup-phone">
                    <div className="whatsapp-setup-qr">
                      <QRCodeSVG
                        value={phoneUrl}
                        size={152}
                        marginSize={4}
                        level="M"
                        title={t('Open WhatsApp on your other phone')}
                      />
                    </div>
                    <p>
                      {t(
                        'Scan with your other phone and send the message that opens. The code works for 15 minutes.',
                      )}
                    </p>
                  </div>
                ) : (
                  <>
                    {setup?.pairedUser && <p>{tx('Also from {0}.', setup.pairedUser)}</p>}
                    {onPhone && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={busy}
                        onClick={async () => setPhoneUrl(await onPhone())}
                      >
                        {t('Write from another phone')}
                      </Button>
                    )}
                  </>
                )}
              </>
            ) : state === 'awaiting_scan' ? (
              <>
                <p>
                  {tx(
                    'In WhatsApp, open {0}, then scan this code.',
                    <strong>{t('Settings → Linked Devices → Link a Device')}</strong>,
                  )}
                </p>
                {link?.qr && link.expiresAt && Date.parse(link.expiresAt) > Date.now() ? (
                  <div className="whatsapp-setup-qr">
                    <QRCodeSVG
                      value={link.qr}
                      size={196}
                      marginSize={4}
                      level="M"
                      title={t('Link WhatsApp to Nod')}
                    />
                  </div>
                ) : (
                  <p>{t('Waiting for a new QR code…')}</p>
                )}
              </>
            ) : state === 'connecting' || state === 'disconnected' ? (
              <p>
                {state === 'connecting'
                  ? t('Connecting to WhatsApp…')
                  : (link?.error ?? t('WhatsApp is disconnected. Nod is trying to connect again.'))}
              </p>
            ) : (
              <Notice>
                {link?.error ??
                  (state === 'expired'
                    ? t('The QR setup expired. Start again to get a new code.')
                    : state === 'logged_out'
                      ? t('WhatsApp signed out this device. Link the account again.')
                      : t('WhatsApp could not connect. Check your connection, then try again.'))}
              </Notice>
            )}
          </div>
          {!hasAccount && link?.pairingId && !canRestart && (
            <p className="whatsapp-setup-hint">{t('Closing this window cancels setup.')}</p>
          )}
          {(hasAccount || canRestart) && (
            <div className="channel-wizard-actions">
              {hasAccount && onDisconnect && (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy || restarting}
                  onClick={onDisconnect}
                >
                  {t('Disconnect')}
                </Button>
              )}
              {state === 'connected' && (
                <Button type="button" onClick={onDone}>
                  {t('Done')}
                </Button>
              )}
              {canRestart && (
                <Button
                  type="button"
                  onClick={() => void restart()}
                  disabled={busy || restarting || !link?.pairingId}
                >
                  {restarting ? t('Preparing connection…') : t('Start again')}
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
