import { randomBytes } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { requireCurrentUser } from '@/lib/auth';
import { ensureTempahanTables } from '@/lib/tempahan-draft-query';
import { createDraftPdfBuffer } from '@/lib/receipt-pdf';
import { findOrderInvoice, invoicePdf, privateInvoiceHeaders } from '@/lib/invoice-share';
import { isAllowedFinanceOrigin } from '@/lib/finance/origin';

export const runtime = 'nodejs';
type Context = { params: Promise<{ id: string }> };
const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('share') }).strict(),
  z.object({ action: z.literal('replace'), token }).strict(),
  z.object({ action: z.literal('revoke'), token }).strict(),
]);
function reply(data: object, status = 200) {
  return Response.json(data, { status, headers: privateInvoiceHeaders });
}

export async function GET(request: NextRequest, { params }: Context) {
  if (!await requireCurrentUser()) return reply({ error: 'Sila log masuk.' }, 401);
  await ensureTempahanTables();
  const { id } = await params;
  const invoice = await findOrderInvoice(id);
  if (!invoice) return reply({ error: 'Invois tidak dijumpai.' }, 404);
  return invoicePdf(await createDraftPdfBuffer(invoice, true), request.nextUrl.searchParams.has('download'));
}

export async function POST(request: NextRequest, { params }: Context) {
  if (!await requireCurrentUser()) return reply({ error: 'Sila log masuk.' }, 401);
  if (!isAllowedFinanceOrigin(request.headers.get('origin'), request.nextUrl.origin) ||
      request.headers.get('sec-fetch-site') === 'cross-site') {
    return reply({ error: 'Origin tidak dibenarkan.' }, 403);
  }
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return reply({ error: 'Permintaan mesti JSON.' }, 415);
  }
  const parsed = actionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply({ error: 'Tindakan tidak sah.' }, 400);
  const { id } = await params;
  const data = parsed.data;

  if (data.action === 'revoke') {
    const removed = await prisma.invoiceShare.deleteMany({ where: { orderId: id, token: data.token } });
    return removed.count ? reply({ token: null }) : reply({ error: 'Pautan sudah berubah. Muat semula halaman.' }, 409);
  }

  await ensureTempahanTables();
  const invoice = await findOrderInvoice(id);
  if (!invoice) return reply({ error: 'Invois tidak dijumpai.' }, 404);
  if (data.action === 'share') {
    const existing = await prisma.invoiceShare.findUnique({ where: { orderId: id }, select: { token: true } });
    if (existing) return reply(existing);
  }

  const pdf = await createDraftPdfBuffer(invoice, true);
  const newToken = randomBytes(32).toString('base64url');
  if (data.action === 'replace') {
    const updated = await prisma.invoiceShare.updateMany({
      where: { orderId: id, token: data.token },
      data: { receiptId: invoice.id, token: newToken, pdf, createdAt: new Date() },
    });
    return updated.count ? reply({ token: newToken }) : reply({ error: 'Pautan sudah berubah. Muat semula halaman.' }, 409);
  }

  await prisma.$executeRaw`
    INSERT INTO "InvoiceShare" ("orderId", "receiptId", "token", "pdf")
    VALUES (${id}, ${invoice.id}, ${newToken}, ${pdf})
    ON CONFLICT ("orderId") DO NOTHING
  `;
  const shared = await prisma.invoiceShare.findUnique({ where: { orderId: id }, select: { token: true } });
  return shared ? reply(shared) : reply({ error: 'Pautan sudah berubah. Cuba lagi.' }, 409);
}
