// Чтение кодов в отдельном потоке, чтобы большие пачки фото шли быстрее и страница не зависала.
importScripts('zxing.js');
const ready = ZXingWASM.prepareZXingModule({overrides: {locateFile: f => new URL(f, self.location.href).href}, fireImmediately: true});
onmessage = async e => {
  const {id, w, h, buf, opt} = e.data;
  try {
    await ready;
    const r = await ZXingWASM.readBarcodes(new ImageData(new Uint8ClampedArray(buf), w, h), opt);
    postMessage({id, r: r.map(x => ({text: x.text, isValid: x.isValid, format: x.format, position: x.position}))});
  } catch (err) { postMessage({id, r: [], err: String(err)}); }
};
