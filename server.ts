import * as remixBuild from "virtual:react-router/server-build"; // Virtual entry point for the app
import type { HydrogenSession } from "@shopify/hydrogen";
import {
  createHydrogenContext,
  createWithCache,
  storefrontRedirect,
} from "@shopify/hydrogen";
import {
  createCookieSessionStorage,
  createRequestHandler,
  type Session,
  type SessionStorage,
} from "@shopify/remix-oxygen";
import type { I18nLocale } from "~/types/locale";
import { COUNTRIES } from "~/utils/const";

// React Router v7 Headers polyfill for getSetCookie compatibility
if (typeof Headers !== "undefined" && !Headers.prototype.getSetCookie) {
  Headers.prototype.getSetCookie = function () {
    const setCookieValues = [];
    for (const [key, value] of this.entries()) {
      if (key.toLowerCase() === "set-cookie") {
        setCookieValues.push(value);
      }
    }
    return setCookieValues;
  };
}

// Additional polyfill to ensure Headers has proper Set-Cookie handling methods
if (typeof Headers !== "undefined") {
  const originalSet = Headers.prototype.set;
  const originalAppend = Headers.prototype.append;
  const originalGet = Headers.prototype.get;

  Headers.prototype.set = function (name, value) {
    if (name.toLowerCase() === "set-cookie") {
      // Store set-cookie values for later retrieval
      if (!this._setCookies) {
        this._setCookies = [];
      }
      this._setCookies = [value];
    }
    return originalSet.call(this, name, value);
  };

  Headers.prototype.append = function (name, value) {
    if (name.toLowerCase() === "set-cookie") {
      // Store set-cookie values for later retrieval
      if (!this._setCookies) {
        this._setCookies = [];
      }
      this._setCookies.push(value);
    }
    return originalAppend.call(this, name, value);
  };

  // Ensure getSetCookie always works
  if (!Headers.prototype.getSetCookie) {
    Headers.prototype.getSetCookie = function () {
      return this._setCookies || [];
    };
  }
}

/**
 * Export a fetch handler in module format.
 */
export default {
  async fetch(
    request: Request,
    env: Env,
    executionContext: ExecutionContext,
  ): Promise<Response> {
    try {
      // Trailing-slash normalization: redirect /path/ → /path (except root /)
      const url = new URL(request.url);
      if (url.pathname !== "/" && url.pathname.endsWith("/")) {
        const cleanUrl = new URL(url);
        cleanUrl.pathname = url.pathname.replace(/\/+$/, "");
        return new Response(null, {
          status: 301,
          headers: { Location: cleanUrl.toString() },
        });
      }

      // Redirect unsupported locale prefixes (e.g. /FR-CA/, /EN-US/) to their
      // supported equivalents. FR-CA → EN-CA (we don't serve French content).
      // EN-US is the default locale (no prefix needed).
      const LOCALE_REDIRECTS: Record<string, string> = {
        "/fr-ca": "/en-ca", // French-Canadian → English-Canadian
        "/en-us": "", // EN-US is default, strip prefix
        "/en-it": "", // Italy locale removed 2026-12-09 (tech debt #20)
      };
      const firstSeg = `/${url.pathname.substring(1).split("/")[0].toLowerCase()}`;
      if (firstSeg in LOCALE_REDIRECTS) {
        const rest = url.pathname.substring(firstSeg.length); // e.g. /articles/slug
        const target = LOCALE_REDIRECTS[firstSeg] + (rest || "/");
        const redirectUrl = new URL(target || "/", url.origin);
        redirectUrl.search = url.search;
        return new Response(null, {
          status: 301,
          headers: { Location: redirectUrl.toString() },
        });
      }

      const appLoadContext = await createAppLoadContext(
        request,
        env,
        executionContext,
      );

      /**
       * Create a Remix request handler and pass
       * Hydrogen's Storefront client to the loader context.
       */
      const handleRequest = createRequestHandler({
        build: remixBuild,
        mode: process.env.NODE_ENV,
        getLoadContext: () => appLoadContext,
      });

      const response = await handleRequest(request);

      // Security headers
      response.headers.set("X-Frame-Options", "SAMEORIGIN");
      response.headers.set("X-Content-Type-Options", "nosniff");
      if (
        /^\/ops(?:[/.]|$)/.test(url.pathname) ||
        url.pathname.startsWith("/.well-known/oauth-")
      ) {
        response.headers.set("Cache-Control", "private, no-store");
        response.headers.set("X-Robots-Tag", "noindex, nofollow");
      }
      response.headers.set(
        "Referrer-Policy",
        "strict-origin-when-cross-origin",
      );
      response.headers.set(
        "Permissions-Policy",
        "camera=(), microphone=(), geolocation=()",
      );

      if (appLoadContext.session.isPending) {
        response.headers.set(
          "Set-Cookie",
          await appLoadContext.session.commit(),
        );
      }

      if (response.status === 404) {
        /**
         * Check for redirects only when there's a 404 from the app.
         * If the redirect doesn't exist, then `storefrontRedirect`
         * will pass through the 404 response.
         */
        return storefrontRedirect({
          request,
          response,
          storefront: appLoadContext.storefront,
        });
      }

      return response;
    } catch (error) {
      console.error(error);
      return new Response("An unexpected error occurred", { status: 500 });
    }
  },
};

