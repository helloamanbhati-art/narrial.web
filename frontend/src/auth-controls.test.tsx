import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const auth = vi.hoisted(() => ({ state: 'signed-out' }))

vi.mock('@clerk/react', () => ({
  Show: ({ children, when }: { children: ReactNode; when: string }) =>
    when === auth.state ? children : null,
  SignInButton: ({ children }: { children: ReactNode }) => children,
  SignUpButton: ({ children }: { children: ReactNode }) => children,
  UserButton: () => <span data-user-button="true" />,
  useAuth: () => ({ getToken: async () => null }),
  useUser: () => ({ user: null }),
  useClerk: () => ({ openUserProfile: vi.fn(), signOut: vi.fn() }),
}))

import { App } from './Root'
import { commentInboxPreview, Header, LandingHero, LoginChoices } from './App'

describe('authentication controls', () => {
  beforeEach(() => {
    auth.state = 'signed-out'
  })

  it('offers signed-out users both login and signup actions', () => {
    const markup = renderToStaticMarkup(<Header />)

    expect(markup.match(/>Log in<\/button>/g)).toHaveLength(2)
    expect(markup.match(/>Sign up<\/button>/g)).toHaveLength(2)
    expect(markup).toContain('href="/docs/">Docs</a>')
    expect(markup).toContain('href="/docs/">Documentation</a>')
  })

  it('offers Instagram, Facebook, and WhatsApp after login is selected', () => {
    const markup = renderToStaticMarkup(<LoginChoices onClose={() => undefined} />)

    expect(markup).toContain('Continue with Instagram')
    expect(markup).toContain('Continue with Facebook')
    expect(markup).toContain('Continue with WhatsApp')
    expect(markup.match(/<button class="login-provider/g)).toHaveLength(3)
    expect(markup).toContain('role="dialog"')
  })

  it('renders simple monochrome provider marks instead of logo images', () => {
    const markup = renderToStaticMarkup(<LoginChoices onClose={() => undefined} />)

    expect(markup.match(/class="login-provider-icon/g)).toHaveLength(3)
    expect(markup).not.toContain('src="/instagram-logo.png"')
    expect(markup).not.toContain('src="/facebook-logo.png"')
    expect(markup).not.toContain('src="/whatsapp-logo.svg"')
  })

  it('uses an outline lock icon for the security note instead of an emoji', () => {
    const markup = renderToStaticMarkup(<LoginChoices onClose={() => undefined} />)

    expect(markup).toContain('class="login-security-icon"')
    expect(markup).not.toContain('🔒')
  })

  it('places a signed-out signup action directly beside the mobile menu', () => {
    const markup = renderToStaticMarkup(<Header />)

    expect(markup).toMatch(
      /class="mobile-header-auth"[\s\S]*>Sign up<\/button>[\s\S]*<details class="mobile-menu"/,
    )
  })

  it('places the signed-in profile directly beside the mobile menu', () => {
    auth.state = 'signed-in'
    const markup = renderToStaticMarkup(<Header />)

    expect(markup).toMatch(
      /class="mobile-header-profile"[\s\S]*data-user-button="true"[\s\S]*<details class="mobile-menu"/,
    )
    expect(markup).not.toContain('Your account')
  })

  it('takes signed-in users into the product workspace instead of the marketing site', () => {
    auth.state = 'signed-in'
    const markup = renderToStaticMarkup(<App />)

    expect(markup).toContain('aria-label="Narrial workspace"')
    expect(markup).not.toContain('No activity yet')
    expect(markup).toContain('Loading dashboard data')
    expect(markup).not.toContain('Request a Demo')
  })
})

describe('Narrial mobile demo hero', () => {
  it('prepares a matching private answer for every public customer question', () => {
    expect(commentInboxPreview).toHaveLength(7)
    expect(commentInboxPreview.map((message) => message.topic)).toEqual([
      'Price and designs',
      'Store location',
      'Available colours',
      'Cash on delivery',
      'Product link',
      'Delivery time',
      'Size availability',
    ])
    expect(commentInboxPreview.every((message) => message.answer.length > 20)).toBe(true)
    expect(commentInboxPreview.map((message) => message.name)).toEqual([
      'star_lover',
      'rajdhani_tiles',
      'seo_yi_kim',
      '_its_priyadhillon1520',
      'akirasingh1663',
      'mahi__647',
      'styleby_ria',
    ])
    expect(commentInboxPreview.map((message) => message.question)).toEqual([
      'Prize please',
      'Location?',
      'Do you have any other colour in this variant?',
      'COD available?',
      'Can you send me the product link?',
      'How many days does delivery take?',
      'Is size 7 available?',
    ])
  })

  it('shows the customer journey across three phone conversations', () => {
    const markup = renderToStaticMarkup(<LandingHero />)

    expect(markup.match(/class="screen page-shell feature-screen/g)).toHaveLength(3)
    expect(markup).not.toContain('feature-step')
    expect(markup).not.toContain('data-feature-step')
    expect(markup).toMatch(
      /Automate every comment[\s\S]*Turn conversations into customers[\s\S]*Never miss a WhatsApp lead/,
    )
    expect(markup.match(/class="mobile-demo(?: [^"]*)?"/g)).toHaveLength(3)
    expect(markup).toContain('Customer message inbox')
    expect(markup).toContain('star_lover')
    expect(markup).toContain('Prize please')
    expect(markup).toContain('Location?')
    expect(markup).toContain('Do you have any other colour in this variant?')
    expect(markup).toContain('This product is priced at ₹999')
    expect(markup).toContain('COD available?')
    expect(markup).toContain('cash on delivery is available')
    expect(markup).toContain('Can you send me the product link?')
    expect(markup).toContain('How many days does delivery take?')
    expect(markup).toContain('Is size 7 available?')
    expect(markup.match(/class="comment-row[^ ]*/g)).toHaveLength(14)
    expect(markup).toContain('Narrial Instagram business chat')
    expect(markup).toContain('Business chat')
    expect(markup).toContain('data-conversation-autoplay="true"')
    expect(markup).toContain('data-realtime-writing="true"')
    expect(markup).toContain('Kya aapke paas is women’s sandal mein kuch aur variants hain?')
    expect(markup).toContain('Here are all available sandal variants.')
    expect(markup).toContain('data-chat-media="variant-gallery"')
    expect(markup).toContain('/products/womens-sandal-black.png')
    expect(markup).toContain('/products/womens-sandal-tan.png')
    expect(markup).toContain('/products/womens-sandal-burgundy.png')
    expect(markup).toContain('/products/womens-sandal-ivory.png')
    expect(markup).toContain('women’s sandal')
    expect(markup).toContain('Is this black sandal available in size 36?')
    expect(markup).toContain('The price is ₹1,499')
    expect(markup).toContain('soft cushioned footbed')
    expect(markup).toContain('7-day size exchange')
    expect(markup).toContain('Cash on delivery is available')
    expect(markup).toContain('free delivery in 3–5 working days')
    expect(markup).toContain('I’ll take the black sandal in size 36')
    expect(markup).toContain('https://sarojinishoestyle.com/prodct/6h4ja7845asjkaj')
    expect(markup).toContain('Tracking details will be shared after dispatch.')
    expect(markup).toContain('aria-label="New website drop customer broadcast"')
    expect(markup).toContain('New website drop')
    expect(markup).toContain('Sent to all 20 existing customers')
    expect(markup).toContain('Narrial replies automatically')
    expect(markup).toContain('data-broadcast-autoplay="true"')
    expect(markup).toContain('<strong>WhatsApp</strong>')
    expect(markup).toContain('placeholder="Search"')
    expect(markup).toContain('Delhivery One')
    expect(markup).toContain('2nd year CS common')
    expect(markup).toContain('SHOESTYLE Website Hand...')
    expect(markup).toContain('Asha Jiji')
    expect(markup).toContain('data-chat-count="20"')
    expect(markup.match(/class="whatsapp-chat"/g)).toHaveLength(20)
    expect(markup.match(/data-unread="true"/g)).toHaveLength(20)
    expect(markup.match(/class="whatsapp-unread-count"/g)).toHaveLength(20)
    expect(markup).toContain('Is cash on delivery available?')
    expect(markup).toContain('Can you share the latest catalogue?')
    expect(markup).toContain('Do you deliver outside Delhi?')
    expect(markup).toContain('aria-label="WhatsApp navigation"')
    expect(markup).not.toContain('Can you show me this in other colours?')
    expect(markup).not.toContain('I found 4 matching colours')
    expect(markup).not.toContain('Replay the phone demo')
    expect(markup).not.toContain('exact link to buy')
    expect(markup).not.toContain('Meet Narrial AI')
    expect(markup).not.toContain('class="demo demo--coral"')
    expect(markup).not.toContain('class="commerce-hero"')
  })

  it('starts a video-like journey with comments before direct messages', () => {
    const markup = renderToStaticMarkup(<LandingHero />)

    expect(markup).toContain('aria-label="Customer message inbox"')
    expect(markup).toContain('data-video-sequence="comments-to-messages"')
    expect(markup).toContain('data-phase="comments"')
    expect(markup).toContain('<strong>Comments</strong>')
    expect(markup).toContain('Customer questions and owner replies')
    expect(markup).not.toContain('Open conversation with')
    expect(markup).not.toContain('<time>Now</time>')
    expect(markup).not.toContain('comments-status')
  })
})
