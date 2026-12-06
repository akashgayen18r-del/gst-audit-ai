// Gives the audit page the same `claude.use()` calls it has inside Claude,
// backed by the desktop app: `sample` -> Claude API, `downloads` -> Save dialog.
(() => {
  const G = window.gstDesktop;
  if (!G) return;
  const b64 = async (blob) => {
    const buf = new Uint8Array(await blob.arrayBuffer());
    let s = '';
    for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    return btoa(s);
  };
  async function call(input, opts = {}) {
    const prompt = typeof input === 'string' ? input : input.map((m) => m.content).join('\n\n');
    const list = !opts.images ? [] : opts.images instanceof Blob ? [opts.images] : [...opts.images];
    const images = await Promise.all(list.map(async (b) => ({ media_type: b.type || 'image/jpeg', data: await b64(b) })));
    const r = await G.ai.run({ prompt, images }, opts.onText ? (text) => opts.onText({ text, delta: '' }) : null);
    if (r.error) throw r.error;
    return r.text;
  }
  const sample = async (input, opts) => ({ text: await call(input, opts), truncated: false });
  sample.json = async (input, opts) => {
    const t = await call(input, opts);
    const m = t.replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
    const a = m.search(/[\[{]/), z = Math.max(m.lastIndexOf(']'), m.lastIndexOf('}'));
    try { return JSON.parse(m); } catch {}
    try { return JSON.parse(m.slice(Math.max(0, a), z + 1)); }
    catch { throw { code: 'invalid_json', message: 'Claude did not return valid JSON. Try again.', text: t }; }
  };
  sample.limits = async () => ({ maxPromptBytes: 600000, images: { maxCount: 8, maxInputBytes: 5e6, mediaTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] } });
  const downloads = {
    save: async ({ filename, data }) => {
      const ab = data instanceof ArrayBuffer ? data : data.buffer ? data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) : new TextEncoder().encode(String(data)).buffer;
      const r = await G.save(filename, ab);
      if (r.code) throw r;
      return r;
    },
  };
  window.claude = { use: async (name) => (name === 'sample' ? sample : name === 'downloads' ? downloads : null) };
})();
