const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgres://fincore:change_me_local_only@localhost:5432/fincore' });
async function initDb() {
  await pool.query(`CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'customer', created_at TIMESTAMPTZ DEFAULT now());
    CREATE TABLE IF NOT EXISTS wallets (
    id UUID PRIMARY KEY, user_id UUID NOT NULL REFERENCES users(id), currency CHAR(3) NOT NULL DEFAULT 'INR', opening_balance NUMERIC(18,2) NOT NULL DEFAULT 0 CHECK(opening_balance >= 0),
    created_at TIMESTAMPTZ DEFAULT now());
    CREATE TABLE IF NOT EXISTS beneficiaries (
    id UUID PRIMARY KEY, user_id UUID NOT NULL REFERENCES users(id), name TEXT NOT NULL,
    account_ref TEXT NOT NULL, created_at TIMESTAMPTZ DEFAULT now());
    CREATE TABLE IF NOT EXISTS transfers (
    id UUID PRIMARY KEY, from_wallet UUID NOT NULL REFERENCES wallets(id), to_wallet UUID NOT NULL REFERENCES wallets(id),
    amount NUMERIC(18,2) NOT NULL CHECK(amount > 0), currency CHAR(3) NOT NULL, status TEXT NOT NULL,
    idempotency_key TEXT UNIQUE NOT NULL, description TEXT DEFAULT '', created_at TIMESTAMPTZ DEFAULT now());
    CREATE TABLE IF NOT EXISTS ledger_entries (
    id UUID PRIMARY KEY, transfer_id UUID NOT NULL REFERENCES transfers(id), wallet_id UUID NOT NULL REFERENCES wallets(id),
    entry_type TEXT NOT NULL CHECK(entry_type IN ('debit','credit')), amount NUMERIC(18,2) NOT NULL CHECK(amount > 0),
    currency CHAR(3) NOT NULL, created_at TIMESTAMPTZ DEFAULT now());
    ALTER TABLE wallets ADD COLUMN IF NOT EXISTS opening_balance NUMERIC(18,2) NOT NULL DEFAULT 0;
    ALTER TABLE wallets ALTER COLUMN opening_balance SET DEFAULT 0;
    CREATE INDEX IF NOT EXISTS idx_ledger_wallet ON ledger_entries(wallet_id, created_at DESC);
    CREATE TABLE IF NOT EXISTS disputes (id UUID PRIMARY KEY, transfer_id UUID NOT NULL REFERENCES transfers(id),
    user_id UUID NOT NULL REFERENCES users(id), reason TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', created_at TIMESTAMPTZ DEFAULT now());
    CREATE TABLE IF NOT EXISTS audit_logs (id UUID PRIMARY KEY, user_id UUID, action TEXT NOT NULL, entity_id UUID, metadata JSONB DEFAULT '{}', created_at TIMESTAMPTZ DEFAULT now());`);
  const treasuryUser='00000000-0000-4000-8000-000000000001';
  const treasuryWallet='00000000-0000-4000-8000-000000000002';
  await pool.query("INSERT INTO users(id,name,email,password_hash,role) VALUES($1,'FinCore Treasury','treasury@system.invalid','DISABLED','admin') ON CONFLICT(id) DO NOTHING",[treasuryUser]);
  await pool.query("INSERT INTO wallets(id,user_id,currency,opening_balance) VALUES($1,$2,'INR',1000000000) ON CONFLICT(id) DO NOTHING",[treasuryWallet,treasuryUser]);
}
module.exports = { pool, initDb };
