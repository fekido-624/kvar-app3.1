import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { requireCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { ensureTempahanTables } from '@/lib/tempahan-draft-query';
import { findOrderInvoice } from '@/lib/invoice-share';
import { InvoiceShareControls } from '@/components/invoice-share-controls';

export default async function OrderInvoice({ params }: { params: Promise<{ id: string }> }) {
  if (!await requireCurrentUser()) redirect('/login');
  const { id } = await params;
  await ensureTempahanTables();
  const invoice = await findOrderInvoice(id);
  if (!invoice) notFound();
  const share = await prisma.invoiceShare.findUnique({ where: { orderId: id }, select: { token: true } });
  const pdfUrl = `/api/tempahan/drafts/${encodeURIComponent(id)}/invoice`;

  return <section className="space-y-5">
    <Link href="/tempahan" className="text-sm underline">Kembali ke Tempahan</Link>
    <div>
      <h1 className="text-2xl font-semibold">Invois {invoice.noResit}</h1>
      <p className="text-muted-foreground">{invoice.namaPenerima}</p>
    </div>
    <InvoiceShareControls endpoint={pdfUrl} initialToken={share?.token ?? null} />
    <div className="flex flex-wrap gap-4 text-sm">
      <a href={pdfUrl} target="_blank" rel="noopener noreferrer" className="underline">Buka PDF</a>
      <a href={pdfUrl + '?download'} className="underline">Muat Turun PDF</a>
    </div>
    <iframe className="h-[70vh] w-full rounded-md border bg-white" title="Pratonton invois tempahan" src={pdfUrl} />
  </section>;
}
