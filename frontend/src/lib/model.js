// The query encoder used by the browser engine (and by the parity test in Node).
// Same model as the Python backend: sentence-transformers/all-MiniLM-L6-v2,
// here as the ONNX export published by Xenova, pinned to one revision.

export const MODEL_ID = 'Xenova/all-MiniLM-L6-v2'
export const MODEL_REVISION = '751bff37182d3f1213fa05d7196b954e230abad9'
// sentence-transformers truncates this model's input at 256 word pieces; match it.
export const MAX_TOKENS = 256

export const PRECISIONS = {
  q8: { dtype: 'q8', label: 'Fast (23 MB model)' },
  fp32: { dtype: 'fp32', label: 'Exact (90 MB model)' },
}

/** Create a function text -> Float32Array(384), L2-normalised. */
export async function loadEncoder(transformers, precision = 'q8', progress_callback) {
  const { pipeline } = transformers
  const extractor = await pipeline('feature-extraction', MODEL_ID, {
    dtype: PRECISIONS[precision].dtype,
    revision: MODEL_REVISION,
    progress_callback,
  })
  extractor.tokenizer.model_max_length = MAX_TOKENS
  return async (text) => {
    const out = await extractor(text, { pooling: 'mean', normalize: true })
    return Float32Array.from(out.data)
  }
}
