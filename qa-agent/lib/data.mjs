// Test-data helpers. Everything is created inside the QA stack's throwaway database, via the real API.
import { Api, uid } from './api.mjs';
import { OWNER } from './ui.mjs';

export async function base(ctx) {
  const S = ctx.shared;
  if (S.base) return S.base;
  const api = ctx.api;
  const category = (await api.post('/categories', { name: `Base-${uid()}` })).body.data;
  const supplier = (await api.post('/suppliers', { name: `Base Supplier ${uid()}` })).body.data;
  const customer = (
    await api.post('/customers', { name: `Base Customer ${uid()}`, phone: '0300 0000000' })
  ).body.data;
  S.base = { category, supplier, customer };
  return S.base;
}

export async function mkProduct(ctx, o = {}) {
  const { category, supplier } = await base(ctx);
  const r = await ctx.api.post('/products', {
    sku: `T-${uid()}`,
    name: `Item ${uid()}`,
    categoryId: category.id,
    supplierId: supplier.id,
    unitPrice: 100,
    costPrice: 60,
    initialQuantity: 20,
    reorderLevel: 3,
    ...o,
  });
  if (r.status !== 201)
    throw new Error(`could not create test product: ${r.status} ${r.text.slice(0, 200)}`);
  return r.body.data;
}

export const stockOf = async (api, id) =>
  (await api.get(`/products/${id}`)).body.data.quantityOnHand;
export const key = () => `qa-${uid()}-${uid()}-${Date.now()}`;

/** A second sign-in: a Staff or Manager inside the owner's shop. */
export async function mkMember(ctx, role = 'STAFF') {
  const email = `${role.toLowerCase()}-${uid()}@qa.test`;
  const password = 'Member-Pass-12345';
  const r = await ctx.api.post('/users', { name: `QA ${role}`, email, role, password });
  if (r.status !== 201)
    throw new Error(`could not create ${role}: ${r.status} ${r.text.slice(0, 200)}`);
  const api = new Api(ctx.stack.apiUrl);
  await api.login(email, password);
  return { api, email, password, id: r.body.data.id };
}

export { OWNER };
