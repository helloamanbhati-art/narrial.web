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
}))

import { Header, ShowcaseHero } from './App'

describe('authentication controls', () => {
  beforeEach(() => {
    auth.state = 'signed-out'
  })

  it('offers signed-out users both login and signup actions', () => {
    const markup = renderToStaticMarkup(<Header />)

    expect(markup.match(/>Log in<\/button>/g)).toHaveLength(2)
    expect(markup.match(/>Sign up<\/button>/g)).toHaveLength(2)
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
})

describe('reference-inspired Narrial hero', () => {
  it('presents the product inside a framed animated showcase', () => {
    const markup = renderToStaticMarkup(<ShowcaseHero />)

    expect(markup).toContain('class="hero-showcase"')
    expect(markup).toContain('Your AI creative team')
    expect(markup).toContain('Turn one winning video into your next')
    expect(markup).toContain('class="hero-phone"')
    expect(markup).toContain('narrial-mascot.png')
  })
})
