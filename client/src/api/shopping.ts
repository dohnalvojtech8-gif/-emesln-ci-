import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { errorMessage, mustChange, unwrap } from './client';
import type { Json, Tables, TablesInsert, TablesUpdate } from './database.types';
import { run, type Share } from './finance';
import { supabase } from './supabase';
import { useToast } from '../hooks/useToast';
import { sameName, type ParsedProduct } from '../lib/shopping';

export type Purchase = Tables<'purchases'>;
export type PurchaseItem = Tables<'purchase_items'>;
export type PurchaseWithItems = Purchase & { items: PurchaseItem[] };

const SELECT = '*, items:purchase_items(*)';
const sorted = (p: PurchaseWithItems): PurchaseWithItems => ({ ...p, items: [...p.items].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id)) });

const listKey = (shared: boolean) => ['shopping', 'list', shared] as const;

/** Rozepsaný seznam; když žádný není, databáze ho založí. */
export const useShoppingList = (shared: boolean) =>
  useQuery({
    queryKey: listKey(shared),
    queryFn: async () => {
      const id = await unwrap(supabase.rpc('open_list', { p_shared: shared }));
      return sorted((await unwrap(supabase.from('purchases').select(SELECT).eq('id', id).single())) as PurchaseWithItems);
    },
  });
export const usePurchase = (id: string) =>
  useQuery({ queryKey: ['shopping', 'purchase', id], queryFn: async () => sorted((await unwrap(supabase.from('purchases').select(SELECT).eq('id', id).maybeSingle())) as PurchaseWithItems) });

const PAGE = 20;
export interface PurchaseFilter {
  shop: string;
  from: string;
  to: string;
  shared: boolean;
}
export const usePurchases = (pages: number, filter: PurchaseFilter | null = null) =>
  useQuery({
    queryKey: ['shopping', 'history', pages, filter],
    placeholderData: (prev: { items: PurchaseWithItems[]; total: number } | undefined) => prev,
    queryFn: async () => {
      let query = supabase.from('purchases').select(SELECT, { count: 'exact' }).neq('status', 'open');
      if (filter) {
        query = query.eq('status', 'done').eq('shop', filter.shop).gte('bought_on', filter.from).lte('bought_on', filter.to);
        query = filter.shared ? query.not('household_id', 'is', null) : query.is('household_id', null);
      }
      const res = await query.order('bought_on', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false }).range(0, pages * PAGE - 1);
      return { items: (await unwrap(Promise.resolve(res))) as PurchaseWithItems[], total: res.count ?? 0 };
    },
  });

export interface Suggestion {
  name: string;
  price: number | null;
  times: number;
  last_on: string;
  every_days: number | null;
  due: boolean;
}
export const useSuggestions = (shared: boolean) =>
  useQuery({ queryKey: ['shopping', 'suggestions', shared], queryFn: async () => (await unwrap(supabase.rpc('shopping_suggestions', { p_shared: shared }))) as unknown as Suggestion[] });

type Patch = Pick<TablesUpdate<'purchase_items'>, 'name' | 'quantity' | 'price' | 'bought' | 'for_user_id'>;

