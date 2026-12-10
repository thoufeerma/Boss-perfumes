import { PaymentProvider, PaymentSessionRequest, PaymentSessionResponse } from "./types";
import { paymentConfig } from "./config";
import crypto from "crypto";

export class NomodProvider implements PaymentProvider {
  private apiKey: string;
  private apiUrl: string;
  private webhookSecret: string;

  constructor() {
    this.apiKey = paymentConfig.nomod.apiKey || "";
    this.apiUrl = (paymentConfig.nomod.apiUrl || "https://api.nomod.com/v1").replace(/\/+$/, "");
    this.webhookSecret = paymentConfig.nomod.webhookSecret || "";
  }

  async isEligible(cartData: any): Promise<{ eligible: boolean; reason?: string }> {
    if (!cartData) return { eligible: false, reason: "Cart data missing" };
    // Nomod supports cards, Apple Pay, Google Pay, etc. in AED & GCC currencies
    return { eligible: true };
  }

  /**
   * Creates a Nomod Hosted Checkout session and returns the checkout URL.
   */
  async createSession(request: PaymentSessionRequest): Promise<PaymentSessionResponse> {
    console.log("[Nomod] Preparing Checkout Session for Order:", request.orderId);

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://www.bossperfumes.com";
    const successReturnUrl = request.successUrl || `${appUrl}/checkout/success?order_id=${request.orderId}`;
    const failureReturnUrl = request.failureUrl || request.cancelUrl || `${appUrl}/checkout?error=nomod_failed`;

    // 1. Direct Nomod Links API Flow (using X-API-KEY)
    if (this.apiKey) {
      try {
        console.log("[Nomod] Creating direct payment link via Nomod API...");
        const items = (request.items || []).map((item: any, idx: number) => {
          let rawPrice = 0;
          if (item.totals?.line_total && item.totals?.line_total_tax !== undefined) {
            const lineTot = parseInt(item.totals.line_total, 10) || 0;
            const lineTax = parseInt(item.totals.line_total_tax, 10) || 0;
            const divisor = 10 ** (item.totals.currency_minor_unit ?? item.prices?.currency_minor_unit ?? 2);
            rawPrice = (lineTot + lineTax) / (item.quantity || 1) / divisor;
          } else if (item.prices?.price) {
            const divisor = 10 ** (item.prices.currency_minor_unit ?? 2);
            rawPrice = parseFloat(item.prices.price) / divisor;
          } else if (item.price || item.unit_price) {
            rawPrice = parseFloat(item.price || item.unit_price);
          }
          const unitAmount = isNaN(rawPrice) || rawPrice <= 0 ? 0 : rawPrice;
          return {
            name: item.name || `Item #${idx + 1}`,
            quantity: item.quantity || 1,
            amount: unitAmount.toFixed(2),
          };
        });

        // Ensure every line item has a valid positive amount and sum matches the order total
        const validItems = items.filter(it => parseFloat(it.amount) > 0);
        const validSum = validItems.reduce((acc, it) => acc + (parseFloat(it.amount) * it.quantity), 0);
        const targetAmount = request.amount;

        let finalItems = validItems;
        if (finalItems.length === 0 || Math.abs(validSum - targetAmount) > 0.01) {
          if (finalItems.length > 0 && targetAmount > validSum) {
            const diff = (targetAmount - validSum).toFixed(2);
            finalItems.push({
              name: (request.shippingAmount && request.shippingAmount > 0) ? "Shipping" : "Shipping & Taxes",
              quantity: 1,
              amount: diff,
            });
          } else {
            finalItems = [
              {
                name: `Order #${request.orderId}`,
                quantity: 1,
                amount: targetAmount.toFixed(2),
              }
            ];
          }
        }

        const payload: any = {
          currency: request.currency || "AED",
          title: `Boss Perfumes - Order #${request.orderId}`,
          note: `Order #${request.orderId}`,
          items: finalItems,
          success_url: successReturnUrl,
          failure_url: failureReturnUrl,
        };

        const res = await fetch(`${this.apiUrl}/links`, {
          method: "POST",
          headers: {
            "X-API-KEY": this.apiKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        });

        if (res.ok) {
          const data = await res.json();
          console.log("[Nomod] Payment Link Created Successfully:", data.id, "URL:", data.url);
          const redirectUrl = data.url || data.link;
          if (redirectUrl) {
            return {
              sessionId: data.id || String(request.orderId),
              redirectUrl,
              // Nomod links have no field for our order number (only the title and note
              // show it), so the link is recorded on the order for matching payments.
              orderMeta: data.id ? [{ key: "_nomod_link_id", value: String(data.id) }] : undefined,
            };
          }
        } else {
          const errorText = await res.text();
          console.error("[Nomod] Direct Links API returned error:", res.status, errorText);
          throw new Error(`Nomod payment session failed (${res.status}): ${errorText}`);
        }
      } catch (err: any) {
        console.error("[Nomod] Direct Links API exception:", err);
        throw new Error(err.message || "Failed to initialize payment with Nomod.");
      }
    }

    throw new Error("Nomod API key is not configured.");
  }

  /**
   * Verifies incoming webhook signature from Nomod using HMAC-SHA256.
   */
  verifyWebhook(headers: Headers, rawBody: string): boolean {
    if (!this.webhookSecret) {
      console.error("[Nomod] NOMOD_WEBHOOK_SECRET is not configured. Rejecting webhook: it cannot be verified.");
      return false;
    }

    const signature =
      headers.get("x-nomod-signature") ||
      headers.get("nomod-signature") ||
      headers.get("x-signature");

    if (!signature) {
      console.warn("[Nomod] Missing webhook signature header.");
      return false;
    }

    try {
      const calculatedHash = crypto
        .createHmac("sha256", this.webhookSecret)
        .update(rawBody, "utf8")
        .digest("hex");

      return crypto.timingSafeEqual(
        Buffer.from(signature.toLowerCase()),
        Buffer.from(calculatedHash.toLowerCase())
      );
    } catch (e) {
      console.error("[Nomod] Webhook verification error:", e);
      return false;
    }
  }

  /**
   * Handles Nomod webhook payload and maps it to standardized WooCommerce order status.
   */
  async handleWebhookEvent(payload: any): Promise<{
    orderId: number;
    status: "pending" | "authorized" | "processing" | "completed" | "cancelled" | "failed" | "refunded";
    eventId?: string;
    transactionId?: string;
    provider?: string;
    metadata?: Record<string, any>;
  } | null> {
    if (!payload) return null;

    // Nomod events can be wrapped in `data` or top-level
    const data = payload.data || payload;
    const eventType = payload.event || payload.type || data.status;

    const referenceId = data.reference_id || data.metadata?.order_id || payload.reference_id;
    if (!referenceId) {
      console.warn("[Nomod] Webhook event missing reference_id / order_id:", payload);
      return null;
    }

    const orderId = parseInt(String(referenceId), 10);
    if (isNaN(orderId)) return null;

    const transactionId = data.id || data.charge_id || data.transaction_id || payload.id;
    const statusStr = String(data.status || eventType || "").toLowerCase();

    let status: "pending" | "authorized" | "processing" | "completed" | "cancelled" | "failed" | "refunded" = "failed";

    if (
      statusStr.includes("success") ||
      statusStr.includes("completed") ||
      statusStr.includes("paid") ||
      statusStr.includes("captured")
    ) {
      status = "completed";
    } else if (statusStr.includes("authorized")) {
      status = "authorized";
    } else if (statusStr.includes("refund")) {
      status = "refunded";
    } else if (statusStr.includes("pending") || statusStr.includes("created")) {
      status = "pending";
    } else if (statusStr.includes("cancel")) {
      status = "cancelled";
    } else {
      status = "failed";
    }

    return {
      orderId,
      status,
      transactionId: transactionId ? String(transactionId) : undefined,
      eventId: `nomod_evt_${transactionId || orderId}_${status}`,
      provider: "Nomod",
      metadata: {
        _nomod_transaction_id: transactionId ? String(transactionId) : "",
        _nomod_status: statusStr,
        _nomod_payment_method: data.payment_method || data.source?.type || "card",
      },
    };
  }
}
