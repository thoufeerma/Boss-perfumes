import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { fetchWC } from "@/api/client";
import { paymentConfig } from "@/lib/payment/config";

function secretsMatch(provided: string, expected: string): boolean {
  const a = crypto.createHash("sha256").update(provided).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

function metaValue(order: any, key: string): string | undefined {
  const value = order.meta_data?.find((m: any) => m.key === key)?.value;
  return typeof value === "string" && value ? value : undefined;
}

async function addNote(orderId: number, note: string, customerNote: boolean) {
  const result = await fetchWC(`orders/${orderId}/notes`, {
    method: "POST",
    body: JSON.stringify({ note, customer_note: customerNote }),
  });
  if (!result?.id) console.error(`[Return Approve] Could not add a note to order ${orderId}: ${note}`);
}

/**
 * Records a refund on the WooCommerce order without moving any money (the money was
 * already returned by Tabby or by staff in the provider's dashboard). WooCommerce
 * switches the order to "Refunded" by itself once refunds reach the order total, and a
 * partial refund leaves the status as it is.
 */
async function recordRefund(orderId: number, amount: string, reason: string): Promise<boolean> {
  const result = await fetchWC(`orders/${orderId}/refunds`, {
    method: "POST",
    body: JSON.stringify({ amount, reason, api_refund: false, api_restock: false }),
  });
  return Boolean(result?.id);
}

async function markReturnApproved(order: any): Promise<boolean> {
  const result = await fetchWC(`orders/${order.id}`, {
    method: "PUT",
    body: JSON.stringify({ meta_data: [{ key: "_return_request_status", value: "approved" }] }),
  });
  return Boolean(result?.id);
}

/**
 * Approves a return. Staff-only: every call must carry RETURNS_ADMIN_SECRET, in the
 * `x-admin-secret` header or as `adminSecret` in the body. With no secret configured the
 * endpoint is off.
 *
 * Body: { orderId, amount?, refundedExternally? }
 * - Tabby orders: the refund is sent to Tabby. The order is updated only after Tabby
 *   accepts it; if Tabby refuses, nothing on the order changes and the error is returned.
 * - Other payment methods cannot be refunded from here. Without `refundedExternally` the
 *   return is approved and staff are told to refund in the provider's dashboard; send the
 *   same request with `refundedExternally: true` after doing so to record the refund.
 *
 * The order is never shown to the customer as refunded unless money was actually returned.
 */
export async function POST(request: NextRequest) {
  try {
    const expectedSecret = process.env.RETURNS_ADMIN_SECRET;
    if (!expectedSecret || expectedSecret.length < 24) {
      console.error("[Return Approve] RETURNS_ADMIN_SECRET is not set (or shorter than 24 characters); endpoint disabled.");
      return NextResponse.json({ error: "Return approval is not configured" }, { status: 503 });
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }
    const { orderId, amount, refundedExternally } = body;

    const providedSecret = request.headers.get("x-admin-secret") || body.adminSecret;
    if (typeof providedSecret !== "string" || !secretsMatch(providedSecret, expectedSecret)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const numericOrderId = Number(orderId);
    if (!Number.isInteger(numericOrderId) || numericOrderId <= 0) {
      return NextResponse.json({ error: "A valid order ID is required" }, { status: 400 });
    }

    const order = await fetchWC(`orders/${numericOrderId}`, { cache: "no-store" });
    if (!order || !order.id) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    if (order.status === "refunded") {
      return NextResponse.json({ error: "Order is already refunded" }, { status: 409 });
    }

    // Refunds already recorded on the order (WooCommerce lists them with negative totals).
    const priorRefunds: any[] = Array.isArray(order.refunds) ? order.refunds : [];
    const alreadyRefunded = priorRefunds.reduce((sum, r) => sum + Math.abs(parseFloat(r?.total || "0")), 0);
    const remaining = Math.round((parseFloat(order.total || "0") - alreadyRefunded) * 100) / 100;
    if (remaining <= 0) {
      return NextResponse.json({ error: "Nothing left to refund on this order" }, { status: 409 });
    }

    const requestedAmount = amount !== undefined && amount !== null && amount !== "" ? parseFloat(amount) : remaining;
    if (!Number.isFinite(requestedAmount) || requestedAmount <= 0 || requestedAmount > remaining + 0.001) {
      return NextResponse.json(
        { error: `Refund amount must be greater than 0 and no more than ${remaining.toFixed(2)} (the amount not yet refunded)` },
        { status: 400 }
      );
    }

    const refundAmount = requestedAmount.toFixed(2);
    const currency = order.currency || "AED";
    const paymentMethod = String(order.payment_method || "").toLowerCase();
    const isTabby = paymentMethod.includes("tabby") || metaValue(order, "_payment_provider") === "Tabby";

    if (isTabby) {
      const tabbyPaymentId = metaValue(order, "_tabby_payment_id") || metaValue(order, "_transaction_id") || order.transaction_id;
      if (!tabbyPaymentId) {
        return NextResponse.json(
          { error: "This Tabby order has no Tabby payment ID. Refund it in the Tabby dashboard, then send this request again with refundedExternally: true." },
          { status: 422 }
        );
      }
      if (!paymentConfig.tabby.secretKey) {
        return NextResponse.json({ error: "Tabby is not configured on this server (TABBY_SECRET_KEY missing)" }, { status: 503 });
      }

      // Tabby treats reference_id as an idempotency key. Numbering it by the refunds already
      // recorded means a retry (a double click, or a retry after the order update below
      // failed) returns the same Tabby refund instead of refunding the customer twice.
      const referenceId = `return_${order.id}_${priorRefunds.length + 1}`;
      const apiUrl = paymentConfig.tabby.apiUrl || "https://api.tabby.ai/api/v2";
      let refundRes: Response;
      try {
        refundRes = await fetch(`${apiUrl}/payments/${encodeURIComponent(tabbyPaymentId)}/refunds`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${paymentConfig.tabby.secretKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ amount: refundAmount, reference_id: referenceId, reason: "Customer return approved" }),
          signal: AbortSignal.timeout(20000),
        });
      } catch (error) {
        console.error("[Return Approve] Tabby refund request failed:", error);
        return NextResponse.json(
          { error: "Could not reach Tabby. The order was not changed. Check the Tabby dashboard before trying again." },
          { status: 502 }
        );
      }

      if (!refundRes.ok) {
        const errText = (await refundRes.text()).slice(0, 500);
        console.error(`[Return Approve] Tabby refused the refund for order ${order.id} (${refundRes.status}):`, errText);
        await addNote(order.id, `❌ Tabby refused a refund of ${refundAmount} ${currency} (HTTP ${refundRes.status}): ${errText}. The order was not changed and the customer has not been refunded.`, false);
        return NextResponse.json(
          { error: "Tabby refused the refund. The order was not changed.", tabbyStatus: refundRes.status, tabbyError: errText },
          { status: 502 }
        );
      }

      const tabbyRefund = await refundRes.json().catch(() => null);
      const recorded = await recordRefund(order.id, refundAmount, `Customer return approved. Refunded via Tabby (${referenceId}).`);
      const approved = await markReturnApproved(order);

      if (!recorded) {
        await addNote(order.id, `⚠️ Tabby refunded ${refundAmount} ${currency} (${referenceId}), but the refund could not be recorded on this order. Record it manually.`, false);
        return NextResponse.json({
          success: true,
          warning: "Tabby refunded the customer, but WooCommerce could not record it. Record the refund on the order manually (or send this request again: Tabby will not refund twice).",
          orderId: order.id,
          refundAmount,
          tabbyRefund,
        });
      }

      await addNote(order.id, `✅ Your return was approved and ${refundAmount} ${currency} has been refunded to your Tabby account.`, true);
      return NextResponse.json({ success: true, orderId: order.id, refunded: true, refundAmount, returnMarkedApproved: approved, tabbyRefund });
    }

    const method = order.payment_method_title || order.payment_method || "the original payment method";

    if (refundedExternally === true) {
      if (!(await recordRefund(order.id, refundAmount, `Customer return approved. Refunded by staff via ${method}.`))) {
        return NextResponse.json({ error: "WooCommerce could not record the refund. Try again or record it manually." }, { status: 502 });
      }
      await markReturnApproved(order);
      await addNote(order.id, `✅ Your return was approved and ${refundAmount} ${currency} has been refunded to your original payment method (${method}). It can take a few days to appear.`, true);
      return NextResponse.json({ success: true, orderId: order.id, refunded: true, refundAmount });
    }

    if (!(await markReturnApproved(order))) {
      return NextResponse.json({ error: "WooCommerce could not update the order. Try again." }, { status: 502 });
    }
    await addNote(order.id, `Return approved. ${method} cannot be refunded automatically: refund ${refundAmount} ${currency} in that provider's dashboard, then send the approval again with refundedExternally: true to record it.`, false);
    await addNote(order.id, `✅ Your return has been approved. Your refund of ${refundAmount} ${currency} will be sent to your original payment method (${method}).`, true);
    return NextResponse.json({
      success: true,
      orderId: order.id,
      refunded: false,
      refundAmount,
      nextStep: `Refund ${refundAmount} ${currency} in the ${method} dashboard, then send this request again with refundedExternally: true.`,
    });
  } catch (error) {
    console.error("Approve return error:", error);
    return NextResponse.json({ error: "Failed to approve return" }, { status: 500 });
  }
}
