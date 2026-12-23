// The bridge to the Mac app. In a browser there is no bridge, and every lookup is off.
// The page never sees the reader's email or key: it names what it wants, and the app adds them and checks the address.
const port = globalThis.webkit?.messageHandlers?.fella;
const ask = async m => { if (!port) throw new Error('Live lookups need the Mac app.'); return port.postMessage(m); };
export const native = {
  here: !!port,
  async status() { if (!port) return { sec: false, finnhub: false }; try { return await ask({ op: 'status' }); } catch { return { sec: false, finnhub: false }; } },
  sec: url => ask({ op: 'sec', url }),
  quote: t => ask({ op: 'quote', t }),
  beta: t => ask({ op: 'beta', t }),
  settings: () => ask({ op: 'settings' }),
};
