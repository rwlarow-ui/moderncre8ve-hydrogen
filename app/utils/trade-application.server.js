import {
  fetchWithOpsAdminToken,
  getOpsAdminToken,
} from "./ops-admin-token.server.js";
import { pipelineNotificationLine } from "./ops-pipeline-inbound.server.js";

// Admin API queries: deliberately not tagged `#graphql` (codegen validates that tag against the Storefront schema).
const ADMIN_API_VERSION = "2026-01";
export const TRADE_TAG = "trade-applicant";

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const FIELD_LIMITS = {
  firstName: 80,
  lastName: 80,
  email: 254,
  phone: 40,
  business: 160,
  website: 200,
  role: 60,
  details: 2000,
};

export function clean(value, max) {
  // Drop control characters (keeping tab/newline) by char code.
  return Array.from(String(value ?? ""))
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 32 || code === 9 || code === 10;
    })
    .join("")
    .trim()
    .slice(0, max);
}

/** Normalise and validate raw form values. Returns `{ values }` or `{ error }`. */
export function parseTradeApplication(formData) {
  const values = {};
  for (const [key, max] of Object.entries(FIELD_LIMITS)) {
    values[key] = clean(formData.get(key), max);
  }

  if (!values.firstName || !values.lastName) {
    return { error: "Please enter your first and last name." };
  }
  if (!EMAIL_PATTERN.test(values.email)) {
    return { error: "Please enter a valid email address." };
  }
  if (!values.business) {
    return { error: "Please enter your studio or business name." };
  }
  values.email = values.email.toLowerCase();
  return { values };
}

export function buildApplicationNote(values, date = new Date()) {
  const lines = [
    `Trade application — ${date.toISOString().slice(0, 10)}`,
    `Business: ${values.business}`,
    values.role && `Role: ${values.role}`,
    values.website && `Website: ${values.website}`,
    values.phone && `Phone: ${values.phone}`,
    values.details && `Project details: ${values.details}`,
  ];
  return lines.filter(Boolean).join("\n");
}

async function adminGraphql(env, query, variables, fetchImpl = fetch) {
  // Deliberately no fallback to SHOPIFY_ADMIN_API_TOKEN: the public forms must
  // only ever run with the narrowly scoped ops token (stored and refreshing,
  // or the static OPS_ADMIN_API_TOKEN; see ops-admin-token.server.js).
  const storeDomain = env.PUBLIC_STORE_DOMAIN;
  const credential = storeDomain
    ? await getOpsAdminToken(env, { fetchImpl })
    : null;
  if (!credential) {
    throw new Error("Customer intake is not configured.");
  }
  const response = await fetchWithOpsAdminToken(
    env,
    `https://${storeDomain}/admin/api/${ADMIN_API_VERSION}/graphql.json`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, variables }),
    },
    { fetchImpl, credential },
  );
  if (!response.ok) {
    throw new Error(`Shopify Admin API request failed (${response.status}).`);
  }
  const payload = await response.json();
  if (payload.errors?.length) {
    throw new Error(payload.errors.map((e) => e.message).join("; "));
  }
  return payload.data;
}

const FIND_CUSTOMER = `
  query TradeFindCustomer($query: String!) {
    customers(first: 1, query: $query) {
      nodes { id note tags }
    }
  }
`;

const CREATE_CUSTOMER = `
  mutation TradeCreateCustomer($input: CustomerInput!) {
    customerCreate(input: $input) {
      customer { id }
      userErrors { field message }
    }
  }
`;

const UPDATE_CUSTOMER = `
  mutation TradeUpdateCustomer($input: CustomerInput!) {
    customerUpdate(input: $input) {
      customer { id }
      userErrors { field message }
    }
  }
`;

const TAGS_ADD = `
  mutation TradeTagsAdd($id: ID!, $tags: [String!]!) {
    tagsAdd(id: $id, tags: $tags) {
      node { id }
      userErrors { field message }
    }
  }
`;

function assertNoUserErrors(errors) {
  if (errors?.length) {
    throw new Error(errors.map((e) => e.message).join("; "));
  }
}

/**
 * Tag a customer, creating them if needed and appending `note` to the note of
 * an existing one. Shared by the public intake forms (trade, piece requests).
 */
