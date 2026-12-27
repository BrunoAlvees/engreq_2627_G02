-- CreateTable
CREATE TABLE "BasketComposition" (
    "id" TEXT NOT NULL,
    "basketId" TEXT NOT NULL,
    "deliveryDateId" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3),

    CONSTRAINT "BasketComposition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BasketCompositionLine" (
    "compositionId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "amount" DECIMAL(12,3) NOT NULL,
    "unit" "Unit" NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "BasketCompositionLine_pkey" PRIMARY KEY ("compositionId","productId")
);

-- CreateIndex
CREATE UNIQUE INDEX "BasketComposition_basketId_deliveryDateId_key" ON "BasketComposition"("basketId", "deliveryDateId");

-- AddForeignKey
ALTER TABLE "BasketComposition" ADD CONSTRAINT "BasketComposition_basketId_fkey" FOREIGN KEY ("basketId") REFERENCES "Basket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BasketComposition" ADD CONSTRAINT "BasketComposition_deliveryDateId_fkey" FOREIGN KEY ("deliveryDateId") REFERENCES "DeliveryDate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BasketCompositionLine" ADD CONSTRAINT "BasketCompositionLine_compositionId_fkey" FOREIGN KEY ("compositionId") REFERENCES "BasketComposition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BasketCompositionLine" ADD CONSTRAINT "BasketCompositionLine_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
