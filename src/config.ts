/**
 * Product-level configuration. Rename the product here (or with
 * VITE_PRODUCT_NAME) once the final brand is chosen.
 */
export const PRODUCT_NAME: string = import.meta.env.VITE_PRODUCT_NAME?.trim() || 'Rupya';

/**
 * The platform host. Only a SHA-256 fingerprint of the host's Google email is
 * shipped in the app, so the address itself isn't visible in the public code.
 * The real check is in firestore.rules, which reads the verified email from
 * Google's signed sign-in token; this fingerprint only decides whether to show
 * the Host screen.
 */
export const HOST_EMAIL_SHA256 = 'e84aa06bd33e545ece15b0f4a1a31c8dea5dcdd1fcca948c75c947895a0ce26e';

/**
 * Demo mode: an in-browser sandbox for previewing the interface without a
 * Firebase project. Dev builds only, clearly labelled on screen, and stripped
 * from production builds. Never a substitute for the real backend.
 */
export const DEMO_MODE: boolean = import.meta.env.DEV && import.meta.env.VITE_DEMO_MODE === 'true';

/**
 * Phone number + SMS code sign-in. Off by default: Firebase only sends SMS on
 * the Blaze (billing) plan. Turn on with VITE_ENABLE_PHONE=true after SETUP.md Part H.
 */
export const PHONE_SIGN_IN: boolean = import.meta.env.VITE_ENABLE_PHONE === 'true' || DEMO_MODE;

export const SHOP_TYPES = ['Electronics', 'Watches', 'Mixed', 'Other'] as const;
export type ShopType = (typeof SHOP_TYPES)[number];

export const SUPPORT_CONTACT: string = import.meta.env.VITE_SUPPORT_CONTACT?.trim() || '';
