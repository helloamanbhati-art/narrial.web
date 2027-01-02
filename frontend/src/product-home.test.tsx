import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { MobileNavigation, ProductHome, sidebarWheelStep, WorkspaceRail } from './ProductHome'
import { InstagramConnectionCard } from './InstagramConnectionCard'
import { InstagramProfileBuilder } from './InstagramProfileBuilder'
import { WhatsNewDialog } from './WhatsNewDialog'

describe('Narrial product home', () => {
  it('offers Website Connect in What’s new and reserves the setup shortcut for owners', () => {
    const home = renderToStaticMarkup(<ProductHome />)
    expect(home).toMatch(/<button type="button" aria-haspopup="dialog"><svg.*?<\/svg><span>What&#x27;s new<\/span>/)
    expect(home).not.toContain('id="whats-new-title"')

    const viewer = renderToStaticMarkup(<WhatsNewDialog onClose={() => {}} />)
    expect(viewer).toContain('Website Connect')
    expect(viewer).toContain('Instagram DMs')
    expect(viewer).toContain('/docs/catalog/connect-website/?from=dashboard')
    expect(viewer).not.toContain('value="connect"')
    const owner = renderToStaticMarkup(<WhatsNewDialog onClose={() => {}} onConnect={() => {}} />)
    expect(owner).toContain('value="connect">Connect website')
  })

  it('shows Disconnect to the owner and restores Connect Instagram after removal', () => {
    const workspace = { id: 'workspace', name: 'Narrial', role: 'OWNER' } as const
    const connection = {
      state: 'ACTIVE', externalAccountId: '17841400000000000', username: 'narrialai',
      grantedScopes: ['instagram_basic'], expiresAt: null, requiresReauthorization: false,
    }
    const props = { workspace, connection, state: 'ready', error: null, onConnect() {}, onDisconnect() {} } as const
    expect(renderToStaticMarkup(<InstagramConnectionCard {...props} />)).toContain('>Disconnect</button>')
    expect(renderToStaticMarkup(<InstagramConnectionCard {...props} workspace={{ ...workspace, role: 'OPERATOR' }} />))
      .not.toContain('>Disconnect</button>')
    expect(renderToStaticMarkup(<InstagramConnectionCard {...props} connection={null} />))
      .toContain('>Connect Instagram</button>')
    expect(renderToStaticMarkup(<InstagramConnectionCard {...props} error="Unable to disconnect Instagram." />))
      .toContain('role="alert">Unable to disconnect Instagram.')
  })

  it('waits for persisted data before reporting activity or connection status', () => {
    const markup = renderToStaticMarkup(<ProductHome />)

    expect(markup).toContain('aria-label="Narrial workspace"')
    expect(markup).toContain('aria-label="Workspace navigation"')
    expect(markup).toContain('href="/docs/?from=dashboard" target="_blank" rel="noopener"')
    expect(markup).toContain('Loading dashboard data')
    expect(markup).toContain('New automation')
    expect(markup).not.toContain('Connect Instagram')
    expect(markup).not.toContain('No account connected')
    expect(markup).not.toContain('No activity yet')
    expect(markup).not.toContain('0 min')
    expect(markup).not.toContain('No automations yet')
    expect(markup).not.toContain('Untitled 04.12.26')
    expect(markup).toContain('aria-pressed="true">7 days')
  })

  it('offers the support contacts and copy controls in a collapsed sidebar disclosure', () => {
    const markup = renderToStaticMarkup(<ProductHome />)
    expect(markup).toContain('aria-expanded="false" aria-controls="support-contacts"')
    expect(markup).toContain('id="support-contacts" hidden=""')
    expect(markup).toContain('href="https://www.instagram.com/narrialai/"')
    expect(markup).toContain('href="mailto:helloamanbhati@gmail.com"')
    expect(markup).toContain('aria-label="Copy email address"')
    expect(markup).toContain('href="https://wa.me/919358587006"')
    expect(markup).toContain('aria-label="Copy WhatsApp number"')
  })

  it('labels icon-only controls and loading state for assistive technology', () => {
    const markup = renderToStaticMarkup(<ProductHome />)

    expect(markup).toContain('aria-label="Close navigation"')
    expect(markup).not.toContain('Collapse sidebar')
    expect(markup).not.toContain('dash-collapse')
    expect(markup).toContain('aria-controls="workspace-sidebar"')
    expect(markup).toContain('role="separator"')
    expect(markup).toContain('aria-label="Resize sidebar"')
    expect(markup).toContain('role="status" aria-label="Loading dashboard data"')
  })

  it('keeps mobile workspace navigation accessible in automation editors', () => {
    const props = { page: 'chat-editor', expanded: false, onNavigate() {}, onToggle() {} } as const
    const markup = renderToStaticMarkup(<MobileNavigation {...props} />)
    expect(markup).toContain('aria-label="Mobile workspace navigation"')
    expect(markup).toMatch(/aria-current="page"[^>]*>.*?<span>Automations<\/span>/)
    expect(markup).toContain('aria-expanded="false" aria-label="Open menu"')
    expect(renderToStaticMarkup(<MobileNavigation {...props} expanded />))
      .toContain('aria-expanded="true" aria-label="Close menu"')
  })

  it('shrinks and expands with the wheel and leaves zoom shortcuts untouched', () => {
    const wheel = { deltaMode: 0, deltaX: 0, deltaY: 100, ctrlKey: false, metaKey: false }
    expect(sidebarWheelStep(wheel)).toBeLessThan(0)
    expect(sidebarWheelStep({ ...wheel, deltaY: -100 })).toBeGreaterThan(0)
    expect(sidebarWheelStep({ ...wheel, deltaX: 9, deltaY: 1 })).toBe(3)
    expect(sidebarWheelStep({ ...wheel, ctrlKey: true })).toBe(0)
    expect(sidebarWheelStep({ ...wheel, metaKey: true })).toBe(0)
  })

  it('shows AI Agents as coming soon and prevents navigation', () => {
    const markup = renderToStaticMarkup(<ProductHome />)

    expect(markup).toMatch(/<button class="is-coming-soon" type="button" disabled="" title="Coming soon">.*<span>AI Agents<\/span><b>Soon<\/b><\/button>/)
  })

  it('shows the signed-in user control so the account menu and logout are reachable', () => {
    const markup = renderToStaticMarkup(
      <ProductHome profile={<button type="button">Signed in as Asha</button>} />,
    )

    expect(markup).toContain('class="dash-user"')
    expect(markup).toContain('Signed in as Asha')
  })

  it('opens Settings independently of workspace loading and shows signed-in account data', () => {
    const markup = renderToStaticMarkup(<ProductHome initialPage="settings" account={{
      name: 'Asha Rao',
      email: 'asha@example.com',
      emailVerified: true,
      manage: () => {},
      signOut: async () => {},
    }} />)

    expect(markup).toMatch(/aria-current="page"[^>]*>.*?<span>Settings<\/span>/)
    expect(markup).toContain('<h2 id="settings-section-title">Profile</h2>')
    expect(markup).toContain('Asha Rao')
    expect(markup).toContain('asha@example.com')
    expect(markup).toContain('>Verified</span>')
    expect(markup).toContain('role="switch" aria-checked="true"')
    expect(markup).toContain('mailto:hello@narrial.com?subject=Narrial%20account%20deletion%20request')
  })

  it('shows a retryable Instagram callback failure in the connection card', () => {
    const markup = renderToStaticMarkup(
      <ProductHome initialError="Instagram could not be connected. Please try again. Reference: 604d82ad-aa7c-4062-87c3-d9504d49b621" />,
    )

    expect(markup).toContain('Instagram could not be connected. Please try again. Reference: 604d82ad-aa7c-4062-87c3-d9504d49b621')
    expect(markup).toContain('Connect Instagram')
  })

  it('uses the connected Instagram picture for the workspace icon', () => {
    const connection = {
      state: 'ACTIVE',
      externalAccountId: '17841400000000000',
      username: 'narrialai',
      profilePictureUrl: 'https://scontent.cdninstagram.com/avatar.jpg',
      grantedScopes: [],
      expiresAt: null,
      requiresReauthorization: false,
    }
    const markup = renderToStaticMarkup(<WorkspaceRail connection={connection} />)

    expect(markup).toContain('aria-label="Narrial workspace, Instagram @narrialai"')
    expect(markup).toContain(`src="${connection.profilePictureUrl}"`)
    expect(markup).toContain('class="dash-workspace-platform" aria-hidden="true"><img src="/instagram-logo.png"')
    expect(markup).not.toContain('/narrial-logo.png')
    const fallback = renderToStaticMarkup(<WorkspaceRail connection={{ ...connection, profilePictureUrl: null }} />)
    expect(fallback).toContain('src="/narrial-logo.png"')
  })

  it('shows account learning as step two and exposes the completed real profile', () => {
    const connection = {
      state: 'ACTIVE', externalAccountId: '17841400000000000', username: 'narrialai',
      grantedScopes: ['instagram_basic'], expiresAt: null, requiresReauthorization: false,
    }
    const loading = renderToStaticMarkup(
      <InstagramProfileBuilder connection={connection} profile={null} state="loading" error={null} onRetry={() => {}} />,
    )
    expect(loading).toContain('2/5')
    expect(loading).toContain('Narrial AI is learning @narrialai')
    expect(loading).toContain('aria-busy="true"')

    const profile = {
      username: 'narrialai', name: 'Narrial AI', biography: 'AI for customer conversations.',
      website: 'https://narrial.in/', profilePictureUrl: null, followersCount: 12400, followsCount: 81,
      mediaCount: 220, contentSampleSize: 1,
      analyzedAt: '2026-12-25T00:00:00.000Z',
    }
    const ready = renderToStaticMarkup(
      <InstagramProfileBuilder connection={connection} profile={profile} state="ready" error={null} onRetry={() => {}} />,
    )
    expect(ready).toContain('Your @narrialai profile is ready')
    expect(ready).toContain('AI for customer conversations.')
    expect(ready).toContain('Content learned')
    expect(ready).toContain('Visit connected website')
  })
})
