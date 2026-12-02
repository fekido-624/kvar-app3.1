CREATE TABLE "InvoiceShare" (
  "orderId" TEXT NOT NULL PRIMARY KEY,
  "receiptId" TEXT NOT NULL,
  "token" TEXT NOT NULL,
  "pdf" BLOB NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InvoiceShare_receiptId_fkey" FOREIGN KEY ("receiptId") REFERENCES "ReceiptDraft" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "InvoiceShare_token_key" ON "InvoiceShare"("token");
CREATE INDEX "InvoiceShare_receiptId_idx" ON "InvoiceShare"("receiptId");
