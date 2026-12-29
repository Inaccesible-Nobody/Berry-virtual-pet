const fs = require('node:fs');
const path = require('node:path');
const { ModelProcess } = require('./model-process');

class Speech extends ModelProcess {
  constructor(dir) { super(dir, 'speech-worker.mjs', 5); }
  installed() {
    const d = path.join(this.dir, 'onnx-community', 'whisper-base.en', 'onnx');
    return ['encoder_model_quantized.onnx', 'decoder_model_merged_quantized.onnx'].every((f) => fs.existsSync(path.join(d, f)));
  }
  transcribe(audio) { return this.run({ audio }); }
}
module.exports = { Speech };
