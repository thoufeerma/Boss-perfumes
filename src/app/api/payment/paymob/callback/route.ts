import { NextRequest, NextResponse } from "next/server";
import { PaymobProvider, orderIdFromPaymobReference } from "@/lib/payment/paymob";
import { paymentConfig } from "@/lib/payment/config";
import { safeEqual } from "@/lib/payment/verification";

/**
 * Where Paymob sends the shopper's browser after checkout. This only chooses which page
 * to show and never changes an order: shoppers may not come back, and the URL is in their
 * hands. Orders are updated by the webhook (/api/payment/webhook/paymob), as Paymob
 * requires.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || request.nextUrl.origin;
  const reportsSuccess = params.get("success") === "true";
  const reportsPending = params.get("pending") === "true";

  if (reportsSuccess && !reportsPending && hasValidSignature(params)) {
    const successUrl = new URL("/checkout/success", appUrl);
    const orderId = orderIdFromPaymobReference(params.get("merchant_order_id"));
    if (orderId) successUrl.searchParams.set("order_id", String(orderId));
    successUrl.searchParams.set("provider", "paymob");
    return NextResponse.redirect(successUrl);
  }

  // A payment that may have gone through must not be shown as failed, or the shopper
  // could pay twice.
  const checkoutUrl = new URL("/checkout", appUrl);
  checkoutUrl.searchParams.set("error", reportsSuccess || reportsPending ? "paymob_unconfirmed" : "paymob_failed");
  return NextResponse.redirect(checkoutUrl);
}

function hasValidSignature(params: URLSearchParams): boolean {
  const signature = params.get("hmac");
  if (!paymentConfig.paymob.hmacSecret || !signature) {
    console.warn("[Paymob Callback] Cannot verify the redirect: HMAC secret or signature is missing.");
    return false;
  }

  const calculated = new PaymobProvider().calculateHmac(Object.fromEntries(params));
  const valid = safeEqual(calculated.toLowerCase(), signature.toLowerCase());
  if (!valid) console.error("[Paymob Callback] HMAC signature mismatch.");
  return valid;
}
