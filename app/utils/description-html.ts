/**
 * Merchant-written description HTML is injected below the page's own title,
 * so it must not bring a second `<h1>`. Many Shopify descriptions were pasted
 * with one (tech debt #11); demote them to `<h2>` at render time so each
 * product and collection page keeps exactly one H1, the visible title.
 */
export function demoteHeadingOnes(html: string): string {
  return html.replace(/<(\/?)h1(?=[\s>/])/gi, "<$1h2");
}
