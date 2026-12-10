import { NextRequest, NextResponse } from "next/server";
import { getPaymentProvider } from "@/lib/payment";
import { getEnabledPaymentMethods } from "@/lib/payment/registry";
import { TABBY_SUPPORTED_COUNTRIES } from "@/lib/payment/tabby";
import { paymentMessages } from "@/lib/i18n/messages";
import { getLocale } from "@/lib/i18n/server";
import { cookies } from "next/headers";
import { fetchWC } from "@/api/client";
import { getCart, clearCart, updateCustomerAddress } from "@/api/cart";
import { getCurrentUser } from "@/lib/auth";

export async function POST(request: NextRequest) {
  let orderId: number | null = null;
  try {
    const body = await request.json();
    const { billing, shipping, paymentMethod, existingOrderId } = body;

    // Optional GPS pin from "Use my current location" at checkout, for the courier.
    const rawLat = Number(body?.deliveryLocation?.lat);
    const rawLng = Number(body?.deliveryLocation?.lng);
    const deliveryLocation =
      Number.isFinite(rawLat) && Number.isFinite(rawLng) && Math.abs(rawLat) <= 90 && Math.abs(rawLng) <= 180
        ? `${rawLat.toFixed(6)},${rawLng.toFixed(6)}`
        : null;
    const locationMeta = deliveryLocation ? [{ key: "_delivery_location", value: deliveryLocation }] : [];

    const cookieStore = await cookies();
    const cartToken = cookieStore.get("wc_cart_token")?.value;

    if (!cartToken) {
      return NextResponse.json({ error: "Cart is empty or token missing" }, { status: 400 });
    }

    // 1. Fetch current cart
    const cartData = await getCart();
    
    if (!cartData || cartData.items.length === 0) {
      return NextResponse.json({ error: "Cart is empty" }, { status: 400 });
    }

    // 2. Map cart items to WooCommerce Order line_items
    const lineItems = cartData.items.map(item => ({
      product_id: item.id,
      quantity: item.quantity,
    }));

    // Map authenticated user to the order
    const currentUser = await getCurrentUser();
    const customerId = currentUser?.data?.user?.id || 0;

    // Resolve payment method details
    // The shopper's language decides the method labels stored on the order and the
    // language Tabby's hosted checkout is rendered in.
    const locale = await getLocale();
    const methods = getEnabledPaymentMethods(locale);
    const selectedMethod = methods.find(m => m.id === paymentMethod) || methods[0] || { id: "nomod", name: "Credit / Debit Card & Apple Pay (Nomod)", provider: "Nomod" };

    // Market gate, enforced here as well as in isEligible: the client-side eligibility
    // check is advisory, and a stale or hand-rolled request could still ask for Tabby from
    // outside the UAE. Refuse before an order is created.
    if (selectedMethod.id === "tabby") {
      const country = String(shipping?.country || billing?.country || "").trim().toUpperCase();
      if (country && !TABBY_SUPPORTED_COUNTRIES.includes(country)) {
        return NextResponse.json({ error: paymentMessages(locale).tabby.countryUnsupported }, { status: 400 });
      }
    }

    const wcPaymentMethod = selectedMethod.id === "woopayments" ? "woocommerce_payments" : selectedMethod.id;

    // Sync customer address to WooCommerce Store API cart to calculate exact shipping rates
    let currentCart = cartData;
    try {
      const syncRes = await updateCustomerAddress({
        country: shipping?.country || billing?.country || "AE",
        city: shipping?.city || billing?.city || "Dubai",
        postcode: shipping?.postcode || billing?.postcode || "",
        address_1: shipping?.address_1 || billing?.address_1 || "",
        first_name: shipping?.first_name || billing?.first_name || "",
        last_name: shipping?.last_name || billing?.last_name || "",
        phone: billing?.phone || "",
        email: billing?.email || "",
      });
      if (syncRes) {
        currentCart = syncRes;
      }
    } catch (e) {
      console.warn("[Create Session] Failed to sync address to cart:", e);
    }

    // Extract calculated shipping lines
    const shippingLines: any[] = [];
    const selectedPackage = currentCart.shipping_rates?.[0];
    const selectedRate = selectedPackage?.shipping_rates?.find((r: any) => r.selected) || selectedPackage?.shipping_rates?.[0];

    if (selectedRate) {
      const divisor = 10 ** (selectedRate.currency_minor_unit || 2);
      const ratePriceMajor = (parseInt(selectedRate.price || "0", 10) / divisor).toFixed(2);
      shippingLines.push({
        method_id: selectedRate.method_id || "flat_rate",
        method_title: selectedRate.name || "Standard Shipping",
        total: ratePriceMajor,
      });
    } else if (currentCart.totals?.total_shipping && parseInt(currentCart.totals.total_shipping, 10) > 0) {
      const divisor = 10 ** (currentCart.totals.currency_minor_unit || 2);
      const shipPriceMajor = (parseInt(currentCart.totals.total_shipping, 10) / divisor).toFixed(2);
      shippingLines.push({
        method_id: "flat_rate",
        method_title: "Standard Shipping",
        total: shipPriceMajor,
      });
    }

    // A retry may reuse the pending order from the previous attempt, but only the shopper
    // who created it may touch it: same signed-in customer, or (for guests) the same
    // WooCommerce cart session. Anything else gets a fresh order instead.
    orderId = null;
    let orderResponse: any = null;
    const requestedOrderId = Number(existingOrderId);
    if (Number.isInteger(requestedOrderId) && requestedOrderId > 0) {
      const existingOrder = await fetchWC(`orders/${requestedOrderId}`);
      const orderCartToken = existingOrder?.meta_data?.find((m: any) => m.key === "_wc_cart_token")?.value;
      const ownsOrder = existingOrder?.id === requestedOrderId && (
        customerId > 0
          ? existingOrder.customer_id === customerId
          : existingOrder.customer_id === 0 && typeof orderCartToken === "string" && orderCartToken === cartToken
      );
      const isRetryable = ["pending", "failed"].includes(existingOrder?.status);
      if (ownsOrder && isRetryable) {
        orderId = requestedOrderId;
      } else {
        console.warn(`[Create Session] Ignoring existingOrderId ${requestedOrderId}: not owned by this shopper or not retryable.`);
      }
    }

    if (!orderId) {
      // 3. Create Pending WooCommerce Order directly via Server-to-Server REST API
      const orderPayload = {
        payment_method: wcPaymentMethod, 
        payment_method_title: selectedMethod.name,
        set_paid: false, // Leave order as Pending
        customer_id: customerId,
        billing: billing,
        shipping: shipping || billing,
        line_items: lineItems,
        shipping_lines: shippingLines,
        meta_data: [
          { key: "_payment_provider", value: selectedMethod.provider },
          ...(cartToken ? [{ key: "_wc_cart_token", value: cartToken }] : []),
          ...locationMeta,
        ]
      };

      orderResponse = await fetchWC("orders", {
        method: "POST",
        body: JSON.stringify(orderPayload),
      });

      if (!orderResponse || !orderResponse.id) {
        console.error("WooCommerce Order Creation Error:", orderResponse);
        return NextResponse.json({ 
          error: "Failed to create WooCommerce order", 
          details: orderResponse 
        }, { status: 400 });
      }
      
      orderId = orderResponse.id;
    } else {
      // Optional: Update the existing order's payment method and billing info before retrying
      orderResponse = await fetchWC(`orders/${orderId}`, {
        method: "PUT",
        body: JSON.stringify({
          payment_method: wcPaymentMethod,
          payment_method_title: selectedMethod.name,
          shipping_lines: shippingLines,
          meta_data: [
            { key: "_payment_provider", value: selectedMethod.provider },
            ...(cartToken ? [{ key: "_wc_cart_token", value: cartToken }] : []),
            { key: "_transaction_id", value: "" }, // Clear stale transaction
            { key: "_session_id", value: "" }, // Clear stale session
            ...locationMeta,
          ]
        })
      });
    }

    // Add Order Note
    await fetchWC(`orders/${orderId}/notes`, {
      method: "POST",
      body: JSON.stringify({
        note: `Payment Provider: ${selectedMethod.provider}\nSession Created` +
          (deliveryLocation
            ? `\nDelivery pin (shared by customer): https://www.google.com/maps?q=${deliveryLocation}`
            : ""),
        customer_note: false
      })
    });
    const standardAmount = orderResponse?.total ? parseFloat(orderResponse.total) : (parseInt(currentCart.totals.total_price || "0", 10) / (10 ** (currentCart.totals.currency_minor_unit || 2)));
    const shippingAmount = orderResponse?.shipping_total ? parseFloat(orderResponse.shipping_total) : (parseInt(currentCart.totals.total_shipping || "0", 10) / (10 ** (currentCart.totals.currency_minor_unit || 2)));

    let buyerHistory: any = {
      registered_since: new Date().toISOString(),
      loyalty_level: 0
    };
    let orderHistory: any[] = [];

    const buyerEmail = String(billing.email || "").trim().toLowerCase();

    if (buyerEmail) {
      try {
        // `orders` has no `email` collection param - WooCommerce ignores it and returns the
        // whole store. `search` matches the billing email on guest and registered orders
        // alike, but matches loosely, so every row is re-checked below.
        const customerOrders = await fetchWC("orders", {
          params: { search: buyerEmail, per_page: "25" },
        });
        if (customerOrders && Array.isArray(customerOrders)) {
          const pastOrders = customerOrders.filter(
            (o: any) =>
              o.id !== orderId &&
              String(o.billing?.email || "").trim().toLowerCase() === buyerEmail
          );
          if (pastOrders.length > 0) {
            pastOrders.sort((a: any, b: any) => new Date(b.date_created).getTime() - new Date(a.date_created).getTime());
            
            let registeredSince = new Date(pastOrders[pastOrders.length - 1].date_created).toISOString();
            if (customerId && customerId > 0) {
              const customer = await fetchWC(`customers/${customerId}`);
              if (customer && customer.date_created) {
                registeredSince = new Date(customer.date_created).toISOString();
              }
            }

            buyerHistory = {
              registered_since: registeredSince,
              loyalty_level: pastOrders.filter((o: any) => o.status === 'completed' || o.status === 'processing').length,
            };

            // Tabby accepts only these six values, lowercase: new, processing, complete, refunded, canceled, unknown.
            const mapWcStatusToTabby = (status: string) => {
              switch (status?.toLowerCase()) {
                case 'pending': return 'new';
                case 'processing': return 'processing';
                case 'completed':
                case 'complete': return 'complete';
                case 'refunded': return 'refunded';
                case 'cancelled':
                case 'canceled': return 'canceled';
                default: return 'unknown';
              }
            };

            const historyToSend = pastOrders.slice(0, 10);
            for (const order of historyToSend) {
              orderHistory.push({
                purchased_at: new Date(order.date_created).toISOString(),
                amount: (parseFloat(order.total || "0")).toFixed(2),
                payment_method: (order.payment_method?.toLowerCase().includes('cod') || order.payment_method?.toLowerCase().includes('cash')) ? 'cod' : 'card',
                status: mapWcStatusToTabby(order.status),
                buyer: { phone: order.billing?.phone || "000000000", email: order.billing?.email || "guest@example.com", name: `${order.billing?.first_name || ""} ${order.billing?.last_name || ""}`.trim() || "Customer" },
                shipping_address: {
                  city: order.shipping?.city || order.billing?.city || "Unknown",
                  address: order.shipping?.address_1 || order.billing?.address_1 || "Unknown",
                  zip: order.shipping?.postcode || order.billing?.postcode || "00000",
                  country: order.shipping?.country || order.billing?.country || "AE",
                },
                items: order.line_items?.map((item: any) => ({
                  reference_id: item.sku || item.product_id?.toString() || item.id?.toString(),
                  title: item.name || "Product",
                  quantity: item.quantity || 1,
                  unit_price: (parseFloat(item.price || "0")).toFixed(2),
                  category: "Store",
                })) || []
              });
            }
          }
        }
      } catch (err) {
        console.warn("Failed to fetch WooCommerce order history for buyer", err);
      }
    }

    // 4. Initialize Payment Session
    const reqOrigin = request.headers.get("origin") || request.nextUrl.origin || process.env.NEXT_PUBLIC_APP_URL || "https://www.bossperfumes.com";
    const successUrl = `${reqOrigin}/checkout/success?order_id=${orderId}`;
    const cancelUrl = `${reqOrigin}/checkout?error=cancel`;

    const provider = getPaymentProvider(selectedMethod.id);
    const { orderMeta, ...session } = await provider.createSession({
      orderId: orderId as number,
      amount: standardAmount,
      shippingAmount: shippingAmount,
      currency: orderResponse?.currency || currentCart.totals.currency_code || "AED",
      customerEmail: billing.email || "",
      customerName: `${billing.first_name || ""} ${billing.last_name || ""}`.trim(),
      billing: billing,
      shipping: shipping || billing,
      items: currentCart.items || [],
      customerId: customerId,
      buyerHistory: buyerHistory,
      orderHistory: orderHistory,
      successUrl,
      cancelUrl,
      locale,
      orderKey: orderResponse?.order_key,
      paymentUrl: orderResponse?.payment_url,
    });

    // Must be saved before the shopper pays: the webhook refuses a payment that the
    // order has no record of.
    if (orderMeta?.length) {
      const saved = await fetchWC(`orders/${orderId}`, {
        method: "PUT",
        body: JSON.stringify({ meta_data: orderMeta }),
      });
      const savedKeys = (saved?.meta_data || []).map((m: { key: string }) => m.key);
      if (saved?.id !== orderId || !orderMeta.every((m) => savedKeys.includes(m.key))) {
        console.error(`[Create Session] Could not save the payment reference on order ${orderId}.`);
        throw new Error("We couldn't start this payment. You have not been charged. Please try again.");
      }
    }

    // A note staff can see on the order, to match a payment in the Nomod dashboard to it.
    if (selectedMethod.id === "nomod" && session.sessionId) {
      await fetchWC(`orders/${orderId}/notes`, {
        method: "POST",
        body: JSON.stringify({
          note: `Nomod payment link created for this order: ${session.redirectUrl || "(no URL)"} (link ID ${session.sessionId}). Find the payment in Nomod under this link.`,
          customer_note: false,
        }),
      }).catch((error) => console.warn(`[Create Session] Could not add the Nomod note to order ${orderId}:`, error));
    }

    // Keep the WooCommerce cart active during payment attempt.
    // If the payment fails or is cancelled, the customer's cart remains completely intact.
    // Cart clearing upon successful payment is handled:
    // 1. Immediately on the /checkout/success page via ClearCartEffect.
    // 2. Server-side via webhookHandler when the gateway confirms AUTHORIZED / COMPLETED,
    //    fulfilling Tabby's Corner Case even if the customer closes their browser tab.
    return NextResponse.json({ ...session, orderId });

  } catch (error: any) {
    console.error("Create session error:", error);
    // Note: orderId might not be defined if it failed before creation, but let's try to pass it if we can.
    // However, `orderId` is not in the catch scope if it was declared inside `try` but it IS declared in the try scope.
    // Wait, orderId is declared in the try block!
    return NextResponse.json({ 
      error: error.message || "Internal server error",
      orderId: orderId
    }, { status: 500 });
  }
}