/** Úpravy seznamu se ukážou hned a na server se pošlou na pozadí, aby v obchodě nic nečekalo na signál. */
export function useListActions(shared: boolean) {
  const qc: QueryClient = useQueryClient();
  const toast = useToast();
  const key = listKey(shared);
  const change = async (update: (p: PurchaseWithItems) => PurchaseWithItems, send: () => Promise<unknown>) => {
    await qc.cancelQueries({ queryKey: key });
    const before = qc.getQueryData<PurchaseWithItems>(key);
    if (before) qc.setQueryData(key, update(before));
    try {
      await send();
      return true;
    } catch (err) {
      if (before) qc.setQueryData(key, before);
      toast(errorMessage(err), 'error');
      return false;
    } finally {
      void qc.invalidateQueries({ queryKey: ['shopping'] });
    }
  };
  const items = (update: (list: PurchaseItem[]) => PurchaseItem[]) => (p: PurchaseWithItems) => ({ ...p, items: update(p.items) });
  return {
    /** Produkt, který už na seznamu je, se nepřidá podruhé, jen se doplní cena a množství. */
    add: (products: ParsedProduct[], bought = false) => {
      const list = qc.getQueryData<PurchaseWithItems>(key);
      if (!list || !products.length) return Promise.resolve(false);
      const created: TablesInsert<'purchase_items'>[] = [];
      const updated: { id: string; patch: Patch }[] = [];
      for (const p of products) {
        const same = list.items.find((i) => sameName(i.name, p.name));
        if (same) updated.push({ id: same.id, patch: { ...(p.price !== null && { price: p.price }), ...(p.quantity && { quantity: p.quantity }), ...(bought && { bought }) } });
        else created.push({ purchase_id: list.id, name: p.name, quantity: p.quantity, price: p.price, bought });
      }
      const now = new Date().toISOString();
      return change(
        items((all) => [
          ...all.map((i) => ({ ...i, ...updated.find((u) => u.id === i.id)?.patch }) as PurchaseItem),
          ...created.map((c, n) => ({ id: `nova-${now}-${n}`, purchase_id: list.id, name: c.name, name_key: null, quantity: c.quantity ?? '', price: c.price ?? null, bought, for_user_id: null, added_by: null, created_at: now }) as PurchaseItem),
        ]),
        async () => {
          if (created.length) await unwrap(supabase.from('purchase_items').insert(created).select('id'));
          for (const u of updated) if (Object.keys(u.patch).length) await mustChange(supabase.from('purchase_items').update(u.patch).eq('id', u.id).select('id'));
        },
      );
    },
    update: (id: string, patch: Patch) =>
      change(
        items((all) => all.map((i) => (i.id === id ? ({ ...i, ...patch } as PurchaseItem) : i))),
        () => mustChange(supabase.from('purchase_items').update(patch).eq('id', id).select('id')),
      ),
    remove: (id: string) =>
      change(
        items((all) => all.filter((i) => i.id !== id)),
        () => mustChange(supabase.from('purchase_items').delete().eq('id', id).select('id')),
      ),
    /** Ruční celková cena; null ji zruší a platí zase součet položek. */
    setTotal: (id: string, total: number | null) =>
      change(
        (p) => ({ ...p, total }),
        () => mustChange(supabase.from('purchases').update({ total }).eq('id', id).select('id')),
      ),
  };
}

export const markAllBought = (id: string) => run(supabase.from('purchase_items').update({ bought: true }).eq('purchase_id', id).eq('bought', false));

export interface FinishInput {
  total: number | null;
  day: string;
  shop: string;
  shares: Share[];
  /** Podíly, které už členové dali hotově nebo poslali. */
  paid: Share[];
  categoryId: string | null;
  accountId: string | null;
  note: string;
}
/** Dokončí nákup a vrátí výdaj, který k němu vznikl. */
export async function finishPurchase(id: string, i: FinishInput): Promise<string | null> {
  await unwrap(
    supabase.rpc('finish_purchase', {
      p_id: id,
      p_total: i.total as number,
      p_on: i.day,
      p_shop: i.shop,
      p_shares: i.shares as unknown as Json,
      p_paid: i.paid as unknown as Json,
      p_category: i.categoryId ?? undefined,
      p_account: i.accountId ?? undefined,
      p_note: i.note,
    }),
  );
  return (await unwrap(supabase.from('purchases').select('transaction_id').eq('id', id).single())).transaction_id;
}
export const cancelPurchase = (id: string, reason: string) => run(supabase.rpc('cancel_purchase', { p_id: id, p_reason: reason }));

export type ProductPrint = Pick<Tables<'product_prints'>, 'name' | 'print'>;
export const loadPrints = () => unwrap(supabase.from('product_prints').select('name, print').order('created_at', { ascending: false }).limit(500));
export const savePrint = (name: string, print: number[]) => run(supabase.from('product_prints').insert({ name, print }));
