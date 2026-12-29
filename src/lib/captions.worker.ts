import {env, pipeline} from '@huggingface/transformers';

env.allowLocalModels = false;
if (env.backends.onnx.wasm) env.backends.onnx.wasm.numThreads = 1;

self.onmessage = async ({data}:MessageEvent<Float32Array>)=>{
  try {
    const transcribe = await pipeline('automatic-speech-recognition','Xenova/whisper-tiny.en',{device:'wasm',dtype:'q8'});
    self.postMessage({progress:'Transcribing English audio on this device…'});
    const output = await transcribe(data,{chunk_length_s:25,stride_length_s:4,return_timestamps:true});
    self.postMessage({chunks:(Array.isArray(output)?output[0]:output).chunks ?? []});
  } catch {
    self.postMessage({failed:true});
  }
};
