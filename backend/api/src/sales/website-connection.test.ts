import { readdir, readFile } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'
import { PGlite } from '@electric-sql/pglite'
import { expect, it, vi } from 'vitest'
import type { CatalogProduct, SalesDecision, WebsiteConnection } from '@narrial/contracts'
import { createWorkspaceAuthorizer } from '../auth/workspace-auth.js'
import { encryptAccessToken } from '../meta/token-encryption.js'
import { createApiServer } from '../server.js'
import type { Database } from './db.js'
import { createSalesRoutes } from './routes.js'
import { parseStorePage } from './storefront.js'
import { learnWebsite, websiteModel } from './website-learning.js'
import { fresh } from './catalog.js'
import { connectWebsite } from './website-connection.js'

const root = 'https://shop.example.com/'
const now = new Date().toISOString()
const description = 'We make cotton clothing in Jaipur.'
const shipping = 'We deliver across India in 3 to 5 business days.'
const item = { '@type': 'Product', name: 'Lotus shirt', sku: 'LOTUS-1', image: '/cover.jpg', material: 'Cotton',
  offers: { '@type': 'Offer', priceCurrency: 'INR', price: '1299', availability: 'https://schema.org/InStock' } }
const markup = (value: unknown) => '<script type="application/ld+json">' + JSON.stringify(value) + '</script>'

it('reads microdata, Open Graph and variant offers without assuming a uniform price or stock', () => {
  const url = new URL('products/lotus',root)
  const page = parseStorePage('<h1>Cotton &amp; linen</h1><meta property="product:price:amount" content="40"><meta itemprop="priceCurrency" content="USD"><link itemprop="availability" href="https://schema.org/OutOfStock">',url,now)
  expect(page.products[0]).toMatchObject({ name:'Cotton & linen', availability:'out_of_stock', price:40 })
  const plain = parseStorePage('<h1>Lotus</h1><del>₹1,999</del><p>₹1,350</p><p>In stock</p><img src="/photo.jpg">',url,now)
  expect(plain.products[0]).toMatchObject({ currency:'INR', price:1350, images:[root+'photo.jpg'], availability:'in_stock' })
  expect(parseStorePage('<h1>Lotus</h1><p>$35</p>',url,now).products).toEqual([])
  const group = { '@type': 'ProductGroup', name:'Lotus shirt', hasVariant: [
    { ...item, size:'S' }, { ...item, size:'M', sku:'LOTUS-2', offers:{ ...item.offers, price:1350, availability:'OutOfStock' } },
  ] }
  expect(parseStorePage(markup(group),url,now).products[0]).toMatchObject({
    price:null,availability:'unknown',variants:[{size:'S',price:1299,availability:'in_stock'},{size:'M',price:1350,availability:'out_of_stock'}],
  })
})

it('grounds compatible model output in exact evidence and drops unsupported prices, policy text and hidden instructions', async () => {
  const page = parseStorePage('<script>secret</script><h1>Sun cap</h1><p>₹499</p><p>In stock</p><p>Made by a family in Kerala.</p>',new URL('sun-cap',root),now)
  const fetcher = vi.fn<typeof fetch>(async (_url,init) => {
    expect(init?.body).not.toContain('secret')
    expect(JSON.parse(String(init?.body)).response_format.json_schema.name).toBe('website_evidence')
    const content = JSON.stringify({
      facts: [{page:0,kind:'about',text:'Made by a family in Kerala.'},{page:0,kind:'delivery',text:'Free delivery in ten days.'}],
      products: [{page:0,name:'Sun cap',price:'₹49',availability:'In stock'},{page:0,name:'Sun cap',price:'₹499',availability:'In stock'}],
    })
    return Response.json({ choices: [{finish_reason:'stop',message:{content}}] })
  })
  const model = websiteModel({NARRIAL_LLM_CHAT_URL:'https://ai.example.com/v1/chat/completions',NARRIAL_LLM_API_KEY:'key',NARRIAL_LLM_MODEL:'fixture'},fetcher)
  const snapshot = await learnWebsite([page],now,model)
  expect(snapshot.analysis).toBe('ai')
  expect(snapshot.products[0]).toMatchObject({name:'Sun cap',price:499,availability:'in_stock'})
  expect(snapshot.facts.map(f => f.kind)).toEqual(['about'])
  const fallback = await learnWebsite([parseStorePage(markup(item),new URL('products/lotus',root),now)],now,async () => { throw Error() })
  expect(fallback).toMatchObject({analysis:'fallback',products:[{price:1299}]})
})

