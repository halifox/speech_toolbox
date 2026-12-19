class CaptionRecorder extends AudioWorkletProcessor {
  constructor({ processorOptions: { targetRate, maxSeconds } }) {
    super();
    this.ratio = targetRate / sampleRate;
    this.limit = targetRate * maxSeconds;
    this.targetRate = targetRate;
    this.buffer = new Float32Array(targetRate * 6);
    this.length = 0;
    this.total = 0;
    this.phase = 0;
    this.sum = 0;
    this.count = 0;
    this.quiet = 0;
    this.energy = 0;
    this.finished = false;
    this.port.onmessage = () => this.finish();
  }

  flush() {
    if (!this.length) return;
    const audio = this.buffer.slice(0, this.length);
    this.port.postMessage({ audio }, [audio.buffer]);
    this.length = 0;
    this.quiet = 0;
    this.energy = 0;
  }

  finish() {
    if (this.finished) return;
    this.finished = true;
    this.flush();
    this.port.postMessage({ done: true });
  }

  process(inputs) {
    if (this.finished) return false;
    const channel = inputs[0]?.[0];
    if (!channel) return true;
    for (const sample of channel) {
      this.sum += sample;
      this.count++;
      this.phase += this.ratio;
      if (this.phase < 1) continue;
      this.phase -= 1;
      const value = this.sum / this.count;
      this.sum = 0;
      this.count = 0;
      this.buffer[this.length++] = value;
      this.total++;

      // Prefer a quiet boundary after two seconds, with a six-second upper bound.
      this.energy += value * value;
      if (this.length % (this.targetRate / 50) === 0) {
        this.quiet = this.energy < this.targetRate / 50 * 0.00001 ? this.quiet + 1 : 0;
        this.energy = 0;
      }
      if (this.length === this.buffer.length || (this.length >= this.targetRate * 2 && this.quiet >= 15)) {
        this.flush();
      }
      if (this.total >= this.limit) {
        this.finish();
        return false;
      }
    }
    return true;
  }
}

registerProcessor("caption-recorder", CaptionRecorder);