export async function upsertTaggedCustomer(
  env,
  values,
  { tag, note },
  fetchImpl = fetch,
) {
  const emailQuery = `email:"${values.email.replace(/["\\]/g, "")}"`;
  const found = await adminGraphql(
    env,
    FIND_CUSTOMER,
    { query: emailQuery },
    fetchImpl,
  );
  const existing = found.customers?.nodes?.[0];

  if (existing) {
    const merged = [existing.note, note].filter(Boolean).join("\n\n");
    const updated = await adminGraphql(
      env,
      UPDATE_CUSTOMER,
      { input: { id: existing.id, note: merged } },
      fetchImpl,
    );
    assertNoUserErrors(updated.customerUpdate?.userErrors);
    const tagged = await adminGraphql(
      env,
      TAGS_ADD,
      { id: existing.id, tags: [tag] },
      fetchImpl,
    );
    assertNoUserErrors(tagged.tagsAdd?.userErrors);
    return { created: false, customerId: existing.id };
  }

  const created = await adminGraphql(
    env,
    CREATE_CUSTOMER,
    {
      input: {
        email: values.email,
        firstName: values.firstName,
        lastName: values.lastName,
        phone: /^\+[1-9]\d{6,14}$/.test(values.phone.replace(/[\s().-]/g, ""))
          ? values.phone.replace(/[\s().-]/g, "")
          : undefined,
        tags: [tag],
        note,
      },
    },
    fetchImpl,
  );
  assertNoUserErrors(created.customerCreate?.userErrors);
  return { created: true, customerId: created.customerCreate.customer.id };
}

/** The pipeline deal for a trade application. */
export function tradePipelineDeal(values, date = new Date()) {
  return {
    title: `Trade application: ${values.business}`,
    dealType: "trade",
    source: "trade_form",
    summary: buildApplicationNote(values, date),
  };
}

/**
 * Tag the applicant `trade-applicant`, creating the customer if needed and
 * appending the application to the note of an existing one.
 */
export function submitTradeApplication(env, values, fetchImpl = fetch) {
  return upsertTaggedCustomer(
    env,
    values,
    { tag: TRADE_TAG, note: buildApplicationNote(values) },
    fetchImpl,
  );
}

const RESEND_URL = "https://api.resend.com/emails";
const NOTIFY_TIMEOUT_MS = 8000;

/**
 * Best-effort owner alert for a new trade applicant (plain text, so nothing
 * from the form is ever interpreted as markup). The recipient comes from server
 * config only. Reuses the PO email sender; returns `{ sent: false }` when mail
 * isn't configured so a missing key never blocks an application.
 */
export async function notifyTradeApplication(
  env,
  values,
  { created, customerId, deal = null },
  fetchImpl = fetch,
) {
  const to = env.TRADE_NOTIFY_EMAIL || env.PO_CC_EMAIL;
  if (!env.RESEND_API_KEY || !env.PO_FROM_EMAIL || !to) {
    return { sent: false };
  }
  const adminId = String(customerId).split("/").pop();
  const text = [
    `${values.firstName} ${values.lastName} <${values.email}> applied for a trade account.`,
    "",
    buildApplicationNote(values),
    "",
    `${created ? "New customer" : "Existing customer"}, tagged ${TRADE_TAG}.`,
    `https://${env.PUBLIC_STORE_DOMAIN}/admin/customers/${adminId}`,
    pipelineNotificationLine(env, deal),
  ]
    .filter((line) => line !== null)
    .join("\n");

  await sendOwnerEmail(
    env,
    {
      to,
      replyTo: values.email,
      subject: `Trade application: ${values.business}`,
      text,
      label: "Trade notification",
    },
    fetchImpl,
  );
  return { sent: true };
}

/**
 * Plain-text owner email through Resend, from the PO sender. The caller checks
 * that mail is configured; newlines are stripped from the subject.
 */
export async function sendOwnerEmail(
  env,
  { to, replyTo, subject, text, label = "Notification" },
  fetchImpl = fetch,
) {
  const response = await fetchImpl(RESEND_URL, {
    method: "POST",
    signal: AbortSignal.timeout(NOTIFY_TIMEOUT_MS),
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: env.PO_FROM_EMAIL,
      to: [to],
      reply_to: replyTo,
      subject: subject.replace(/[\r\n]+/g, " "),
      text,
    }),
  });
  if (!response.ok) {
    throw new Error(`${label} failed (${response.status}).`);
  }
}
