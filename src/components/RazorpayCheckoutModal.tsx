import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  CreditCard,
  Lock,
  QrCode,
  ShieldCheck,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';
import { api, ApiClientError } from '../api/client';
import type { Order, PaymentOrder } from '../types/api';

type PaymentMethodTab = 'UPI' | 'CARD' | 'NETBANKING' | 'WALLET';
type FlowStage = 'initializing' | 'ready' | 'authorizing' | 'verifying' | 'success' | 'failed';

interface RazorpayCheckoutModalProps {
  order: Order;
  onSuccess: (payment: PaymentOrder) => void;
  onFailed?: () => void;
  onClose: () => void;
}

const TEST_BANKS = ['HDFC Bank', 'ICICI Bank', 'State Bank of India', 'Axis Bank', 'Kotak Mahindra'];
const TEST_WALLETS = ['Paytm Wallet', 'PhonePe Wallet', 'Amazon Pay Balance'];
const TEST_TOKEN_CARDS = [
  { id: 'visa_1111', label: 'Visa Debit •••• 1111', hint: 'Instant 3DS Test Success' },
  { id: 'mc_4444', label: 'Mastercard Credit •••• 4444', hint: 'Standard OTP Test Flow' },
];

function formatMoney(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency: currency || 'INR',
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export function RazorpayCheckoutModal({
  order,
  onSuccess,
  onFailed,
  onClose,
}: RazorpayCheckoutModalProps) {
  const [stage, setStage] = useState<FlowStage>('initializing');
  const [paymentOrder, setPaymentOrder] = useState<PaymentOrder | null>(null);
  const [method, setMethod] = useState<PaymentMethodTab>('UPI');
  const [upiId, setUpiId] = useState('success@razorpay');
  const [selectedCard, setSelectedCard] = useState(TEST_TOKEN_CARDS[0].id);
  const [selectedBank, setSelectedBank] = useState(TEST_BANKS[0]);
  const [selectedWallet, setSelectedWallet] = useState(TEST_WALLETS[0]);
  const [verifiedPayment, setVerifiedPayment] = useState<PaymentOrder | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function initGatewayOrder() {
      setStage('initializing');
      setErrorMessage(null);
      try {
        const created = await api.createPaymentOrder(order.id);
        if (!active) return;
        setPaymentOrder(created);
        setStage('ready');
      } catch (err) {
        if (!active) return;
        setErrorMessage(
          err instanceof ApiClientError ? err.message : 'Could not initialize Razorpay gateway order.'
        );
        setStage('failed');
      }
    }
    initGatewayOrder();
    return () => {
      active = false;
    };
  }, [order.id]);

  async function handlePayNow() {
    if (!paymentOrder) return;
    setErrorMessage(null);
    setStage('authorizing');

    try {
      const authRes = await api.sandboxAuthorizePayment({
        gatewayOrderId: paymentOrder.gatewayOrderId,
        method,
      });

      if (!authRes.authorized || !authRes.signature) {
        throw new Error('Gateway did not issue a valid payment authorization.');
      }

      setStage('verifying');
      const verified = await api.verifyPayment({
        gatewayOrderId: authRes.gatewayOrderId,
        gatewayPaymentId: authRes.gatewayPaymentId,
        signature: authRes.signature,
        method,
      });

      setVerifiedPayment(verified);
      setStage('success');
      onSuccess(verified);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : 'Payment authorization or HMAC verification failed.'
      );
      setStage('failed');
    }
  }

  async function handleSimulateFailure() {
    if (!paymentOrder) return;
    setErrorMessage(null);
    setStage('authorizing');
    try {
      const failRes = await api.sandboxAuthorizePayment({
        gatewayOrderId: paymentOrder.gatewayOrderId,
        method,
        simulateFailure: true,
        failureReason: `Razorpay ${method} test authorization declined by issuing bank`,
      });
      if (failRes.webhookPayload && failRes.webhookSignature) {
        await api.sendPaymentWebhook(failRes.webhookPayload, failRes.webhookSignature);
      }
      setErrorMessage(
        'Payment declined in Razorpay sandbox. Webhook notified backend and reserved inventory was released.'
      );
      setStage('failed');
      onFailed?.();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiClientError ? err.message : 'Failed to simulate webhook failure.'
      );
      setStage('failed');
    }
  }

  const displayAmount = formatMoney(paymentOrder?.amount ?? order.totalAmount, order.currency);

  const steps = [
    { label: 'Order Created', done: Boolean(paymentOrder) },
    {
      label: 'Gateway Auth',
      done: stage === 'verifying' || stage === 'success',
      active: stage === 'authorizing',
    },
    {
      label: 'HMAC Verified',
      done: stage === 'success',
      active: stage === 'verifying',
    },
    {
      label: 'Paid & Redirect',
      done: stage === 'success',
    },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
      <section className="w-full max-w-xl rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xl">
        <div className="bg-[#0B2545] text-white px-6 py-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-[#2563EB] flex items-center justify-center font-bold text-sm tracking-tight shrink-0">
                AC
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold tracking-tight">ApexCommerce Checkout</h2>
                  <span className="rounded bg-white/15 px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider text-sky-100">
                    {paymentOrder?.provider || 'RAZORPAY'} TEST
                  </span>
                </div>
                <p className="text-xs text-slate-300 font-mono mt-0.5">
                  {order.orderNumber}
                  {paymentOrder?.gatewayOrderId ? ` · ${paymentOrder.gatewayOrderId}` : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close checkout"
              className="text-slate-300 hover:text-white cursor-pointer p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-4 pt-4 border-t border-white/15 flex items-baseline justify-between">
            <span className="text-xs text-slate-300">Payable Amount</span>
            <span className="text-2xl font-bold font-mono tabular-nums tracking-tight">
              {displayAmount}
            </span>
          </div>
        </div>

        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200">
          <div className="grid grid-cols-4 gap-2">
            {steps.map((s, idx) => (
              <div key={s.label} className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-mono font-semibold shrink-0 ${
                    s.done
                      ? 'bg-emerald-600 text-white'
                      : s.active
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {idx + 1}
                </span>
                <span
                  className={`text-[11px] truncate ${
                    s.done || s.active ? 'font-semibold text-slate-900' : 'text-slate-500'
                  }`}
                >
                  {s.label}
                </span>
              </div>
            ))}
          </div>
        </div>

        {stage === 'initializing' && (
          <div className="p-8 text-center text-sm text-slate-600">
            Creating Razorpay gateway order and locking idempotency key...
          </div>
        )}

        {(stage === 'ready' || stage === 'authorizing' || stage === 'verifying') && (
          <div className="p-6 space-y-5">
            <div className="grid grid-cols-4 gap-2">
              {(
                [
                  { id: 'UPI', label: 'UPI / QR', icon: QrCode },
                  { id: 'CARD', label: 'Card', icon: CreditCard },
                  { id: 'NETBANKING', label: 'Netbanking', icon: Building2 },
                  { id: 'WALLET', label: 'Wallet', icon: Wallet },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = method === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    disabled={stage !== 'ready'}
                    onClick={() => setMethod(tab.id)}
                    className={`flex flex-col items-center justify-center gap-1.5 rounded-lg border px-2 py-2.5 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {method === 'UPI' && (
              <div className="rounded-lg border border-slate-200 p-4 space-y-4">
                <div className="flex items-center gap-4">
                  <div className="w-24 h-24 rounded-lg border border-slate-200 bg-white p-2 shrink-0 flex items-center justify-center">
                    <svg viewBox="0 0 36 36" className="w-full h-full text-slate-900" aria-hidden="true">
                      <rect x="2" y="2" width="10" height="10" fill="currentColor" />
                      <rect x="4" y="4" width="6" height="6" fill="white" />
                      <rect x="5" y="5" width="4" height="4" fill="currentColor" />
                      <rect x="24" y="2" width="10" height="10" fill="currentColor" />
                      <rect x="26" y="4" width="6" height="6" fill="white" />
                      <rect x="27" y="5" width="4" height="4" fill="currentColor" />
                      <rect x="2" y="24" width="10" height="10" fill="currentColor" />
                      <rect x="4" y="26" width="6" height="6" fill="white" />
                      <rect x="5" y="27" width="4" height="4" fill="currentColor" />
                      <rect x="15" y="4" width="3" height="3" fill="currentColor" />
                      <rect x="15" y="10" width="6" height="3" fill="currentColor" />
                      <rect x="14" y="16" width="8" height="4" fill="currentColor" />
                      <rect x="25" y="16" width="7" height="3" fill="currentColor" />
                      <rect x="16" y="24" width="4" height="8" fill="currentColor" />
                      <rect x="24" y="24" width="8" height="4" fill="currentColor" />
                      <rect x="27" y="30" width="5" height="4" fill="currentColor" />
                    </svg>
                  </div>
                  <div className="flex-1 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                      <Smartphone className="w-3.5 h-3.5 text-blue-600" />
                      <span>Scan QR or enter UPI ID</span>
                    </div>
                    <input
                      type="text"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="yourname@okaxis"
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {['GPay', 'PhonePe', 'Paytm', 'BHIM'].map((app) => (
                        <button
                          key={app}
                          type="button"
                          onClick={() => setUpiId(`${app.toLowerCase()}@razorpay`)}
                          className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          {app}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {method === 'CARD' && (
              <div className="rounded-lg border border-slate-200 p-4 space-y-2.5">
                <p className="text-xs font-semibold text-slate-800">
                  Tokenized Test Cards (no raw PAN/CVV stored)
                </p>
                {TEST_TOKEN_CARDS.map((card) => (
                  <label
                    key={card.id}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2.5 cursor-pointer ${
                      selectedCard === card.id
                        ? 'border-blue-600 bg-blue-50/60'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="radio"
                        name="test-card"
                        checked={selectedCard === card.id}
                        onChange={() => setSelectedCard(card.id)}
                      />
                      <div>
                        <p className="text-xs font-medium text-slate-900 font-mono">{card.label}</p>
                        <p className="text-[11px] text-slate-500">{card.hint}</p>
                      </div>
                    </div>
                  </label>
                ))}
              </div>
            )}

            {method === 'NETBANKING' && (
              <div className="rounded-lg border border-slate-200 p-4 space-y-2">
                <label htmlFor="rzp-bank" className="block text-xs font-semibold text-slate-800">
                  Select Bank for Netbanking Redirect
                </label>
                <select
                  id="rzp-bank"
                  value={selectedBank}
                  onChange={(e) => setSelectedBank(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {TEST_BANKS.map((bank) => (
                    <option key={bank} value={bank}>
                      {bank}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {method === 'WALLET' && (
              <div className="rounded-lg border border-slate-200 p-4 space-y-2">
                <label htmlFor="rzp-wallet" className="block text-xs font-semibold text-slate-800">
                  Select Wallet Provider
                </label>
                <select
                  id="rzp-wallet"
                  value={selectedWallet}
                  onChange={(e) => setSelectedWallet(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {TEST_WALLETS.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex items-center justify-between text-[11px] text-slate-500 bg-slate-50 rounded-lg px-3 py-2 border border-slate-200">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-slate-400" />
                <span>HMAC-SHA256 verified via</span>
                <span className="font-mono text-slate-700">/api/payments/verify</span>
              </span>
              <span className="font-mono text-slate-600">{paymentOrder?.keyId || 'rzp_test'}</span>
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <button
                type="button"
                disabled={stage !== 'ready'}
                onClick={handleSimulateFailure}
                className="px-3.5 py-2.5 rounded-lg border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                Simulate Failure
              </button>
              <button
                type="button"
                disabled={stage !== 'ready'}
                onClick={handlePayNow}
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#2563EB] text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <span>
                  {stage === 'authorizing'
                    ? 'Authorizing with Gateway...'
                    : stage === 'verifying'
                      ? 'Verifying HMAC Signature...'
                      : `Pay ${displayAmount}`}
                </span>
                {stage === 'ready' && <ArrowRight className="w-4 h-4" />}
              </button>
            </div>
          </div>
        )}

        {stage === 'success' && verifiedPayment && (
          <div className="p-6 space-y-5">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 flex items-start gap-3.5">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-emerald-950">
                  Payment Captured &amp; HMAC Signature Verified
                </h3>
                <p className="text-xs text-emerald-800 leading-relaxed">
                  Order <span className="font-mono font-semibold">{verifiedPayment.orderNumber}</span> is now marked <span className="font-mono font-semibold">PAID</span> and inventory reservations are finalized.
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 divide-y divide-slate-100 text-xs">
              <div className="px-4 py-2.5 flex justify-between">
                <span className="text-slate-500">Razorpay Order ID</span>
                <span className="font-mono text-slate-900">{verifiedPayment.gatewayOrderId}</span>
              </div>
              <div className="px-4 py-2.5 flex justify-between">
                <span className="text-slate-500">Razorpay Payment ID</span>
                <span className="font-mono text-slate-900">{verifiedPayment.gatewayPaymentId}</span>
              </div>
              <div className="px-4 py-2.5 flex justify-between">
                <span className="text-slate-500">Method &amp; Verification</span>
                <span className="font-mono text-emerald-700 inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {verifiedPayment.method || method} · SHA-256 Verified
                </span>
              </div>
              <div className="px-4 py-2.5 flex justify-between">
                <span className="text-slate-500">Amount Paid</span>
                <span className="font-mono font-semibold text-slate-900">
                  {formatMoney(verifiedPayment.amount, verifiedPayment.currency)}
                </span>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
              >
                <span>Return to ApexCommerce</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {stage === 'failed' && (
          <div className="p-6 space-y-5">
            <div className="rounded-xl border border-red-200 bg-red-50 p-5 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-red-950">Payment Not Completed</h3>
                <p className="mt-1 text-xs text-red-800 leading-relaxed">
                  {errorMessage || 'The transaction did not complete.'}
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
