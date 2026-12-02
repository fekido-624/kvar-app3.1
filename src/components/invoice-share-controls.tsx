'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function InvoiceShareControls({ endpoint, initialToken }: { endpoint: string; initialToken: string | null }) {
  const [token, setToken] = useState(initialToken);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const path = token ? `/invois/${token}` : '';
  const [origin, setOrigin] = useState('');
  useEffect(() => setOrigin(window.location.origin), []);
  const url = path && origin ? new URL(path, origin).href : '';

  async function copy(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      setMessage('Pautan disalin.');
    } catch {
      input.current?.select();
      setMessage('Salin pautan daripada ruangan di bawah.');
    }
  }

  async function shareLink(link = url) {
    if (!navigator.share || !navigator.userActivation?.isActive) {
      await copy(link);
      return;
    }
    try {
      await navigator.share({ title: 'Invois Izotech Enterprise', url: link });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) await copy(link);
    }
  }

  async function change(action: 'share' | 'replace' | 'revoke') {
    if (busy) return;
    if (action === 'replace' && !window.confirm('Ganti pautan? Pautan lama akan dibatalkan.')) return;
    if (action === 'revoke' && !window.confirm('Batalkan akses melalui pautan ini?')) return;
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(action === 'share' ? { action } : { action, token }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? 'Pautan gagal dikemas kini.');
      setToken(data.token);
      if (action === 'share') {
        await shareLink(new URL(`/invois/${data.token}`, window.location.origin).href);
      } else {
        setMessage(action === 'replace' ? 'Pautan baharu dijana. Pautan lama dibatalkan.' : 'Pautan dibatalkan.');
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Pautan gagal dikemas kini.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="space-y-3 rounded-md border p-4">
    <p className="text-sm text-muted-foreground">
      Pelanggan boleh buka salinan invois tanpa log masuk. Pautan kekal aktif sehingga dibatalkan atau diganti.
    </p>
    {token && <Input ref={input} aria-label="Pautan pelanggan" value={url} readOnly onFocus={event => event.target.select()} />}
    <div className="flex flex-wrap gap-2">
      <Button disabled={busy || Boolean(token && !url)} onClick={() => token ? void shareLink() : void change('share')}>Kongsi Pautan</Button>
      {token && <>
        <Button variant="outline" disabled={busy || !url} onClick={() => void copy(url)}>Salin Pautan</Button>
        <Button variant="outline" disabled={busy} onClick={() => void change('replace')}>Ganti Pautan</Button>
        <Button variant="outline" disabled={busy} onClick={() => void change('revoke')}>Batalkan Pautan</Button>
      </>}
    </div>
    {message && <p role="status" className="text-sm">{message}</p>}
  </div>;
}
