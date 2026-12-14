from decimal import Decimal
from fastapi import FastAPI
from pydantic import BaseModel, Field
from typing import Literal

app = FastAPI(title="FinCore Risk Analytics", version="1.0.0", description="Synthetic-data decision support; scores are not proof of fraud.")
class Transaction(BaseModel):
    amount: Decimal = Field(gt=0, le=Decimal("10000000"))
    currency: str = Field(default="INR", min_length=3, max_length=3)
    transactions_last_hour: int = Field(default=0, ge=0, le=10000)
    new_beneficiary: bool = False
    country_mismatch: bool = False
class RiskResult(BaseModel):
    score: int
    level: Literal["low", "medium", "high"]
    flags: list[str]
    disclaimer: str = "Decision support only. A risk score is not proof of fraud; human review is required."

def assess(tx: Transaction) -> RiskResult:
    score, flags = 0, []
    if tx.amount >= Decimal("50000"):
        score += 30; flags.append("high_value_transaction")
    if tx.transactions_last_hour >= 5:
        score += min(40, (tx.transactions_last_hour - 4) * 8); flags.append("high_velocity")
    if tx.new_beneficiary:
        score += 15; flags.append("new_beneficiary")
    if tx.country_mismatch:
        score += 25; flags.append("country_mismatch")
    score = min(score, 100)
    level = "high" if score >= 60 else "medium" if score >= 30 else "low"
    return RiskResult(score=score, level=level, flags=flags)
@app.get("/health")
def health(): return {"status":"ok","service":"risk-analytics"}
@app.post("/v1/assess", response_model=RiskResult)
def risk_assess(tx: Transaction): return assess(tx)
