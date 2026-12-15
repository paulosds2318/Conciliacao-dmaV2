-- CreateTable
CREATE TABLE "ai_calls" (
    "id" TEXT NOT NULL,
    "task" TEXT NOT NULL DEFAULT 'document_comparison',
    "model" TEXT NOT NULL,
    "provider" TEXT,
    "requestId" TEXT,
    "generationId" TEXT,
    "promptTokens" INTEGER,
    "completionTokens" INTEGER,
    "cachedTokens" INTEGER,
    "reasoningTokens" INTEGER,
    "costUsd" DECIMAL(14,6),
    "fxRate" DECIMAL(10,4),
    "costBrl" DECIMAL(14,6),
    "latencyMs" INTEGER,
    "status" TEXT NOT NULL,
    "error" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_calls_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fx_rates" (
    "id" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "rate" DECIMAL(10,4) NOT NULL,
    "setById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fx_rates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_budgets" (
    "month" TEXT NOT NULL,
    "limitBrl" DECIMAL(14,2) NOT NULL,
    "alert80SentAt" TIMESTAMP(3),
    "alert100SentAt" TIMESTAMP(3),

    CONSTRAINT "ai_budgets_pkey" PRIMARY KEY ("month")
);

-- CreateIndex
CREATE INDEX "ai_calls_at_idx" ON "ai_calls"("at");

-- CreateIndex
CREATE INDEX "ai_calls_requestId_idx" ON "ai_calls"("requestId");

-- CreateIndex
CREATE INDEX "fx_rates_source_date_idx" ON "fx_rates"("source", "date");
