import { prisma } from '@/lib/db';
import { invoicePdf, privateInvoiceHeaders } from '@/lib/invoice-share';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const unavailable = () => new Response('Pautan invois ini tidak tersedia.', {
    status: 404, headers: { ...privateInvoiceHeaders, 'Content-Type': 'text/plain; charset=utf-8' },
  });
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return unavailable();
  const query = new URL(request.url).searchParams;
  const pdfRequested = query.has('pdf') || query.has('download');
  const share = await prisma.invoiceShare.findUnique({
    where: { token },
    select: { orderId: true, pdf: pdfRequested },
  });
  if (!share) return unavailable();
  if (pdfRequested) return invoicePdf(share.pdf, query.has('download'));
  const route = '/invois/' + token;
  return new Response(`<!doctype html>
<html lang="ms"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Invois Izotech Enterprise</title>
<style>body{margin:0;font:16px system-ui;color:#202027;background:#f7f7f8}main{margin:auto;padding:20px;max-width:960px}h1{font-size:1.3rem;margin:0 0 12px}nav{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:14px}a{display:inline-block;padding:10px 14px;border-radius:6px;background:#702f3a;color:white;text-decoration:none}iframe{width:100%;height:75vh;border:0;background:white}</style>
</head><body><main><h1>Invois Izotech Enterprise</h1>
<nav aria-label="Pilihan invois"><a href="${route}?pdf" target="_blank" rel="noopener noreferrer">Buka PDF</a><a href="${route}?download">Muat Turun PDF</a></nav>
<iframe src="${route}?pdf" title="Pratonton invois"></iframe></main></body></html>`, { headers: {
    ...privateInvoiceHeaders,
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    'X-Frame-Options': 'DENY',
  } });
}
