import { prisma } from '@/lib/db';

export async function findOrderInvoice(id: string) {
  const [order] = await prisma.$queryRaw<Array<{ receiptDraftId: string }>>`
    SELECT "receiptDraftId" FROM "TempahanDraft" WHERE "id" = ${id}
  `;
  if (!order) return null;
  return prisma.receiptDraft.findUnique({ where: { id: order.receiptDraftId } });
}

export const privateInvoiceHeaders = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'X-Content-Type-Options': 'nosniff',
};

export function invoicePdf(pdf: Uint8Array, download = false) {
  return new Response(Uint8Array.from(pdf), { headers: {
    ...privateInvoiceHeaders,
    'Content-Type': 'application/pdf',
    'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="invois-kvar.pdf"`,
    'X-Frame-Options': 'SAMEORIGIN',
  } });
}
