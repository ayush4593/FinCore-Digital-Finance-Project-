# FinCore simulated incident runbook

## Scenario: duplicate transfer request
1. Record the request ID and idempotency key from the client request.
2. Query `transfers` by `idempotency_key`; there should be at most one transfer.
3. Query `ledger_entries` by `transfer_id`; there must be exactly one debit and one credit of the same amount/currency.
4. If entries are missing or unbalanced, stop further processing and preserve evidence. Do not manually edit ledger rows.
5. Add a regression test, fix the transaction boundary, and verify retry behavior.

## Useful SQL checks
```sql
SELECT idempotency_key, count(*) FROM transfers GROUP BY idempotency_key HAVING count(*) > 1;
SELECT transfer_id, currency, sum(CASE WHEN entry_type='debit' THEN amount ELSE -amount END) AS imbalance
FROM ledger_entries GROUP BY transfer_id, currency HAVING sum(CASE WHEN entry_type='debit' THEN amount ELSE -amount END) <> 0;
```

The starter has no external provider webhooks or production telemetry; do not claim those incidents have been fully exercised.
