/**
 * Content Security Policy directives for the storefront.
 *
 * Shopify's own hosts are required for the CDN and the Storefront API; the rest
 * are the third parties the storefront embeds — YouTube and Vimeo for video
 * sections (plus i.ytimg.com for the YouTube click-to-play thumbnail), Cloudflare Turnstile for the newsletter forms, Google Tag
 * Manager / Analytics, and Google Maps for the contact page map embed.
 */
const SHOPIFY_HOSTS = ["*.shopify.com", "*.myshopify.com"];

/**
 * The Ops hub (behind its sign-in, `noindex`) needs two more sources for the
 * Furniture Studio's reference models on /ops/design: `'wasm-unsafe-eval'`
 * lets three.js compile the meshopt decoder (WebAssembly only, not JS
 * `eval`), and `blob:` lets GLTFLoader read the textures embedded in a GLB,
 * which it hands to the image loader as blob URLs. The whole of /ops gets
 * them because the policy is fixed by the first page load and the hub
 * navigates client-side. The public storefront keeps the strict policy.
 */
const isOpsPath = (pathname: string) =>
  pathname === "/ops" ||
  pathname.startsWith("/ops/") ||
  pathname.startsWith("/ops_");

export function getContentSecurityPolicy(pathname = "/") {
  const ops = isOpsPath(pathname);
  return {
    defaultSrc: [...SHOPIFY_HOSTS],
    // `'self'` is required for the images served out of `public/` — Hydrogen
    // merges its own `'self'` default into default-src and style-src, but not
    // into img-src, so an img-src we set here replaces it outright. The Google
    // tag sends some hits as image pixels, so its hosts are needed here too.
    imgSrc: [
      "'self'",
      "data:",
      "i.ytimg.com",
      "*.google-analytics.com",
      "*.googletagmanager.com",
      ...SHOPIFY_HOSTS,
      ...(ops ? ["blob:"] : []),
    ],
    mediaSrc: ["*.youtube.com", "*.youtu.be", "*.vimeo.com", ...SHOPIFY_HOSTS],
    frameSrc: [
      "*.youtube.com",
      "www.youtube-nocookie.com",
      "*.youtu.be",
      "*.vimeo.com",
      "challenges.cloudflare.com",
      "maps.google.com",
      "www.google.com",
      ...SHOPIFY_HOSTS,
    ],
    scriptSrc: [
      "*.googletagmanager.com",
      "*.google-analytics.com",
      "challenges.cloudflare.com",
      ...SHOPIFY_HOSTS,
      ...(ops ? ["'wasm-unsafe-eval'"] : []),
    ],
    connectSrc: [
      "vimeo.com",
      "*.google-analytics.com",
      "*.googletagmanager.com",
      "challenges.cloudflare.com",
      ...SHOPIFY_HOSTS,
      ...(ops ? ["blob:"] : []),
    ],
    styleSrc: [...SHOPIFY_HOSTS],
  };
}
