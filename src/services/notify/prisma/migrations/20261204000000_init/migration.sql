-- CreateEnum
CREATE TYPE "delivery_status" AS ENUM ('sent', 'failed', 'suppressed', 'throttled');

-- CreateTable
CREATE TABLE "email_delivery" (
    "id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "template" TEXT NOT NULL,
    "to" TEXT NOT NULL,
    "status" "delivery_status" NOT NULL,
    "message_id" TEXT,
    "error" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_delivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_suppression" (
    "address" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_suppression_pkey" PRIMARY KEY ("address")
);

-- CreateIndex
CREATE UNIQUE INDEX "email_delivery_event_id_key" ON "email_delivery"("event_id");

-- CreateIndex
CREATE INDEX "email_delivery_to_created_at_idx" ON "email_delivery"("to", "created_at");


-- Service kit tables
create table outbox_event (
  id uuid primary key,
  type text not null,
  subject text not null,
  envelope jsonb not null,
  created_at timestamptz not null default now(),
  published_at timestamptz
);
create index outbox_event_pending_idx on outbox_event (created_at) where published_at is null;
create table processed_event (
  event_id uuid,
  consumer text,
  processed_at timestamptz not null default now(),
  primary key (event_id, consumer)
);
create table idempotency_key (
  user_id text,
  route text,
  key text,
  request_hash text not null,
  status int,
  body jsonb,
  created_at timestamptz not null default now(),
  primary key (user_id, route, key)
);
