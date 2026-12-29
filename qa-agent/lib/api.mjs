// Direct HTTP client for the QA stack's API (backend verification, test data set-up).
export class Api {
  constructor(base) {
    this.base = base;
    this.token = null;
  }
  async raw(method, path, body, headers = {}) {
    const res = await fetch(this.base + path, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(this.token ? { authorization: `Bearer ${this.token}` } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return { status: res.status, body: json, text, headers: res.headers };
  }
  get = (p) => this.raw('GET', p);
  post = (p, b = {}) => this.raw('POST', p, b);
  patch = (p, b = {}) => this.raw('PATCH', p, b);
  del = (p) => this.raw('DELETE', p);
  /** Create an account (its own shop) and sign in as it. */
  async signup({ name, email, password, companyName }) {
    const r = await this.post('/auth/signup', { name, email, password, companyName });
    if (r.status !== 201) throw new Error(`signup failed: ${r.status} ${r.text.slice(0, 200)}`);
    this.token = r.body.data.accessToken;
    return r.body.data;
  }
  async login(email, password) {
    const r = await this.post('/auth/login', { email, password });
    if (r.status !== 200) throw new Error(`login failed: ${r.status}`);
    this.token = r.body.data.accessToken;
    return r.body.data;
  }
}
export const uid = () => Math.random().toString(36).slice(2, 8);
