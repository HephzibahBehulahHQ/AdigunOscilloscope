# AdigunOscilloscope

An independent, browser-only synthetic signal lab by Hephzibah Behulah / Elektroniker.

Generate sine, square, triangle and sawtooth signals; control frequency, peak amplitude, DC offset, sample rate, timebase and vertical scale. Inspect rising-edge trigger behavior, sample-based RMS/mean/extrema and crossing-based frequency estimates. Two trace cursors compare exact samples. Export the captured samples as CSV or the trace as PNG. Aliasing, DC+AC energy and timebase experiments explain what the results mean.

This is generated data, not a physical instrument, calibrated measurement, hardware connection or circuit solver. Non-sinusoidal signals have harmonics; the fundamental's Nyquist condition alone does not preserve their shape. Finite windows limit estimates. The interface describes bounded sample/trigger limits and never silently changes sample rate or timebase to fit the display.

## Learn and share

The homepage has a direct Start lab entry, an actual full-viewport product walkthrough with visible cursor actions, English captions and independent MP4/poster downloads. No stock or generated advertising imagery is used. The recorded experiment uses this synthetic lab; it does not claim physical hardware measurement.

Resources include an original signal-lab guide and two generated CSV examples (DC+AC and under-sampling) with machine-readable parameters and expected measurements. These are original synthetic voltages, not customer data. No PDF corpus or unverified book was present in the original five-file scaffold, and none is bundled. Recreate the examples with `node scripts/generate-examples.mjs`.

## Run and validate

No packages or account are required. Serve this directory with any static HTTP server (`python3 -m http.server 8080`), then open the local address.

```sh
node --test tests/*.test.mjs
node scripts/build.mjs
```

The build copies only an explicit public asset allowlist into `dist`. It excludes all source-control, workflow, test and private content. No Admin code, third-party book, customer dataset, telemetry, runtime dependency on Admin or network computation is included. Only the interface language and theme choices are stored locally.

## Publication

`Publish Oscilloscope signal lab` is the sole product publisher and targets the existing GitHub Pages site/custom domain in `CNAME`. The repository's Pages source must already be GitHub Actions. This workflow does not enable Pages, change DNS/custom domains, configure billing or create Cloudflare resources. Product metadata stays unlisted until a functioning release is verified; publication status is separate from build success.

## Studio workspace

Open `/#studio` for the fixed viewport instrument. Desktop acquisition and measurement panels stay beside the trace; smaller screens open Controls, Measure and Tools as internally scrolling dialogs. The fixed landing uses separate Explore, Film, Resources and How it works views. The original sampling, energy and timebase lessons use keyboard-accessible tabs; their actions open the existing instrument with the actual experiment settings. Resources and longer reference material scroll inside their selected view, while the shared header and footer remain reachable. Browser Back/Forward restores the route without duplicating the instrument. All sources remain synthetic.


## Common interface controls

The preference gear provides English, German, Yorùbá (`yo`) and Nigerian Pidgin (`pcm`) for common navigation and instrument controls; specialist reference and authored data remain unchanged. The existing colour-theme button persists across landing/Studio navigation. In Studio, Search finds actual instrument controls and focuses them, opening their native panel when needed; Enter or Space operates the focused native control. Account reports the actual missing backend connection and does not simulate sign-in or a guest trial. Online account acceptance remains open until the independently owned backend is deployed and verified.

On short landscape screens, common preferences use a closable dialog so the trace retains its native height. On other screens the header disclosure reserves space. Opening contact links closes the preference disclosure; contact icons occupy a reserved footer row, with all original company destinations retained.

## Cinematic candidate (owner review)

`?cinema=1` opens the opt-in cinematic entrance using locally licensed cinematic footage and an optional native scene. Experiments/search operate the same single scope canvas and original signal/acquisition engine; native CSV/PNG exports and existing guides remain available. Four written learning tasks supplement the existing common interface translations; extended technical references remain English. Production remains unchanged until preview approval and the local mandatory release gate is satisfied. See `development/cinematic-preview.md` and `development/release-gate.json`.

The owner-review correction uses a clean actual native scope plot as the background, with secondary actions/brands/contact and the full original film available on demand. The private Site opens it by default without query parameters; production remains unchanged.
