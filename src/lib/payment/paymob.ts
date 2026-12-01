import { PaymentProvider, PaymentSessionRequest, PaymentSessionResponse } from "./types";
import { paymentConfig } from "./config";
import crypto from "crypto";
import { safeEqual } from "./verification";

/**
 * Paymob (UAE) through the Intention API and Unified Checkout.
 * https://developers.paymob.com/paymob-docs/integration-paths/apis
 *
 * Trust model for callbacks: Paymob's HMAC covers only the 20 fields in `calculateHmac`,
 * joined WITHOUT separators or types. So:
 *  - every signed field must have its exact JSON type and format (`parseSignedTransaction`),
 *    otherwise "false" (text) could pass for true, or digits could move between fields;
 *  - `merchant_order_id` is NOT signed, so it only says where to look. The signed Paymob
 *    order ID must also be recorded on that WooCommerce order (`paymobOrderMetaKey`).
 */

/** Meta key recorded on a WooCommerce order for each Paymob order started for it. */
export function paymobOrderMetaKey(paymobOrderId: string | number): string {
  return `_paymob_order_ref_${paymobOrderId}`;
}

/** WooCommerce order ID from our reference, "<orderId>-<random>". */
export function orderIdFromPaymobReference(reference: unknown): number | null {
  const match = /^(\d+)-[a-z0-9]+$/i.exec(String(reference ?? ""));
  const id = match ? Number(match[1]) : NaN;
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

interface SignedTransaction {
  id: number;
  paymobOrderId: number;
  integrationId: number;
  amountCents: number;
  currency: string;
  success: boolean;
  pending: boolean;
  isAuth: boolean;
  isCapture: boolean;
  isRefunded: boolean;
  isVoided: boolean;
  hasParent: boolean;
}

const SIGNED_BOOLEANS = [
  "error_occured", "has_parent_transaction", "is_3d_secure", "is_auth", "is_capture",
  "is_refunded", "is_standalone_payment", "is_voided", "pending", "success",
] as const;

const SIGNED_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/;

/** Reads the signed fields, or returns null when any has an unexpected type or format. */
function parseSignedTransaction(obj: any): SignedTransaction | null {
  if (!obj || typeof obj !== "object") return null;

  const isId = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) > 0;

  if (!isId(obj.id) || !isId(obj.order?.id) || !isId(obj.integration_id) || !isId(obj.owner)) return null;
  if (!Number.isSafeInteger(obj.amount_cents) || obj.amount_cents < 0) return null;
  if (typeof obj.created_at !== "string" || !SIGNED_TIMESTAMP.test(obj.created_at)) return null;
  if (typeof obj.currency !== "string" || !/^[A-Z]{3}$/.test(obj.currency)) return null;
  if (SIGNED_BOOLEANS.some((field) => typeof obj[field] !== "boolean")) return null;

  return {
    id: obj.id,
    paymobOrderId: obj.order.id,
    integrationId: obj.integration_id,
    amountCents: obj.amount_cents,
    currency: obj.currency,
    success: obj.success,
    pending: obj.pending,
    isAuth: obj.is_auth,
    isCapture: obj.is_capture,
    isRefunded: obj.is_refunded,
    isVoided: obj.is_voided,
    hasParent: obj.has_parent_transaction,
  };
}

/** Cuts text to Paymob's limits without splitting an emoji or Arabic surrogate pair. */
function clip(value: unknown, max: number, fallback: string): string {
  const text = String(value ?? "").trim() || fallback;
  return Array.from(text).slice(0, max).join("");
}

export class PaymobProvider implements PaymentProvider {
  private secretKey: string;
  private publicKey: string;
  private integrationIds: number[];
  private hmacSecret: string;
  private baseUrl: string;
  private checkoutUrl: string;

