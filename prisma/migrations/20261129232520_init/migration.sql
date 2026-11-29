-- CreateEnum
CREATE TYPE "Role" AS ENUM ('OWNER', 'STAFF');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('REQUESTED', 'CONFIRMED', 'DONE', 'DECLINED', 'CANCELLED');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'STAFF',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Message" (
    "id" TEXT NOT NULL,
    "messageNo" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "handled" BOOLEAN NOT NULL DEFAULT false,
    "locale" TEXT NOT NULL DEFAULT 'en',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ActivityLog" (
    "id" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT,
    "detail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ActivityLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Crew" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Crew_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Job" (
    "id" TEXT NOT NULL,
    "jobNo" SERIAL NOT NULL,
    "token" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "street" TEXT NOT NULL,
    "postcode" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "service" TEXT NOT NULL,
    "area" INTEGER NOT NULL,
    "bathrooms" INTEGER NOT NULL,
    "extras" TEXT[],
    "frequency" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "hours" DOUBLE PRECISION NOT NULL,
    "subtotalCents" INTEGER NOT NULL,
    "discountCents" INTEGER NOT NULL,
    "surchargeCents" INTEGER NOT NULL,
    "totalCents" INTEGER NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'REQUESTED',
    "crewId" TEXT,
    "cancelFeeCents" INTEGER NOT NULL DEFAULT 0,
    "note" TEXT,
    "locale" TEXT NOT NULL DEFAULT 'en',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Job_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Message_messageNo_key" ON "Message"("messageNo");

-- CreateIndex
CREATE UNIQUE INDEX "Job_jobNo_key" ON "Job"("jobNo");

-- CreateIndex
CREATE UNIQUE INDEX "Job_token_key" ON "Job"("token");

-- CreateIndex
CREATE INDEX "Job_date_status_idx" ON "Job"("date", "status");

-- CreateIndex
CREATE INDEX "Job_crewId_date_idx" ON "Job"("crewId", "date");

-- AddForeignKey
ALTER TABLE "Job" ADD CONSTRAINT "Job_crewId_fkey" FOREIGN KEY ("crewId") REFERENCES "Crew"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Extra rules the database enforces itself.
ALTER TABLE "Job" ADD CONSTRAINT "job_size" CHECK ("area" BETWEEN 10 AND 2000 AND "bathrooms" BETWEEN 0 AND 10 AND "hours" > 0);
ALTER TABLE "Job" ADD CONSTRAINT "job_money" CHECK ("subtotalCents" >= 0 AND "discountCents" >= 0 AND "surchargeCents" >= 0 AND "totalCents" >= 0 AND "cancelFeeCents" >= 0);
ALTER TABLE "Job" ADD CONSTRAINT "job_postcode" CHECK ("postcode" ~ '^[1-9][0-9]{3}$');
-- A confirmed or finished job always has a crew.
ALTER TABLE "Job" ADD CONSTRAINT "job_crew_when_confirmed" CHECK ("status" NOT IN ('CONFIRMED', 'DONE') OR "crewId" IS NOT NULL);
