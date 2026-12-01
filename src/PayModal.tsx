import { useEffect, useRef, useState } from "react";
import { CheckCircle2, CreditCard, ExternalLink, ShieldCheck, Smartphone } from "lucide-react";
import QRCode from "qrcode";
import { Modal } from "./Modal";
import { money } from "./api";

/*
 * DEMO payment sheet. No money moves and nothing is sent anywhere.
 * The café's own payee details (set in Staff > Settings > Payments) are used
 * to build a real-format UPI link and QR, so the demo looks like their till.
 * Real version: the server creates an order with the payment provider
 * (Pine Labs Plural, Razorpay, etc.), the phone opens the UPI app through a
 * upi:// intent or the provider's hosted checkout, and the provider's
 * signed webhook (not the browser) marks the bill paid.
 */
export const METHODS = [
  { id: "gpay", name: "Google Pay", hint: "Opens Google Pay", color: "#1a73e8", mark: "G" },
  { id: "phonepe", name: "PhonePe", hint: "Opens PhonePe", color: "#5f259f", mark: "₱" },
  { id: "paytm", name: "Paytm", hint: "Opens Paytm", color: "#00a1e4", mark: "P" },
  { id: "bhim", name: "Any UPI app", hint: "BHIM, bank apps and more", color: "#e8742a", mark: "U" },
  { id: "card", name: "Debit / credit card", hint: "Secure card page", color: "#483323", mark: "▭" },
];

export type PayConfig = { payee: string; upi: string; merchantId: string; enabled: string[] };
const CFG = "cafinity-pay-config";
export const defaultPayConfig = (): PayConfig => ({
  payee: "SM Cafinity",
  upi: "",
  merchantId: "",
  enabled: METHODS.map((m) => m.id),
});
export function loadPayConfig(): PayConfig {
  try {
    return { ...defaultPayConfig(), ...JSON.parse(localStorage.getItem(CFG) || "{}") };
  } catch {
    return defaultPayConfig();
  }
}
export function savePayConfig(c: PayConfig) {
  localStorage.setItem(CFG, JSON.stringify(c));
}

export const paidKey = (billId: number) => "demo-paid-" + billId;
export function readPaid(billId: number): { method: string; ref: string } | null {
  try {
    return JSON.parse(localStorage.getItem(paidKey(billId)) || "null");
  } catch {
    return null;
  }
}

/* Staff > Settings > Payments: where the owner's payment details go. */
export function PaymentSetup() {
  const [c, setC] = useState<PayConfig>(loadPayConfig);
  const [saved, setSaved] = useState(false);
  const set = (p: Partial<PayConfig>) => {
    setSaved(false);
    setC({ ...c, ...p });
  };
  return (
    <section className="panel pay-setup">
      <div className="section-title">
        <h2>Payments</h2>
        <span>Shown to customers when they tap Pay now</span>
      </div>
      <label>
        Name shown on payment
        <input value={c.payee} maxLength={40} onChange={(e) => set({ payee: e.target.value })} placeholder="SM Cafinity" />
      </label>
      <label>
        UPI ID (VPA)
        <input value={c.upi} maxLength={60} onChange={(e) => set({ upi: e.target.value.trim() })} placeholder="yourcafe@bank" autoCapitalize="none" />
      </label>
      <label>
        Pine Labs merchant ID <small>(optional, shown on the secure card page)</small>
        <input value={c.merchantId} maxLength={30} onChange={(e) => set({ merchantId: e.target.value })} placeholder="e.g. 123456" />
      </label>
      <div className="pay-setup-modes">
        <small>PAYMENT OPTIONS</small>
        {METHODS.map((m) => (
          <label className="check-row" key={m.id}>
            <input
              type="checkbox"
              checked={c.enabled.includes(m.id)}
              onChange={(e) =>
                set({ enabled: e.target.checked ? [...c.enabled, m.id] : c.enabled.filter((x) => x !== m.id) })
              }
            />
            {m.name}
          </label>
        ))}
      </div>
      <button
        onClick={() => {
          savePayConfig({ ...c, enabled: c.enabled.length ? c.enabled : ["bhim"] });
          setSaved(true);
        }}
      >
        {saved ? "Saved ✓" : "Save payment details"}
      </button>
      <p className="fine">Stored on this device for the demo. In the live version these go to the payment provider's dashboard, not here.</p>
    </section>
  );
}

type Step = "pick" | "opening" | "qr" | "card" | "waiting" | "done";

