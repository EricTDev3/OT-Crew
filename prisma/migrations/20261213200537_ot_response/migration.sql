-- CreateEnum
CREATE TYPE "OtAnswer" AS ENUM ('AVAILABLE', 'DECLINE');

-- CreateTable
CREATE TABLE "OtResponse" (
    "id" SERIAL NOT NULL,
    "companyId" INTEGER NOT NULL,
    "requestId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "answer" "OtAnswer" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OtResponse_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OtResponse_requestId_userId_key" ON "OtResponse"("requestId", "userId");

-- AddForeignKey
ALTER TABLE "OtResponse" ADD CONSTRAINT "OtResponse_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OtResponse" ADD CONSTRAINT "OtResponse_requestId_companyId_fkey" FOREIGN KEY ("requestId", "companyId") REFERENCES "OtRequest"("id", "companyId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OtResponse" ADD CONSTRAINT "OtResponse_userId_companyId_fkey" FOREIGN KEY ("userId", "companyId") REFERENCES "User"("id", "companyId") ON DELETE NO ACTION ON UPDATE CASCADE;
