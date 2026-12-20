# Disposable local account acceptance

Test-only follow-up. The reviewed public release, private flags, native TLS/origin checks and all existing CI/release gates are unchanged.

Prerequisites: a dedicated GitHub `ubuntu-24.04` runner with Docker and `psql`, Node 24, pinned Supabase CLI `3.7.0`. There is no Docker in the current editing workspace. Guard/syntax tests run locally; actual provider acceptance must run in the isolated hosted workflow and never counts a skip.

The workflow starts a fresh product-owned local Supabase/PostgreSQL/Auth stack and Mailpit on a Docker network bound to loopback. Only this product's explicit source migration allowlist is installed. PowerLab additionally derives its own preview namespace from its own historical base SQL, before applying the existing dual-namespace lifecycle/private migrations. No other product schema, remote/HQ project or installed provider data is accessed.

Confirmation, magic-link and recovery mail must use the product-local strong Token template. The runner checks mounted Kong template bytes, then restarts only its disposable Auth container once after Kong is ready and requires healthy status before testing. Messages are separated by 1.1 seconds. All addresses are fresh synthetic `.test` addresses.

The test privately reads local CLI status and selects only a local publishable key. Per-run worker proof and account secrets stay in memory; only the proof SHA-256 is seeded into the fresh product-owned schema. Status, keys, codes, cookies and request bodies are never printed or uploaded. Provider/mail fetches reject every non-loopback origin; there are no TLS exceptions, service-role browser credentials, external SMTP or owner-mail requests. Cleanup stops only this temporary stack with `--no-backup`.

Coverage uses the actual product account core, actual Auth email verification and PostgreSQL RPCs, and real native project constructors/codecs. It checks separate registration/fresh-code sign-in, session restore without sending another OTP, recovery/old-password refusal, logout revocation and A/B same-native-ID private storage/reopening. Prepared private paths are an explicit local-test opt-in, not production activation.

These are native-format/backend integration tests with an in-memory product cookie jar. They do not replace browser TLS/cookie/OS-folder acceptance, owner-operated HQ email tests or hosted privacy certification. No source authorization or publication result is asserted by this workflow.

The first real-provider session probe exposed the historical core cookie parser's 1,024-byte ciphertext budget, although native client/edge opaque transport already allows 8,192 bytes and the verified provider bearer contract allows 4,096 characters. The proposed follow-up aligns only this bounded parser budget with that existing transport contract. A provider-sized, legitimately issued local fixture session failed restoration before the change. No origin, authority, provider-token limit or authenticated-decryption check changes; the deployed server remains unchanged pending independent root review.
