import { NextRequest } from "next/server";
import { processWebhook } from "@/lib/payment/webhookHandler";

/** Paymob's "transaction processed" callback: the only thing that marks a Paymob order paid. */
export async function POST(request: NextRequest) {
  return processWebhook(request, "paymob");
}
