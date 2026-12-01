import { useEffect, useRef, useState } from "react";
import { CheckCircle2, CreditCard, ShieldCheck, Smartphone } from "lucide-react";
import { Modal } from "./Modal";
import { money } from "./api";

/*
 * DEMO payment sheet. No money moves and nothing is sent anywhere.
 * Real version: the server creates an order with the payment provider
 * (Pine Labs Plural, Razorpay, etc.), the phone opens the UPI app through a
 * upi:// intent or the provider's hosted checkout, and the provider's
 * signed webhook (not the browser) marks the bill paid.
 */
const METHODS = [
  { id: "gpay", name: "Google Pay", hint: "Opens Google Pay", color: "#1a73e8", mark: "G" },
  { id: "phonepe", name: "PhonePe", hint: "Opens PhonePe", color: "#5f259f", mark: "₱" },
  { id: "paytm", name: "Paytm", hint: "Opens Paytm", color: "#00a1e4", mark: "P" },
  { id: "bhim", name: "Any UPI app", hint: "BHIM, bank apps and more", color: "#e8742a", mark: "U" },
  { id: "card", name: "Debit / credit card", hint: "Secure card page", color: "#483323", mark: "▭" },
];

export const paidKey = (billId: number) => "demo-paid-" + billId;
export function readPaid(billId: number): { method: string; ref: string } | null {
  try {
    return JSON.parse(localStorage.getItem(paidKey(billId)) || "null");
  } catch {
    return null;
  }
}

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
  const [method, setMethod] = useState<(typeof METHODS)[number] | null>(null);
  const [step, setStep] = useState<"pick" | "opening" | "waiting" | "done">("pick");
  const [ref] = useState(() => "DEMO" + Math.random().toString(36).slice(2, 8).toUpperCase());

  const paidCb = useRef(onPaid);
  paidCb.current = onPaid;

  useEffect(() => {
    if (step === "opening") {
      const t = setTimeout(() => setStep("waiting"), 1300);
      return () => clearTimeout(t);
    }
    if (step === "waiting") {
      const t = setTimeout(() => {
        localStorage.setItem(paidKey(billId), JSON.stringify({ method: method?.name, ref }));
        setStep("done");
        paidCb.current();
      }, 1900);
      return () => clearTimeout(t);
    }
  }, [step, billId, method, ref]);

  return (
    <Modal title={step === "done" ? "Payment received" : "Pay for your table"} close={close}>
      <div className="pay-sheet">
        <div className="pay-amount">
          <small>AMOUNT DUE</small>
          <strong>{money(amount)}</strong>
        </div>

        {step === "pick" && (
          <>
            <div className="pay-methods">
              {METHODS.map((m, i) => (
                <button
                  key={m.id}
                  className="pay-method"
                  style={{ animationDelay: i * 60 + "ms" }}
                  onClick={() => {
                    setMethod(m);
                    setStep("opening");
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

        {(step === "opening" || step === "waiting") && method && (
          <div className="pay-progress" role="status">
            <span className="pay-mark big" style={{ background: method.color }}>{method.mark}</span>
            <div className="pay-spinner" aria-hidden="true" />
            <b>{step === "opening" ? `Opening ${method.name}…` : "Waiting for confirmation…"}</b>
            <small>{step === "opening" ? "Your phone will switch to the payment app." : "Approve the payment in your app."}</small>
          </div>
        )}

        {step === "done" && method && (
          <div className="pay-done" role="status">
            <span className="pay-check"><CheckCircle2 size={54} /></span>
            <b>Paid {money(amount)} with {method.name}</b>
            <small>Reference {ref} · demo receipt</small>
            <button onClick={close}>Done</button>
          </div>
        )}
      </div>
    </Modal>
  );
}