export function PayModal({
  billId,
  amount,
  close,
  onPaid,
}: {
  billId: number;
  amount: number;
  close: () => void;
  onPaid: () => void;
}) {
  const cfg = useRef(loadPayConfig()).current;
  const methods = METHODS.filter((m) => cfg.enabled.includes(m.id));
  const [method, setMethod] = useState<(typeof METHODS)[number] | null>(null);
  const [step, setStep] = useState<Step>("pick");
  const [qr, setQr] = useState("");
  const [ref] = useState(() => "DEMO" + Math.random().toString(36).slice(2, 8).toUpperCase());
  const paidCb = useRef(onPaid);
  paidCb.current = onPaid;

  const upiLink =
    "upi://pay?pa=" + encodeURIComponent(cfg.upi || "demo@upi") +
    "&pn=" + encodeURIComponent(cfg.payee) +
    "&am=" + (amount / 100).toFixed(2) +
    "&cu=INR&tn=" + encodeURIComponent("Bill " + billId) + "&tr=" + ref;

  useEffect(() => {
    if (step === "opening") {
      const t = setTimeout(() => setStep("qr"), 1100);
      return () => clearTimeout(t);
    }
    if (step === "qr") {
      void QRCode.toDataURL(upiLink, { margin: 1, width: 220 }).then(setQr).catch(() => {});
    }
    if (step === "waiting") {
      const t = setTimeout(() => {
        localStorage.setItem(paidKey(billId), JSON.stringify({ method: method?.name, ref }));
        setStep("done");
        paidCb.current();
      }, 2200);
      return () => clearTimeout(t);
    }
  }, [step, billId, method, ref, upiLink]);

  const payee = cfg.payee || "SM Cafinity";
  return (
    <Modal title={step === "done" ? "Payment received" : "Pay for your table"} close={close}>
      <div className="pay-sheet">
        <div className="pay-amount">
          <small>PAYING {payee.toUpperCase()}</small>
          <strong>{money(amount)}</strong>
          {cfg.upi && <span className="pay-vpa">{cfg.upi}</span>}
        </div>

        {step === "pick" && (
          <>
            <div className="pay-methods">
              {methods.map((m, i) => (
                <button
                  key={m.id}
                  className="pay-method"
                  style={{ animationDelay: i * 60 + "ms" }}
                  onClick={() => {
                    setMethod(m);
                    setStep(m.id === "card" ? "card" : "opening");
                  }}
                >
                  <span className="pay-mark" style={{ background: m.color }}>{m.mark}</span>
                  <span className="pay-method-text">
                    <b>{m.name}</b>
                    <small>{m.hint}</small>
                  </span>
                  {m.id === "card" ? <CreditCard size={18} /> : <Smartphone size={18} />}
                </button>
              ))}
            </div>
            <p className="pay-secure"><ShieldCheck size={14} /> Secured by Pine Labs · demo preview, no real money moves</p>
          </>
        )}

        {step === "opening" && method && (
          <div className="pay-progress" role="status">
            <span className="pay-mark big" style={{ background: method.color }}>{method.mark}</span>
            <div className="pay-spinner" aria-hidden="true" />
            <b>Opening {method.name}…</b>
            <small>Your phone will switch to the payment app.</small>
          </div>
        )}

        {step === "qr" && method && (
          <div className="pay-qr">
            <div className="pay-qr-box">{qr ? <img src={qr} alt={`UPI QR to pay ${payee}`} /> : <div className="pay-spinner" />}</div>
            <small>Scan with any UPI app, or open {method.name} on this phone.</small>
            <a className="pay-open" href={upiLink}><ExternalLink size={15} /> Open {method.name}</a>
            <button onClick={() => setStep("waiting")}>I have paid (demo)</button>
          </div>
        )}

        {step === "card" && (
          <form
            className="pay-card"
            onSubmit={(e) => {
              e.preventDefault();
              setStep("waiting");
            }}
          >
            <small className="pay-card-head"><ShieldCheck size={13} /> Pine Labs secure checkout{cfg.merchantId ? ` · Merchant ${cfg.merchantId}` : ""}</small>
            <label>Card number<input defaultValue="4111 1111 1111 1111" inputMode="numeric" /></label>
            <div className="pay-card-row">
              <label>Expiry<input defaultValue="12/30" /></label>
              <label>CVV<input defaultValue="123" type="password" /></label>
            </div>
            <label>Name on card<input defaultValue="Demo Customer" /></label>
            <button type="submit">Pay {money(amount)}</button>
            <small className="pay-card-note">Test card for the demo. Never type a real card here.</small>
          </form>
        )}

        {step === "waiting" && method && (
          <div className="pay-progress" role="status">
            <span className="pay-mark big" style={{ background: method.color }}>{method.mark}</span>
            <div className="pay-spinner" aria-hidden="true" />
            <b>Confirming payment…</b>
            <small>Waiting for the bank to confirm.</small>
          </div>
        )}

        {step === "done" && method && (
          <div className="pay-done" role="status">
            <span className="pay-check"><CheckCircle2 size={54} /></span>
            <b>Paid {money(amount)} to {payee}</b>
            <small>via {method.name} · Reference {ref} · demo receipt</small>
            <button onClick={close}>Done</button>
          </div>
        )}
      </div>
    </Modal>
  );
}
