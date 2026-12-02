# Retiring the ChatGPT-hosted prototype Ops Hub

**Status:** decisions A–C made 2026-12-02 (§3); export and switch-off not done yet. **Prepared:** 2026-11-13. **Tracks:** tech-debt #13 (steps 15–21 in `docs/tech-debt-2026-10.md`), ADR-0001.

There are two Ops Hubs:

| | Prototype (to retire) | `/ops` (keep) |
|---|---|---|
| Where | `moderncre8ve-ops-hub.moderncre8ve-9188.chatgpt.site` (OpenAI ChatGPT "Sites" project `appgprj_6a692027c39881918274ec079b61d460`) | `https://moderncre8ve.com/ops`, this repo, deployed with the storefront on Oxygen |
| Code | Outside GitHub. Per the handoff, a D1 database with Drizzle migrations (`db/schema.ts`, `drizzle/`) and `app/api/*/route.ts` endpoints | `app/routes/ops*.tsx`, `app/utils/ops-*.server.js`, `app/utils/production-po*.js`, `app/utils/po-*.js` |
| PO record | Its own D1 PO table | Shopify metaobject `production_po`, linked by order metafield `moderncre8ve.po` |
| Shopify access | Each visitor's personal ChatGPT Shopify connection | Server-side Admin token |
| State on 2026-11-11 | Unknown since 2026-10-12 (version 14) | Sign-in, 3 current orders, order detail, notes/tags and PO queues verified. PO queue empty. PO email sender not configured |

Goal (from the register): every PO is created, reviewed, approved and sent from `/ops`, Shopify is the only record, and the prototype is **switched off, not kept as a viewer**.

## 1. What the prototype does, and whether `/ops` has it

The prototype column comes from Haven's **"Architecture Handoff"** email (2026-10-12, attachment `MODERNCRE8VE-Architecture-Handoff.md`, describing hub **version 14**). It has not been re-inspected since. The `/ops` column was checked against this repo's code on 2026-11-13.

| Prototype v14 feature | `/ops` today | Evidence / gap |
|---|---|---|
| Order list and order detail | ✅ Has it | `ops._index.tsx`, `ops.orders.$orderId.tsx` |
| Create PO draft from an order (one per order) | ✅ Manual button | `production-po.server.js` (handle `po-<order id>`) |
| Drafts created when staff load/sync orders | ➖ Not needed | `/ops` creates on click; automatic creation is step 16 |
| Editable piece specifications | ✅ Has it | `applySpecEdits` in `production-po.js` |
| Internal logistics form (staff entry) | ✅ Has it | PO detail page + `app/utils/logistics.js` |
| Customer logistics capture | ✅ Better: live cart form with "provide later" | ADR-0001 item 7. Prototype had a preview only |
| Required-field and item-change checks block approval | ✅ Has it | `reviewBlockers`, `checkTransition` |
| Approval locking; reopen clears approval | ✅ Has it | `approved → ready_for_review` (revoke) |
| Print / text download | ✅ PDF preview and download | `/ops/pos/:id/pdf`, `po-pdf.server.js` |
| Manual email draft to partner | ✅ Better: approved-only send with idempotency | `po-send.server.js`. **Sender not configured** (step 19) |
| Signed order-create / delivery-submission relay (groundwork, not wired) | ❌ Missing | Step 16 (Flow → authenticated Oxygen route) |
| 27 automated checks | ✅ Own tests | `npm run test:pos`, `tests/ops-*.test.mjs` |
| Named reviewer / per-person access (planned in prototype) | 🟡 Built, not switched on | ADR-0008, `docs/ops-hub-setup.md`; needs Supabase + Google client + `OPS_INDIVIDUAL_LOGIN_ENABLED` |
| **Geographic routing:** Louisiana, Mississippi and outside the contiguous 48 → Barkman *production-only* PO + MODERNCRE8VE carrier network | ➖ Manual | Decision A (2026-12-02): no routing code; staff mark those POs by hand (§3) |
| **Separate shipping/delivery brief** for network carriers | ➖ Manual | Decision A: written outside the hub for now |
| **Two-stage intake** (short questionnaire, targeted measurement follow-up) with separate manufacturing vs delivery holds | ➖ Not adopted | Decision B (2026-12-02): `/ops` keeps one full cart form and blocks the PO until logistics are complete (ADR-0001 owner decision 1) |
| **Furniture Studio** `/design` tab (added by Codex 2026-11-13, after v14): parametric concept, materials/cost, CAD study exports, saved revisions, Adobe render jobs | 🟡 Ported | Model + UI at `/ops/design` (`app/utils/furniture-studio.js`), plus the `furniture-studio` MCP server. Not ported: server-saved revisions (drafts are per-browser + JSON export), Adobe generation from the page, print plan sheet, live read of the design Page |

Apart from the Furniture Studio (seen in the Codex session that built it), anything else the prototype gained after version 14 is unknown. Step 2 below closes that.

## 2. Inventory and export (Rob, about 30 minutes, in ChatGPT)

Only Rob can do this, because the prototype lives in Rob's ChatGPT account.

