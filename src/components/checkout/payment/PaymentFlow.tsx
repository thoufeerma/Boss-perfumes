"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { MerchantDisclosure } from "./MerchantDisclosure";
import { useCustomerStore } from "@/store/customer-store";
import { useCartContext } from "@/components/cart/CartProvider";
import { addToCart, updateCustomerAddress } from "@/api/cart";
import { PaymentMethodSelector } from "./PaymentMethodSelector";
import { useT, useLocale } from "@/components/i18n/I18nProvider";
import { MapPin, Loader2 } from "lucide-react";

function PaymentFlowSkeleton() {
  return (
    <div className="space-y-12 animate-pulse">
      <section>
        <div className="h-4 w-40 bg-brand-border mb-6"></div>
        <div className="space-y-4">
          <div className="h-14 w-full bg-brand-surface border border-brand-border"></div>
          <div className="h-14 w-full bg-brand-surface border border-brand-border"></div>
        </div>
      </section>

      <section>
        <div className="h-4 w-40 bg-brand-border mb-6"></div>
        <div className="grid grid-cols-2 gap-4">
          <div className="h-14 w-full bg-brand-surface border border-brand-border"></div>
          <div className="h-14 w-full bg-brand-surface border border-brand-border"></div>
          <div className="col-span-2 h-14 w-full bg-brand-surface border border-brand-border"></div>
          <div className="h-14 w-full bg-brand-surface border border-brand-border"></div>
          <div className="h-14 w-full bg-brand-surface border border-brand-border"></div>
        </div>
      </section>

      <section>
        <div className="h-4 w-32 bg-brand-border mb-6"></div>
        <div className="h-20 w-full bg-brand-surface border border-brand-border mb-6"></div>
      </section>

      <div className="h-14 w-full bg-brand-border"></div>
    </div>
  );
}

const isValidUAEPhone = (phone: string) => {
  // Matches +971501234567, 00971501234567, 0501234567, etc.
  const cleanPhone = phone.replace(/\s+/g, '');
  const uaePhoneRegex = /^(?:\+971|00971|0)?(?:50|52|54|55|56|58|2|3|4|6|7|9)\d{7}$/;
  return uaePhoneRegex.test(cleanPhone);
};

const normalizeUAEPhone = (phone: string) => {
  const cleanPhone = phone.replace(/\s+/g, '');
  if (cleanPhone.startsWith('00971')) return '+' + cleanPhone.substring(2);
  if (cleanPhone.startsWith('05') || cleanPhone.startsWith('02') || cleanPhone.startsWith('03') || cleanPhone.startsWith('04') || cleanPhone.startsWith('06') || cleanPhone.startsWith('07') || cleanPhone.startsWith('09')) {
    return '+971' + cleanPhone.substring(1);
  }
  if (cleanPhone.startsWith('5')) {
    return '+971' + cleanPhone;
  }
  return cleanPhone;
};

const COUNTRIES = [
  { code: 'AE', name: 'United Arab Emirates' },
  { code: 'SA', name: 'Saudi Arabia' },
  { code: 'OM', name: 'Oman' },
  { code: 'KW', name: 'Kuwait' },
  { code: 'BH', name: 'Bahrain' },
  { code: 'QA', name: 'Qatar' },
  { code: 'US', name: 'United States' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'IN', name: 'India' },
  { code: 'EG', name: 'Egypt' },
  { code: 'JO', name: 'Jordan' },
  { code: 'LB', name: 'Lebanon' }
];

