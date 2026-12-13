# Oscilloscope independent account backend candidate (not deployed)

Status: nine local protocol/crypto/provider-boundary tests pass. The public Studio is not connected to this candidate. No persistent database migration, provider secret, function deployment, repository publisher, DNS/route or public Studio has changed. The actual PostgreSQL schema/guest/rate/private-ACL probe passed in run47722853827 and was forcibly rolled back; persistent installation and Deno deployment remain unverified. Do not copy its endpoint into the public page or call this a working public account service yet.

This adapts the existing independently scoped TokenCalculator password + email-verification contract to a new Oscilloscope namespace. The public static site stays on its existing hosting. A dedicated product Edge Function can provide the backend without a corporate runtime proxy or third-party cookies. Existing native products keep their own account implementation.

## Proposed request contract

POST to the dedicated product function, with exact Origin `https://adigunoscilloscope.hephzibahbehulah.com`, Content-Type application/json and **no browser cookies or server keys**. Function CORS allows only that origin and header. Standard preflight and status lookup do not issue a trial. No provider/product selector is accepted in the request.

- `step:guest` checks existing tickets, without trial issuance.
- `step:guest,allowStart:true,installationId:<browser-persisted random UUIDv4>` claims/reuses the database's atomic first-start record. Studio entry alone calls this. The browser identifier must be established with an atomic IndexedDB transaction across tabs; storage denial cannot silently create unlimited fresh trials.
- Optional `tickets:{trial,challenge,session}` carries opaque authenticated/encrypted product bearer tickets from prior responses. A stored expired trial remains present and cannot remint. An invalid ticket fails closed.
- Native `begin` / `verify` / `sign-out` steps preserve product password + email code verification; this prototype tests them with explicit in-process provider fixtures, never real emails.
- Response `ticketUpdates` contains only ticket changes; `null` removes that ticket. Existing tickets stay until explicitly replaced/removed. Store them in product-origin browser storage; never URLs, logs or corporate state.
- Guest responses include integer millisecond `startedAt`, `expiresAt`, `serverNow`, `remainingMs`; database expiry is **exactly startedAt+240000**. Replays and concurrent tab claims return the same row/deadline. Browser rendering may use a conservative monotonic countdown, but private backend policy never trusts a client timer.

## Server/private boundary

The new bearer transport is accessible to this product's JavaScript, unlike existing same-origin HttpOnly cookies. It is not a claim that bearer tokens are HttpOnly. Use a strict product CSP, bounded ticket storage, no third-party scripts, no token logging, and independent server verification. Never migrate an existing native product from its working cookies just to share this adapter.

New signing and RPC proof secrets must be independently generated per product (72 random hexadecimal characters), installed only in the provider and never printed. This proposal reads the provider's existing built-in URL/public key server-side. The database stores only the RPC proof's SHA256, product membership/password hashes, verified provider sessions, HMACed random installation keys, first-start milliseconds and bounded rate metadata. No IP/fingerprint/email is added to guest rows. This adapter does not hide public HTML/JS/model files.

The native signed UI session currently establishes product membership at issuance. It is NOT an implementation of universal Admin session revocation and must not be used by a future private data endpoint as a substitute for provider JWT + product verified-session validation. No private project/data API is introduced here. Existing source account/user policies are not changed.

## Remaining deployment/acceptance work

1. Review the transport/storage threat model and schema; test the actual SQL in an isolated transaction against the existing provider. Verify the proposed namespace is absent immediately before any creation; abort on collision. No drop/replace of existing product or Admin objects.
2. Install only the new product's proof/signing secrets and hashed key; no service key in public assets. Confirm actual token capabilities rather than assuming read-only metadata proves write access.
3. Package and deploy this function from independently versioned product-owned source. Its public guest endpoint needs its own explicit JWT setting; preserve every existing function's settings. Validate the real rate limiter, precise DB time and concurrent first-entry claims. No billing/subscription changes.
4. Exercise real synthetic membership/auth fixtures with no outward email, confirm cleanup and public rejection boundaries, confirm Deno Headers.getSetCookie handling, and inspect live exact source/version before client integration.
5. Product owner integrates only the verified endpoint and actual CSP origin. Landing stays free, workspace locks at expiry while account/exit remain reachable, inline sign-in preserves the same mounted draft. Valid authenticated sessions take priority. Test reload/history/tabs/offline, real signed-session lifetime and native instrument operations in both engines.
6. Existing static publisher remains sole frontend publisher. Backend and frontend receipts are separate. No Ready/Live trial claim until both have actual acceptance.

Clearing all browser storage or changing devices is not a universal identity boundary; do not claim one anonymous trial can be enforced across those actions without registration. Ordinary reload/reentry/tabs must not reset it.

## Independent source and deployment

This repository owns these function/migration/test files. Its existing static publisher and explicit public-asset allowlist are unchanged; backend source and migration files are not included in the public website build. Deploy only the named product function after independently verified provisioning. Do not run a blanket database push or repair shared migration history against the existing multi-product provider. The installer must target only this new namespace and preserve all other product/Admin objects.

Run the local protocol checks with `node --test tests/product-account-*.test.mjs`. Actual database validation evidence: AdigunControl forced-rollback run47722853827, source main5b9e1b964f8655cebc9d37808eed6dab33147cb1. It validated schema, exact guest deadlines/replay/expiry, proof rejection, rate limiting and private-table access, then verified the namespace was absent after rollback. It did not deploy or install this backend.

## Authoritative response metadata

Successful sign-in returns integer millisecond `expiresAt`, `serverNow` and `remainingMs`; clients must subtract observed request time and require a positive finite lifetime before unlocking. Guest responses additionally return a non-secret product-scoped opaque `leaseId` for that installation. It is a pseudonym, not an authorization credential: requests cannot use it to authenticate, extend, restart or delete a trial. Only a genuine encrypted product ticket restores access. Do not log lease/ticket identifiers or display them in the public interface.

## fqcb source-only adaptation (December 2026)

The owner-confirmed existing product provider is fqcbfnktdvqojyezxeis. The independently owned provider adapter is pinned to that project; the previous vncko target is rejected. This source update installs no schema, secrets or function and activates no frontend account flow. The previous rollback probe is historical evidence on the previous provider, not an installed or validated fqcb backend. A reviewed fixed-target read-only inspection (run49048181364) observed this product private schema, proposed prefixed RPC names and function slug absent on fqcb. Migration-version and mutation-capability checks remain separate.

The account core, opaque bearer transport, migration and native/public instrument bytes are unchanged. Extended Node tests cover valid-ticket tampering, independent-key and cross-product-Origin rejection, immutable deadline/replay, concurrent fixture claims, browser-cookie independence and fail-closed response-header handling. A separate credential-free Deno job exercises actual loopback HTTP/WebCrypto/getSetCookie behavior; real hosted provider and cross-origin WebKit acceptance are still required before installation or client activation.
