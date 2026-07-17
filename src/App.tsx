import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  Zap,
  TrendingDown,
  Sparkles,
  Globe2,
  Info,
  Check,
  ChevronDown,
  Clock,
  ShieldCheck,
} from 'lucide-react';

type Method = 'traditional_bank' | 'fintech';

interface PayoutResponse {
  gross_amount: number;
  mid_market_rate: number;
  mid_market_value: number;
  fx_markup_fee: number;
  swift_fee: number;
  local_receiving_fee: number;
  total_fees_deducted: number;
  net_payout: number;
  provider_name?: string;
  provider_tagline?: string;
  delivery_time?: string;
  provider_logo_color?: string;
}

interface CompareResponse {
  bank_route: PayoutResponse;
  fintech_route: PayoutResponse;
  recommendation: string;
  total_savings: number;
  rate_source?: string;
  rate_fetched_at?: string;
}

const CURRENCIES = [
  { code: 'USD', name: 'US Dollar', region: 'Americas' },
  { code: 'EUR', name: 'Euro', region: 'Europe' },
  { code: 'GBP', name: 'British Pound', region: 'Europe' },
  { code: 'INR', name: 'Indian Rupee', region: 'Asia' },
  { code: 'JPY', name: 'Japanese Yen', region: 'Asia' },
  { code: 'AUD', name: 'Australian Dollar', region: 'Oceania' },
  { code: 'CAD', name: 'Canadian Dollar', region: 'Americas' },
  { code: 'SGD', name: 'Singapore Dollar', region: 'Asia' },
  { code: 'AED', name: 'UAE Dirham', region: 'Middle East' },
  { code: 'PHP', name: 'Philippine Peso', region: 'Asia' },
  { code: 'BRL', name: 'Brazilian Real', region: 'Americas' },
  { code: 'MXN', name: 'Mexican Peso', region: 'Americas' },
  { code: 'NGN', name: 'Nigerian Naira', region: 'Africa' },
  { code: 'PKR', name: 'Pakistani Rupee', region: 'Asia' },
  { code: 'BDT', name: 'Bangladeshi Taka', region: 'Asia' },
  { code: 'ZAR', name: 'South African Rand', region: 'Africa' },
  { code: 'KES', name: 'Kenyan Shilling', region: 'Africa' },
  { code: 'EGP', name: 'Egyptian Pound', region: 'Africa' },
  { code: 'VND', name: 'Vietnamese Dong', region: 'Asia' },
  { code: 'THB', name: 'Thai Baht', region: 'Asia' },
  { code: 'IDR', name: 'Indonesian Rupiah', region: 'Asia' },
  { code: 'MYR', name: 'Malaysian Ringgit', region: 'Asia' },
  { code: 'TRY', name: 'Turkish Lira', region: 'Europe/Asia' },
  { code: 'CNY', name: 'Chinese Yuan', region: 'Asia' },
  { code: 'HKD', name: 'Hong Kong Dollar', region: 'Asia' },
  { code: 'CHF', name: 'Swiss Franc', region: 'Europe' },
  { code: 'SEK', name: 'Swedish Krona', region: 'Europe' },
  { code: 'NOK', name: 'Norwegian Krone', region: 'Europe' },
  { code: 'PLN', name: 'Polish Zloty', region: 'Europe' },
  { code: 'RUB', name: 'Russian Ruble', region: 'Europe/Asia' },
];

const API_BASE = 'http://127.0.0.1:8000';

// Offline fallback rates (USD-anchored) so the UI works even without the backend.
const FALLBACK_USD: Record<string, number> = {
  USD: 1.0, EUR: 0.921, GBP: 0.789, INR: 83.5, JPY: 149.8, AUD: 1.521, CAD: 1.362,
  SGD: 1.345, AED: 3.672, PHP: 57.8, BRL: 5.04, MXN: 17.42, NGN: 1602, PKR: 278.5,
  BDT: 117, ZAR: 18.65, KES: 159, EGP: 48.9, VND: 24500, THB: 35.6, IDR: 15820,
  MYR: 4.72, TRY: 32.4, CNY: 7.24, HKD: 7.82, CHF: 0.884, SEK: 10.62, NOK: 10.71,
  PLN: 4.02, RUB: 92.5,
};

function fallbackRate(source: string, target: string): number {
  const s = FALLBACK_USD[source];
  const t = FALLBACK_USD[target];
  if (!s || !t) return 0;
  return t / s;
}

// Per-currency minimum transfer amounts (mirrors backend MINIMUM_AMOUNTS).
const MINIMUM_AMOUNTS: Record<string, number> = {
  USD: 35.90, EUR: 33.00, GBP: 28.00, INR: 3000.00, JPY: 5400.00, AUD: 55.00,
  CAD: 49.00, SGD: 48.00, AED: 132.00, PHP: 2100.00, BRL: 180.00, MXN: 640.00,
  NGN: 57000.00, PKR: 10000.00, BDT: 4200.00, ZAR: 680.00, KES: 5700.00,
  EGP: 1760.00, VND: 880000.00, THB: 1280.00, IDR: 570000.00, MYR: 170.00,
  TRY: 1170.00, CNY: 260.00, HKD: 280.00, CHF: 32.00, SEK: 380.00, NOK: 385.00,
  PLN: 145.00, RUB: 3300.00,
};

