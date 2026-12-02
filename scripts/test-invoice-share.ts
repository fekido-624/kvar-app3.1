import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { SignJWT } from 'jose';
import { prisma } from '@/lib/db';

const base = process.env.TEST_BASE_URL ?? 'http://localhost:9002';
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('Local server required');

async function main() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error('AUTH_SECRET required');
  const user = await prisma.user.findFirstOrThrow({ where: { role: 'admin' } });
  const session = await new SignJWT({ userId: user.id }).setProtectedHeader({ alg: 'HS256' })
    .setExpirationTime('10m').sign(new TextEncoder().encode(secret));
  const cookie = 'accesspilot_session=' + session;
  const orderId = randomUUID();
  const route = base + '/api/tempahan/drafts/' + orderId + '/invoice';

  const request = (data: object, origin = base, authenticated = true) => fetch(route, {
    method: 'POST',
    headers: { ...(authenticated ? { cookie } : {}), origin, 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });

  assert.equal((await request({ action: 'share' }, base, false)).status, 401);
  assert.equal((await request({ action: 'share' }, 'https://outside.invalid')).status, 403);
  assert.equal((await fetch(route)).status, 401);
  assert.equal((await fetch(base + '/api/tempahan/drafts', { headers: { cookie } })).status, 200);
  const receipt = await prisma.receiptDraft.create({ data: {
    noResit: 'TEST-' + orderId, namaPenerima: 'Penerima ujian', namaKolejVokasional: 'KV ujian',
    perkara: 'Buku ujian', tarikh: new Date('2021-01-10'), semester: '1', kuantiti: 2, hargaSeunit: 15, hargaPostage: 0,
  } });

  try {
    await prisma.$executeRaw`INSERT INTO "TempahanDraft" ("id","receiptDraftId","dataParcelDraftId","bilanganAlamat","status")
      VALUES (${orderId}, ${receipt.id}, '', 1, 'archived')`;
    assert.equal((await fetch(route, { headers: { cookie } })).status, 200);
    const share = await request({ action: 'share' });
    assert.equal(share.status, 200);
    const { token } = await share.json();
    assert.match(token, /^[A-Za-z0-9_-]{43}$/);
    const publicUrl = base + '/invois/' + token;
    const page = await fetch(publicUrl);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /Muat Turun PDF/);
    const original = await fetch(publicUrl + '?download');
    assert.match(original.headers.get('content-disposition') ?? '', /^attachment/);
    const bytes = Buffer.from(await original.arrayBuffer());
    assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');

    await prisma.invoiceShare.update({ where: { orderId }, data: { createdAt: new Date('2021-01-11') } });
    await prisma.receiptDraft.update({ where: { id: receipt.id }, data: { kuantiti: 3 } });
    assert.equal((await (await request({ action: 'share' })).json()).token, token);
    assert.deepEqual(Buffer.from(await (await fetch(publicUrl + '?pdf')).arrayBuffer()), bytes);

    const replacement = await request({ action: 'replace', token });
    assert.equal(replacement.status, 200);
    const next = (await replacement.json()).token;
    assert.notEqual(next, token);
    for (const suffix of ['', '?pdf', '?download']) assert.equal((await fetch(publicUrl + suffix)).status, 404);
    assert.equal((await request({ action: 'revoke', token })).status, 409);
    assert.equal((await request({ action: 'revoke', token: next })).status, 200);
    assert.equal((await fetch(base + '/invois/' + next + '?pdf')).status, 404);

    const last = (await (await request({ action: 'share' })).json()).token;
    await prisma.receiptDraft.delete({ where: { id: receipt.id } });
    assert.equal((await fetch(base + '/invois/' + last)).status, 404);
    console.log('PASS archived invoice, authenticated access, public PDF, old link, snapshot, replacement, revocation and receipt deletion');
  } finally {
    await prisma.invoiceShare.deleteMany({ where: { orderId } });
    await prisma.$executeRaw`DELETE FROM "TempahanDraft" WHERE "id" = ${orderId}`;
    await prisma.receiptDraft.deleteMany({ where: { id: receipt.id } });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
