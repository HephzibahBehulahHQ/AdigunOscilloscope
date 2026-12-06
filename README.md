# AdigunOscilloscope

An independent, browser-only synthetic signal lab by Hephzibah Behulah / Elektroniker.

Generate sine, square, triangle and sawtooth signals; control frequency, peak amplitude, DC offset, sample rate, timebase and vertical scale. Inspect rising-edge trigger behavior, sample-based RMS/mean/extrema and crossing-based frequency estimates. Two trace cursors compare exact samples. Export the captured samples as CSV or the trace as PNG. Aliasing, DC+AC energy and timebase experiments explain what the results mean.

This is generated data, not a physical instrument, calibrated measurement, hardware connection or circuit solver. Non-sinusoidal signals have harmonics; the fundamental's Nyquist condition alone does not preserve their shape. Finite windows limit estimates. The interface describes bounded sample/trigger limits and never silently changes sample rate or timebase to fit the display.

## Run and validate

No packages or account are required. Serve this directory with any static HTTP server (`python3 -m http.server 8080`), then open the local address.

```sh
node --test tests/*.test.mjs
node scripts/build.mjs
```

The build copies only an explicit public asset allowlist into `dist`. It excludes all source-control, workflow, test and private content. No Admin code, third-party book, customer dataset, telemetry, runtime dependency on Admin or network computation is included. Only the theme choice is stored locally.

## Publication

`Publish Oscilloscope signal lab` is the sole product publisher and targets the existing GitHub Pages site/custom domain in `CNAME`. The repository's Pages source must already be GitHub Actions. This workflow does not enable Pages, change DNS/custom domains, configure billing or create Cloudflare resources. Product metadata stays unlisted until a functioning release is verified; publication status is separate from build success.