function getMinimum(currency: string): number {
  if (currency in MINIMUM_AMOUNTS) return MINIMUM_AMOUNTS[currency];
  const usdMin = MINIMUM_AMOUNTS.USD;
  const rate = fallbackRate('USD', currency);
  return rate ? round(usdMin * rate, 2) : usdMin;
}

const PROVIDERS = {
  traditional_bank: {
    name: 'Wells Fargo',
    tagline: 'Legacy SWIFT rail · correspondent banks',
    delivery: '3–5 business days',
    color: '#D71E28',
    markup: 0.025,
    swift: 25.0,
    local: 10.0,
  },
  fintech: {
    name: 'Wise',
    tagline: 'Modern local rails · no middlemen',
    delivery: 'Within minutes',
    color: '#9EEA47',
    markup: 0.005,
    swift: 0.0,
    local: 0.0,
  },
} as const;

function localCalculate(gross: number, source: string, target: string, method: Method): PayoutResponse {
  const rate = fallbackRate(source, target);
  const p = PROVIDERS[method];
  const mid = gross * rate;
  const fx = mid * p.markup;
  const swift = p.swift * rate;
  const local = p.local * rate;
  const total = fx + swift + local;
  return {
    gross_amount: round(gross),
    mid_market_rate: round(rate, 4),
    mid_market_value: round(mid),
    fx_markup_fee: round(fx),
    swift_fee: round(swift),
    local_receiving_fee: round(local),
    total_fees_deducted: round(total),
    net_payout: round(mid - total),
    provider_name: p.name,
    provider_tagline: p.tagline,
    delivery_time: p.delivery,
    provider_logo_color: p.color,
  };
}

function round(n: number, d = 2): number {
  const f = Math.pow(10, d);
  return Math.round(n * f) / f;
}

const SYMBOLS: Record<string, string> = {
  USD: '$', EUR: '€', GBP: '£', INR: '₹', JPY: '¥', AUD: 'A$', CAD: 'C$',
  SGD: 'S$', AED: 'د.إ', PHP: '₱', BRL: 'R$', MXN: 'Mex$', NGN: '₦',
  PKR: '₨', BDT: '৳', ZAR: 'R', KES: 'KSh', EGP: 'E£', VND: '₫',
  THB: '฿', IDR: 'Rp', MYR: 'RM', TRY: '₺', CNY: '¥', HKD: 'HK$',
  CHF: 'Fr', SEK: 'kr', NOK: 'kr', PLN: 'zł', RUB: '₽',
};

function formatCurrency(value: number, currency: string, min = 2): string {
  const symbol = SYMBOLS[currency] || '';
  const formatted = value.toLocaleString('en-US', {
    minimumFractionDigits: min,
    maximumFractionDigits: min,
  });
  return `${symbol}${formatted}`;
}