  constructor() {
    this.secretKey = paymentConfig.paymob.secretKey || "";
    this.publicKey = paymentConfig.paymob.publicKey || "";
    // Numeric IDs only: callbacks identify the integration by number, and payments from
    // any other integration (for example a test one) are refused.
    this.integrationIds = (paymentConfig.paymob.integrationId || "")
      .split(",")
      .map((id) => Number(id.trim()))
      .filter((id) => Number.isSafeInteger(id) && id > 0);
    this.hmacSecret = paymentConfig.paymob.hmacSecret || "";
    this.baseUrl = (paymentConfig.paymob.baseUrl || "https://uae.paymob.com").replace(/\/+$/, "");
    this.checkoutUrl = (paymentConfig.paymob.checkoutUrl || "https://uae.checkout.paymob.com").replace(/\/+$/, "");
  }

  async isEligible(cartData: any): Promise<{ eligible: boolean; reason?: string }> {
    if (!cartData) return { eligible: false, reason: "Cart data missing" };
    // Paymob supports standard credit/debit cards across MENA & worldwide
    return { eligible: true };
  }

  /** Creates a payment intention and returns the Unified Checkout URL. */
  async createSession(request: PaymentSessionRequest): Promise<PaymentSessionResponse> {
    if (!this.secretKey || !this.publicKey || !this.hmacSecret || this.integrationIds.length === 0) {
      // Without all four, a payment could be taken that we can never confirm.
      throw new Error("Paymob is not fully configured (secret key, public key, HMAC secret and numeric integration ID are required).");
    }

    const amountInCents = Math.round(request.amount * 100);
    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://www.bossperfumes.com").replace(/\/+$/, "");
    const billing = request.billing || {};

    const payload = {
      amount: amountInCents,
      currency: request.currency,
      payment_methods: this.integrationIds,
      items: this.buildItems(request, amountInCents),
      billing_data: {
        first_name: clip(billing.first_name || request.customerName?.split(" ")[0], 50, "Customer"),
        last_name: clip(billing.last_name || request.customerName?.split(" ").slice(1).join(" "), 50, "Shopper"),
        phone_number: billing.phone || "+971500000000",
        email: request.customerEmail,
        apartment: "NA",
        floor: "NA",
        street: billing.address_1 || "NA",
        building: "NA",
        postal_code: billing.postcode || "00000",
        city: billing.city || "Dubai",
        country: billing.country || "AE",
        state: billing.state || "Dubai",
      },
      // Must be unique per attempt; a retry reuses the same WooCommerce order.
      special_reference: `${request.orderId}-${crypto.randomBytes(6).toString("hex")}`,
      // Paymob's servers cannot reach a local http address, so it is left out there.
      ...(appUrl.startsWith("https://") ? { notification_url: `${appUrl}/api/payment/webhook/paymob` } : {}),
      redirection_url: `${appUrl}/api/payment/paymob/callback`,
    };

    const res = await fetch(`${this.baseUrl}/v1/intention/`, {
      method: "POST",
      headers: {
        "Authorization": `Token ${this.secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errorText = await res.text();
      console.error("[Paymob] Intention API error:", res.status, errorText);
      throw new Error(`Paymob Intention API error: ${res.status}`);
    }

    const data = await res.json();
    const clientSecret = data.client_secret;
    const paymobOrderId = Number(data.intention_order_id ?? data.payment_keys?.[0]?.order_id);

    if (!clientSecret || !Number.isSafeInteger(paymobOrderId) || paymobOrderId <= 0) {
      console.error("[Paymob] Intention response is missing client_secret or intention_order_id.");
      throw new Error("Paymob returned an incomplete response.");
    }

    const checkoutParams = new URLSearchParams({ publicKey: this.publicKey, clientSecret });

    return {
      sessionId: data.id ? String(data.id) : String(paymobOrderId),
      publicKey: this.publicKey,
      redirectUrl: `${this.checkoutUrl}/?${checkoutParams.toString()}`,
      // One key per attempt, so simultaneous attempts cannot overwrite each other.
      orderMeta: [{ key: paymobOrderMetaKey(paymobOrderId), value: new Date().toISOString() }],
    };
  }

  /**
   * Paymob requires item amounts to add up to the total. Each cart line is sent as one
   * item (quantity in its name) so the sum is the same whether or not Paymob multiplies
   * by quantity. If the lines still do not match (fees, or the cart changed before a
   * retry), one item covers the whole order.
   */
  private buildItems(request: PaymentSessionRequest, totalCents: number) {
    const toItem = (name: string, amount: number) => ({
      name: clip(name, 50, "Product"),
      amount,
      description: clip(name, 255, "Product"),
      quantity: 1,
    });

    const items = (request.items || []).map((item: any) => {
      const quantity = Number(item.quantity) || 1;
      const suffix = quantity > 1 ? ` x${quantity}` : "";
      const lineCents = Number(item.totals?.line_total) + Number(item.totals?.line_total_tax || 0);
      return toItem(clip(item.name, 50 - suffix.length, "Product") + suffix, lineCents);
    });

    const shippingCents = Math.round((request.shippingAmount || 0) * 100);
    if (shippingCents > 0) items.push(toItem("Shipping", shippingCents));

    const sum = items.reduce((total, item) => total + item.amount, 0);
    const allValid = items.length > 0 && items.every((item) => Number.isSafeInteger(item.amount) && item.amount > 0);
    return allValid && sum === totalCents ? items : [toItem(`Order #${request.orderId}`, totalCents)];
  }

  /** Verifies a "transaction processed" webhook: strict field formats, then HMAC-SHA512. */
  verifyWebhook(headers: Headers, rawBody: string, url?: URL): boolean {
    if (!this.hmacSecret) {
      console.error("[Paymob] PAYMOB_HMAC_SECRET is not configured. Rejecting webhook: it cannot be verified.");
      return false;
    }

    try {
      const payload = JSON.parse(rawBody);
      // Paymob puts the signature in the `hmac` query parameter; some integrations send
      // it as a header instead.
      const signature =
        url?.searchParams.get("hmac") ||
        headers.get("hmac") ||
        headers.get("x-paymob-signature");

      if (!signature) {
        console.warn("[Paymob] Webhook has no HMAC signature. Rejecting.");
        return false;
      }

      if (payload?.type !== "TRANSACTION" || !parseSignedTransaction(payload.obj)) {
        console.warn("[Paymob] Webhook is not a well-formed transaction. Rejecting.");
        return false;
      }

      return safeEqual(this.calculateHmac(payload.obj).toLowerCase(), signature.toLowerCase());
    } catch (e) {
      console.error("[Paymob] HMAC verification error:", e);
      return false;
    }
  }

  /**
   * Computes Paymob's HMAC-SHA512 over the transaction fields, in Paymob's fixed order.
   * Accepts the webhook's JSON object or the redirect's flat query parameters.
   */
  public calculateHmac(obj: Record<string, any>): string {
    const fields = [
      obj.amount_cents,
      obj.created_at,
      obj.currency,
      obj.error_occured,
      obj.has_parent_transaction,
      obj.id,
      obj.integration_id,
      obj.is_3d_secure,
      obj.is_auth,
      obj.is_capture,
      obj.is_refunded,
      obj.is_standalone_payment,
      obj.is_voided,
      obj.order?.id !== undefined ? obj.order.id : obj.order,
      obj.owner,
      obj.pending,
      obj.source_data?.pan !== undefined ? obj.source_data.pan : obj["source_data.pan"],
      obj.source_data?.sub_type !== undefined ? obj.source_data.sub_type : obj["source_data.sub_type"],
      obj.source_data?.type !== undefined ? obj.source_data.type : obj["source_data.type"],
      obj.success,
    ];

    const concatenated = fields
      .map((val) => (val === undefined || val === null ? "" : String(val)))
      .join("");

    return crypto
      .createHmac("sha512", this.hmacSecret)
      .update(concatenated, "utf8")
      .digest("hex");
  }

  /** Turns a verified Paymob webhook into an order update. */
  async handleWebhookEvent(payload: any): ReturnType<PaymentProvider["handleWebhookEvent"]> {
    const obj = payload?.obj;
    const txn = parseSignedTransaction(obj);
    if (!txn) return null;

    const orderId = orderIdFromPaymobReference(obj.order?.merchant_order_id);
    if (!orderId) {
      console.warn(`[Paymob] Transaction ${txn.id} has no reference from this store. Ignoring.`);
      return null;
    }

    const base = {
      orderId,
      provider: "Paymob",
      currency: txn.currency,
      // The signed Paymob order must have been started for this WooCommerce order.
      requiredOrderMetaKey: paymobOrderMetaKey(txn.paymobOrderId),
    };

    // Refunds, voids and captures arrive as separate transactions with a parent. Only a
    // capture is a payment: has_parent_transaction and is_capture are both signed, so a
    // refund or void can never be passed off as one.
    if (txn.hasParent && !txn.isCapture) {
      if (!txn.success || txn.pending) {
        console.warn(`[Paymob] Follow-up transaction ${txn.id} for order ${orderId} did not succeed. Nothing changed.`);
        return null;
      }
      if (obj.is_refund !== true && obj.is_void !== true) {
        console.warn(`[Paymob] Unrecognised follow-up transaction ${txn.id} for order ${orderId}. Check it in Paymob.`);
        return null;
      }
      return {
        ...base,
        status: "refunded",
        eventId: `paymob_txn_${txn.id}_refunded`,
        amountRefunded: txn.amountCents / 100,
        // No transactionId: the order keeps the ID of the original payment.
        metadata: { _paymob_refund_transaction_id: String(txn.id) },
      };
    }

    // An update to the original payment after it was refunded or voided.
    if (txn.isVoided || txn.isRefunded) {
      // is_refunded is also set for partial refunds. An unknown amount counts as partial,
      // so staff check it instead of the whole order being marked refunded.
      const refundedCents = txn.isVoided ? txn.amountCents : Number(obj.refunded_amount_cents) || 0;
      return {
        ...base,
        status: "refunded",
        eventId: `paymob_txn_${txn.id}_${txn.isVoided ? "voided" : `refunded_${refundedCents}`}`,
        amountRefunded: refundedCents / 100,
      };
    }

    if (txn.pending) {
      return { ...base, status: "pending", eventId: `paymob_txn_${txn.id}_pending` };
    }

    if (!txn.success) {
      if (txn.hasParent) {
        console.warn(`[Paymob] Capture ${txn.id} for order ${orderId} failed. Check it in Paymob.`);
        return null;
      }
      // No transactionId, so a failed attempt never replaces a successful payment's ID.
      return { ...base, status: "failed", eventId: `paymob_txn_${txn.id}_failed` };
    }

    if (!this.integrationIds.includes(txn.integrationId)) {
      console.error(`[Paymob] Transaction ${txn.id} came from integration ${txn.integrationId}, which is not in PAYMOB_INTEGRATION_ID. Order ${orderId} NOT marked paid.`);
      return null;
    }

    const transactionId = String(txn.id);
    return {
      ...base,
      status: txn.isAuth ? "authorized" : "completed",
      transactionId,
      // The status is part of the key because Paymob reuses the transaction ID when a
      // pending payment succeeds, or is later refunded.
      eventId: `paymob_txn_${transactionId}_paid`,
      amountPaid: txn.amountCents / 100,
      metadata: {
        _paymob_transaction_id: transactionId,
        _paymob_order_id: String(txn.paymobOrderId),
        _paymob_payment_sub_type: obj.source_data?.sub_type || "",
        _paymob_pan: obj.source_data?.pan || "",
      },
    };
  }
}
