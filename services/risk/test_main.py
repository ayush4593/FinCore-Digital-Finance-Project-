from decimal import Decimal
from main import Transaction, assess

def test_low_risk():
    result = assess(Transaction(amount=Decimal("100")))
    assert result.level == "low" and result.score == 0

def test_combined_flags():
    result = assess(Transaction(amount=Decimal("60000"), transactions_last_hour=7, new_beneficiary=True, country_mismatch=True))
    assert result.level == "high" and len(result.flags) == 4

def test_score_is_bounded():
    result = assess(Transaction(amount=Decimal("999999"), transactions_last_hour=999, new_beneficiary=True, country_mismatch=True))
    assert 0 <= result.score <= 100