function CurrencySelect({
  value, onChange, label, accent,
}: { value: string; onChange: (v: string) => void; label: string; accent: string; }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const selected = CURRENCIES.find((c) => c.code === value) || CURRENCIES[0];

  return (
    <div className="relative flex flex-col gap-1.5" ref={ref}>
      <label className="text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-ink-muted">
        {label}
      </label>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="group flex items-center justify-between w-full bg-paper border-2 border-ink/10 rounded-2xl pl-3 pr-3 py-2.5 hover:border-ink/30 transition-all"
        style={{ borderColor: open ? accent : undefined }}
      >
        <span className="flex items-center gap-2.5">
          <span
            className="w-9 h-9 rounded-xl flex items-center justify-center font-mono text-[11px] font-bold text-ink"
            style={{ backgroundColor: accent }}
          >
            {selected.code.slice(0, 2)}
          </span>
          <span className="flex flex-col items-start">
            <span className="font-display text-lg font-semibold text-ink leading-none">{selected.code}</span>
            <span className="text-[10px] text-ink-muted">{selected.name}</span>
          </span>
        </span>
        <ChevronDown className={`w-5 h-5 text-ink-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="absolute z-30 mt-[64px] w-full bg-paper border-2 border-ink/10 rounded-2xl shadow-editorial overflow-hidden max-h-72 overflow-y-auto animate-scale-in origin-top">
          {CURRENCIES.map((c) => (
            <button
              key={c.code}
              onClick={() => { onChange(c.code); setOpen(false); }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 hover:bg-cream transition-colors text-left ${c.code === value ? 'bg-cream' : ''}`}
            >
              <span
                className="w-8 h-8 rounded-lg flex items-center justify-center font-mono text-[10px] font-bold text-ink"
                style={{ backgroundColor: accent }}
              >
                {c.code.slice(0, 2)}
              </span>
              <span className="flex flex-col">
                <span className="font-semibold text-ink text-sm">{c.code}</span>
                <span className="text-[10px] text-ink-muted">{c.name} · {c.region}</span>
              </span>
              {c.code === value && <Check className="w-4 h-4 ml-auto text-ink" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function FeeRow({
  label, value, tone = 'negative', hint,
}: { label: string; value: string; tone?: 'negative' | 'neutral' | 'positive'; hint?: string; }) {
  const toneClass = tone === 'negative' ? 'text-coral-deep' : tone === 'positive' ? 'text-emerald-700' : 'text-ink';
  return (
    <div className="flex items-center justify-between py-2 group">
      <div className="flex items-center gap-2">
        <span className="text-sm text-ink-soft">{label}</span>
        {hint && (
          <span className="opacity-0 group-hover:opacity-100 transition-opacity text-[10px] text-ink-muted bg-sand rounded-full px-2 py-0.5 font-mono">
            {hint}
          </span>
        )}
      </div>
      <span className={`font-mono font-semibold text-sm ${toneClass}`}>{value}</span>
    </div>
  );
}

function MethodCard({
  method, data, isBest, onCalculate, loading, active, onSelect,
}: {
  method: Method;
  data: PayoutResponse | null;
  isBest: boolean;
  onCalculate: () => void;
  loading: boolean;
  active: boolean;
  onSelect: () => void;
}) {
  const isBank = method === 'traditional_bank';
  const accent = isBank ? '#FFB627' : '#C8F25C';
  const accentText = isBank ? 'text-coral-deep' : 'text-emerald-700';
  const Icon = isBank ? Building2 : Zap;
  const title = isBank ? 'Traditional Bank' : 'Fintech';
  const providerName = data?.provider_name || (isBank ? 'Wells Fargo' : 'Wise');
  const providerColor = data?.provider_logo_color || (isBank ? '#D71E28' : '#9EEA47');
  const delivery = data?.delivery_time || (isBank ? '3–5 business days' : 'Within minutes');
  const tagline = isBank
    ? 'The old way. Slow correspondent banks take a cut at every hop.'
    : 'The new way. One flat rail, no middlemen nibbling your money.';

  return (
    <div
      className={`relative rounded-4xl p-6 sm:p-7 transition-all duration-300 cursor-pointer ${
        active ? 'bg-paper border-2 border-ink shadow-card-hover -translate-y-1' : 'bg-paper/70 border-2 border-ink/10 hover:border-ink/25 hover:-translate-y-0.5'
      }`}
      onClick={onSelect}
    >
      {isBest && (
        <div className="absolute -top-3 left-6 bg-ink text-lime px-3 py-1 rounded-full text-[10px] font-mono font-bold uppercase tracking-[0.15em] flex items-center gap-1 z-10">
          <Sparkles className="w-3 h-3" /> Best route
        </div>
      )}
      <div className="flex items-start justify-between mb-5">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl flex items-center justify-center" style={{ backgroundColor: accent }}>
            <Icon className="w-6 h-6 text-ink" strokeWidth={2.2} />
          </div>
          <div>
            <h3 className="font-display text-2xl font-semibold text-ink leading-none">{title}</h3>
            <div className="flex items-center gap-1.5 mt-1">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: providerColor }} />
              <span className="text-[11px] font-mono uppercase tracking-wider text-ink-muted">{providerName}</span>
            </div>
          </div>
        </div>
        <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${active ? 'bg-ink border-ink' : 'border-ink/30'}`}>
          {active && <Check className="w-3 h-3 text-lime" strokeWidth={3} />}
        </div>
      </div>

      <p className="text-sm text-ink-soft leading-relaxed mb-4 min-h-[40px]">{tagline}</p>

      <div className="flex items-center gap-2 mb-5 text-[11px] font-mono text-ink-muted bg-cream/60 rounded-full px-3 py-1.5 w-fit">
        <Clock className="w-3.5 h-3.5" />
        {delivery}
      </div>

      {data ? (
        <div className="space-y-1 mb-5 animate-fade-up">
          <div className="flex items-baseline justify-between mb-3">
            <span className="text-[11px] font-mono uppercase tracking-wider text-ink-muted">You receive</span>
            <span className="text-[11px] font-mono text-ink-muted">rate {data.mid_market_rate.toFixed(2)}</span>
          </div>
          <div className="font-display text-4xl font-semibold text-ink leading-none mb-4">
            {formatCurrency(data.net_payout, 'INR')}
          </div>
          <div className="h-px bg-ink/10 my-2" />
          <FeeRow label="Mid-market value" value={formatCurrency(data.mid_market_value, 'INR')} tone="neutral" />
          <FeeRow label="FX markup" value={`-${formatCurrency(data.fx_markup_fee, 'INR')}`} tone="negative" hint={isBank ? '2.5% hidden' : '0.5%'} />
          <FeeRow label="SWIFT fee" value={`-${formatCurrency(data.swift_fee, 'INR')}`} tone="negative" />
          <FeeRow label="Local receiving fee" value={`-${formatCurrency(data.local_receiving_fee, 'INR')}`} tone="negative" />
          <div className="h-px bg-ink/10 my-2" />
          <div className="flex items-center justify-between pt-1">
            <span className="text-sm font-semibold text-ink">Total fees</span>
            <span className={`font-mono font-bold text-base ${accentText}`}>-{formatCurrency(data.total_fees_deducted, 'INR')}</span>
          </div>
        </div>
      ) : (
        <div className="mb-5 py-8 text-center text-sm text-ink-muted bg-cream/60 rounded-2xl border border-dashed border-ink/15">
          Run a calculation to see the breakdown
        </div>
      )}

      <button
        onClick={(e) => { e.stopPropagation(); onCalculate(); }}
        disabled={loading}
        className="w-full bg-ink text-cream rounded-2xl py-3.5 font-semibold text-sm flex items-center justify-center gap-2 hover:bg-charcoal transition-all active:scale-[0.98] disabled:opacity-60"
      >
        {loading ? (
          <><span className="w-4 h-4 border-2 border-cream border-t-transparent rounded-full animate-spin" /> Calculating</>
        ) : (
          <>Calculate {title}<ArrowRight className="w-4 h-4" /></>
        )}
      </button>
    </div>
  );
}

function App() {
  const [gross, setGross] = useState('5000');
  const [source, setSource] = useState('USD');
  const [target, setTarget] = useState('INR');
  const [method, setMethod] = useState<Method>('traditional_bank');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bankData, setBankData] = useState<PayoutResponse | null>(null);
  const [fintechData, setFintechData] = useState<PayoutResponse | null>(null);
  const [savings, setSavings] = useState<number | null>(null);
  const [hasResults, setHasResults] = useState(false);
  const [rateSource, setRateSource] = useState<string>('');

  const grossNum = useMemo(() => parseFloat(gross.replace(/,/g, '')) || 0, [gross]);
  const currentMin = useMemo(() => getMinimum(source), [source]);

  function minError(currency: string): string {
    const min = getMinimum(currency);
    const sym = SYMBOLS[currency] || '';
    const minDisplay = sym ? `${sym}${min.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : `${min.toLocaleString('en-US')} ${currency}`;
    return `Amount must be greater than ${minDisplay}. Traditional bank fees would completely consume transfers smaller than this.`;
  }

  async function compare() {
    if (grossNum <= currentMin) {
      setError(minError(source));
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/compare-routes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source_currency: source, target_currency: target, gross_amount: grossNum,
        }),
      });
      if (!res.ok) {
        // Surface the backend's tailored currency-specific error message
        try {
          const body = await res.json();
          if (body?.detail?.message) { setError(body.detail.message); return; }
          if (typeof body?.detail === 'string') { setError(body.detail); return; }
        } catch { /* ignore parse failure */ }
        throw new Error('backend error');
      }
      const data: CompareResponse = await res.json();
      setBankData(data.bank_route);
      setFintechData(data.fintech_route);
      setSavings(data.total_savings);
      setRateSource(data.rate_source || 'live');
      setHasResults(true);
    } catch {
      // Offline fallback so the UI stays fully functional
      const bank = localCalculate(grossNum, source, target, 'traditional_bank');
      const fintech = localCalculate(grossNum, source, target, 'fintech');
      setBankData(bank);
      setFintechData(fintech);
      setSavings(round(bank.total_fees_deducted - fintech.total_fees_deducted));
      setRateSource('bundled offline rates (start backend for live ECB data)');
      setHasResults(true);
    } finally {
      setLoading(false);
    }
  }

  async function calculateSingle(m: Method) {
    if (grossNum <= currentMin) {
      setError(minError(source));
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/calculate-payout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source_currency: source, target_currency: target, gross_amount: grossNum, method: m,
        }),
      });
      if (!res.ok) {
        try {
          const body = await res.json();
          if (body?.detail?.message) { setError(body.detail.message); return; }
          if (typeof body?.detail === 'string') { setError(body.detail); return; }
        } catch { /* ignore */ }
        throw new Error('backend error');
      }
      const data: PayoutResponse = await res.json();
      if (m === 'traditional_bank') setBankData(data); else setFintechData(data);
      setRateSource('live');
      setHasResults(true);
    } catch {
      const data = localCalculate(grossNum, source, target, m);
      if (m === 'traditional_bank') setBankData(data); else setFintechData(data);
      setRateSource('bundled offline rates (start backend for live ECB data)');
      setHasResults(true);
    } finally {
      setLoading(false);
    }
  }

  const swap = () => { setSource(target); setTarget(source); };

  return (
    <div className="min-h-screen bg-cream text-ink overflow-x-hidden">
      {/* Top nav */}
      <header className="sticky top-0 z-40 bg-cream/85 backdrop-blur-md border-b border-ink/8">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between">
          <a href="#" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-ink flex items-center justify-center">
              <span className="font-display font-bold text-lime text-sm leading-none">FX</span>
            </div>
            <span className="font-display text-xl font-semibold tracking-tight">
              FX-Calculator<span className="text-coral-deep">.</span>
            </span>
          </a>
          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-ink-soft">
            <a href="#calculator" className="hover:text-ink transition-colors">Calculator</a>
            <a href="#how" className="hover:text-ink transition-colors">How it works</a>
            <a href="#routes" className="hover:text-ink transition-colors">Routes</a>
            <a href="#faq" className="hover:text-ink transition-colors">FAQ</a>
          </nav>
          <div className="flex items-center gap-3">
            <button className="hidden sm:flex items-center gap-1.5 text-sm font-medium text-ink hover:text-coral-deep transition-colors">
              Sign in
            </button>
            <button className="bg-ink text-cream rounded-full px-4 sm:px-5 py-2.5 text-sm font-semibold hover:bg-charcoal transition-all active:scale-95 flex items-center gap-1.5">
              Get started <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative max-w-7xl mx-auto px-5 sm:px-8 pt-12 sm:pt-20 pb-10">
        <div className="grid lg:grid-cols-12 gap-8 items-end">
          <div className="lg:col-span-8">
            <div className="inline-flex items-center gap-2 bg-lime/40 border border-ink/10 rounded-full pl-1.5 pr-3 py-1 mb-6 animate-fade-up">
              <span className="bg-ink text-lime text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-full">Live</span>
              <span className="text-xs font-medium text-ink-soft">Mid-market rates · 30+ currencies · updated every call</span>
            </div>
            <h1 className="font-display text-display-xl text-ink mb-6 text-balance animate-fade-up" style={{ animationDelay: '60ms' }}>
              Stop losing money
              <br />
              to <span className="relative inline-block">
                <span className="relative z-10">hidden fees</span>
                <span className="absolute inset-x-0 bottom-2 h-4 bg-lime -z-0 -rotate-1"></span>
              </span>.
            </h1>
            <p className="text-lg sm:text-xl text-ink-soft max-w-2xl leading-relaxed text-pretty animate-fade-up" style={{ animationDelay: '120ms' }}>
              Banks bury 2.5% in FX markups, $25 SWIFT charges, and landing fees
              inside your transfer. We surface every deduction — line by line —
              so you keep what's yours.
            </p>
            <div className="flex flex-wrap items-center gap-4 mt-8 animate-fade-up" style={{ animationDelay: '180ms' }}>
              <a href="#calculator" className="bg-ink text-cream rounded-full px-6 py-3.5 font-semibold flex items-center gap-2 hover:bg-charcoal transition-all active:scale-95 group">
                Run the calculator <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </a>
              <a href="#how" className="text-ink font-semibold flex items-center gap-1.5 hover:gap-2 transition-all">
                See the math <ArrowUpRight className="w-4 h-4" />
              </a>
            </div>
          </div>
          <div className="lg:col-span-4 animate-fade-up" style={{ animationDelay: '240ms' }}>
            <div className="bg-paper border-2 border-ink rounded-3xl p-6 shadow-editorial">
              <div className="flex items-center justify-between mb-4">
                <span className="text-[11px] font-mono uppercase tracking-wider text-ink-muted">Avg. loss per $5k transfer</span>
                <TrendingDown className="w-4 h-4 text-coral-deep" />
              </div>
              <div className="font-display text-5xl font-semibold text-coral-deep leading-none mb-2">$147</div>
              <p className="text-sm text-ink-soft leading-relaxed">
                That's what a traditional bank quietly deducts from a USD→INR
                transfer. Fintech rail: under $25.
              </p>
              <div className="mt-4 pt-4 border-t border-ink/10 flex items-center gap-2 text-xs text-ink-muted">
                <Info className="w-3.5 h-3.5" /> Based on mid-market rate, 2.5% markup + $35 flat fees.
              </div>
            </div>
          </div>
        </div>

        {/* Ticker */}
        <div className="mt-12 -mx-5 sm:-mx-8 marquee-mask overflow-hidden border-y border-ink/10 py-3 bg-sand/40">
          <div className="flex gap-10 animate-ticker whitespace-nowrap font-mono text-sm font-medium text-ink-soft">
            {[...Array(2)].map((_, i) => (
              <div key={i} className="flex gap-10">
                {[
                  ['USD/INR', '83.50', '+0.12'], ['EUR/USD', '1.085', '-0.003'], ['GBP/INR', '105.20', '+0.45'],
                  ['USD/PHP', '57.80', '+0.08'], ['USD/MXN', '17.42', '-0.11'], ['AUD/INR', '54.90', '+0.21'],
                  ['USD/AED', '3.672', '0.00'], ['CAD/INR', '61.30', '+0.17'], ['USD/NGN', '1602', '+5.4'],
                  ['EUR/KES', '172.7', '-0.9'], ['GBP/PKR', '353.0', '+1.2'], ['USD/BDT', '117.0', '0.0'],
                ].map(([pair, rate, chg]) => (
                  <span key={pair} className="flex items-center gap-2">
                    <span className="font-semibold text-ink">{pair}</span>
                    <span>{rate}</span>
                    <span className={chg.startsWith('-') ? 'text-coral-deep' : 'text-emerald-700'}>{chg}</span>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Calculator */}
      <section id="calculator" className="max-w-7xl mx-auto px-5 sm:px-8 py-12 sm:py-16">
        <div className="flex items-end justify-between mb-8 flex-wrap gap-4">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.15em] text-coral-deep mb-2">The calculator</p>
            <h2 className="font-display text-display-md text-ink text-balance">See exactly where your money goes.</h2>
          </div>
          <p className="text-sm text-ink-muted max-w-xs">
            Enter an amount. Pick from 30+ currencies. Compare both rails side by side — no signup, no email harvest.
          </p>
        </div>

        <div className="bg-paper border-2 border-ink rounded-5xl p-5 sm:p-8 shadow-editorial">
          <div className="grid lg:grid-cols-12 gap-5 items-end">
            <div className="lg:col-span-3">
              <CurrencySelect value={source} onChange={setSource} label="You send" accent="#FFB627" />
            </div>
            <div className="lg:col-span-3">
              <label className="text-[11px] font-mono font-semibold uppercase tracking-[0.12em] text-ink-muted block mb-1.5">Amount</label>
              <div className="relative">
                <input
                  type="text"
                  inputMode="decimal"
                  value={gross}
                  onChange={(e) => setGross(e.target.value.replace(/[^0-9.]/g, ''))}
                  className="w-full bg-paper border-2 border-ink/10 rounded-2xl py-3.5 pl-4 pr-16 font-display text-2xl font-semibold text-ink focus:border-ink focus:outline-none transition-all"
                  placeholder="5000"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 font-mono text-sm font-semibold text-ink-muted">{source}</span>
              </div>
              {grossNum <= currentMin && gross !== '' && (
                <p className="text-[11px] text-coral-deep font-medium mt-1.5 pl-1">
                  Minimum {SYMBOLS[source] || ''}{currentMin.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {source} — bank fees consume smaller transfers.
                </p>
              )}
            </div>
            <div className="lg:col-span-1 flex justify-center">
              <button onClick={swap} className="w-12 h-12 rounded-full bg-ink text-cream flex items-center justify-center hover:rotate-180 transition-transform duration-300 active:scale-90" aria-label="Swap currencies">
                <ArrowRight className="w-5 h-5 rotate-90 lg:rotate-0" />
              </button>
            </div>
            <div className="lg:col-span-3">
              <CurrencySelect value={target} onChange={setTarget} label="They receive" accent="#C8F25C" />
            </div>
            <div className="lg:col-span-2">
              <button onClick={compare} disabled={loading} className="w-full bg-lime hover:bg-lime-deep border-2 border-ink rounded-2xl py-3.5 font-display font-semibold text-ink flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-60 group">
                {loading ? (<><span className="w-4 h-4 border-2 border-ink border-t-transparent rounded-full animate-spin" /> Comparing</>)
                : (<>Compare <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" /></>)}
              </button>
            </div>
          </div>

          {rateSource && hasResults && (
            <div className="mt-5 flex items-center gap-2 text-[11px] font-mono text-ink-muted">
              <Globe2 className="w-3.5 h-3.5" /> Rate source: {rateSource}
            </div>
          )}

          {error && (
            <div className="mt-5 bg-coral/15 border-2 border-coral-deep/30 rounded-2xl px-4 py-3 text-sm text-coral-deep font-medium animate-fade-up">
              {error}
            </div>
          )}
        </div>

        {/* Method cards */}
        <div id="routes" className="grid md:grid-cols-2 gap-5 mt-6">
          <MethodCard method="traditional_bank" data={bankData} isBest={hasResults && savings !== null && savings <= 0} onCalculate={() => calculateSingle('traditional_bank')} loading={loading} active={method === 'traditional_bank'} onSelect={() => setMethod('traditional_bank')} />
          <MethodCard method="fintech" data={fintechData} isBest={hasResults && savings !== null && savings > 0} onCalculate={() => calculateSingle('fintech')} loading={loading} active={method === 'fintech'} onSelect={() => setMethod('fintech')} />
        </div>

        {/* Savings banner */}
        {hasResults && savings !== null && savings > 0 && (
          <div className="mt-6 bg-ink text-cream rounded-4xl p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 animate-fade-up overflow-hidden relative">
            <div className="absolute -right-12 -top-12 w-48 h-48 rounded-full bg-lime/20 blur-3xl" />
            <div className="relative">
              <p className="text-[11px] font-mono uppercase tracking-[0.15em] text-lime mb-2">Your potential savings</p>
              <h3 className="font-display text-3xl sm:text-4xl font-semibold leading-none">
                Keep an extra <span className="text-lime">{formatCurrency(savings, 'INR')}</span>
              </h3>
              <p className="text-cream/70 text-sm mt-2 max-w-md">
                By routing through a fintech instead of a traditional bank, this amount stays in your recipient's pocket.
              </p>
            </div>
            <button className="relative bg-lime text-ink rounded-full px-6 py-3.5 font-semibold flex items-center gap-2 hover:bg-lime-deep transition-all active:scale-95 shrink-0">
              Switch to fintech <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </section>

      {/* How it works */}
      <section id="how" className="max-w-7xl mx-auto px-5 sm:px-8 py-16 sm:py-24">
        <div className="grid lg:grid-cols-12 gap-10">
          <div className="lg:col-span-4">
            <p className="text-[11px] font-mono uppercase tracking-[0.15em] text-coral-deep mb-3">The mechanics</p>
            <h2 className="font-display text-display-md text-ink mb-4 text-balance">Three deductions. Zero ambiguity.</h2>
            <p className="text-ink-soft leading-relaxed">
              Every cross-border transfer hides the same trio of charges. Here's what each one actually pays for — and why fintechs skip most of them.
            </p>
          </div>
          <div className="lg:col-span-8 grid sm:grid-cols-3 gap-4">
            {[
              { n: '01', accent: '#FFB627', title: 'FX markup', body: 'Banks quote a rate 2.5% worse than mid-market. On $5,000 to INR, that\'s ₹10,000 gone before any fee appears.', tag: 'Bank: 2.5% · Fintech: 0.5%' },
              { n: '02', accent: '#FF6B5C', title: 'SWIFT routing', body: 'Correspondent banks charge ~$25 to pass your money along the chain. Fintechs use local rails and skip it entirely.', tag: 'Bank: $25 · Fintech: $0' },
              { n: '03', accent: '#C8F25C', title: 'Landing fee', body: 'The receiving bank takes ~$10 when funds arrive. Small, silent, and almost never disclosed up front.', tag: 'Bank: $10 · Fintech: $0' },
            ].map((s) => (
              <div key={s.n} className="bg-paper border-2 border-ink/10 rounded-3xl p-6 hover:border-ink hover:-translate-y-1 transition-all duration-300 group">
                <div className="w-12 h-12 rounded-2xl flex items-center justify-center font-display font-bold text-ink text-lg mb-4" style={{ backgroundColor: s.accent }}>{s.n}</div>
                <h3 className="font-display text-xl font-semibold mb-2">{s.title}</h3>
                <p className="text-sm text-ink-soft leading-relaxed mb-4">{s.body}</p>
                <div className="text-[11px] font-mono font-semibold text-ink uppercase tracking-wider bg-cream rounded-full px-3 py-1 inline-block">{s.tag}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Big stat band */}
      <section className="bg-ink text-cream py-16 sm:py-24">
        <div className="max-w-7xl mx-auto px-5 sm:px-8">
          <div className="grid lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7">
              <p className="text-[11px] font-mono uppercase tracking-[0.15em] text-lime mb-4">The scale of the problem</p>
              <h2 className="font-display text-display-lg text-cream text-balance leading-[1.0]">
                Remote workers lose <span className="text-lime italic">billions</span> a year to hidden transfer fees.
              </h2>
            </div>
            <div className="lg:col-span-5 grid grid-cols-2 gap-4">
              {[['$97B', 'remitted globally each year'], ['2.6%', 'average hidden FX markup'], ['$48', 'avg. total fees on a $500 transfer'], ['68%', 'of senders never see the breakdown']].map(([stat, label]) => (
                <div key={label} className="bg-charcoal rounded-3xl p-5 border border-cream/10">
                  <div className="font-display text-3xl font-semibold text-lime mb-1">{stat}</div>
                  <div className="text-xs text-cream/70 leading-snug">{label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="max-w-7xl mx-auto px-5 sm:px-8 py-16 sm:py-24">
        <div className="grid lg:grid-cols-12 gap-10">
          <div className="lg:col-span-4">
            <p className="text-[11px] font-mono uppercase tracking-[0.15em] text-coral-deep mb-3">Straight answers</p>
            <h2 className="font-display text-display-md text-ink text-balance">Questions, answered.</h2>
          </div>
          <div className="lg:col-span-8 divide-y divide-ink/10 border-y border-ink/10">
            {[
              { q: 'Where do the rates come from?', a: 'Live mid-market rates from api.frankfurter.app (European Central Bank data — free, no API key required). If that is unreachable, the backend falls back to bundled reference rates covering 30+ currencies. No stale caches, no rounding tricks.' },
              { q: 'Why is there a minimum amount?', a: 'Below a per-currency threshold, flat bank fees ($25 SWIFT + $10 landing) exceed the FX markup and would consume most of the principal. The minimum scales with the source currency — e.g. $35.90 USD, €33 EUR, ₹3,000 INR, ¥5,400 JPY — so the threshold is meaningful in local units, not just dollars.' },
              { q: 'Which providers are shown?', a: 'Wells Fargo represents the traditional bank rail (SWIFT, 3–5 days, 2.5% markup). Wise represents the fintech rail (local rails, minutes, 0.5% markup). Real provider names for presentation; fee structures match industry averages.' },
              { q: 'Is the fintech route always cheaper?', a: 'Almost always for amounts over $200. For very small transfers, the percentage difference shrinks but the flat-fee savings still apply.' },
              { q: 'Do you store my calculations?', a: 'No. This is a client-side calculator. The backend only proxies the live rate and runs the fee math. Nothing is logged or persisted.' },
            ].map((item) => (
              <details key={item.q} className="group py-5">
                <summary className="flex items-center justify-between cursor-pointer list-none">
                  <span className="font-display text-lg sm:text-xl font-semibold text-ink pr-4">{item.q}</span>
                  <span className="w-8 h-8 rounded-full border-2 border-ink/20 flex items-center justify-center shrink-0 group-open:bg-ink group-open:rotate-45 transition-all">
                    <span className="text-ink group-open:text-lime text-xl leading-none">+</span>
                  </span>
                </summary>
                <p className="text-ink-soft leading-relaxed mt-3 max-w-2xl">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="max-w-7xl mx-auto px-5 sm:px-8 pb-20">
        <div className="bg-lime border-2 border-ink rounded-5xl p-8 sm:p-14 relative overflow-hidden">
          <div className="absolute -right-20 -bottom-20 w-80 h-80 rounded-full bg-ink/5 blur-2xl" />
          <div className="relative grid lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-8">
              <h2 className="font-display text-display-md text-ink text-balance mb-3">Ready to see your real payout?</h2>
              <p className="text-ink-soft text-lg max-w-xl">Run the calculator, compare both rails, and keep the difference. No account needed.</p>
            </div>
            <div className="lg:col-span-4 flex lg:justify-end">
              <a href="#calculator" className="bg-ink text-cream rounded-full px-7 py-4 font-semibold flex items-center gap-2 hover:bg-charcoal transition-all active:scale-95 group">
                Calculate now <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-ink/10">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-12">
          <div className="grid md:grid-cols-12 gap-8 mb-10">
            <div className="md:col-span-5">
              <div className="flex items-center gap-2.5 mb-4">
                <div className="w-9 h-9 rounded-xl bg-ink flex items-center justify-center">
                  <span className="font-display font-bold text-lime text-sm leading-none">FX</span>
                </div>
                <span className="font-display text-xl font-semibold tracking-tight">FX-Calculator<span className="text-coral-deep">.</span></span>
              </div>
              <p className="text-sm text-ink-soft max-w-sm leading-relaxed">A transparent FX calculator for remote workers. Built to show what banks won't.</p>
            </div>
            <div className="md:col-span-2">
              <p className="text-[11px] font-mono uppercase tracking-wider text-ink-muted mb-3">Product</p>
              <ul className="space-y-2 text-sm text-ink-soft">
                <li><a href="#calculator" className="hover:text-ink">Calculator</a></li>
                <li><a href="#routes" className="hover:text-ink">Compare routes</a></li>
                <li><a href="#how" className="hover:text-ink">How it works</a></li>
              </ul>
            </div>
            <div className="md:col-span-2">
              <p className="text-[11px] font-mono uppercase tracking-wider text-ink-muted mb-3">Company</p>
              <ul className="space-y-2 text-sm text-ink-soft">
                <li><a href="#" className="hover:text-ink">About</a></li>
                <li><a href="#" className="hover:text-ink">Blog</a></li>
                <li><a href="#" className="hover:text-ink">Contact</a></li>
              </ul>
            </div>
            <div className="md:col-span-3">
              <p className="text-[11px] font-mono uppercase tracking-wider text-ink-muted mb-3">Legal</p>
              <ul className="space-y-2 text-sm text-ink-soft">
                <li><a href="#" className="hover:text-ink">Terms of Service</a></li>
                <li><a href="#" className="hover:text-ink">Privacy Policy</a></li>
                <li><a href="#" className="hover:text-ink">Regulatory Disclosure</a></li>
              </ul>
            </div>
          </div>
          <div className="pt-6 border-t border-ink/10 flex flex-col sm:flex-row justify-between items-center gap-3">
            <p className="text-xs text-ink-muted">© 2026 FX-Calculator. Built for remote workers, not for banks.</p>
            <div className="flex items-center gap-2 text-xs text-ink-muted">
              <ShieldCheck className="w-3.5 h-3.5" /> Live rates from api.frankfurter.app
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;
