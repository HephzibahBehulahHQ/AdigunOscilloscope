// Original synthetic teaching model. No device input, network, or Admin dependencies.
export const MAX_SAMPLES = 16000;
export const SHAPES = ['sine', 'square', 'triangle', 'sawtooth'];
export function validate(options) {
  const {frequency, amplitude, offset, sampleRate, secondsPerDivision, shape, triggerLevel} = options;
  if (!SHAPES.includes(shape)) throw Error('Choose a supported waveform.');
  for (const [label, value, min, max] of [
    ['Frequency', frequency, 1, 20000], ['Peak amplitude', amplitude, .01, 10],
    ['DC offset', offset, -10, 10], ['Sample rate', sampleRate, 100, 1000000],
    ['Time per division', secondsPerDivision, .00001, .01], ['Trigger level', triggerLevel, -20, 20],
  ]) if (!Number.isFinite(value) || value < min || value > max) throw Error(`${label} is outside its supported range.`);
  if (Math.ceil(sampleRate * secondsPerDivision * 10) > MAX_SAMPLES) throw Error('This capture exceeds 16,000 samples. Reduce sample rate or time per division.');
  if (sampleRate * secondsPerDivision * 10 < 8) throw Error('This window contains fewer than 8 samples. Increase the sample rate or time per division.');
}
export function valueAt(time, {shape, frequency, amplitude, offset}, phase = 0) {
  const turn = ((time * frequency + phase) % 1 + 1) % 1;
  const normalized = shape === 'sine' ? Math.sin(2 * Math.PI * turn)
    : shape === 'square' ? (turn < .5 ? 1 : -1)
    : shape === 'triangle' ? 1 - 4 * Math.abs(turn - .5) : 2 * turn - 1;
  return offset + amplitude * normalized;
}
export function aliasFrequency(frequency, sampleRate) {
  return Math.abs(frequency - Math.round(frequency / sampleRate) * sampleRate);
}
export function measure(samples, sampleRate) {
  if (!samples.length || !Number.isFinite(sampleRate) || sampleRate <= 0) throw Error('A sampled capture is required.');
  let min = Infinity, max = -Infinity, sum = 0, squares = 0;
  for (const v of samples) { min = Math.min(min, v); max = Math.max(max, v); sum += v; squares += v * v; }
  const mean = sum / samples.length, crossings = [];
  if (max - min > 1e-8) for (let i = 1; i < samples.length; i++) {
    if (samples[i - 1] <= mean && samples[i] > mean) crossings.push((i - 1 + (mean - samples[i - 1]) / (samples[i] - samples[i - 1])) / sampleRate);
  }
  const estimatedFrequency = crossings.length >= 2 ? (crossings.length - 1) / (crossings.at(-1) - crossings[0]) : null;
  return {min, max, peakToPeak: max - min, mean, rms: Math.sqrt(squares / samples.length), estimatedFrequency};
}
export function capture(options, phase = 0) {
  validate(options);
  const {sampleRate, secondsPerDivision, triggerLevel} = options;
  const requestedDuration = secondsPerDivision * 10;
  const count = Math.ceil(requestedDuration * sampleRate);
  let startTime = 0, triggered = false;
  // Search one complete source period, using actual ADC sample intervals.
  if (options.trigger && triggerLevel > options.offset - options.amplitude && triggerLevel < options.offset + options.amplitude) {
    const search = Math.min(MAX_SAMPLES, Math.ceil(sampleRate / options.frequency) + 2);
    let previous = valueAt(0, options, phase);
    for (let i = 1; i <= search; i++) {
      const current = valueAt(i / sampleRate, options, phase);
      if (previous <= triggerLevel && current > triggerLevel) { startTime = i / sampleRate; triggered = true; break; }
      previous = current;
    }
  }
  const samples = Float64Array.from({length: count}, (_, i) => valueAt(startTime + i / sampleRate, options, phase));
  return {samples, sampleRate, requestedDuration, startTime, triggered,
    actualLastTime: (count - 1) / sampleRate,
    alias: aliasFrequency(options.frequency, sampleRate),
    undersampled: options.frequency >= sampleRate / 2,
    measurements: measure(samples, sampleRate)};
}
export function csv(record) {
  return 'time_s,voltage_V\n' + Array.from(record.samples, (v, i) => `${(i / record.sampleRate).toPrecision(12)},${v.toPrecision(12)}`).join('\n') + '\n';
}