1. Open the prototype and note its current version. Walk every tab (at least `/production` and Orders) and list any screen or action **not** in the table above. Add each one to this file.
2. **Export its PO table.** For every PO it holds, record the PO number, order number, state/revision, approval (who/when), whether it was sent, and the pieces + logistics. Fill in `docs/ops-hub-prototype-po-export-template.csv` (one row per piece; save the filled copy in Drive, not in this repo, because it holds customer addresses), or take a screenshot per PO.
   Also open **Design** and use **Export JSON** for every saved Furniture Studio concept you want to keep (its D1 tables hold concepts and render jobs that switch-off destroys). Import them at `/ops/design` or with the `import_concept` MCP tool, and save any Adobe render images you want to Drive.
3. Compare that list with `/ops/pos`. The `/ops` queue was **empty on 2026-11-11**, so any PO the prototype holds for an open order is **not** in Shopify yet.
4. For each such PO on an open order: open the order in `/ops`, click **Create PO draft**, then re-enter the specs and logistics. Do **not** carry over an old approval. Re-approve in `/ops` after checking the order snapshot (handoff § Migration). POs for orders that are closed or already built need only the export kept as an archive (e.g. in Drive), not re-entry.
5. Download or copy the prototype's source if ChatGPT allows it, and keep it next to the export. This is reference only; do not commit it here.

## 3. Owner decisions (made 2026-12-02)

Rob decided all three on 2026-12-02. The original options are kept below each decision for context.

- **A. Geographic routing: manual for now.** No routing code is built before cutover. For an order to Louisiana, Mississippi or outside the contiguous 48 (Alaska, Hawaii, territories), the reviewer:
  1. adds `PRODUCTION ONLY. Shipping and delivery by MODERNCRE8VE carriers.` to the **notes** of every piece on the PO before approving it, so the line prints on the PDF Barkman receives;
  2. writes the carrier brief outside the hub (email to the carrier) and adds an ops note on the order saying who is delivering;
  3. treats Washington, DC and any other edge case as normal (combined) unless Rob says otherwise on that order.

  Revisit if these orders become frequent: the build would be a route field on the PO, the production-only wording on the PDF from code, and a carrier brief export.
  *Options considered:* build routing in `/ops` before cutover (route field, PDF wording, carrier brief; multi-day), or manual.
- **B. Intake model: keep `/ops`'s single form.** The PO stays blocked until logistics are complete (ADR-0001 decision 1). The cart form's "provide later" path plus the CARE-01/02 emails (ADR-0010) chase missing forms. The handoff's two-stage intake and its `mc8_delivery_*` keys are not adopted; `/ops` keeps writing `logistics`, `logistics_status`, `stairs`, `elevator`, `delivery_zip`.
  *Options considered:* two stages with separate manufacturing and delivery holds (significant rework of the PO gate and cart form).
- **C. Switch it off.** The prototype is switched off after the export, not kept as a viewer; the export in Drive is the archive. ADR-0001's "may remain a read-only viewer" sentence was changed accordingly on 2026-12-02.
  *Options considered:* keep it as a read-only viewer (two places would still show POs, the risk #13 exists to remove).

## 4. Cutover gate

Don't switch the prototype off until all of these are true:

- [ ] Step 2 export done; every open-order PO exists in `/ops`
- [x] Decisions A–C made (2026-12-02). None requires new code
- [ ] PO sender configured (`RESEND_API_KEY`, `PO_FROM_EMAIL`, `PO_PARTNER_EMAIL`, optional `PO_CC_EMAIL` on Oxygen), register step 19
- [ ] Dry run: one historical order end to end with your own address as `PO_PARTNER_EMAIL` (ADR-0001 item 12, register step 21)
- [ ] Haven confirmed she uses `/ops` and not the prototype

Steps 16–18 (automatic PO, post-purchase form, reminders) improve `/ops` but are **not** needed to switch the prototype off. The prototype never automated those either.

## 5. Switch-off (Rob, in ChatGPT and Shopify)

1. Unpublish or delete the Site `moderncre8ve-ops-hub` in ChatGPT (Sites project above).
2. In ChatGPT settings, remove the Shopify connection the prototype used if nothing else needs it, and revoke the "MODERNCRE8VE Ops Hub" site access (OpenAI sent "You updated a Site's access to ChatGPT" on 2026-10-08 and 2026-10-12).
3. In Shopify Admin → Settings → Apps, check for any app or webhook created for the prototype's signed relay and remove it.
4. Tell Haven the old link (sent 2026-10-09) is gone and `/ops` is the only hub.
5. Check that the prototype URL no longer loads.

## 6. Close-out (repo)

- Mark ADR-0001 **Accepted** (its "read-only viewer" sentence was already fixed for decision C on 2026-12-02).
- Update tech-debt #13 and the "external hub" rows in `docs/tech-debt-2026-10.md`; close #13 after two weeks with no PO handled outside `/ops` (register step 21).
- Leave the `codex_ops` metafield namespace alone (`app/utils/ops-dashboard.server.js:22`). It is live data for ops notes; renaming it would orphan existing notes.

## Related

- The `/ops` shared team password was emailed in plain text on 2026-11-11. Turning on individual logins (`docs/ops-hub-setup.md`, ADR-0008) retires that password. Until then, change it if the email is forwarded.