export async function createAppLoadContext(
  request: Request,
  env: Env,
  executionContext: ExecutionContext,
) {
  /**
   * Open a cache instance in the worker and a custom session instance.
   */
  if (!env?.SESSION_SECRET) {
    throw new Error("SESSION_SECRET environment variable is not set");
  }

  const waitUntil = executionContext.waitUntil.bind(executionContext);
  const [cache, session] = await Promise.all([
    caches.open("hydrogen"),
    AppSession.init(request, [env.SESSION_SECRET]),
  ]);

  const hydrogenContext = createHydrogenContext({
    env,
    request,
    cache,
    waitUntil,
    session,
    i18n: getLocaleFromRequest(request),
    cart: { queryFragment: CART_QUERY_FRAGMENT },
  });

  return {
    ...hydrogenContext,
    // Cached `fetch` for third-party APIs (Judge.me), shared across requests.
    withCache: createWithCache({ cache, waitUntil, request }),
  };
}

class AppSession implements HydrogenSession {
  isPending = false;
  readonly #sessionStorage: SessionStorage;
  readonly #session: Session;

  constructor(sessionStorage: SessionStorage, session: Session) {
    this.#sessionStorage = sessionStorage;
    this.#session = session;
  }

  static async init(request: Request, secrets: string[]) {
    const storage = createCookieSessionStorage({
      cookie: {
        name: "session",
        httpOnly: true,
        path: "/",
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        secrets,
      },
    });

    const session = await storage
      .getSession(request.headers.get("Cookie"))
      .catch(() => storage.getSession());

    return new AppSession(storage, session);
  }

  get has() {
    return this.#session.has;
  }

  get get() {
    return this.#session.get;
  }

  get flash() {
    return this.#session.flash;
  }

  get unset() {
    this.isPending = true;
    return this.#session.unset;
  }

  get set() {
    this.isPending = true;
    return this.#session.set;
  }

  destroy() {
    return this.#sessionStorage.destroySession(this.#session);
  }

  commit() {
    this.isPending = false;
    return this.#sessionStorage.commitSession(this.#session);
  }
}

function getLocaleFromRequest(request: Request): I18nLocale {
  const url = new URL(request.url);
  let firstPathPart = `/${url.pathname.substring(1).split("/")[0].toLowerCase()}`;
  firstPathPart = firstPathPart.replace(".data", "");

  return COUNTRIES[firstPathPart]
    ? {
        ...COUNTRIES[firstPathPart],
        pathPrefix: firstPathPart,
      }
    : {
        ...COUNTRIES.default,
        pathPrefix: "",
      };
}

const CART_QUERY_FRAGMENT = `#graphql
  fragment Money on MoneyV2 {
    currencyCode
    amount
  }
  fragment CartLine on CartLine {
    id
    quantity
    attributes {
      key
      value
    }
    cost {
      totalAmount {
        ...Money
      }
      amountPerQuantity {
        ...Money
      }
      compareAtAmountPerQuantity {
        ...Money
      }
    }
    sellingPlanAllocation {
      sellingPlan {
        id
        name
        description
        recurringDeliveries
        options {
          name
          value
        }
      }
    }
    merchandise {
      ... on ProductVariant {
        id
        availableForSale
        compareAtPrice {
          ...Money
        }
        price {
          ...Money
        }
        requiresShipping
        title
        image {
          id
          url
          altText
          width
          height

        }
        product {
          handle
          title
          id
          vendor
        }
        selectedOptions {
          name
          value
        }
      }
    }
  }
  fragment CartLineComponent on ComponentizableCartLine {
    id
    quantity
    attributes {
      key
      value
    }
    cost {
      totalAmount {
        ...Money
      }
      amountPerQuantity {
        ...Money
      }
      compareAtAmountPerQuantity {
        ...Money
      }
    }
    merchandise {
      ... on ProductVariant {
        id
        availableForSale
        compareAtPrice {
          ...Money
        }
        price {
          ...Money
        }
        requiresShipping
        title
        image {
          id
          url
          altText
          width
          height
        }
        product {
          handle
          title
          id
          vendor
        }
        selectedOptions {
          name
          value
        }
        requiresComponents
        components(first: 10) {
          nodes {
            productVariant {
              id
              title
              product {
                handle
              }
            }
            quantity
          }
        }
      }
    }
  }
  fragment CartApiQuery on Cart {
    updatedAt
    id
    appliedGiftCards {
      id
      lastCharacters
      amountUsed {
        ...Money
      }
    }
    checkoutUrl
    totalQuantity
    buyerIdentity {
      countryCode
      customer {
        id
        email
        firstName
        lastName
        displayName
      }
      email
      phone
    }
    lines(first: $numCartLines) {
      nodes {
        ...CartLine
        ...CartLineComponent
      }
    }
    cost {
      subtotalAmount {
        ...Money
      }
      totalAmount {
        ...Money
      }
      totalDutyAmount {
        ...Money
      }
      totalTaxAmount {
        ...Money
      }
    }
    note
    attributes {
      key
      value
    }
    discountCodes {
      code
      applicable
    }
  }
` as const;