it('connects over HTTP, persists a scoped review, approves a Reel, answers from observed facts and revokes them',async () => {
  const pg = new PGlite()
  const directory = new URL('../../../db/migrations/',import.meta.url)
  for (const file of (await readdir(directory)).filter(f => f.endsWith('.sql')).sort()) await pg.exec(await readFile(new URL(file,directory),'utf8'))
  const query = async (sql:string,params?:unknown[]) => {
    try { return await pg.query(sql,params) } catch(e) { console.error(sql,e); throw e }
  }
  const db = { query, connect:async () => ({query,release(){}}) } as unknown as Database
  const workspace = '2a000000-0000-4000-8000-000000000001', account = '17841400000000001', mediaId = '18000000000000001'
  await query("insert into workspaces (id,name,owner_clerk_user_id) values ($1,'Shop','owner')",[workspace])
  await query("insert into channel_connections (workspace_id,provider,external_account_id,state) values ($1,'INSTAGRAM',$2,'ACTIVE')",[workspace,account])
  const identityResolver = { resolve:vi.fn(async () => ({ clerkUserId:'owner' })) }
  const authorizer = createWorkspaceAuthorizer({ findAccess:async id => id === workspace ? {workspaceId:id,clerkUserId:'owner',role:'OWNER'} : null })
  const encryptionKey = Buffer.alloc(32,5)
  const read = vi.fn(async (url:URL) => {
    const body = ({
      '/robots.txt':'User-agent: *\nDisallow: /products/hidden',
      '/':'<meta name="description" content="' + description + '"><a href="/products/lotus">Top</a><a href="/products/hidden">Hidden</a><a href="https://evil.example.com/products/x">Other</a><a href="/delivery">Delivery</a>',
      '/products/lotus':markup(item),
      '/delivery':'<p>'+shipping+'</p>',
    } as Record<string,string>)[url.pathname]
    return {status:200,contentType:url.pathname === '/robots.txt' ? 'text/plain' : 'text/html',body}
  })
  const sales = createSalesRoutes({ db,identityResolver,authorizer,encryptionKey,accounts:new Set(),aiConfigured:false,websiteReader:read,
    connections:{save:vi.fn(),disconnect:vi.fn(),get:vi.fn().mockResolvedValue({encryptedToken:encryptAccessToken('fixture',encryptionKey),
      status:{state:'ACTIVE',grantedScopes:['instagram_basic'],externalAccountId:account}})},
    meta:{getBusinessProfile:vi.fn().mockResolvedValue({recentMedia:[{id:mediaId,mediaType:'REEL',caption:'Lotus shirt at the old price of 499'}]}),
      getMediaCover:vi.fn(),getActiveStories:vi.fn(),getContactPicture:vi.fn(),prepareCommentAutomation:vi.fn()} })
  const server = createApiServer({identityResolver,instagramAuthorization:{authorize:vi.fn()},sales})
  try {
    await new Promise<void>(resolve => server.listen(0,'127.0.0.1',resolve))
    const base = 'http://127.0.0.1:'+(server.address() as AddressInfo).port+'/api/workspaces/'
    async function api<T>(path:string,data?:unknown,status = 200,tenant = workspace):Promise<T> {
      const response = await fetch(base+tenant+'/sales/'+path,data ? {method:'POST',body:JSON.stringify(data)} : {})
      const json = await response.json()
      expect(response.status,JSON.stringify(json)).toBe(status)
      return json.data
    }
    const scan = {url:root,authorized:true}
    expect(await api('website')).toBeNull()
    await api('website',undefined,404,workspace.slice(0,-1)+'2')
    await api('website/connect',scan,404,workspace.slice(0,-1)+'2')
    expect(read).not.toHaveBeenCalled()
    const saved = await api<WebsiteConnection>('website/connect',scan)
    expect(saved).toMatchObject({stage:'review',pages:3,snapshot:{products:[{name:item.name,price:1299,images:[root+'cover.jpg']}],matches:[{mediaId}]}})
    expect(read).toHaveBeenCalledTimes(4)
    expect(await api('website')).toEqual(saved)
    expect(await api('catalog')).toEqual([])
    const approval = {scanId:saved.scanId,skus:[saved.snapshot!.products[0].sku],kinds:['about','delivery'],mediaIds:[mediaId],price:1}
    await api('website/approve',{...approval,skus:['malicious']},422)
    expect(await api('website/approve',approval)).toMatchObject({stage:'connected',approved:{products:1,facts:2,matches:1}})
    await api('website/approve',approval,409)
    const ask = (text:string) => api<SalesDecision>('preview',{text,mediaId})
    expect((await ask('Price?')).reply_text).toContain('₹1,299')
    expect((await ask('Is this available?')).reply_text).toContain('in stock')
    expect((await ask('What material is it made of?')).reply_text).toContain('Cotton')
    expect((await ask('When will you deliver?')).reply_text).toBe(shipping)
    expect((await ask('What do you sell?')).reply_text).toBe(description)
    const product = (await api<CatalogProduct[]>('catalog'))[0]
    expect(fresh(product,Date.parse(now)+86_500_000)).toBe(false)
    const refresh = async (scanId:string, price:number | null) => {
      await query("update website_connections set started_at=now()-interval '3 minutes' where workspace_id=$1",[workspace])
      return connectWebsite(db,workspace,{...scan,scanId},'owner','refresh',{
        read: async url => {
          if (!price) throw Error('network failure')
          const page = await read(url)
          return { ...page, body:page.body.replace('1299',String(price)) }
        }, media:async () => null,
      })
    }
    const failed = await refresh(saved.scanId,null)
    expect(failed?.stage).toBe('failed')
    expect((await ask('Price?')).reply_text).toContain('₹1,299')
    const latest = await refresh(failed!.scanId,1499)
    expect(latest?.stage).toBe('review')
    await api('website/approve',approval,409)
    await api('website/approve',{...approval,scanId:latest!.scanId,mediaIds:[]})
    expect((await ask('Price?')).reply_text).toContain('₹1,499')
    expect((await api<CatalogProduct[]>('catalog'))[0]).toMatchObject({id:product.id,version:product.version+1})
    await api('website/disconnect',{scanId:latest!.scanId})
    expect(await api('website')).toBeNull()
    expect(await api('catalog')).toEqual([])
    expect((await ask('Price?')).action).toBe('clarify')
    expect((await ask('When will you deliver?')).action).toBe('handoff')
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()))
    await pg.close()
  }
},35000)
