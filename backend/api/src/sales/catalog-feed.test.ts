import { PGlite } from '@electric-sql/pglite'
import { expect, it } from 'vitest'
import { applyCatalogFeed, parseFeed, readCatalogFeed } from './catalog-feed.js'
import { fresh, saveProduct } from './catalog.js'
import type { Db } from './db.js'
import type { CatalogProduct } from '@narrial/contracts'

const url = new URL('https://store.example.com/catalog.json')
const now = Date.now() - 5000
const shirt = { sku: 'shirt-1', name: 'Navy checked shirt', currency: 'INR', price: 999,
  category: 'clothing', availability: 'in_stock', url: 'https://store.example.com/products/shirt',
  variants: [{ sku:'shirt-m', size:'M', color:'navy', price:999, availability:'in_stock', url:'https://store.example.com/products/shirt?variant=1' }] }
const payload = (products: unknown[], timestamp = now) => ({ complete:true, updatedAt:new Date(timestamp).toISOString(), products })

it('requires a current complete authorized merchant feed with same-store links', async () => {
  const read = async (page: URL) => page.pathname === '/robots.txt' ? { status:404,contentType:'text/plain',body:'' } :
    { status:200,contentType:'application/json',body:JSON.stringify(payload([shirt])) }
  const result = await readCatalogFeed({url:url.href,authorized:true}, read)
  expect(result.products[0]).toMatchObject({price:999,availability:'in_stock',variants: [{size:'M',availability:'in_stock'}]})
  await expect(readCatalogFeed({url:url.href}, read)).rejects.toMatchObject({code:'FEED_PERMISSION_REQUIRED'})
  expect(() => parseFeed(payload([shirt], now - 86_400_000), url)).toThrow('past 24 hours')
  expect(() => parseFeed(payload([shirt,shirt]), url)).toThrow('unique')
  expect(() => parseFeed(payload([{ ...shirt, url:'https://other.example.com/shirt' }]), url)).toThrow('belong to the feed website')
  expect(() => parseFeed({...payload([shirt]),complete:false}, url)).toThrow('complete JSON feed')
})

it('syncs real DB rows atomically without duplicating, overwriting manual records or leaking tenant data', async () => {
  const actual = new PGlite()
  const db = actual as unknown as Db
  try {
    await actual.exec(`create table catalog_products(id uuid primary key default gen_random_uuid(),workspace_id text,sku text,name text,category text,
      facts jsonb,verified_at timestamptz,archived_at timestamptz,version integer default 1,updated_at timestamptz default now(),unique(workspace_id,sku));`)
    const first = parseFeed(payload([shirt]), url)
    expect(await applyCatalogFeed(db,'A',first)).toMatchObject({imported:1})
    expect(await applyCatalogFeed(db,'B', first)).toMatchObject({imported:1})
    expect(await applyCatalogFeed(db,'A',first)).toMatchObject({skipped:1,updated:0})
    const one = (await db.query<{id:string;version:number;verified_at:string;facts:CatalogProduct}>("select * from catalog_products where workspace_id='A'")).rows[0]
    expect(fresh({...one.facts,verified_at:one.verified_at,archived_at:null}, now + 86_400_000)).toBe(false)
    await expect(saveProduct(db,'A',{...one.facts,verified:true,version:one.version},one.id)).rejects.toMatchObject({code:'FEED_MANAGED_PRODUCT'})
    const changed = parseFeed(payload([{...shirt,price:1250,availability:'out_of_stock'}], now+1000),url)
    expect(await applyCatalogFeed(db,'A',changed)).toMatchObject({updated:1})
    const two = (await db.query<{id:string;version:number;facts:CatalogProduct}>("select * from catalog_products where workspace_id='A'")).rows[0]
    expect(two).toMatchObject({id:one.id,version:2,facts:{price:1250,availability:'out_of_stock'}})
    expect((await db.query<{facts:CatalogProduct}>("select * from catalog_products where workspace_id='B'")).rows[0].facts.price).toBe(999)
    await expect(applyCatalogFeed(db,'A',first)).rejects.toMatchObject({code:'FEED_OUT_OF_ORDER'})
    await expect(applyCatalogFeed(db,'A',parseFeed(payload([shirt],now+1000),url))).rejects.toMatchObject({code:'FEED_TIMESTAMP_REUSED'})
    expect(await applyCatalogFeed(db,'A',parseFeed(payload([],now+2000),url))).toMatchObject({invalidated:1})
    expect((await db.query("select * from catalog_products where workspace_id='A'")).rows[0]).toMatchObject({id:one.id,verified_at:null,version:3})
    await expect(applyCatalogFeed(db,'A',changed)).rejects.toMatchObject({code:'FEED_OUT_OF_ORDER'})
    await expect(applyCatalogFeed(db,'A',parseFeed(payload([shirt],now+2000),url))).rejects.toMatchObject({code:'FEED_TIMESTAMP_REUSED'})
    expect(await applyCatalogFeed(db,'A',parseFeed(payload([shirt],now+3000),url))).toMatchObject({updated:1})
    expect((await db.query("select * from catalog_products where workspace_id='A'")).rows[0]).toMatchObject({id:one.id,version:4})
  } finally { await actual.close() }
}, 20_000)
