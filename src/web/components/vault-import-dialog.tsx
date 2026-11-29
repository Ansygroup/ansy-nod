import { useRef, useState } from 'react';
import type { VaultImportResult } from '../../shared/contracts';
import { parsePasswordCsv, type ImportedLogin } from '../../shared/password-import';
import { api, errorMessage } from '../lib/api';
import { formatNumber } from '../lib/date-format';
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle, Notice } from './ui';
import { tx, t, tn, tf } from '../lib/i18n';

function logins(count: number) {
  return tn(count, '1 login', '{0} logins', formatNumber(count));
}

export function VaultImportDialog({
  open,
  onOpenChange,
  onImported,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  onImported(): void;
}) {
  const [file, setFile] = useState<{
    name: string;
    logins: ImportedLogin[];
    unreadable: number;
    unusableKeys: number;
  } | null>(null);
  const [unreadable, setUnreadable] = useState(0);
  const [result, setResult] = useState<VaultImportResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const reading = useRef(0);

  function close(next: boolean) {
    if (busy) return;
    if (!next) {
      reading.current++;
      setFile(null);
      setResult(null);
      setUnreadable(0);
      setError('');
    }
    onOpenChange(next);
  }

  async function choose(chosen: File | undefined) {
    const generation = ++reading.current;
    setFile(null);
    setError('');
    if (!chosen) return;
    try {
      const text = await chosen.text();
      if (generation !== reading.current) return;
      setFile({ name: chosen.name, ...parsePasswordCsv(text) });
    } catch (cause) {
      if (generation === reading.current) setError(errorMessage(cause));
    }
  }

  async function submit() {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      setResult(
        await api<VaultImportResult>('/api/vault/import', {
          method: 'POST',
          body: JSON.stringify({ logins: file.logins }),
        }),
      );
      setUnreadable(file.unreadable);
      setFile(null);
      onImported();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="vault-dialog">
        <DialogTitle>{t('Import passwords')}</DialogTitle>
        {result ? (
          <>
            <DialogDescription>
              {tx(
                '{0}. Now delete the exported file. It isn’t encrypted.',
                [
                  tf('Imported {0}', logins(result.imported)),
                  result.existing ? tf('{0} already saved', formatNumber(result.existing)) : '',
                  result.skipped + unreadable
                    ? tf('{0} skipped', formatNumber(result.skipped + unreadable))
                    : '',
                  result.authenticatorKeys
                    ? tf('{0} with authenticator codes', formatNumber(result.authenticatorKeys))
                    : '',
                ]
                  .filter(Boolean)
                  .join(' · '),
              )}
            </DialogDescription>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                close(false);
              }}
            >
              <Button type="submit" autoFocus>
                {t('Done')}
              </Button>
            </form>
          </>
        ) : (
          <>
            <DialogDescription>
              {t(
                'Export a CSV from Chrome, 1Password or another password manager and choose it here.',
              )}
            </DialogDescription>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void submit();
              }}
            >
              <Button asChild variant="outline">
                <label className="vault-import-file">
                  {file ? file.name : t('Choose file')}
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={(event) => void choose(event.target.files?.[0])}
                  />
                </label>
              </Button>
              {file && (
                <p>
                  {[
                    file.logins.length ? logins(file.logins.length) : t('No logins in this file'),
                    file.unreadable ? tf('{0} can’t be read', formatNumber(file.unreadable)) : '',
                    file.unusableKeys
                      ? tn(
                          file.unusableKeys,
                          '{0} authenticator key Nod can’t use',
                          '{0} authenticator keys Nod can’t use',
                          formatNumber(file.unusableKeys),
                        )
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
              {error && <Notice>{error}</Notice>}
              <Button type="submit" disabled={!file?.logins.length || busy}>
                {t('Import')}
              </Button>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
