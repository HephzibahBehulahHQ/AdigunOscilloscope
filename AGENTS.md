# AdigunOscilloscope maintenance rules

This product owns its source, assets, calculations, account backend and release. It must keep working independently of every other product and the global standards notebook. Do not introduce a shared runtime dependency.

## Product and interface

- Brand: **HB Elektroniker**. Keep the five company brands beside the company identity, with the established official company and social destinations in the footer.
- Preserve the native instrument at `/#studio`. Use its existing signal generator, acquisition, measurement, cursor and export code. Never replace it with a decorative or simplified imitation.
- The operating instrument is a fixed viewport. Keep its trace, operating menus and footer visible together. Small-screen acquisition/tools dialogs may scroll internally; the page must not scroll or overlap the instrument.
- The public landing is a fixed learning view with Explore, Film, Resources and How it works navigation. Longer resources/reference material may scroll inside its selected view. Keep all lesson actions connected to the actual native experiment presets.
- Keep footer controls reachable and collapsible. Check rendered content and pointer hit targets, rather than only testing that an element exists.
- Use real product recordings and complete native captures. No stock imagery, fictitious results, placeholder advertisements or exposed internal operational notes.

## Scientific integrity

All generated signals are explicitly synthetic. Do not imply calibrated hardware, physical connections, filtering or unimplemented circuit solving. Preserve sample, trigger and duration bounds. RMS includes DC. Frequency estimates depend on finite sampled windows and must not invent a source frequency from aliased data. Preserve existing scientific and resource tests.

## Validation and release

Run `node --test tests/*.test.mjs` and `node scripts/build.mjs`. Keep the exact-byte stylesheet/module fingerprints and CSP safeguards valid. Publish only the build's explicit public asset allowlist; never include private Admin material, account credentials or unreviewed datasets.

For interface changes, check actual browser geometry and interaction at desktop, portrait phone and short landscape sizes, including 1440×900, 320×568 and 568×320. Exercise native lesson measurements, keyboard navigation, footer collapse, Studio return and actual exports. Preserve the existing account backend and native saved-work behavior.

Use the existing Pages workflow as the sole publisher. Do not change DNS, domains, billing or paid services. Verify the published assets and actual public page after deployment.

## Cinematic rollout review gate

Use the local `development/release-gate.json` and `scripts/product-release-gate.mjs`; do not fetch Brand Rules at runtime. Private cinematic work stays opt-in until owner interactive preview review. Keep real native educational controls/results, four written languages with honest reference limits, accessible reduced-motion controls and all local runtime assets. Optional corporate brand links open new tabs; required build/runtime must survive deletion of any other owned repo. No fake live account evidence or copied owner exception.


## Latest approved AdigunSPs entrance reference

Match the approved SPs structure: full-screen suitable licensed cinematic video; top official identity and five functional corporate brand links; central product name and entry arrow; bottom-centred compact media/content icon dock; slim icon footer. Do not substitute a single-corner-menu layout. Details, learning, search, resources and actual native canvas/Studio remain functional on demand. All required code, media, fonts and licences must be local to this product; SPs is a visual development reference only. Preserve authentication and native capability limits. Desktop/phone screenshots and a real private website preview precede unseen production deployment.
