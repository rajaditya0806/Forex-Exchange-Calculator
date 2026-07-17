import os
import json
import httpx
from enum import Enum
from datetime import datetime
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

# 1. Initialize the Application
app = FastAPI(
    title="FX-Calculator API",
    description="Transparent cross-border payout calculator with live multi-currency rates.",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 2. Data Structures
class TransferMethod(str, Enum):
    BANK = "traditional_bank"
    FINTECH = "fintech"

class PayoutRequest(BaseModel):
    source_currency: str = Field(..., min_length=3, max_length=3, json_schema_extra={"example": "USD"})
    target_currency: str = Field(..., min_length=3, max_length=3, json_schema_extra={"example": "INR"})
    gross_amount: float = Field(..., gt=0, json_schema_extra={"example": 5000.0})
    method: TransferMethod

class CompareRequest(BaseModel):
    source_currency: str = Field(..., min_length=3, max_length=3, json_schema_extra={"example": "USD"})
    target_currency: str = Field(..., min_length=3, max_length=3, json_schema_extra={"example": "INR"})
    gross_amount: float = Field(..., gt=0, json_schema_extra={"example": 5000.0})

class PayoutResponse(BaseModel):
    gross_amount: float
    mid_market_rate: float
    mid_market_value: float
    fx_markup_fee: float
    swift_fee: float
    local_receiving_fee: float
    total_fees_deducted: float
    net_payout: float
    provider_name: str
    provider_tagline: str
    delivery_time: str
    provider_logo_color: str

class CompareResponse(BaseModel):
    bank_route: PayoutResponse
    fintech_route: PayoutResponse
    recommendation: str
    total_savings: float
    rate_source: str
    rate_fetched_at: str

# 3. Provider profiles — real-world presentation data
PROVIDERS = {
    TransferMethod.BANK: {
        "name": "Wells Fargo",
        "tagline": "Legacy SWIFT rail · 3–5 business days",
        "delivery_time": "3–5 business days",
        "logo_color": "#D71E28",
        "markup_pct": 0.025,
        "swift_fee_usd": 25.0,
        "local_fee_usd": 10.0,
    },
    TransferMethod.FINTECH: {
        "name": "Wise",
        "tagline": "Modern local rails · minutes",
        "delivery_time": "Within minutes",
        "logo_color": "#9EEA47",
        "markup_pct": 0.005,
        "swift_fee_usd": 0.0,
        "local_fee_usd": 0.0,
    },
}

# 4. Per-currency minimum transfer amounts.
# Banks refuse transfers below these thresholds because flat fees would consume
# most of the principal. Values are in each currency's own units.
MINIMUM_AMOUNTS = {
    "USD": 35.90, "EUR": 33.00, "GBP": 28.00, "INR": 3000.00, "JPY": 5400.00,
    "AUD": 55.00, "CAD": 49.00, "SGD": 48.00, "AED": 132.00, "PHP": 2100.00,
    "BRL": 180.00, "MXN": 640.00, "NGN": 57000.00, "PKR": 10000.00, "BDT": 4200.00,
    "ZAR": 680.00, "KES": 5700.00, "EGP": 1760.00, "VND": 880000.00, "THB": 1280.00,
    "IDR": 570000.00, "MYR": 170.00, "TRY": 1170.00, "CNY": 260.00, "HKD": 280.00,
    "CHF": 32.00, "SEK": 380.00, "NOK": 385.00, "PLN": 145.00, "RUB": 3300.00,
}

CURRENCY_SYMBOLS = {
    "USD": "$", "EUR": "€", "GBP": "£", "INR": "₹", "JPY": "¥", "AUD": "A$",
    "CAD": "C$", "SGD": "S$", "AED": "د.إ", "PHP": "₱", "BRL": "R$", "MXN": "Mex$",
    "NGN": "₦", "PKR": "₨", "BDT": "৳", "ZAR": "R", "KES": "KSh", "EGP": "E£",
    "VND": "₫", "THB": "฿", "IDR": "Rp", "MYR": "RM", "TRY": "₺", "CNY": "¥",
    "HKD": "HK$", "CHF": "Fr", "SEK": "kr", "NOK": "kr", "PLN": "zł", "RUB": "₽",
}

def get_minimum(currency: str) -> float:
    """Return the minimum transfer amount for a currency (defaults to USD 35.90 equivalent fallback)."""
    if currency in MINIMUM_AMOUNTS:
        return MINIMUM_AMOUNTS[currency]
    # Unknown currency: fall back to USD minimum via rough conversion
    usd_min = MINIMUM_AMOUNTS["USD"]
    rate = get_fallback_rate_safe("USD", currency)
    return round(usd_min * rate, 2) if rate else usd_min

def validate_minimum(gross_amount: float, source_currency: str) -> None:
    """Raise an HTTPException with a currency-specific message if the amount is too small."""
    minimum = get_minimum(source_currency)
    if gross_amount <= minimum:
        symbol = CURRENCY_SYMBOLS.get(source_currency, "")
        min_display = f"{symbol}{minimum:,.2f}" if symbol else f"{minimum:,.2f} {source_currency}"
        raise HTTPException(
            status_code=422,
            detail={
                "error": "amount_below_minimum",
                "message": (
                    f"Amount must be greater than {min_display}. "
                    f"Traditional bank fees would completely consume transfers smaller than this."
                ),
                "minimum": minimum,
                "currency": source_currency,
                "symbol": symbol,
            },
        )

# 5. Multi-currency fallback rates (used if no API key or provider is unreachable).
# Covers many country pairs beyond USD→INR so the calculator stays functional.
FALLBACK_RATES = {
    "USD": {"USD": 1.0, "EUR": 0.921, "GBP": 0.789, "INR": 83.50, "JPY": 149.8,
            "AUD": 1.521, "CAD": 1.362, "SGD": 1.345, "AED": 3.672, "PHP": 57.80,
            "BRL": 5.04, "MXN": 17.42, "NGN": 1602.0, "PKR": 278.5, "BDT": 117.0,
            "ZAR": 18.65, "KES": 159.0, "EGP": 48.9, "VND": 24500.0, "THB": 35.6,
            "IDR": 15820.0, "MYR": 4.72, "TRY": 32.4, "RUB": 92.5, "CNY": 7.24,
            "HKD": 7.82, "CHF": 0.884, "SEK": 10.62, "NOK": 10.71, "PLN": 4.02},
    "EUR": {"EUR": 1.0, "USD": 1.085, "GBP": 0.857, "INR": 90.65, "JPY": 162.6,
            "AUD": 1.652, "CAD": 1.479, "SGD": 1.461, "AED": 3.987, "PHP": 62.76,
            "BRL": 5.476, "MXN": 18.91, "NGN": 1740.0, "PKR": 302.4, "BDT": 127.1,
            "ZAR": 20.24, "KES": 172.7, "EGP": 53.1, "VND": 26630.0, "THB": 38.66,
            "IDR": 17170.0, "MYR": 5.126, "TRY": 35.18, "RUB": 100.4, "CNY": 7.862,
            "HKD": 8.487, "CHF": 0.960, "SEK": 11.53, "NOK": 11.63, "PLN": 4.367},
    "GBP": {"GBP": 1.0, "USD": 1.267, "EUR": 1.167, "INR": 105.84, "JPY": 189.9,
            "AUD": 1.928, "CAD": 1.726, "SGD": 1.705, "AED": 4.655, "PHP": 73.25,
            "BRL": 6.389, "MXN": 22.08, "NGN": 2030.0, "PKR": 353.0, "BDT": 148.4,
            "ZAR": 23.62, "KES": 201.5, "EGP": 61.96, "VND": 31080.0, "THB": 45.12,
            "IDR": 20050.0, "MYR": 5.983, "TRY": 41.06, "RUB": 117.2, "CNY": 9.173,
            "HKD": 9.91, "CHF": 1.121, "SEK": 13.46, "NOK": 13.58, "PLN": 5.098},
}

# Build full symmetric matrix from the USD base + EUR/GBP bases for any pair
def get_fallback_rate(source: str, target: str) -> float:
    rate = get_fallback_rate_safe(source, target)
    if rate == 0.0:
        raise HTTPException(status_code=400, detail=f"No fallback rate for {source}/{target}.")
    return rate

def get_fallback_rate_safe(source: str, target: str) -> float:
    """Like get_fallback_rate but returns 0.0 instead of raising. Used in non-request contexts."""
    for base in ("USD", "EUR", "GBP"):
        if source in FALLBACK_RATES.get(base, {}) and target in FALLBACK_RATES.get(base, {}):
            src_to_base = FALLBACK_RATES[base][source]
            tgt_to_base = FALLBACK_RATES[base][target]
            return round(tgt_to_base / src_to_base, 6)
    usd = FALLBACK_RATES["USD"]
    if source in usd and target in usd:
        return round(usd[target] / usd[source], 6)
    return 0.0

# 5. Live rate fetch — three-tier strategy (no API key required for tier 1 & 2)
#
#  Tier 1: Frankfurter (api.frankfurter.app) — free, no key, ECB-backed,
#          covers EUR-anchored currencies + USD cross-rates.
#  Tier 2: exchangerate-api.com — free tier (1 500 req/mo); set
#          EXCHANGE_RATE_API_KEY in backend/.env to enable.
#  Tier 3: Bundled offline rates — always available, updated manually.

async def _try_frankfurter(source: str, target: str, client: httpx.AsyncClient) -> float | None:
    """Fetch mid-market rate from api.frankfurter.app. Returns None on any failure."""
    if source == target:
        return 1.0
    try:
        url = f"https://api.frankfurter.app/latest?from={source}&to={target}"
        r = await client.get(url, timeout=8.0)
        if r.status_code != 200:
            return None
        data = r.json()
        rates = data.get("rates", {})
        return float(rates[target]) if target in rates else None
    except Exception:
        return None

async def _try_exchangerate_api(source: str, target: str, client: httpx.AsyncClient) -> float | None:
    """Fetch rate from exchangerate-api.com using the EXCHANGE_RATE_API_KEY env var."""
    api_key = os.getenv("EXCHANGE_RATE_API_KEY", "").strip()
    if not api_key:
        return None
    try:
        url = f"https://v6.exchangerate-api.com/v6/{api_key}/pair/{source}/{target}"
        r = await client.get(url, timeout=8.0)
        if r.status_code != 200:
            return None
        data = r.json()
        if data.get("result") != "success" or "conversion_rate" not in data:
            return None
        return float(data["conversion_rate"])
    except Exception:
        return None

async def get_live_rate(source: str, target: str) -> tuple[float, str]:
    """Returns (rate, source_label) using the best available data source."""
    async with httpx.AsyncClient() as client:
        # Tier 1 — Frankfurter (no key required)
        rate = await _try_frankfurter(source, target, client)
        if rate is not None:
            return rate, "api.frankfurter.app (live · no key required)"

        # Tier 2 — exchangerate-api.com (optional EXCHANGE_RATE_API_KEY)
        rate = await _try_exchangerate_api(source, target, client)
        if rate is not None:
            return rate, "exchangerate-api.com (live)"

    # Tier 3 — bundled offline rates
    rate = get_fallback_rate(source, target)
    return rate, "bundled offline rates (set EXCHANGE_RATE_API_KEY for live)"

# 6. Business logic
def calculate_deductions(gross_amount: float, rate: float, method: TransferMethod) -> dict:
    profile = PROVIDERS[method]
    mid_market_value = gross_amount * rate

    markup_pct = profile["markup_pct"]
    swift_fee_usd = profile["swift_fee_usd"]
    local_fee_usd = profile["local_fee_usd"]

    fx_markup_fee = mid_market_value * markup_pct
    swift_fee = swift_fee_usd * rate
    local_receiving_fee = local_fee_usd * rate

    total_fees = fx_markup_fee + swift_fee + local_receiving_fee
    net_payout = mid_market_value - total_fees

    return {
        "gross_amount": round(gross_amount, 2),
        "mid_market_rate": round(rate, 4),
        "mid_market_value": round(mid_market_value, 2),
        "fx_markup_fee": round(fx_markup_fee, 2),
        "swift_fee": round(swift_fee, 2),
        "local_receiving_fee": round(local_receiving_fee, 2),
        "total_fees_deducted": round(total_fees, 2),
        "net_payout": round(net_payout, 2),
        "provider_name": profile["name"],
        "provider_tagline": profile["tagline"],
        "delivery_time": profile["delivery_time"],
        "provider_logo_color": profile["logo_color"],
    }

# 7. Endpoints
@app.get("/")
async def root():
    return {"service": "FX-Calculator API", "version": "2.0.0", "status": "live"}

@app.get("/health")
async def health():
    return {"status": "ok", "time": datetime.utcnow().isoformat()}

@app.get("/currencies")
async def list_currencies():
    """Return the supported currency list for the frontend picker."""
    usd = FALLBACK_RATES["USD"]
    return {
        "currencies": [
            {"code": c, "anchor": "USD", "rate_to_usd": round(1 / r, 6) if r else 0}
            for c, r in usd.items()
        ]
    }

@app.post("/calculate-payout", response_model=PayoutResponse)
async def calculate_payout(request: PayoutRequest):
    validate_minimum(request.gross_amount, request.source_currency)
    rate, _ = await get_live_rate(request.source_currency, request.target_currency)
    return calculate_deductions(request.gross_amount, rate, request.method)

@app.post("/compare-routes", response_model=CompareResponse)
async def compare_routes(request: CompareRequest):
    validate_minimum(request.gross_amount, request.source_currency)
    rate, source_label = await get_live_rate(request.source_currency, request.target_currency)

    bank_result = calculate_deductions(request.gross_amount, rate, TransferMethod.BANK)
    fintech_result = calculate_deductions(request.gross_amount, rate, TransferMethod.FINTECH)

    savings = bank_result["total_fees_deducted"] - fintech_result["total_fees_deducted"]

    return {
        "bank_route": bank_result,
        "fintech_route": fintech_result,
        "recommendation": "FINTECH" if savings > 0 else "BANK",
        "total_savings": round(savings, 2),
        "rate_source": source_label,
        "rate_fetched_at": datetime.utcnow().isoformat() + "Z",
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
