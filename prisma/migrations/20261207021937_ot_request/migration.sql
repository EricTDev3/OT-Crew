-- CreateTable
CREATE TABLE "OtRequest" (
    "id" SERIAL NOT NULL,
    "companyId" INTEGER NOT NULL,
    "departmentId" INTEGER NOT NULL,
    "createdById" INTEGER NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "hours" INTEGER NOT NULL,
    "personnelNeeded" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "closedAt" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OtRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OtRequest_companyId_departmentId_startsAt_idx" ON "OtRequest"("companyId", "departmentId", "startsAt");

-- CreateIndex
CREATE UNIQUE INDEX "OtRequest_id_companyId_key" ON "OtRequest"("id", "companyId");

-- AddForeignKey
ALTER TABLE "OtRequest" ADD CONSTRAINT "OtRequest_createdById_companyId_fkey" FOREIGN KEY ("createdById", "companyId") REFERENCES "User"("id", "companyId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OtRequest" ADD CONSTRAINT "OtRequest_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OtRequest" ADD CONSTRAINT "OtRequest_departmentId_companyId_fkey" FOREIGN KEY ("departmentId", "companyId") REFERENCES "Department"("id", "companyId") ON DELETE NO ACTION ON UPDATE CASCADE;
