-- Aureon Initial PostgreSQL Migration (consolidated from SQLite migrations 002..016)

-- 1. Users
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "email" TEXT,
    "password_hash" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'member' CHECK ("role" IN ('admin', 'member')),
    "is_active" INTEGER NOT NULL DEFAULT 1 CHECK ("is_active" IN (0, 1)),
    "token_version" INTEGER NOT NULL DEFAULT 1,
    "last_login_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "users_username_key" ON "users"("username");
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE UNIQUE INDEX "idx_users_username_lower" ON "users"(LOWER("username"));
CREATE UNIQUE INDEX "idx_users_email_lower" ON "users"(LOWER("email")) WHERE "email" IS NOT NULL;

-- 2. System & User Settings
CREATE TABLE "system_settings" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "system_settings_pkey" PRIMARY KEY ("key")
);

CREATE TABLE "user_settings" (
    "user_id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_settings_pkey" PRIMARY KEY ("user_id", "key"),
    CONSTRAINT "user_settings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- 3. Financial Categories
CREATE TABLE "financial_categories" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "name" TEXT NOT NULL,
    "category_type" TEXT NOT NULL CHECK ("category_type" IN ('income', 'expense')),
    "color" TEXT,
    "is_default" INTEGER NOT NULL DEFAULT 0 CHECK ("is_default" IN (0, 1)),
    "fallback_key" TEXT CHECK ("fallback_key" IS NULL OR "fallback_key" IN ('income_other', 'expense_other')),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "financial_categories_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "financial_categories_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "idx_financial_categories_user_type" ON "financial_categories"("user_id", "category_type");

-- 4. Credit Cards & Invoices
CREATE TABLE "credit_cards" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "name" TEXT NOT NULL,
    "brand" TEXT NOT NULL DEFAULT 'mastercard' CHECK ("brand" IN ('visa', 'mastercard', 'elo', 'amex', 'other', 'vr')),
    "last_four" TEXT NOT NULL,
    "limit_cents" INTEGER NOT NULL CHECK ("limit_cents" > 0),
    "initial_balance_cents" INTEGER NOT NULL DEFAULT 0 CHECK ("initial_balance_cents" >= 0),
    "closing_day" INTEGER CHECK ("closing_day" IS NULL OR ("closing_day" BETWEEN 1 AND 31)),
    "due_day" INTEGER CHECK ("due_day" IS NULL OR ("due_day" BETWEEN 1 AND 31)),
    "recharge_day" INTEGER CHECK ("recharge_day" IS NULL OR ("recharge_day" BETWEEN 1 AND 31)),
    "color" TEXT DEFAULT '#133C2E',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "credit_cards_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "credit_cards_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "idx_credit_cards_user" ON "credit_cards"("user_id");

CREATE TABLE "credit_card_invoices" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "credit_card_id" TEXT NOT NULL,
    "competence_month" TEXT NOT NULL,
    "closing_date" TEXT NOT NULL,
    "due_date" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open' CHECK ("status" IN ('open', 'paid')),
    "paid_at" DATE,
    "paid_amount_cents" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "credit_card_invoices_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "credit_card_invoices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "credit_card_invoices_credit_card_id_fkey" FOREIGN KEY ("credit_card_id") REFERENCES "credit_cards"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "credit_card_invoices_credit_card_id_competence_month_key" ON "credit_card_invoices"("credit_card_id", "competence_month");
CREATE INDEX "idx_credit_card_invoices_card_month" ON "credit_card_invoices"("credit_card_id", "competence_month");
CREATE INDEX "idx_credit_card_invoices_user_card_month" ON "credit_card_invoices"("user_id", "credit_card_id", "competence_month");

-- 5. Recurring Rules & Exclusions
CREATE TABLE "recurring_rules" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "kind" TEXT NOT NULL CHECK ("kind" IN ('income', 'expense')),
    "description" TEXT NOT NULL,
    "amount_cents" INTEGER NOT NULL CHECK ("amount_cents" > 0),
    "category_id" TEXT NOT NULL,
    "notes" TEXT,
    "frequency" TEXT NOT NULL CHECK ("frequency" IN ('monthly', 'yearly')),
    "day_of_month" INTEGER NOT NULL CHECK ("day_of_month" BETWEEN 1 AND 31),
    "start_date" TEXT NOT NULL,
    "end_date" TEXT,
    "is_active" INTEGER NOT NULL DEFAULT 1 CHECK ("is_active" IN (0, 1)),
    "credit_card_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "recurring_rules_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "recurring_rules_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "recurring_rules_credit_card_id_fkey" FOREIGN KEY ("credit_card_id") REFERENCES "credit_cards"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "idx_recurring_rules_user_active" ON "recurring_rules"("user_id", "is_active");
CREATE INDEX "idx_recurring_rules_credit_card" ON "recurring_rules"("credit_card_id") WHERE "credit_card_id" IS NOT NULL;

CREATE TABLE "recurring_exclusions" (
    "rule_id" TEXT NOT NULL,
    "occurrence_month" TEXT NOT NULL,

    CONSTRAINT "recurring_exclusions_pkey" PRIMARY KEY ("rule_id", "occurrence_month"),
    CONSTRAINT "recurring_exclusions_rule_id_fkey" FOREIGN KEY ("rule_id") REFERENCES "recurring_rules"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- 6. Income, Expenses & Cash Transactions
CREATE TABLE "income" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "category_id" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "amount_cents" INTEGER NOT NULL CHECK ("amount_cents" > 0),
    "received_date" TEXT NOT NULL,
    "recurrence" TEXT DEFAULT 'none' CHECK ("recurrence" IS NULL OR "recurrence" IN ('none', 'monthly', 'yearly')),
    "recurrence_rule_id" TEXT,
    "occurrence_month" TEXT,
    "credit_card_id" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "income_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "income_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "income_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "financial_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "income_recurrence_rule_id_fkey" FOREIGN KEY ("recurrence_rule_id") REFERENCES "recurring_rules"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "income_credit_card_id_fkey" FOREIGN KEY ("credit_card_id") REFERENCES "credit_cards"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "idx_income_received_date" ON "income"("received_date");
CREATE INDEX "idx_income_category" ON "income"("category_id");
CREATE INDEX "idx_income_user_received_date" ON "income"("user_id", "received_date");
CREATE UNIQUE INDEX "idx_income_recurrence_month" ON "income"("recurrence_rule_id", "occurrence_month") WHERE "recurrence_rule_id" IS NOT NULL;

CREATE TABLE "expenses" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "category_id" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "amount_cents" INTEGER NOT NULL CHECK ("amount_cents" > 0),
    "expense_date" TEXT NOT NULL,
    "due_date" TEXT,
    "payment_status" TEXT NOT NULL DEFAULT 'paid' CHECK ("payment_status" IN ('pending', 'paid')),
    "recurrence" TEXT DEFAULT 'none' CHECK ("recurrence" IS NULL OR "recurrence" IN ('none', 'monthly', 'yearly')),
    "recurrence_rule_id" TEXT,
    "occurrence_month" TEXT,
    "credit_card_id" TEXT,
    "invoice_month" TEXT,
    "installment_group_id" TEXT,
    "installment_number" INTEGER,
    "installment_total" INTEGER,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expenses_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "expenses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "expenses_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "financial_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "expenses_recurrence_rule_id_fkey" FOREIGN KEY ("recurrence_rule_id") REFERENCES "recurring_rules"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "expenses_credit_card_id_fkey" FOREIGN KEY ("credit_card_id") REFERENCES "credit_cards"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "idx_expenses_expense_date" ON "expenses"("expense_date");
CREATE INDEX "idx_expenses_category" ON "expenses"("category_id");
CREATE INDEX "idx_expenses_credit_card_month" ON "expenses"("credit_card_id", "invoice_month");
CREATE INDEX "idx_expenses_installment_group" ON "expenses"("installment_group_id");
CREATE INDEX "idx_expenses_user_expense_date" ON "expenses"("user_id", "expense_date");
CREATE INDEX "idx_expenses_user_card_month" ON "expenses"("user_id", "credit_card_id", "invoice_month");
CREATE UNIQUE INDEX "idx_expenses_recurrence_month" ON "expenses"("recurrence_rule_id", "occurrence_month") WHERE "recurrence_rule_id" IS NOT NULL;

CREATE TABLE "cash_transactions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "transaction_type" TEXT NOT NULL CHECK ("transaction_type" IN ('inflow', 'outflow', 'investment_deposit', 'investment_withdrawal')),
    "amount_cents" INTEGER NOT NULL CHECK ("amount_cents" > 0),
    "transaction_date" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "reference_type" TEXT CHECK ("reference_type" IS NULL OR "reference_type" IN ('income', 'expense', 'investment', 'dividend', 'manual')),
    "reference_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cash_transactions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "cash_transactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "idx_cash_transactions_date" ON "cash_transactions"("transaction_date");
CREATE INDEX "idx_cash_transactions_user_date" ON "cash_transactions"("user_id", "transaction_date");

-- 7. Assets, Prices, Investment Transactions & Positions
CREATE TABLE "assets" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "ticker" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "asset_type" TEXT NOT NULL CHECK ("asset_type" IN ('stock', 'fii', 'etf', 'bdr', 'fixed_income', 'other')),
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "assets_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "assets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "assets_user_id_ticker_key" ON "assets"("user_id", "ticker");
CREATE INDEX "idx_assets_type" ON "assets"("asset_type");
CREATE INDEX "idx_assets_user_type" ON "assets"("user_id", "asset_type");

CREATE TABLE "asset_prices" (
    "id" TEXT NOT NULL,
    "asset_id" TEXT NOT NULL,
    "price_cents" INTEGER NOT NULL CHECK ("price_cents" > 0),
    "reference_date" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'manual' CHECK ("source" IN ('manual', 'external_api')),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "asset_prices_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "asset_prices_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "asset_prices_asset_id_reference_date_key" ON "asset_prices"("asset_id", "reference_date");
CREATE INDEX "idx_asset_prices_asset_date" ON "asset_prices"("asset_id", "reference_date" DESC);

CREATE TABLE "investment_transactions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "asset_id" TEXT NOT NULL,
    "transaction_type" TEXT NOT NULL CHECK ("transaction_type" IN ('buy', 'sell')),
    "quantity" DOUBLE PRECISION NOT NULL CHECK ("quantity" > 0),
    "unit_price_cents" INTEGER NOT NULL CHECK ("unit_price_cents" > 0),
    "fees_cents" INTEGER NOT NULL DEFAULT 0 CHECK ("fees_cents" >= 0),
    "transaction_date" TEXT NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "investment_transactions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "investment_transactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "investment_transactions_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "idx_investment_transactions_asset_date" ON "investment_transactions"("asset_id", "transaction_date");
CREATE INDEX "idx_investment_transactions_date" ON "investment_transactions"("transaction_date");
CREATE INDEX "idx_inv_transactions_user_date" ON "investment_transactions"("user_id", "transaction_date");
CREATE INDEX "idx_inv_transactions_user_asset_date" ON "investment_transactions"("user_id", "asset_id", "transaction_date");

CREATE TABLE "investment_positions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "asset_id" TEXT NOT NULL,
    "quantity" DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK ("quantity" >= 0),
    "average_price_cents" DOUBLE PRECISION NOT NULL DEFAULT 0 CHECK ("average_price_cents" >= 0),
    "total_cost_cents" INTEGER NOT NULL DEFAULT 0,
    "realized_pnl_cents" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "investment_positions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "investment_positions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "investment_positions_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "investment_positions_user_id_asset_id_key" ON "investment_positions"("user_id", "asset_id");
CREATE INDEX "idx_investment_positions_asset" ON "investment_positions"("asset_id");
CREATE INDEX "idx_inv_positions_user_asset" ON "investment_positions"("user_id", "asset_id");

-- 8. Dividends
CREATE TABLE "dividends" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "asset_id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL CHECK ("event_type" IN ('dividend', 'jcp', 'fii_yield', 'amortization', 'other')),
    "amount_per_unit_cents" DOUBLE PRECISION NOT NULL CHECK ("amount_per_unit_cents" > 0),
    "quantity_reference" DOUBLE PRECISION NOT NULL CHECK ("quantity_reference" > 0),
    "total_amount_cents" INTEGER NOT NULL CHECK ("total_amount_cents" > 0),
    "announcement_date" TEXT,
    "com_date" TEXT NOT NULL,
    "ex_date" TEXT,
    "payment_date" TEXT NOT NULL,
    "payment_status" TEXT NOT NULL DEFAULT 'announced' CHECK ("payment_status" IN ('announced', 'pending', 'paid', 'cancelled')),
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dividends_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "dividends_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "dividends_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "idx_dividends_asset" ON "dividends"("asset_id");
CREATE INDEX "idx_dividends_payment_date" ON "dividends"("payment_date");
CREATE INDEX "idx_dividends_com_date" ON "dividends"("com_date");
CREATE INDEX "idx_dividends_status" ON "dividends"("payment_status");
CREATE INDEX "idx_dividends_user_payment_date" ON "dividends"("user_id", "payment_date");
CREATE INDEX "idx_dividends_user_asset" ON "dividends"("user_id", "asset_id");

-- 9. Fixed Income Investments
CREATE TABLE "fixed_income_investments" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "name" TEXT NOT NULL,
    "institution" TEXT,
    "product_type" TEXT NOT NULL CHECK ("product_type" IN ('cdb', 'lci_lca', 'tesouro', 'other')),
    "indexer" TEXT NOT NULL CHECK ("indexer" IN ('cdi', 'selic', 'ipca', 'prefixado')),
    "rate_value" DOUBLE PRECISION NOT NULL CHECK ("rate_value" > 0),
    "principal_cents" INTEGER NOT NULL CHECK ("principal_cents" > 0),
    "application_date" TEXT NOT NULL,
    "maturity_date" TEXT,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active' CHECK ("status" IN ('active', 'redeemed')),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fixed_income_investments_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "fixed_income_investments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "idx_fixed_income_app_date" ON "fixed_income_investments"("application_date");
CREATE INDEX "idx_fixed_income_user_app_date" ON "fixed_income_investments"("user_id", "application_date");

-- 10. Patrimonial Snapshots
CREATE TABLE "patrimonial_snapshots" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "reference_date" TEXT NOT NULL,
    "cash_balance_cents" INTEGER NOT NULL DEFAULT 0,
    "investment_value_cents" INTEGER NOT NULL DEFAULT 0,
    "total_patrimony_cents" INTEGER NOT NULL DEFAULT 0,
    "total_invested_cents" INTEGER NOT NULL DEFAULT 0,
    "unrealized_pnl_cents" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "patrimonial_snapshots_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "patrimonial_snapshots_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "patrimonial_snapshots_user_id_reference_date_key" ON "patrimonial_snapshots"("user_id", "reference_date");
CREATE INDEX "idx_snapshots_date" ON "patrimonial_snapshots"("reference_date");
CREATE INDEX "idx_snapshots_user_date" ON "patrimonial_snapshots"("user_id", "reference_date");

-- Initial default system settings
INSERT INTO "system_settings" ("key", "value") VALUES
    ('allowed_origins', ''),
    ('registration_mode', 'open')
ON CONFLICT ("key") DO NOTHING;
