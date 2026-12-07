export function createProcessor() {
  let worker;
  let pending;
  function fail(message) {
    worker?.terminate(); worker = undefined;
    const current = pending; pending = undefined;
    current?.reject(new Error(message));
  }
  return {
    process(file, detectOnly = false, raw = undefined) {
      if (pending) return Promise.reject(new Error('An image is already processing.'));
      return new Promise((resolve, reject) => {
        pending = { resolve, reject };
        try {
          if (!worker) {
            worker = new Worker('./worker.js');
            worker.onmessage = ({ data }) => { const current = pending; pending = undefined; if (!current) return; data.ok ? current.resolve(data) : current.reject(new Error(data.error)); };
            worker.onerror = () => fail('The image worker failed.');
            worker.onmessageerror = () => fail('The image worker returned an invalid response.');
          }
          worker.postMessage({ file, detectOnly, raw }, raw ? [raw.bytes] : []);
        } catch { fail('Could not start image processing.'); }
      });
    },
    dispose() { fail('Image processing stopped.'); },
  };
}
