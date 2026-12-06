# AdigunOscilloscope — signal lab guide

An original guide by Hephzibah Behulah / Elektroniker.

## What you can learn

Use an ideal synthetic source to investigate the difference between a signal and its samples. This is a browser teaching laboratory, not calibrated hardware or a connection to a live electrical circuit. All example files are generated data with no personal or customer records.

## Start a capture

1. Choose a waveform, frequency in hertz, peak amplitude in volts and DC offset in volts.
2. Set the sample rate in samples per second and the timebase in seconds per division. Ten horizontal divisions make the requested capture window.
3. Set volts per division to fit the trace. Clipping is a display limitation: the exported samples are not clipped.
4. Capture once, or run repeated captures. Select Cursor A/B and click the trace, or focus the trace and use arrow keys, to compare exact samples.
5. Export the visible record as CSV or the trace as PNG. CSV time is relative to the beginning of that capture.

## What the measurements mean

For N voltage samples v[n], mean = sum(v[n])/N and total RMS = sqrt(sum(v[n]^2)/N). Total RMS includes DC. Peak-to-peak is max(v[n]) − min(v[n]). These describe the finite sampled record rather than a guaranteed continuous-signal value.

Estimated frequency uses rising crossings of the record's mean with linear interpolation. At least two crossings are required; a short record may return Unavailable. A low sampling rate can produce a plausible-looking alias instead of revealing the source frequency.

The capture contains ceil(sample_rate × 10 × seconds_per_division) samples. The last sample occurs one sample interval before an exact-duration window ends. This lab accepts 8–16,000 samples and explicitly rejects invalid windows instead of silently adjusting the rate.

## Example 1 — DC plus AC

Open the DC + AC experiment, or inspect `dc-plus-ac.csv`.

- Source: sine, 1,000 Hz, 2 V peak amplitude, 3 V DC offset.
- Sample rate: 100,000 samples/s.
- Window: 10 ms; 1,000 samples. The supplied example is untriggered, with phase zero.
- Expected mean: 3 V.
- Expected peak-to-peak: 4 V.
- Expected total RMS over the integer-cycle window: sqrt(3² + 2²/2) = sqrt(11) ≈ 3.317 V.

## Example 2 — a 500 Hz source can appear near 300 Hz

Open the aliasing experiment, or inspect `aliasing-500hz-800sps.csv`.

- Source: sine, 500 Hz, 2 V peak amplitude, no DC offset.
- Sample rate: 800 samples/s. Nyquist frequency: 400 Hz.
- Window: 100 ms; 80 samples. The supplied example is untriggered, with phase zero.
- The generator's fundamental folds to abs(500 − round(500/800) × 800) = 300 Hz.
- The finite record's crossing-based estimate is near 300 Hz; interpolation is not exact at this low rate.

The displayed samples cannot uniquely recover the original 500 Hz source. Square, sawtooth and triangle waves also contain higher harmonics: sampling above twice the fundamental alone does not preserve sharp edges.

## Trigger and model limits

The rising-edge trigger searches actual sample crossings, bounded to 16,000 search samples. An out-of-range threshold or a very slow source can leave the trigger waiting. The model does not add analog noise, filtering, sensor calibration or hardware bandwidth limitations.

Study further: [Oscilloscope basics — Tektronix](https://www.tek.com/en/documents/primer/oscilloscope-basics). This guide and the included sample captures are original; the linked primer is not redistributed.
