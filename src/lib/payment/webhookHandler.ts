import { NextRequest, NextResponse } from "next/server";
import { getPaymentProvider } from "./providerFactory";
import { fetchWC } from "@/api/client";
import { getEnabledPaymentMethods } from "./registry";
import { amountCoversOrder, claimTransactionForOrder, isPaidStatus } from "./verification";

/** Adds a staff note once per event and leaves the order's status and payment details alone. */
async function addNoteOnly(order: any, eventId: string | undefined, note: string) {
  const processed = order.meta_data?.find((m: any) => m.key === "_processed_webhook_events")?.value;
  const events: string[] = Array.isArray(processed) ? processed : [];

  if (!eventId || !events.includes(eventId)) {
    await fetchWC(`orders/${order.id}/notes`, {
      method: "POST",
      body: JSON.stringify({ note, customer_note: false }),
    });
    if (eventId) {
      await fetchWC(`orders/${order.id}`, {
        method: "PUT",
        body: JSON.stringify({
          meta_data: [{ key: "_processed_webhook_events", value: [...events, eventId].slice(-20) }],
        }),
      });
    }
  }
  return NextResponse.json({ received: true });
}

export async function processWebhook(request: NextRequest, providerId?: string) {
  try {
    const rawBody = await request.text();

    // Auto-detect provider if not explicitly passed
    let detectedProviderId = providerId;
    if (!detectedProviderId) {
      if (request.headers.get("cko-signature")) {
        detectedProviderId = "checkoutcom";
      } else if (request.headers.get("x-tabby-webhook-secret")) {
        detectedProviderId = "tabby";
      } else if (request.headers.get("x-wc-webhook-signature") || request.headers.get("x-wc-webhook-source")) {
        detectedProviderId = "woopayments";
      } else if (
        request.headers.get("hmac") ||
        request.headers.get("x-paymob-signature") ||
        request.nextUrl.searchParams.get("hmac") ||
        rawBody.includes('"TRANSACTION"')
      ) {
        detectedProviderId = "paymob";
      } else if (
        request.headers.get("x-nomod-signature") ||
        request.headers.get("nomod-signature") ||
        request.headers.get("x-signature") ||
        rawBody.includes("nomod.com")
      ) {
        detectedProviderId = "nomod";
      }
      // Add Telr detection here later if needed
    }

    // Only gateways that are switched on may change orders. Without this, the webhook
    // code of a disabled gateway (Checkout.com, Telr, ...) is still reachable at
    // /api/payment/webhook?provider=<name>.
    const normalizedProviderId = String(detectedProviderId || "").toLowerCase();
    const canonicalProviderId = normalizedProviderId === "woocommerce" ? "woopayments" : normalizedProviderId;
    const enabledIds = getEnabledPaymentMethods().map((m) => m.id);
    if (!canonicalProviderId || !enabledIds.includes(canonicalProviderId)) {
      console.warn(`[Webhook] Rejected webhook for disabled or unknown provider "${detectedProviderId}".`);
      return NextResponse.json({ error: "Provider not enabled" }, { status: 404 });
    }

    const provider = getPaymentProvider(canonicalProviderId);

    // Verify Webhook Signature (fails closed when the provider's secret is not configured)
    const isValid = provider.verifyWebhook(request.headers, rawBody, request.nextUrl);
    if (!isValid) {
      console.warn("Invalid webhook signature");
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }

    let payload;
    try {
      payload = JSON.parse(rawBody);
    } catch (e) {
      // Some providers might send URL-encoded forms instead of JSON. 
      // For Checkout.com and Telr (usually), it's JSON.
      console.error("Failed to parse webhook JSON", e);
      return NextResponse.json({ error: "Invalid payload format" }, { status: 400 });
    }
    
    // Parse Payload to common format
    const event = await provider.handleWebhookEvent(payload);

    if (!event) {
      // Event not handled or irrelevant
      return NextResponse.json({ received: true });
    }

    const { orderId, status, eventId: providerEventId, transactionId, provider: providerName, metadata: providerMetadata, amountPaid, currency, requiredOrderMetaKey, amountRefunded } = event;

    // Fetch current order to check state and idempotency
    const currentOrder = await fetchWC(`orders/${orderId}`, { method: "GET" });
    if (!currentOrder || currentOrder.id !== orderId) {
       return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    if (requiredOrderMetaKey) {
      const orderMeta: any[] = currentOrder.meta_data || [];
      if (!orderMeta.some((m) => m.key === requiredOrderMetaKey)) {
        console.error(`[Webhook] Order ${orderId} has no record of this ${canonicalProviderId} payment (${requiredOrderMetaKey}). Nothing changed.`);
        return NextResponse.json({ error: "Payment does not belong to this order" }, { status: 409 });
      }

      // Which payment paid this order. Guards against an abandoned attempt, or a second
      // payment and its refund, changing an order that something else already paid for.
      const paidBy = orderMeta.find((m) => m.key === "_paid_by_payment_ref")?.value;
      const alreadySettled = Boolean(paidBy) || ["processing", "completed", "refunded"].includes(currentOrder.status);

      if (paidBy !== requiredOrderMetaKey) {
        if (isPaidStatus(status) && alreadySettled) {
          return addNoteOnly(currentOrder, providerEventId,
            `⚠️ Possible double payment: ${providerName} reports another payment of ${amountPaid} ${currency || ""} (transaction ${transactionId}), but this order was already paid or refunded. Check both payments and refund one if needed. The order was not changed.`);
        }
        if (status === "refunded") {
          return addNoteOnly(currentOrder, providerEventId,
            `${providerName} reports a refund or void of ${amountRefunded} ${currency || ""} for a payment that is not the one recorded as paying this order. The order was not changed.`);
        }
      }
      if (!isPaidStatus(status) && status !== "refunded" && alreadySettled) {
        return NextResponse.json({ received: true, message: "Order already settled" });
      }
    }

    if (status === "refunded" && amountRefunded !== undefined && !amountCoversOrder(amountRefunded, currentOrder)) {
      return addNoteOnly(currentOrder, providerEventId,
        `${providerName} reports a partial refund: ${amountRefunded} ${currency || ""} of ${currentOrder.total}. Check the amount in ${providerName} and record it on this order. The order status was not changed.`);
    }

    if (isPaidStatus(status)) {
      // The payment must cover this order, in this order's currency.
      if (amountPaid !== undefined && !amountCoversOrder(amountPaid, currentOrder)) {
        console.error(`[Webhook] Order ${orderId}: paid ${amountPaid} but order total is ${currentOrder.total}. Not marking paid.`);
        await fetchWC(`orders/${orderId}/notes`, {
          method: "POST",
          body: JSON.stringify({
            note: `⚠️ Payment notification rejected: amount paid (${amountPaid}) is less than the order total (${currentOrder.total}). Provider: ${providerName || canonicalProviderId}, transaction: ${transactionId || "N/A"}.`,
            customer_note: false,
          }),
        });
        return NextResponse.json({ error: "Amount does not match order" }, { status: 400 });
      }
      if (currency && currentOrder.currency && currency.toUpperCase() !== String(currentOrder.currency).toUpperCase()) {
        console.error(`[Webhook] Order ${orderId}: paid in ${currency} but order is in ${currentOrder.currency}. Not marking paid.`);
        return NextResponse.json({ error: "Currency does not match order" }, { status: 400 });
      }

      // One transaction can pay for one order only.
      if (transactionId) {
        let claimed = false;
        try {
          claimed = await claimTransactionForOrder(canonicalProviderId, transactionId, orderId);
        } catch (err) {
          console.error("[Webhook] Could not record transaction claim (Redis unavailable):", err);
          return NextResponse.json({ error: "Temporarily unable to process" }, { status: 503 });
        }
        if (!claimed) {
          console.error(`[Webhook] Transaction ${transactionId} is already bound to another order; refusing to mark order ${orderId} paid.`);
          return NextResponse.json({ error: "Transaction already used for another order" }, { status: 409 });
        }
      }
    }

    const processedEvents = currentOrder.meta_data.find((m: any) => m.key === "_processed_webhook_events")?.value || [];
    // Prefer the provider's own key: `payload.id` is only unique per event for providers
    // that mint a fresh id per event, which Tabby does not.
    const eventId = providerEventId || payload.id || transactionId;
    
    if (eventId && Array.isArray(processedEvents) && processedEvents.includes(eventId)) {
       return NextResponse.json({ received: true, message: "Duplicate event ignored" });
    }

    // State machine logic
    let wcStatus = currentOrder.status; // default to current
    const currentIsFinal = ["completed", "processing", "refunded", "cancelled"].includes(currentOrder.status);

    switch (status) {
      case "authorized":
      case "completed":
      case "processing":
        if (!currentIsFinal || currentOrder.status === "cancelled") {
          // If it was somehow cancelled before but now paid, we can move it to processing. 
          wcStatus = "processing";
        }
        // Fallback: Ensure customer's persistent cart in WooCommerce is emptied once payment is confirmed
        if (currentOrder.customer_id && currentOrder.customer_id > 0) {
          try {
            await fetchWC(`customers/${currentOrder.customer_id}`, {
              method: "PUT",
              body: JSON.stringify({
                meta_data: [
                  { key: "_woocommerce_persistent_cart", value: "" },
                  { key: "_woocommerce_persistent_cart_1", value: "" }
                ]
              })
            });
            console.log(`[Webhook] Emptied persistent cart fallback for customer ${currentOrder.customer_id}`);
          } catch (err) {
            console.warn(`[Webhook] Failed to clear persistent cart for customer ${currentOrder.customer_id}:`, err);
          }
        }

        // Tabby Corner Case & Headless session cart cleanup:
        // Empties Store API cart items associated with this session token once payment is confirmed
        const orderCartToken = currentOrder.meta_data?.find((m: any) => m.key === "_wc_cart_token")?.value;
        if (orderCartToken) {
          try {
            const storeUrl = process.env.NEXT_PUBLIC_WC_STORE_URL;
            if (storeUrl) {
              await fetch(new URL("wp-json/wc/store/v1/cart/items", storeUrl).toString(), {
                method: "DELETE",
                headers: { "Cart-Token": orderCartToken }
              });
              console.log(`[Webhook] Emptied Store API cart for session ${orderCartToken.slice(0, 10)}...`);
            }
          } catch (err) {
            console.warn("[Webhook] Failed to clear Store API cart items:", err);
          }
        }
        break;
      case "cancelled":
      case "failed":
        if (!currentIsFinal) {
          wcStatus = "failed";
        }
        break;
      case "refunded":
        wcStatus = "refunded";
        break;
    }

    let newProcessedEvents = Array.isArray(processedEvents) ? [...processedEvents] : [];
    if (eventId) newProcessedEvents.push(eventId);
    // keeping only last 20 to avoid huge metadata array
    if (newProcessedEvents.length > 20) newProcessedEvents = newProcessedEvents.slice(-20);

    const metaData: { key: string; value: any }[] = [
      { key: "_processed_webhook_events", value: newProcessedEvents }
    ];
    if (transactionId) {
      metaData.push({ key: "_transaction_id", value: transactionId });
    }
    if (providerName) {
      metaData.push({ key: "_payment_method_title", value: providerName });
      metaData.push({ key: "_payment_provider", value: providerName });
    }
    
    if (requiredOrderMetaKey && isPaidStatus(status)) {
      metaData.push({ key: "_paid_by_payment_ref", value: requiredOrderMetaKey });
    }

    // Add provider-specific metadata
    if (providerMetadata) {
      for (const [key, value] of Object.entries(providerMetadata)) {
        metaData.push({ key, value });
      }
    }

    // Update WooCommerce Order
    const updateResponse = await fetchWC(`orders/${orderId}`, {
      method: "PUT",
      body: JSON.stringify({
        status: wcStatus,
        transaction_id: transactionId, // Native WC field
        meta_data: metaData,
      }),
    });

    if (updateResponse?.id) {
      // Add Order Note about Webhook
      await fetchWC(`orders/${orderId}/notes`, {
        method: "POST",
        body: JSON.stringify({
          note: `Webhook Received: ${status.toUpperCase()}\nProvider: ${providerName || detectedProviderId}\nTransaction ID: ${transactionId || "N/A"}\nEvent ID: ${eventId || "N/A"}`,
          customer_note: false
        })
      });

      return NextResponse.json({ success: true, orderId, newStatus: wcStatus });
    } else {
      console.error("Failed to update WC order", updateResponse);
      return NextResponse.json({ error: "Failed to update order in WC" }, { status: 500 });
    }

  } catch (error: any) {
    console.error("Webhook processing error:", error);
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
