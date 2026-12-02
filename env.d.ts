/// <reference types="vite/client" />
/// <reference types="@shopify/remix-oxygen" />
/// <reference types="@shopify/oxygen-workers-types" />

// Enhance TypeScript's built-in typings.
import "@total-typescript/ts-reset";
import type { HydrogenEnv, HydrogenSessionData } from "@shopify/hydrogen";
import type { createAppLoadContext } from "./server";

declare global {
  /**
   * A global `process` object is only available during build to access NODE_ENV.
   */
  const process: { env: { NODE_ENV: "production" | "development" } };

  interface Env extends HydrogenEnv {
    // declare additional Env parameter use in the fetch handler and Remix loader context here
    PUBLIC_GOOGLE_GTM_ID: string;
    SHOPIFY_ADMIN_API_TOKEN?: string;
    /**
     * Narrowly scoped static token for the ops hub; preferred over
     * SHOPIFY_ADMIN_API_TOKEN. A stored expiring token (ADR-0011) wins over it.
     */
    OPS_ADMIN_API_TOKEN?: string;
    /** The ops Dev Dashboard app's client credentials, to refresh its expiring token (ADR-0011). */
    OPS_SHOPIFY_CLIENT_ID?: string;
    OPS_SHOPIFY_CLIENT_SECRET?: string;
    /** Production PO email (ADR-0001). Set as Oxygen env vars, never committed. */
    RESEND_API_KEY?: string;
    /** Verified Resend sender, e.g. "ModernCre8ve Orders <orders@moderncre8ve.com>". */
    PO_FROM_EMAIL?: string;
    /** Production partner address that receives approved POs. */
    PO_PARTNER_EMAIL?: string;
    /** Optional copy to the shop; also used as Reply-To. */
    PO_CC_EMAIL?: string;
    /** Trade-application alert recipient; falls back to PO_CC_EMAIL. */
    TRADE_NOTIFY_EMAIL?: string;
    /** Contact form alerts; falls back to TRADE_NOTIFY_EMAIL, then PO_CC_EMAIL. */
    CONTACT_NOTIFY_EMAIL?: string;
    JUDGEME_PRIVATE_API_TOKEN: string;
    CUSTOM_COLLECTION_BANNER_METAFIELD: string;
    METAOBJECT_COLORS_TYPE: string;
    METAOBJECT_COLOR_NAME_KEY: string;
    METAOBJECT_COLOR_VALUE_KEY: string;
    OPS_DASHBOARD_PASSWORD?: string;
    /** New Ops hub: Google OIDC + private Supabase database. */
    OPS_APP_URL?: string;
    OPS_GOOGLE_CLIENT_ID?: string;
    OPS_GOOGLE_CLIENT_SECRET?: string;
    OPS_SUPABASE_URL?: string;
    OPS_SUPABASE_SECRET_KEY?: string;
    /** Enable only after both individual Google logins have been tested. */
    OPS_INDIVIDUAL_LOGIN_ENABLED?: string;
    /** 32-byte hex key for encrypted Google refresh tokens. */
    OPS_CONNECTION_ENCRYPTION_KEY?: string;
    OPS_GITHUB_READ_TOKEN?: string;
    /** Bearer secret (32+ chars) for the hourly logistics email worker, ADR-0010. */
    OPS_JOB_SECRET?: string;
    PUBLIC_SHOPIFY_INBOX_SHOP_ID: string;
    PUBLIC_TURNSTILE_SITE_KEY?: string;
    TURNSTILE_SECRET_KEY?: string;
  }
}

declare module "react-router" {
  interface AppLoadContext
    extends Awaited<ReturnType<typeof createAppLoadContext>> {
    // to change context type, change the return of createAppLoadContext() instead
  }

  interface SessionData extends HydrogenSessionData {
    // declare local additions to the Remix session data here
    opsAuthenticated?: boolean;
    opsSession?: string;
    opsGoogleState?: {
      state: string;
      verifier: string;
      nonce: string;
      personal: boolean;
      /** Haven's care@ sending grant (gmail.send + gmail.readonly). */
      careSender?: boolean;
      email?: string;
      returnTo: string;
      expires: number;
    };
    opsBridgeConsent?: {
      client: { id: string; name: string };
      redirectUri: string;
      challenge: string;
      scopes: string[];
      state: string;
      resource: string;
      nonce: string;
      email: string;
      expires: number;
    };
  }
}

declare global {
  interface Window {
    dataLayer: any[];
    gtag?: (...args: any[]) => void;
  }
}
