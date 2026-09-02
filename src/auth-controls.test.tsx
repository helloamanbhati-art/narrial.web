import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@clerk/react', () => ({
  Show: ({ children, when }: { children: ReactNode; when: string }) =>
    when === 'signed-out' ? children : null,
  SignInButton: ({ children }: { children: ReactNode }) => children,
  SignUpButton: ({ children }: { children: ReactNode }) => children,
  UserButton: () => null,
}))

import { Header } from './App'

describe('authentication controls', () => {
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
})
