// Hands the sound of the microphone to the page, piece by piece. An audio worklet has to be a file of its own. A source with no sound can give no samples at all, and that is silence too.
registerProcessor('mic', class extends AudioWorkletProcessor { process([input]) { this.port.postMessage(input[0]?.slice() ?? new Float32Array(128)); return true; } });
