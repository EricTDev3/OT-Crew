-- CreateTable
CREATE TABLE "OtSelection" (
    "id" SERIAL NOT NULL,
    "companyId" INTEGER NOT NULL,
    "requestId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "selectedById" INTEGER NOT NULL,
    "hoursGranted" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OtSelection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OtSelection_requestId_userId_key" ON "OtSelection"("requestId", "userId");

-- AddForeignKey
ALTER TABLE "OtSelection" ADD CONSTRAINT "OtSelection_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OtSelection" ADD CONSTRAINT "OtSelection_requestId_companyId_fkey" FOREIGN KEY ("requestId", "companyId") REFERENCES "OtRequest"("id", "companyId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OtSelection" ADD CONSTRAINT "OtSelection_userId_companyId_fkey" FOREIGN KEY ("userId", "companyId") REFERENCES "User"("id", "companyId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OtSelection" ADD CONSTRAINT "OtSelection_selectedById_companyId_fkey" FOREIGN KEY ("selectedById", "companyId") REFERENCES "User"("id", "companyId") ON DELETE NO ACTION ON UPDATE CASCADE;
