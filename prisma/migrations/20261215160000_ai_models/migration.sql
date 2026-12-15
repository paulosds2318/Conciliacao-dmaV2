-- CreateTable
CREATE TABLE "ai_task_configs" (
    "task" TEXT NOT NULL,
    "primaryModel" TEXT NOT NULL,
    "fallbackModel" TEXT,
    "updatedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_task_configs_pkey" PRIMARY KEY ("task")
);

-- CreateTable
CREATE TABLE "ai_config_history" (
    "id" TEXT NOT NULL,
    "task" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "oldValue" TEXT,
    "newValue" TEXT,
    "changedById" TEXT,
    "changedByName" TEXT,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_config_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_model_catalog" (
    "modelId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "promptPriceUsd" DECIMAL(20,12),
    "completionPriceUsd" DECIMAL(20,12),
    "contextLength" INTEGER,
    "acceptsFiles" BOOLEAN NOT NULL DEFAULT false,
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_model_catalog_pkey" PRIMARY KEY ("modelId")
);

-- CreateIndex
CREATE INDEX "ai_config_history_changedAt_idx" ON "ai_config_history"("changedAt");