export function PaymentFlow() {
  const t = useT();
  const { profile, isLoading, fetchProfile, updateProfile } = useCustomerStore();
  const { cart, setCart, refreshCart } = useCartContext();
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState("nomod");
  const [createdOrderId, setCreatedOrderId] = useState<number | null>(null);

  const [countryQuery, setCountryQuery] = useState("United Arab Emirates (AE)");
  const locale = useLocale();
  // GPS position the shopper shared with "Use my current location"; saved on the order so
  // the courier gets an exact pin. Cleared if they type a different city.
  const [deliveryLocation, setDeliveryLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [locationStatus, setLocationStatus] = useState<"idle" | "locating" | "added" | "error">("idle");
  const [locationMessage, setLocationMessage] = useState<string | null>(null);
  const [showCountryDropdown, setShowCountryDropdown] = useState(false);
  const countryRef = useRef<HTMLDivElement>(null);

  // Restore createdOrderId if customer returned from a failed/cancelled payment
  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const savedOrderId = sessionStorage.getItem("boss_pending_order_id");
        if (savedOrderId) {
          setCreatedOrderId(parseInt(savedOrderId, 10));
        }
      } catch {}
    }
  }, []);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (countryRef.current && !countryRef.current.contains(event.target as Node)) {
        setShowCountryDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const [form, setForm] = useState({
    email: "",
    phone: "",
    first_name: "",
    last_name: "",
    address_1: "",
    city: "",
    postcode: "",
    country: "AE",
  });

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  useEffect(() => {
    if (profile) {
      const initCountry = profile.shipping?.country || profile.billing?.country || "AE";
      const countryObj = COUNTRIES.find(c => c.code === initCountry) || COUNTRIES[0];
      setForm({
        email: profile.billing?.email || profile.email || "",
        phone: profile.billing?.phone || "",
        first_name: profile.shipping?.first_name || profile.billing?.first_name || profile.first_name || "",
        last_name: profile.shipping?.last_name || profile.billing?.last_name || profile.last_name || "",
        address_1: profile.shipping?.address_1 || profile.billing?.address_1 || "",
        city: profile.shipping?.city || profile.billing?.city || "",
        postcode: profile.shipping?.postcode || profile.billing?.postcode || "",
        country: countryObj.code,
      });
      setCountryQuery(`${countryObj.name} (${countryObj.code})`);
    }
  }, [profile]);

  // Helper to sync customer address to WooCommerce Store API cart
  const syncAddressToCart = useCallback(async (countryCode?: string, cityVal?: string) => {
    try {
      const country = countryCode || form.country || "AE";
      const city = cityVal !== undefined ? cityVal : (form.city || (country === "AE" ? "Dubai" : ""));
      const updated = await updateCustomerAddress({
        country,
        city,
        postcode: form.postcode,
        address_1: form.address_1,
        first_name: form.first_name,
        last_name: form.last_name,
        phone: form.phone,
        email: form.email,
      });
      if (updated) {
        setCart(updated);
      }
    } catch (e) {
      console.error("[PaymentFlow] Failed to sync shipping address:", e);
    }
  }, [form.country, form.city, form.postcode, form.address_1, form.first_name, form.last_name, form.phone, form.email, setCart]);

  // Initial cart shipping calculation on checkout load
  useEffect(() => {
    if (cart && cart.items && cart.items.length > 0) {
      const hasShipping = cart.totals?.total_shipping !== null && cart.totals?.total_shipping !== undefined;
      if (!hasShipping) {
        syncAddressToCart(form.country || "AE", form.city || "Dubai");
      }
    }
  }, [cart, form.country, form.city, syncAddressToCart]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setForm(prev => ({ ...prev, [e.target.name]: e.target.value }));
    if (e.target.name === "city" && deliveryLocation) {
      setDeliveryLocation(null);
      setLocationStatus("idle");
      setLocationMessage(null);
    }
  };

  const handleUseMyLocation = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocationStatus("error");
      setLocationMessage(t.checkout.locationUnsupported);
      return;
    }
    setLocationStatus("locating");
    setLocationMessage(null);

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { latitude: lat, longitude: lng } = position.coords;
        try {
          const res = await fetch(`/api/geocode/reverse?lat=${lat}&lng=${lng}&lang=${locale}`);
          if (!res.ok) throw new Error(`Reverse geocode returned ${res.status}`);
          const place = await res.json();

          const countryObj = COUNTRIES.find(c => c.code === place.country);
          const next = {
            ...form,
            address_1: place.address_1 || form.address_1,
            city: place.city || form.city,
            postcode: place.postcode || form.postcode,
            country: countryObj ? countryObj.code : form.country,
          };
          setForm(next);
          if (countryObj) setCountryQuery(`${countryObj.name} (${countryObj.code})`);
          setDeliveryLocation({ lat, lng });
          setLocationStatus("added");
          setLocationMessage(t.checkout.locationAdded);

          // Recalculate shipping for the new address.
          const updated = await updateCustomerAddress({
            country: next.country || "AE",
            city: next.city,
            postcode: next.postcode,
            address_1: next.address_1,
            first_name: next.first_name,
            last_name: next.last_name,
            phone: next.phone,
            email: next.email,
          });
          if (updated) setCart(updated);
        } catch (err) {
          console.error("[PaymentFlow] Reverse geocode failed:", err);
          setLocationStatus("error");
          setLocationMessage(t.checkout.locationUnavailable);
        }
      },
      (geoError) => {
        setLocationStatus("error");
        setLocationMessage(geoError.code === geoError.PERMISSION_DENIED ? t.checkout.locationDenied : t.checkout.locationUnavailable);
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
    );
  };

  const handleInputBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    if (e.target.name === "city" || e.target.name === "postcode" || e.target.name === "address_1") {
      syncAddressToCart(form.country, form.city);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsProcessing(true);
    setError(null);

    if (!isValidUAEPhone(form.phone)) {
      setError("Please enter a valid UAE mobile number (e.g. 0501234567)");
      setIsProcessing(false);
      return;
    }

    const normalizedPhone = normalizeUAEPhone(form.phone);

    const billing = {
      first_name: form.first_name,
      last_name: form.last_name,
      address_1: form.address_1,
      address_2: "",
      city: form.city,
      state: "",
      postcode: form.postcode,
      country: form.country || "AE",
      email: form.email,
      phone: normalizedPhone,
    };

    const shipping = {
      first_name: form.first_name,
      last_name: form.last_name,
      address_1: form.address_1,
      address_2: "",
      city: form.city,
      state: "",
      postcode: form.postcode,
      country: form.country || "AE",
    };

    try {
      // 1. Update customer profile if authenticated
      if (profile) {
        const updated = await updateProfile({ billing, shipping });
        if (!updated) {
          throw new Error("Failed to update customer profile. Please try again.");
        }
      }

      // 2. Create payment session
      const response = await fetch("/api/payment/create-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          billing,
          shipping,
          paymentMethod: selectedPaymentMethod,
          existingOrderId: createdOrderId,
          deliveryLocation,
        }),
      });

      const data = await response.json();

      if (data.orderId) {
        setCreatedOrderId(data.orderId);
        try {
          sessionStorage.setItem("boss_pending_order_id", data.orderId.toString());
        } catch {}
      }

      if (!response.ok) {
        throw new Error(data.message || data.error || "Failed to initiate payment");
      }

      if (data.redirectUrl) {
        // Keep the cart intact during the payment redirect.
        // If payment succeeds, /checkout/success and the webhook will clear the cart.
        // If payment fails/cancels, customer returns with cart completely intact.
        window.location.href = data.redirectUrl;
      } else {
        throw new Error("No redirect URL returned from payment provider");
      }

    } catch (err: any) {
      setError(err.message || "An unexpected error occurred. You can try selecting a different payment method.");
      setIsProcessing(false);
    }
  };

  if (isLoading) {
    return <PaymentFlowSkeleton />;
  }

  return (
    <form className="space-y-12" onSubmit={handleSubmit}>
      <section>
        <h2 className="text-sm font-medium tracking-widest uppercase text-brand-text mb-6">{t.checkout.contactInformation}</h2>
        <div className="space-y-4">
          <input
            type="email"
            name="email"
            required
            value={form.email}
            onChange={handleInputChange}
            placeholder={t.checkout.fields.email}
            className="w-full bg-brand-surface border border-brand-border p-4 focus:outline-none focus:border-brand-text transition-colors"
          />
          <input
            type="tel"
            name="phone"
            required
            value={form.phone}
            onChange={handleInputChange}
            placeholder={t.checkout.fields.mobile}
            className="w-full bg-brand-surface border border-brand-border p-4 focus:outline-none focus:border-brand-text transition-colors"
          />
        </div>
      </section>

      <section>
        <h2 className="text-sm font-medium tracking-widest uppercase text-brand-text mb-6">{t.checkout.shippingAddress}</h2>
        <div className="mb-4">
          <button
            type="button"
            onClick={handleUseMyLocation}
            disabled={locationStatus === "locating"}
            className="w-full flex items-center justify-center gap-2 border border-brand-text text-brand-text p-4 text-sm font-medium tracking-wide hover:bg-brand-text hover:text-white transition-colors disabled:opacity-60 disabled:cursor-wait"
          >
            {locationStatus === "locating" ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <MapPin className="w-4 h-4" aria-hidden="true" />
            )}
            {locationStatus === "locating" ? t.checkout.locating : t.checkout.useMyLocation}
          </button>
          {locationMessage && (
            <p
              role="status"
              className={`mt-2 text-sm ${locationStatus === "error" ? "text-red-600" : "text-green-700"}`}
            >
              {locationMessage}
            </p>
          )}
        </div>
        <div className="grid grid-cols-2 gap-4">
          <input type="text" name="first_name" required value={form.first_name} onChange={handleInputChange} placeholder={t.checkout.fields.firstName} className="w-full bg-brand-surface border border-brand-border p-4 focus:outline-none focus:border-brand-text transition-colors" />
          <input type="text" name="last_name" required value={form.last_name} onChange={handleInputChange} placeholder={t.checkout.fields.lastName} className="w-full bg-brand-surface border border-brand-border p-4 focus:outline-none focus:border-brand-text transition-colors" />
          <input type="text" name="address_1" required value={form.address_1} onChange={handleInputChange} onBlur={handleInputBlur} placeholder={t.checkout.fields.address} className="col-span-2 w-full bg-brand-surface border border-brand-border p-4 focus:outline-none focus:border-brand-text transition-colors" />
          <input type="text" name="city" required value={form.city} onChange={handleInputChange} onBlur={handleInputBlur} placeholder={t.checkout.fields.city} className="w-full bg-brand-surface border border-brand-border p-4 focus:outline-none focus:border-brand-text transition-colors" />
          <input type="text" name="postcode" autoComplete="postal-code" value={form.postcode} onChange={handleInputChange} onBlur={handleInputBlur} placeholder={t.checkout.fields.postcode} className="w-full bg-brand-surface border border-brand-border p-4 focus:outline-none focus:border-brand-text transition-colors" />
          <div className="col-span-2 relative" ref={countryRef}>
            {(() => {
              const selectedCountryObj = COUNTRIES.find(c => c.code === form.country);
              const isSelectedValue = Boolean(
                selectedCountryObj && (
                  countryQuery.trim().toLowerCase() === `${selectedCountryObj.name} (${selectedCountryObj.code})`.toLowerCase() ||
                  countryQuery.trim().toLowerCase() === selectedCountryObj.name.toLowerCase() ||
                  countryQuery.trim().toLowerCase() === selectedCountryObj.code.toLowerCase()
                )
              );

              const filteredCountries = (!countryQuery.trim() || isSelectedValue)
                ? COUNTRIES
                : COUNTRIES.filter(c =>
                  c.name.toLowerCase().includes(countryQuery.toLowerCase()) ||
                  c.code.toLowerCase().includes(countryQuery.toLowerCase())
                );

              return (
                <>
                  <input
                    type="text"
                    placeholder={t.checkout.fields.country}
                    required
                    value={countryQuery}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCountryQuery(val);
                      setShowCountryDropdown(true);
                      const matched = COUNTRIES.find(c =>
                        c.name.toLowerCase() === val.trim().toLowerCase() ||
                        c.code.toLowerCase() === val.trim().toLowerCase()
                      );
                      const newCode = matched ? matched.code : (val.trim() ? val.trim().toUpperCase() : "");
                      setForm(prev => ({ ...prev, country: newCode }));
                    }}
                    onBlur={() => {
                      setTimeout(() => {
                        const matched = COUNTRIES.find(c =>
                          c.name.toLowerCase() === countryQuery.trim().toLowerCase() ||
                          c.code.toLowerCase() === countryQuery.trim().toLowerCase() ||
                          countryQuery.toLowerCase().includes(c.name.toLowerCase())
                        );
                        if (matched) {
                          setForm(prev => ({ ...prev, country: matched.code }));
                          setCountryQuery(`${matched.name} (${matched.code})`);
                          syncAddressToCart(matched.code, form.city);
                        }
                      }, 200);
                    }}
                    onFocus={(e) => {
                      setShowCountryDropdown(true);
                      e.target.select();
                    }}
                    onClick={() => setShowCountryDropdown(true)}
                    className="w-full bg-brand-surface border border-brand-border p-4 focus:outline-none focus:border-brand-text transition-colors cursor-pointer"
                  />
                  <div
                    className="absolute inset-y-0 right-4 flex items-center cursor-pointer text-brand-text"
                    onClick={() => setShowCountryDropdown(prev => !prev)}
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`transition-transform duration-200 ${showCountryDropdown ? "rotate-180" : ""}`}><polyline points="6 9 12 15 18 9"></polyline></svg>
                  </div>

                  {showCountryDropdown && (
                    <div className="absolute z-10 w-full mt-1 bg-brand-surface border border-brand-border shadow-lg max-h-60 overflow-auto">
                      {filteredCountries.length > 0 ? (
                        filteredCountries.map(c => {
                          const isSelected = form.country === c.code;
                          return (
                            <div
                              key={c.code}
                              className={`p-4 cursor-pointer hover:bg-gray-50 text-sm border-b border-brand-border/30 last:border-0 flex items-center justify-between transition-colors ${isSelected ? "bg-brand-bg-secondary font-medium text-brand-text" : "text-brand-text"
                                }`}
                              onMouseDown={(e) => {
                                e.preventDefault();
                                const newCode = c.code;
                                setForm(prev => ({ ...prev, country: newCode }));
                                setCountryQuery(`${c.name} (${newCode})`);
                                setShowCountryDropdown(false);
                                syncAddressToCart(newCode, form.city);
                              }}
                            >
                              <span>{c.name} ({c.code})</span>
                              {isSelected && (
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-brand-text ms-2">
                                  <polyline points="20 6 9 17 4 12"></polyline>
                                </svg>
                              )}
                            </div>
                          );
                        })
                      ) : (
                        <div className="p-4 text-sm text-brand-text-muted">{t.checkout.noCountriesFound}</div>
                      )}
                    </div>
                  )}
                </>
              );
            })()}
            <input type="hidden" name="country" value={form.country} required />
          </div>
        </div>
      </section>

      <section>
        <PaymentMethodSelector
          cartData={cart}
          billingData={form}
          selectedMethod={selectedPaymentMethod}
          onSelect={setSelectedPaymentMethod}
        />
        <div className="bg-brand-surface border border-brand-border p-6 text-center text-brand-text-muted text-sm mb-6 mt-6">
          {t.checkout.redirectNotice}
        </div>
        <MerchantDisclosure />
      </section>

      {error && (
        <div className="bg-red-50 text-red-600 p-4 text-sm border border-red-100">
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={isProcessing}
        className="w-full bg-brand-text text-white py-4 text-sm font-medium tracking-widest uppercase hover:bg-brand-accent transition-colors duration-300 disabled:opacity-50"
      >
        {isProcessing ? t.checkout.processing : t.checkout.placeOrder}
      </button>
    </form>
  );
}
