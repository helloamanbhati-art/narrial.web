import { Archive, ArrowLeft, ArrowRight, BriefcaseBusiness, Camera, ChartNoAxesCombined, Check, ChevronDown, CirclePlus, EllipsisVertical, Heart, House, ImageIcon, Menu, MessageCircle, Mic, Phone, Plus, RotateCcw, Search, Send, Settings, Smile, SquarePen, Store, Tag, UsersRound, Video, WandSparkles, X } from 'lucide-react'
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from 'framer-motion'
import { Show, SignInButton, SignUpButton, UserButton, useAuth, useClerk, useUser } from '@clerk/react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import reelTile from './assets/reel-tile.png'
import reelAd from './assets/instagram-reel-ad.png'
import generatedInstagram from './assets/generated-instagram-reel.png'
import { LegalPage } from './LegalPage'
import { getLegalRoute } from './legal-route'
import { isOutboundWorkflowStage, nextWorkflowStage, stageDuration, workflowAnnouncement, workflowStatus, type WorkflowStage } from './workflow'
import { commerceAnnouncement, commerceStageDuration, nextCommerceStage, type CommerceStage } from './commerce-workflow'
import { getReplyTypingDelay, getVisibleReply, MESSAGE_START_DELAY_MS, REPLY_SETTLE_DELAY_MS, REPLY_START_DELAY_MS } from './reply-animation'
import { broadcastAnnouncement, broadcastStageDuration, nextBroadcastStage, type BroadcastStage } from './broadcast-workflow'
import { ProductHome } from './ProductHome'
import { getInstagramCallbackError } from './instagram-callback-result'
import { rememberInstagramConnection } from './connection-intent'

function SignedInProductHome() {
  const { getToken } = useAuth()
  const { user } = useUser()
  const clerk = useClerk()
  const search = typeof window === 'undefined' ? '' : window.location.search
  return <ProductHome profile={<UserButton showName />} account={{
    name: user?.fullName ?? undefined,
    email: user?.primaryEmailAddress?.emailAddress,
    emailVerified: user?.primaryEmailAddress?.verification?.status === 'verified',
    manage: () => clerk.openUserProfile(),
    signOut: () => clerk.signOut(),
  }}
    initialError={getInstagramCallbackError(search)} getToken={getToken} />
}

const team = {
  left: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=240&q=85',
  right: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=180&q=85',
}

const coreTeam = [
  ['https://images.unsplash.com/photo-1531123897727-8f129e1688ce?auto=format&fit=crop&w=360&q=85', 'People operations specialist'],
  ['https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=360&q=85', 'Product manager'],
  ['https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=360&q=85', 'HR manager'],
  ['https://images.unsplash.com/photo-1521119989659-a83eee488004?auto=format&fit=crop&w=360&q=85', 'Creative team member'],
  ['https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=360&q=85', 'Engineering manager'],
  ['https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=360&q=85', 'Talent partner'],
] as const

const integrations = [
  { name: 'Instagram', detail: 'Turn comments and DMs into qualified conversations', icon: '/instagram-logo.png' },
  { name: 'WhatsApp', detail: 'Respond to every customer from one intelligent inbox', icon: '/whatsapp-logo.svg' },
] as const

const coreAccounts = [
  [coreTeam[0][0], '/whatsapp-logo.svg', 'WhatsApp account'],
  [coreTeam[1][0], '/instagram-logo.png', 'Instagram account'],
  [coreTeam[2][0], '/whatsapp-logo.svg', 'WhatsApp account'],
  [coreTeam[3][0], '/instagram-logo.png', 'Instagram account'],
  [coreTeam[4][0], '/instagram-logo.png', 'Instagram account'],
  [coreTeam[5][0], '/whatsapp-logo.svg', 'WhatsApp account'],
] as const

const requestDemoHref = 'mailto:contect@narial.in?subject=Yes%2C%20I%20want%20Narrial%20AI&body=Notify%20me%20when%20Narrial%20AI%20is%20ready.'

function Brand() {
  return <a className="brand" href="#top" aria-label="Narrial home"><span className="brand-logo"><img src="/narrial-logo.png" alt="" /></span>Narrial</a>
}

export function LoginChoices({ onClose }: { onClose: () => void }) {
  const providers = [
    { name: 'Instagram', icon: 'instagram' },
    { name: 'Facebook', icon: 'facebook' },
    { name: 'WhatsApp', icon: 'whatsapp' },
  ] as const

  const dialog = <div className="login-overlay" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <div className="login-backdrop-art" aria-hidden="true">
      <span className="login-orbit login-orbit--one" />
      <span className="login-orbit login-orbit--two" />
      <span className="login-glow" />
    </div>
    <section className="login-dialog" role="dialog" aria-modal="true" aria-labelledby="login-title">
      <button className="login-close" type="button" aria-label="Close login options" onClick={onClose}><X /></button>
      <span className="login-mark"><img src="/narrial-logo.png" alt="" /></span>
      <p className="login-step">1 / 3</p>
      <h2 id="login-title">Connect your business account</h2>
      <p className="login-intro">Choose where you want Narrial to manage customer conversations.</p>
      <div className="login-providers">
        {providers.map((provider, index) => <SignInButton mode="modal" key={provider.name}>
          <button className={`login-provider${index === 0 ? ' is-primary' : ''}`} type="button" onClick={() => provider.name === 'Instagram' && rememberInstagramConnection()}>
            <ProviderIcon name={provider.icon} />
            <span>Continue with {provider.name}</span>
            <ArrowRight aria-hidden="true" />
          </button>
        </SignInButton>)}
      </div>
      <p className="login-security"><svg className="login-security-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg><span>Your account stays safe and secure.</span></p>
    </section>
  </div>

  return typeof document === 'undefined' ? dialog : createPortal(dialog, document.body)
}

function ProviderIcon({ name }: { name: 'instagram' | 'facebook' | 'whatsapp' }) {
  if (name === 'instagram') return <svg className="login-provider-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.4" cy="6.6" r="1" fill="currentColor" stroke="none"/></svg>
  if (name === 'facebook') return <svg className="login-provider-icon" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M13.6 21v-8h2.8l.4-3.1h-3.2v-2c0-.9.3-1.5 1.6-1.5H17V3.6c-.8-.1-1.6-.2-2.4-.2-2.4 0-4.1 1.5-4.1 4.2v2.3H7.8V13h2.7v8h3.1Z"/></svg>
  return <svg className="login-provider-icon" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M12 2.5a9.4 9.4 0 0 0-8.1 14.2L2.5 22l5.5-1.4A9.5 9.5 0 1 0 12 2.5Zm0 17.1c-1.4 0-2.7-.4-3.9-1l-.4-.2-3.2.8.9-3.1-.2-.4A7.6 7.6 0 1 1 12 19.6Zm4.2-5.7c-.2-.1-1.4-.7-1.6-.8-.2-.1-.4-.1-.6.1l-.7.9c-.2.2-.3.2-.6.1-1.5-.7-2.5-1.4-3.5-3-.3-.5.3-.5.8-1.6.1-.2 0-.4 0-.5l-.7-1.7c-.2-.4-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.2.3-.9.9-.9 2.2s.9 2.5 1.1 2.7c.1.2 1.9 2.9 4.6 4 .6.3 1.1.4 1.5.5.6.2 1.2.2 1.7.1.5-.1 1.4-.6 1.6-1.1.2-.6.2-1 .2-1.1-.1-.2-.3-.3-.5-.4Z"/></svg>
}

export function Header() {
  const [showLoginChoices, setShowLoginChoices] = useState(false)
  return <motion.header className="site-header" initial={{ opacity: 0, y: -18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .55 }}>
    <Brand />
    <div className="header-actions">
      <Show when="signed-out">
        <button className="sign-in" type="button" onClick={() => setShowLoginChoices(true)}>Log in</button>
        <SignUpButton mode="modal"><button className="sign-in" type="button">Sign up</button></SignUpButton>
      </Show>
      <Show when="signed-in"><UserButton /></Show>
      <a className="demo demo--dark request-demo" href={requestDemoHref}>Request a Demo</a>
    </div>
    <Show when="signed-out">
      <div className="mobile-header-auth">
        <SignUpButton mode="modal"><button className="mobile-header-signup" type="button">Sign up</button></SignUpButton>
      </div>
    </Show>
    <Show when="signed-in">
      <div className="mobile-header-profile"><UserButton /></div>
    </Show>
    <details className="mobile-menu">
      <summary className="menu-button" aria-label="Open navigation"><Menu /></summary>
      <nav className="mobile-menu-panel" aria-label="Mobile navigation">
        <Show when="signed-out">
          <button className="mobile-auth-action" type="button" onClick={() => setShowLoginChoices(true)}>Log in</button>
        </Show>
        <a className="mobile-request-demo" href={requestDemoHref}>Request a Demo</a>
      </nav>
    </details>
    {showLoginChoices && <LoginChoices onClose={() => setShowLoginChoices(false)} />}
  </motion.header>
}

function Network({ stage }: { stage: WorkflowStage }) {
  const outbound=isOutboundWorkflowStage(stage)
  const inboundPaths=['M29.5 60H153','M69 31H97L118 60H153','M81.5 84H111L118 60H153']
  const outboundPaths=['M153 60H29.5','M153 60H118L97 31H69','M153 60H118L111 84H81.5']
  const paths=outbound?outboundPaths:inboundPaths
  return <div className="network" aria-hidden="true"><svg viewBox="0 0 153 105" preserveAspectRatio="none">
    <motion.path className={`network-track ${outbound?'is-outbound':''}`} d="M29.5 60H153M69 31H97L118 60M81.5 84H111L118 60" initial={{opacity:0}} animate={{opacity:1}} transition={{duration:.45,ease:'easeOut'}} />
    {paths.map((path, stream) => <g className={`data-stream ${outbound?'data-stream--outbound':''}`} key={path}>
      {[0, 1, 2].map(dot => <circle className={`data-particle data-particle--${stream + 1}`} r={dot === 0 ? .8 : .55} key={dot}>
        <animateMotion path={path} dur={outbound?`${1.65+stream*.14}s`:`${3.3 + stream * .25}s`} begin={`${stream * -.38 - dot * .7}s`} repeatCount="indefinite" />
      </circle>)}
    </g>)}
  </svg></div>
}

function SocialIcon({ name }: { name: 'instagram' | 'whatsapp' }) {
  if (name === 'instagram') return <svg viewBox="0 0 48 48" aria-hidden="true"><rect x="8" y="8" width="32" height="32" rx="10"/><circle cx="24" cy="24" r="8"/><circle className="social-icon-dot" cx="34" cy="14" r="2.5"/></svg>
  return <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 7a16 16 0 0 0-13.8 24L8 40l9.2-2.1A16 16 0 1 0 24 7Z"/><path d="M18.2 15.8c.4-.8.8-.8 1.3-.8h.9c.3 0 .7.1.9.7l1.6 3.8c.2.5.1.9-.2 1.3l-1.2 1.5c-.3.3-.2.7 0 1 1.2 2.1 3 3.9 5.2 5.1.4.2.7.2 1-.1l1.7-2c.3-.4.8-.5 1.2-.3l3.6 1.7c.5.2.8.4.8.8 0 4-3 5.2-5.2 5.2-5.1 0-13-6.7-13-13.5 0-1.5.4-3 1.4-4.4Z"/></svg>
}

const workflowOrder: WorkflowStage[] = ['idle','cursor-entering','instagram-hover','instagram-click','reel-opening','reel-selected','transferring','receiving','analyzing','dna-extracting','dna-ready','learning','next-generation','generating','content-ready','publishing','published','collecting-performance','complete','resetting']
const stageAtLeast = (stage: WorkflowStage, target: WorkflowStage) => workflowOrder.indexOf(stage) >= workflowOrder.indexOf(target)
const stageBetween = (stage: WorkflowStage, from: WorkflowStage, to: WorkflowStage) => stageAtLeast(stage,from) && workflowOrder.indexOf(stage) <= workflowOrder.indexOf(to)

function CustomCursor({ stage }: { stage: WorkflowStage }) {
  const visible = ['cursor-entering','instagram-hover','instagram-click','reel-opening','reel-selected','transferring'].includes(stage)
  const overReel = ['reel-opening','reel-selected'].includes(stage)
  const transferring = stage === 'transferring'
  return <motion.div className="workflow-cursor" aria-hidden="true" animate={{
    opacity:visible?1:0,
    left:transferring?'91%':overReel?'73%':'53%',
    top:transferring?'55%':overReel?'44%':'78%',
    scale:['instagram-click','reel-selected'].includes(stage)?.8:1,
  }} transition={{duration:stage==='cursor-entering'?.85:.5,ease:[.22,1,.36,1]}}>
    <svg viewBox="0 0 28 34"><path d="M3 2v25l6.4-6.1 4.4 10 5-2.2-4.3-9.6h9z"/></svg>
  </motion.div>
}

function InstagramReelPreview({ stage, close }: { stage: WorkflowStage, close: () => void }) {
  const shown = stageBetween(stage,'reel-opening','receiving')
  return <AnimatePresence>{shown && <motion.div className={`reel-preview ${stage==='reel-selected'?'is-selected':''}`}
    initial={{opacity:0,scale:.78,x:-24,y:16}} animate={{opacity:stage==='transferring'?.72:1,scale:1,x:0,y:0}} exit={{opacity:0,scale:.92,x:-10,y:6,transition:{duration:.25}}}
    transition={{type:'spring',stiffness:190,damping:22,mass:.85}}>
    <div className="reel-preview-bar" aria-hidden="true">
      <span className="reel-avatar" />
      <span className="reel-account">@serpentstories</span>
      <span className="reel-more">•••</span>
    </div>
    <div className="reel-screen">
      <img src={reelAd} alt="Snake character Reel advertisement selected for Narrial analysis"/>
      <span className="reel-label">REEL</span>
    </div>
    <button className="reel-close" onClick={close} aria-label="Close Reel preview"><X/></button>
    {stage==='reel-selected'&&<span className="selected-badge"><ImageIcon/> Visual selected</span>}
  </motion.div>}</AnimatePresence>
}

function TransferVisual({ stage }: { stage: WorkflowStage }) {
  return <AnimatePresence>{stage==='transferring'&&<motion.div className="transfer-visual" aria-hidden="true"
    initial={{left:'72%',top:'36%',scale:1,opacity:0}} animate={{left:'96%',top:'50%',scale:.28,opacity:1}} exit={{left:'99%',top:'53%',scale:.08,opacity:0}}
    transition={{duration:1.3,ease:[.3,.75,.25,1]}}><img src={reelAd} alt=""/><span><ImageIcon/></span></motion.div>}</AnimatePresence>
}

function NarrialAnalyzer({ stage }: { stage: WorkflowStage }) {
  const analyzing=stage==='analyzing'
  const status=workflowStatus(stage)
  const processing=Boolean(status)&&!['published','complete'].includes(stage)
  const checked=['content-ready','published','complete'].includes(stage)
  return <motion.div className={`visual tile narrial-endpoint-tile narrial-analyzer ${analyzing?'is-analyzing':''} ${processing?'is-processing':''} ${checked?'is-complete':''}`}
    initial={{opacity:0,scale:.55}} whileInView={{opacity:1}} animate={{scale:processing?1.07:1}} transition={{type:'spring',stiffness:100}}>
    <svg className="narrial-logo-mark" viewBox="0 0 1280 1280" role="img" aria-label="Narrial AI"><image href="/narrial-logo.png" width="1280" height="1280" preserveAspectRatio="xMidYMid meet"/></svg>
    {analyzing&&<span className="analyzer-visual"><img src={reelAd} alt=""/><i className="scan-beam"/><i className="focus-point fp-a"/><i className="focus-point fp-b"/></span>}
    {checked&&<span className="complete-check"><Check/></span>}
    {status&&<b className={`analysis-label ${processing?'is-processing':''}`}>{processing&&<i/>}{status}</b>}
  </motion.div>
}

function PlatformPublisher({ stage }: { stage: WorkflowStage }) {
  const visible=stage==='publishing'||stage==='published'
  const done=stage==='published'
  const destinations=[
    {name:'instagram',image:generatedInstagram,left:'50%',top:'76%',delay:.3},
    {name:'whatsapp',image:generatedInstagram,left:'24%',top:'31%',delay:1.25},
  ] as const
  return <AnimatePresence>{visible&&<motion.section className="cursor-publisher" aria-label="Cursor sharing the improved Reel to Instagram and WhatsApp" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}>
    <div className="paste-source generated-content-stack" aria-label="Three new videos created by Narrial">{destinations.map((item,index)=><img src={item.image} alt="" style={{'--stack-index':index} as React.CSSProperties} key={item.name}/>) }<span><WandSparkles/> 3 NEW REELS</span></div>
    {destinations.map(item=><motion.div className={`pasted-reel pasted-reel--${item.name}`} key={item.name}
      initial={{left:'91%',top:'49%',scale:.24,opacity:0}} animate={{left:item.left,top:item.top,scale:done?.62:.55,opacity:1}}
      transition={{delay:done?0:item.delay,duration:.72,ease:[.22,1,.36,1]}}>
      <img src={item.image} alt=""/><span className={`mini-social mini-social--${item.name}`}><SocialIcon name={item.name}/></span><b>{done?<><Check/> Posted</>:'Paste'}</b>
    </motion.div>)}
    {!done&&<motion.div className="posting-cursor" aria-hidden="true" initial={{left:'92%',top:'53%',opacity:0}}
      animate={{left:['92%','92%','51%','51%','43%','43%','15%'],top:['53%','49%','77%','77%','24%','24%','52%'],opacity:[0,1,1,1,1,1,1],scale:[1,.82,1,.8,1,.8,1]}}
      transition={{duration:3.05,times:[0,.06,.28,.34,.58,.64,1],ease:'easeInOut'}}>
      <svg viewBox="0 0 28 34"><path d="M3 2v25l6.4-6.1 4.4 10 5-2.2-4.3-9.6h9z"/></svg><span>POST</span>
    </motion.div>}
    <motion.div className="publishing-message" initial={{opacity:0,y:6}} animate={{opacity:1,y:0}}><Send/>{done?'New Reel posted everywhere':'Cursor is posting the new Reel'}</motion.div>
  </motion.section>}</AnimatePresence>
}


function HeroArt() {
  const reduced=useReducedMotion()
  const [stage,setStage]=useState<WorkflowStage>('idle')
  const [ready,setReady]=useState(false)
  const [hovered,setHovered]=useState(false)
  const [hidden,setHidden]=useState(false)
  const [manual,setManual]=useState(false)
  const paused=hidden||(hovered&&!manual)
  useEffect(()=>{const image=new Image();image.src=reelAd;image.onload=()=>setReady(true)},[])
  useEffect(()=>{const change=()=>setHidden(document.hidden);document.addEventListener('visibilitychange',change);return()=>document.removeEventListener('visibilitychange',change)},[])
  useEffect(()=>{
    if(!ready||paused)return
    if(reduced){setStage('complete');return}
    const timer=window.setTimeout(()=>setStage(current=>{const next=nextWorkflowStage(current);if(next==='idle')setManual(false);return next}),stageDuration[stage])
    return()=>window.clearTimeout(timer)
  },[stage,ready,paused,reduced])
  useEffect(()=>{const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'){setManual(false);setStage('resetting')}};addEventListener('keydown',escape);return()=>removeEventListener('keydown',escape)},[])
  const start=()=>{setManual(true);setStage('instagram-click')}
  const active=stageAtLeast(stage,'reel-opening')&&!['complete','resetting'].includes(stage)
  const outbound=isOutboundWorkflowStage(stage)
  return <motion.div className={`hero-art hero-workflow ${active?'workflow-active':''} ${outbound?'workflow-publishing':''}`} initial={{opacity:0}} whileInView={{opacity:1}} viewport={{once:false,amount:.2}} transition={{duration:.8,delay:.1}}
    onMouseEnter={()=>setHovered(true)} onMouseLeave={()=>setHovered(false)} onFocusCapture={()=>setHovered(true)} onBlurCapture={()=>setHovered(false)}>
    <Network stage={stage}/>
    <div className="visual tile shorts-reference-tile portrait--left secondary-source"><img src="/whatsapp-logo.svg" alt="WhatsApp"/></div>
    <motion.div className="visual tile facebook-reference-tile tile--idea secondary-source" initial={{opacity:0,scale:.4}} whileInView={{opacity:1,scale:1}}><img src="/instagram-logo.png" alt="Instagram"/></motion.div>
    <motion.button type="button" className="visual tile instagram-reference-tile tile--people instagram-trigger" aria-label="Open Instagram Reel and send it to Narrial AI for analysis" onClick={start}
      animate={{scale:stage==='instagram-hover'?1.04:stage==='instagram-click'?.96:1}} transition={{type:'spring',stiffness:260,damping:17}}><img src="/instagram-logo.png" alt=""/>{stage==='instagram-click'&&<i className="click-ripple"/>}</motion.button>
    <NarrialAnalyzer stage={stage}/><InstagramReelPreview stage={stage} close={()=>setStage('resetting')}/><TransferVisual stage={stage}/><CustomCursor stage={stage}/>
    <PlatformPublisher stage={stage}/>
    <button className="workflow-replay" onClick={start} aria-label="Replay Instagram to Narrial workflow"><RotateCcw/> Replay</button>
    <span className="sr-only" aria-live="polite">{workflowAnnouncement(stage)}</span>
  </motion.div>
}

const commerceOrder: CommerceStage[] = ['idle','photo-received','request-received','searching-instagram','searching-website','variants-ready','variant-selected','product-found','complete']
const commerceAtLeast = (stage: CommerceStage, target: CommerceStage) => commerceOrder.indexOf(stage) >= commerceOrder.indexOf(target)

const commentPreview = [
  { avatar: '/avatars/star-lover.webp', name: 'star_lover', age: '1w', text: 'Prize please', likes: 3, tone: 'rose' },
  { avatar: '/avatars/shoe-stylesn.webp', name: 'shoe.stylesn_price', displayName: 'shoe.stylesn', age: '1w · Author', text: 'Hi! This product is priced at ₹999. We’ve sent the available designs, colours, and sizes to your DM. To place an order or ask a question, message us or call 8967453456. 😊', likes: 0, tone: 'author', reply: true },
  { avatar: '/avatars/rajdhani-tiles.webp', name: 'rajdhani_tiles', age: '1w', text: 'Location?', likes: 5, tone: 'orange' },
  { avatar: '/avatars/shoe-stylesn.webp', name: 'shoe.stylesn_location', displayName: 'shoe.stylesn', age: '1w · Author', text: 'Thank you for your interest! ✨ We’ve shared our store location and some of our latest arrivals via DM. For further assistance, call or WhatsApp us at 8967453456. 💌', likes: 0, tone: 'author', reply: true },
  { avatar: '/avatars/seo-yi-kim.webp', name: 'seo_yi_kim', age: '2d', text: 'Do you have any other colour in this variant?', likes: 1, tone: 'violet' },
  { avatar: '/avatars/shoe-stylesn.webp', name: 'shoe.stylesn_colour', displayName: 'shoe.stylesn', age: '2d · Author', text: 'Yes! We have more colours available. We’ve sent all the options to your DM. 🎨', likes: 0, tone: 'author', reply: true },
  { avatar: '/avatars/priya-dhillon.webp', name: '_its_priyadhillon1520', age: '1w', text: 'COD available?', likes: 1, tone: 'blue' },
  { avatar: '/avatars/shoe-stylesn.webp', name: 'shoe.stylesn_cod', displayName: 'shoe.stylesn', age: '1w · Author', text: 'Yes, cash on delivery is available. We’ve shared the ordering details in your DM. 📦', likes: 0, tone: 'author', reply: true },
  { avatar: '/avatars/akira-singh.webp', name: 'akirasingh1663', age: '1w', text: 'Can you send me the product link?', likes: 1, tone: 'sunset' },
  { avatar: '/avatars/shoe-stylesn.webp', name: 'shoe.stylesn_link', displayName: 'shoe.stylesn', age: '1w · Author', text: 'Absolutely! We’ve sent the direct product link to your DM. 🔗', likes: 0, tone: 'author', reply: true },
  { avatar: '/avatars/mahi-647.webp', name: 'mahi__647', age: '3d', text: 'How many days does delivery take?', likes: 2, tone: 'pink' },
  { avatar: '/avatars/shoe-stylesn.webp', name: 'shoe.stylesn_delivery', displayName: 'shoe.stylesn', age: '3d · Author', text: 'Delivery usually takes 3–5 working days. We’ve shared tracking details in your DM. 🚚', likes: 0, tone: 'author', reply: true },
  { avatar: '/avatars/rajdhani-tiles.webp', name: 'styleby_ria', age: '4d', text: 'Is size 7 available?', likes: 4, tone: 'orange' },
  { avatar: '/avatars/shoe-stylesn.webp', name: 'shoe.stylesn_size', displayName: 'shoe.stylesn', age: '4d · Author', text: 'Yes, size 7 is in stock! We’ve sent the size guide and order link to your DM. ✅', likes: 0, tone: 'author', reply: true },
]

export const commentInboxPreview = [
  { avatar: '/avatars/star-lover.webp', name: 'star_lover', question: 'Prize please', topic: 'Price and designs', answer: 'This product is ₹999. I’ve sent the designs, colours, and available sizes.' },
  { avatar: '/avatars/rajdhani-tiles.webp', name: 'rajdhani_tiles', question: 'Location?', topic: 'Store location', answer: 'I’ve shared our store location and some of our latest arrivals.' },
  { avatar: '/avatars/seo-yi-kim.webp', name: 'seo_yi_kim', question: 'Do you have any other colour in this variant?', topic: 'Available colours', answer: 'Yes! I’ve sent all available colour options for this variant.' },
  { avatar: '/avatars/priya-dhillon.webp', name: '_its_priyadhillon1520', question: 'COD available?', topic: 'Cash on delivery', answer: 'Yes, cash on delivery is available. I’ve shared the ordering details.' },
  { avatar: '/avatars/akira-singh.webp', name: 'akirasingh1663', question: 'Can you send me the product link?', topic: 'Product link', answer: 'Absolutely! I’ve sent the direct product link.' },
  { avatar: '/avatars/mahi-647.webp', name: 'mahi__647', question: 'How many days does delivery take?', topic: 'Delivery time', answer: 'Delivery takes 3–5 working days. Tracking details will be shared.' },
  { avatar: '/avatars/rajdhani-tiles.webp', name: 'styleby_ria', question: 'Is size 7 available?', topic: 'Size availability', answer: 'Yes, size 7 is in stock. I’ve sent the size guide and order link.' },
] as const

function CommentsHeroArt() {
  const reduced = useReducedMotion()
  const [currentIndex, setCurrentIndex] = useState(0)
  const [typedReplyCharacters, setTypedReplyCharacters] = useState(0)
  const [typedMessageCharacters, setTypedMessageCharacters] = useState(0)
  const [messageStep, setMessageStep] = useState(0)
  const [phase, setPhase] = useState<'comments' | 'messages'>('comments')
  const commentsListRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (reduced) {
      setCurrentIndex(commentPreview.length - 1)
      setMessageStep(commentInboxPreview.length * 2 - 1)
      setPhase('messages')
      return
    }
    if (phase !== 'comments') return
    const finalComment = commentPreview.length - 1
    const currentComment = commentPreview[currentIndex]
    if (currentComment.reply && typedReplyCharacters < currentComment.text.length) {
      const delay = typedReplyCharacters === 0
        ? REPLY_START_DELAY_MS
        : getReplyTypingDelay(currentComment.text[typedReplyCharacters - 1])
      const typingTimer = window.setTimeout(
        () => setTypedReplyCharacters(length => length + 1),
        delay,
      )
      return () => window.clearTimeout(typingTimer)
    }
    const delay = currentIndex === finalComment ? 1800 : currentComment.reply ? REPLY_SETTLE_DELAY_MS : 850
    const timer = window.setTimeout(() => {
      if (currentIndex === finalComment) {
        setMessageStep(0)
        setPhase('messages')
      } else {
        setTypedReplyCharacters(0)
        setCurrentIndex(index => index + 1)
      }
    }, delay)
    return () => window.clearTimeout(timer)
  }, [currentIndex, phase, reduced, typedReplyCharacters])

  useEffect(() => {
    if (reduced || phase !== 'messages') return
    const finalStep = commentInboxPreview.length * 2 - 1
    const isTypingAnswer = messageStep % 2 === 0
    const currentMessage = commentInboxPreview[Math.floor(messageStep / 2)]
    if (isTypingAnswer && typedMessageCharacters < currentMessage.answer.length) {
      const delay = typedMessageCharacters === 0
        ? MESSAGE_START_DELAY_MS
        : getReplyTypingDelay(currentMessage.answer[typedMessageCharacters - 1])
      const typingTimer = window.setTimeout(
        () => setTypedMessageCharacters(length => length + 1),
        delay,
      )
      return () => window.clearTimeout(typingTimer)
    }
    const delay = messageStep === finalStep ? 3200 : isTypingAnswer ? REPLY_SETTLE_DELAY_MS : 1350
    const timer = window.setTimeout(() => {
      if (messageStep === finalStep) {
        setCurrentIndex(0)
        setTypedMessageCharacters(0)
        setPhase('comments')
      } else {
        if (isTypingAnswer) setTypedMessageCharacters(0)
        setMessageStep(step => step + 1)
      }
    }, delay)
    return () => window.clearTimeout(timer)
  }, [messageStep, phase, reduced, typedMessageCharacters])

  useEffect(() => {
    const list = commentsListRef.current
    if (!list || phase !== 'messages') return
    list.scrollTo({ top: list.scrollHeight, behavior: reduced ? 'auto' : 'smooth' })
  }, [messageStep, phase, reduced])

  useEffect(() => {
    if (phase !== 'comments') return
    const list = commentsListRef.current
    if (!list) return
    list.scrollTo({ top: list.scrollHeight, behavior: reduced ? 'auto' : 'smooth' })
  }, [currentIndex, phase, reduced])

  return <motion.div className="mobile-demo comments-demo" initial={{opacity:0,y:34,rotate:-1}} animate={{opacity:1,y:0,rotate:0}} transition={{duration:.7,ease:[.22,1,.36,1]}}>
    <div className={`mobile-demo-shell comments-shell comments-shell--${phase}`} aria-label="Customer message inbox" data-phase={phase} data-video-sequence="comments-to-messages">
      {phase==='comments' ? <header className="comments-header"><strong>Comments</strong></header> : <header className="inbox-header">
        <span className="inbox-header-tools" aria-hidden="true"><BriefcaseBusiness/><ChartNoAxesCombined/></span>
        <strong>shoe.stylesn <ChevronDown/></strong>
        <span className="inbox-header-tools" aria-hidden="true"><Menu/><SquarePen/></span>
      </header>}
      <AnimatePresence mode="wait" initial={false}>
        {phase==='comments' ? <motion.div className="comments-view" key="comments" initial={{opacity:0,x:-12}} animate={{opacity:1,x:0}} exit={{opacity:0,x:-16}} transition={{duration:.32}}>
          <div className="comments-list" ref={commentsListRef} role="feed" aria-live="polite" aria-label="Customer questions and owner replies" data-autoscroll="true">
            <div className="comments-track">
            {commentPreview.map((comment, index) => <motion.article className={`comment-row${comment.reply?' is-reply':''} ${index<=currentIndex?'is-visible':'is-pending'}${index===currentIndex?' is-current':''}`} key={comment.name}
              aria-hidden={index>currentIndex} aria-posinset={index+1} aria-setsize={commentPreview.length}
              initial={false} animate={{opacity:index<=currentIndex?1:0,y:index<=currentIndex?0:12}} transition={{duration:.42,ease:[.22,1,.36,1]}}>
              <span className={`comment-avatar comment-avatar--${comment.tone}`} aria-hidden="true"><img className="comment-avatar-image" src={comment.avatar} alt="" /></span>
              <div className="comment-copy"><p><strong>{comment.displayName ?? comment.name}</strong><time>{comment.age}</time>{!comment.reply&&<b>❤</b>}</p><span>{comment.reply && index===currentIndex && !reduced ? getVisibleReply(comment.text, typedReplyCharacters) : comment.text}{comment.reply && index===currentIndex && !reduced && typedReplyCharacters>0 && typedReplyCharacters<comment.text.length && <i className="reply-caret" aria-hidden="true"/>}</span><small>Reply {comment.text.length>10&&' · See translation'}</small></div>
              <span className="comment-like" aria-label={`${comment.likes} likes`}><Heart/>{comment.likes>0&&<small>{comment.likes}</small>}</span>
            </motion.article>)}
            </div>
          </div>
          <div className="comment-reactions" aria-hidden="true"><span>❤️</span><span>🙌</span><span>🔥</span><span>👏</span><span>🥲</span><span>😍</span><span>😮</span><span>😂</span></div>
          <div className="comment-composer"><span className="comment-me" aria-hidden="true">N</span><span>Add a comment…</span><ImageIcon/><b>GIF</b></div>
        </motion.div> : <motion.section className="messages-view" key="messages" aria-label="Answered customer messages" initial={{opacity:0,x:18}} animate={{opacity:1,x:0}} exit={{opacity:0,x:18}} transition={{duration:.38,ease:[.22,1,.36,1]}}>
          <div className="inbox-notes" aria-label="Instagram notes">
            <div><span className="note-bubble">Replying…</span><span className="note-avatar note-avatar--owner"><img src="/avatars/shoe-stylesn.webp" alt=""/></span><b>Your note</b><small>AI replies active</small></div>
            <div><span className="note-avatar note-avatar--narrial"><img src="/narrial-logo.png" alt=""/></span><b>Narrial AI</b><small>7 answered</small></div>
          </div>
          <nav className="inbox-tabs" aria-label="Message inbox filters"><b>All</b><span>Primary</span><span>General</span><span>Requests</span></nav>
          <div className="message-thread-list" ref={commentsListRef} data-realtime="true" aria-live="polite">
            {commentInboxPreview.map((message,index)=>{
              const visible = messageStep >= index * 2
              const answered = messageStep >= index * 2 + 1
              const active = visible && !answered
              const typingStarted = active && typedMessageCharacters > 0
              const displayedAnswer = answered ? message.answer : getVisibleReply(message.answer, typedMessageCharacters)
              return <motion.article className={`message-thread${visible?' is-visible':' is-waiting'}${active?' is-active':''}`} key={message.name} aria-hidden={!visible} initial={false} animate={{opacity:visible?1:0,y:visible?0:10}} transition={{duration:.32}}>
              <img src={message.avatar} alt=""/>
              <div><p><strong>{message.name}</strong></p><b>{message.question}</b>
                <span className={`message-typing${active&&!typingStarted?' is-visible':''}`} aria-hidden={!active||typingStarted}><i/><i/><i/> Narrial is typing</span>
                <span className={`message-answer${answered||typingStarted?' is-visible':''}`} aria-hidden={!answered&&!typingStarted}><em>You:</em> {displayedAnswer}{typingStarted && typedMessageCharacters<message.answer.length && <i className="reply-caret" aria-hidden="true"/>}</span>
              </div>
            </motion.article>})}
          </div>
          <nav className="inbox-bottom-nav" aria-label="Instagram navigation"><House/><SquarePen/><Send/><Search/><span><img src="/avatars/shoe-stylesn.webp" alt="Profile"/></span></nav>
        </motion.section>}
      </AnimatePresence>
    </div>
  </motion.div>
}

function CommerceHeroArt({ initialStage, label }: { initialStage: CommerceStage; label: string }) {
  const reduced = useReducedMotion()
  const [stage, setStage] = useState<CommerceStage>(initialStage)

  useEffect(() => {
    if (reduced) { setStage('product-found'); return }
    const timer = window.setTimeout(() => setStage(nextCommerceStage(stage)), commerceStageDuration[stage])
    return () => window.clearTimeout(timer)
  }, [reduced, stage])

  const restart = () => setStage('photo-received')
  const resultsVisible = commerceAtLeast(stage, 'variants-ready')
  const selected = commerceAtLeast(stage, 'variant-selected')
  const productReady = commerceAtLeast(stage, 'product-found')
  const variants = [
    { name: 'Coral', tone: 'coral', source: 'Instagram' },
    { name: 'Ocean', tone: 'ocean', source: 'Website' },
    { name: 'Violet', tone: 'violet', source: 'Instagram' },
    { name: 'Emerald', tone: 'emerald', source: 'Website' },
  ]

  return <motion.div className="mobile-demo" initial={{opacity:0,y:34,rotate:-1}} animate={{opacity:1,y:0,rotate:0}} transition={{duration:.7,ease:[.22,1,.36,1]}}>
    <div className="mobile-demo-shell" aria-label={label}>
      <div className="mobile-demo-speaker" aria-hidden="true" />
      <div className="mobile-demo-status" aria-hidden="true"><span>9:41</span><span>● ᯤ ▰</span></div>
      <header className="mobile-demo-header">
        <span className="mobile-demo-avatar"><img src="/narrial-logo.png" alt=""/></span>
        <span><strong>Narrial</strong><small><i/> AI shopping assistant</small></span>
      </header>
      <div className="mobile-demo-chat">
        <motion.div className="chat-photo" initial={{opacity:0,y:18,scale:.94}} animate={{opacity:commerceAtLeast(stage,'photo-received')?1:0,y:0,scale:1}}>
          <img src={reelAd} alt="Coral product sent by the customer"/><span><ImageIcon/> Photo</span>
        </motion.div>
        <motion.p className="chat-bubble chat-bubble--customer" initial={{opacity:0,y:12}} animate={{opacity:commerceAtLeast(stage,'request-received')?1:0,y:0}}>Can you show me this in other colours?</motion.p>
        <AnimatePresence mode="wait">
          {!resultsVisible && commerceAtLeast(stage,'searching-instagram') && <motion.div className="chat-searching" key={stage} initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-6}}>
            <span className="typing-dots"><i/><i/><i/></span>
            <p><strong>{stage==='searching-instagram'?'Checking your Instagram':'Searching your website'}</strong><small>Finding the closest matches…</small></p>
          </motion.div>}
        </AnimatePresence>
        <motion.div className="chat-results" initial={{opacity:0,y:18}} animate={{opacity:resultsVisible?1:0,y:resultsVisible?0:18}} aria-hidden={!resultsVisible}>
          <p className="chat-bubble chat-bubble--narrial">I found 4 matching colours ✨</p>
          <div className="chat-variants">{variants.map((variant,index)=><button type="button" className={`chat-variant variant-card--${variant.tone} ${selected&&index===1?'is-selected':''}`} key={variant.name} onClick={()=>setStage(index===1?'variant-selected':'variants-ready')} aria-label={`Choose ${variant.name}`} tabIndex={resultsVisible?0:-1}>
            <img src={reelAd} alt=""/><span>{variant.name}</span>{selected&&index===1&&<i><Check/></i>}
          </button>)}</div>
        </motion.div>
        <AnimatePresence>{productReady&&<motion.a className="chat-product" href="#product" initial={{opacity:0,y:16,scale:.97}} animate={{opacity:1,y:0,scale:1}}>
          <span className="chat-product-image variant-card--ocean"><img src={reelAd} alt="Ocean blue product"/></span>
          <span><small><Check/> MATCH FOUND</small><strong>Serpent Story · Ocean</strong><b>₹2,499 · In stock</b></span>
          <em>View</em>
        </motion.a>}</AnimatePresence>
      </div>
      <div className="mobile-demo-composer" aria-hidden="true"><span>Message Narrial…</span><b><Send/></b></div>
      <button className="mobile-demo-replay" type="button" onClick={restart} aria-label="Replay the phone demo"><RotateCcw/></button>
    </div>
    <span className="sr-only" aria-live="polite">{commerceAnnouncement(stage)}</span>
  </motion.div>
}

export function LandingHero() {
  const features = [
    {
      title: 'Automate every comment',
      description: 'Narrial answers customer questions instantly and moves high-intent conversations into private messages.',
      art: <CommentsHeroArt />,
    },
    {
      title: 'Turn conversations into customers',
      description: 'Guide shoppers from product discovery to the exact variant, price, and purchase link without losing the human touch.',
      art: <BusinessChatHeroArt />,
    },
    {
      title: 'Never miss a WhatsApp lead',
      description: 'Bring every customer conversation into one intelligent inbox, ready for fast, accurate follow-up.',
      art: <WhatsAppInboxHeroArt />,
    },
  ]

  return <div className="feature-story" aria-label="Narrial AI customer journey">
    {features.map((feature, index) => <section className={`screen page-shell feature-screen feature-screen--${index + 1}`} key={feature.title}>
      <div className="feature-screen-inner">
        <motion.div className="feature-copy" initial={{opacity:0,y:24}} whileInView={{opacity:1,y:0}} viewport={{once:true,amount:.45}} transition={{duration:.6,ease:[.22,1,.36,1]}}>
          {index === 0
            ? <h1>{feature.title}<span className="hero-heading-detail">{feature.description}</span></h1>
            : <h2>{feature.title}<span className="hero-heading-detail">{feature.description}</span></h2>}
          {index === 0 && <a className="demo demo--dark feature-demo" href={requestDemoHref}>Request a Demo</a>}
        </motion.div>
        <div className="feature-visual">{feature.art}</div>
      </div>
    </section>)}
  </div>
}

const whatsAppChats = [
  { avatar: '', avatarClass: 'is-delhivery', name: 'Delhivery One', message: 'Where is my order right now?', time: '1:31 pm' },
  { avatar: '/avatars/rajdhani-tiles.webp', name: '2nd year CS common', message: 'Is cash on delivery available?', time: '12:58 pm' },
  { avatar: '/avatars/star-lover.webp', name: 'Riya Sharma', message: 'What is the price of this design?', time: '10:44 am' },
  { avatar: '/avatars/seo-yi-kim.webp', name: 'Karan Mehta', message: 'Do you deliver outside Delhi?', time: '10:09 am' },
  { avatar: '/avatars/shoe-stylesn.webp', name: 'Sneha Kapoor', message: 'Can I exchange it if it does not fit?', time: '9:47 am' },
  { avatar: '/avatars/rajdhani-tiles.webp', name: 'Mohit Verma', message: 'Please send the direct product link.', time: '9:18 am' },
  { avatar: '/avatars/priya-dhillon.webp', name: 'Neha Fashion Hub', message: 'Is wholesale pricing available?', time: '8:56 am' },
  { avatar: '/avatars/akira-singh.webp', name: 'Aman Bhati', message: 'Which colours are currently in stock?', time: '8:32 am' },
  { avatar: '/avatars/mahi-647.webp', name: 'Pooja Collections', message: 'Can you customise this design?', time: 'Yesterday' },
  { avatar: '/avatars/star-lover.webp', name: 'Simran Kaur', message: 'Is the material waterproof?', time: 'Yesterday' },
  { avatar: '/avatars/seo-yi-kim.webp', name: 'Rahul Traders', message: 'Do you provide GST invoices?', time: 'Yesterday' },
  { avatar: '/avatars/shoe-stylesn.webp', name: 'Anjali Singh', message: 'Can I pay using UPI?', time: 'Saturday' },
  { avatar: '/avatars/rajdhani-tiles.webp', name: 'Urban Closet', message: 'When will the pink colour restock?', time: 'Saturday' },
  { avatar: '/avatars/priya-dhillon.webp', name: 'Mehak Arora', message: 'Is free delivery available?', time: 'Friday' },
  { avatar: '/avatars/akira-singh.webp', name: 'Vikas Footwear', message: 'Can you send a real product video?', time: 'Friday' },
  { avatar: '/avatars/mahi-647.webp', name: 'Ishita Jain', message: 'How can I track my shipment?', time: 'Thursday' },
  { avatar: '/avatars/priya-dhillon.webp', name: 'Ⅱ DIYA Ⅱ', message: 'Do you have this sandal in black?', time: '03/12/26' },
  { avatar: '', name: 'SHOESTYLE Website Hand...', message: 'Can you share the latest catalogue?', time: '03/12/26', group: true },
  { avatar: '/avatars/akira-singh.webp', name: '+91 93119 96177', message: 'Is size 36 available today?', time: '03/12/26' },
  { avatar: '/avatars/mahi-647.webp', name: 'Asha Jiji', message: 'How many days does delivery take?', time: '03/12/26' },
] as const

export function WhatsAppInboxHeroArt() {
  const reduced = useReducedMotion()
  const [stage, setStage] = useState<BroadcastStage>(reduced ? 'answered' : 'idle')
  const stages: BroadcastStage[] = ['idle','drop-detected','preparing','broadcasting','sent','question-received','replying','answered']
  const stageIndex = stages.indexOf(stage)

  useEffect(() => {
    if (reduced) {
      setStage('answered')
      return
    }
    const timer = window.setTimeout(() => setStage(current => nextBroadcastStage(current)), broadcastStageDuration[stage])
    return () => window.clearTimeout(timer)
  }, [reduced, stage])

  return <motion.article className="mobile-demo whatsapp-demo" aria-label="New website drop customer broadcast" initial={{opacity:0,y:34,rotate:-1}} animate={{opacity:1,y:0,rotate:0}} transition={{duration:.7,ease:[.22,1,.36,1]}}>
    <div className="mobile-demo-shell whatsapp-shell" data-broadcast-autoplay="true" data-broadcast-stage={stage}>
      <header className="whatsapp-header"><strong>WhatsApp</strong><span><button type="button" aria-label="Open camera"><Camera/></button><button type="button" aria-label="More options"><EllipsisVertical/></button></span></header>
      <section className="broadcast-card" aria-label="Website update automation">
        <span className="sr-only">New website drop. Sent to all 20 existing customers. Narrial replies automatically.</span>
        <div className="broadcast-product"><img src="/products/womens-sandal-black.png" alt="New black sandal added to the website" /><span><small>NEW WEBSITE DROP</small><strong>Black ankle-strap sandal</strong><b>₹1,499 · Just added</b></span></div>
        <div className="broadcast-progress" aria-hidden="true"><i className={stageIndex >= 1 ? 'is-done' : ''}/><i className={stageIndex >= 3 ? 'is-done' : ''}/><i className={stageIndex >= 4 ? 'is-done' : ''}/></div>
        <p className={stage === 'broadcasting' || stage === 'preparing' ? 'is-working' : ''}>
          {stageIndex < 3 && 'New website drop'}
          {stage === 'broadcasting' && 'Sending to 20 existing customers…'}
          {stageIndex >= 4 && 'Sent to all 20 existing customers'}
        </p>
      </section>
      <label className="whatsapp-search"><Search/><input type="search" placeholder="Search" aria-label="Search chats" /></label>
      <nav className="whatsapp-filters" aria-label="Chat filters"><button type="button" aria-pressed="false">All</button><button type="button" aria-pressed="true">Unread</button><button type="button">Favourites</button><button type="button">Groups</button><button type="button" className="whatsapp-ai-filter"><i/>AI</button></nav>
      <div className="whatsapp-archive"><Archive/><strong>Archived</strong></div>
      <div className="whatsapp-chat-list" data-chat-count={whatsAppChats.length} aria-label="20 customer conversations">
        <div className="whatsapp-chat-track">
        {whatsAppChats.map(chat => <article className="whatsapp-chat" data-unread="true" key={chat.name}>
          {'group' in chat && chat.group
            ? <span className="whatsapp-group-avatar" aria-hidden="true"><UsersRound/></span>
            : chat.avatar
              ? <img src={chat.avatar} alt="" />
              : <span className={`whatsapp-brand-avatar ${'avatarClass' in chat ? chat.avatarClass : ''}`} aria-hidden="true">DELHIVERY</span>}
          <span className="whatsapp-chat-copy"><strong>{chat.name}</strong><small>{chat.message}</small></span>
          <span className="whatsapp-chat-meta"><time>{chat.time}</time><b className="whatsapp-unread-count" aria-label="1 unread message">1</b></span>
        </article>)}
        </div>
      </div>
      <button className="whatsapp-ai" type="button" aria-label="Open Narrial AI"><img src="/narrial-ai-logo.svg" alt="" /></button>
      <div className={`auto-reply-toast ${stageIndex >= 5 ? 'is-visible' : ''}`} role="status">
        <img src="/narrial-ai-logo.svg" alt="" />
        <span><small>Aman asked about the new drop</small><strong>{stage === 'replying' ? 'Writing an answer…' : stageIndex >= 7 ? 'Black, tan, burgundy and ivory are in stock.' : 'Narrial replies automatically'}</strong></span>
        {stageIndex >= 7 && <Check aria-hidden="true" />}
      </div>
      <button className="whatsapp-new-chat" type="button" aria-label="Start new chat"><MessageCircle/><Plus/></button>
      <nav className="whatsapp-nav" aria-label="WhatsApp navigation">
        <b><MessageCircle/><span>Chats</span></b><span><Phone/><small>Calls</small></span><span><CirclePlus/><small>Updates</small></span><span><Store/><small>Tools</small></span>
      </nav>
      <span className="sr-only" aria-live="polite">{broadcastAnnouncement(stage, whatsAppChats.length)}</span>
    </div>
  </motion.article>
}

function NarrialMark({ className = '' }: { className?: string }) {
  return <span className={`business-chat-mark ${className}`} aria-hidden="true"><img src="/narrial-logo.png" alt="" /></span>
}

type BusinessConversationMessage = {
  sender: 'customer' | 'owner'
  text: string
  media?: 'product' | 'variant-gallery' | 'reshared-product'
  link?: string
}

const sandalVariants = [
  { name: 'Black ankle-strap sandal', image: '/products/womens-sandal-black.png' },
  { name: 'Tan cross-strap sandal', image: '/products/womens-sandal-tan.png' },
  { name: 'Burgundy platform sandal', image: '/products/womens-sandal-burgundy.png' },
  { name: 'Ivory woven sandal', image: '/products/womens-sandal-ivory.png' },
] as const

const businessConversation: readonly BusinessConversationMessage[] = [
  { sender: 'customer', text: 'Hii' },
  { sender: 'owner', text: 'Hii' },
  { sender: 'owner', text: 'What can I help you with?' },
  { sender: 'owner', text: 'What did you like?' },
  { sender: 'customer', text: 'Kya aapke paas is women’s sandal mein kuch aur variants hain?', media: 'product' },
  { sender: 'owner', text: 'Of course ma’am, I am sending all available variants of this women’s sandal.' },
  { sender: 'owner', text: 'Here are all available sandal variants.', media: 'variant-gallery' },
  { sender: 'owner', text: 'If you like any of them, please share it with us.' },
  { sender: 'owner', text: 'I will share all available details about that product.' },
  { sender: 'customer', text: 'Is this black sandal available in size 36?', media: 'reshared-product' },
  { sender: 'owner', text: 'Yes ma’am, this black ankle-strap sandal is available in size 36.' },
  { sender: 'customer', text: 'What is the price?' },
  { sender: 'owner', text: 'The price is ₹1,499.' },
  { sender: 'customer', text: 'Is it comfortable for regular use?' },
  { sender: 'owner', text: 'Yes ma’am. It has a soft cushioned footbed, a stable low block heel, and an adjustable ankle strap, so it is comfortable for regular wear.' },
  { sender: 'customer', text: 'What material is it made from?' },
  { sender: 'owner', text: 'It is made with smooth synthetic leather, a padded lining, and a durable anti-slip sole.' },
  { sender: 'customer', text: 'What if the size does not fit?' },
  { sender: 'owner', text: 'No problem. We offer a 7-day size exchange as long as the sandal is unused and returned with its original packaging.' },
  { sender: 'customer', text: 'Can I pay cash on delivery?' },
  { sender: 'owner', text: 'Yes. Cash on delivery is available, and you can also pay securely by UPI, card, or net banking.' },
  { sender: 'customer', text: 'How long will delivery take?' },
  { sender: 'owner', text: 'You will receive free delivery in 3–5 working days. Tracking details will be shared after dispatch.' },
  { sender: 'customer', text: 'Okay, I’ll take the black sandal in size 36.' },
  { sender: 'owner', text: 'Great choice, ma’am! Here is the direct purchase link for the black sandal in size 36 from our official website.' },
  { sender: 'owner', text: 'https://sarojinishoestyle.com/prodct/6h4ja7845asjkaj', link: 'https://sarojinishoestyle.com/prodct/6h4ja7845asjkaj' },
  { sender: 'owner', text: 'Open the link, select Black and size 36, then choose your preferred payment method at checkout. If you need any help placing the order, message us anytime. Thank you!' },
]

function BusinessChatHeroArt() {
  const reduced = useReducedMotion()
  const [visibleMessages, setVisibleMessages] = useState(reduced ? businessConversation.length : 1)
  const [typedCharacters, setTypedCharacters] = useState(0)
  const threadRef = useRef<HTMLDivElement>(null)
  const currentMessage = businessConversation[visibleMessages - 1]
  const currentOwnerIsWriting = !reduced && currentMessage?.sender === 'owner' && typedCharacters < currentMessage.text.length

  useEffect(() => {
    if (reduced) {
      setVisibleMessages(businessConversation.length)
      setTypedCharacters(0)
      return
    }

    if (currentMessage.sender === 'owner' && typedCharacters < currentMessage.text.length) {
      const nextCharacter = currentMessage.text.charAt(typedCharacters)
      const timer = window.setTimeout(
        () => setTypedCharacters(count => count + 1),
        typedCharacters === 0 ? 520 : getReplyTypingDelay(nextCharacter),
      )
      return () => window.clearTimeout(timer)
    }

    const complete = visibleMessages === businessConversation.length
    const timer = window.setTimeout(
      () => {
        setVisibleMessages(complete ? 1 : count => count + 1)
        setTypedCharacters(0)
      },
      complete ? 2800 : currentMessage.sender === 'customer' ? 1100 : 650,
    )
    return () => window.clearTimeout(timer)
  }, [currentMessage, reduced, typedCharacters, visibleMessages])

  useEffect(() => {
    const thread = threadRef.current
    if (thread) thread.scrollTo({ top: thread.scrollHeight, behavior: reduced || typedCharacters > 0 ? 'auto' : 'smooth' })
  }, [reduced, typedCharacters, visibleMessages])

  const nextMessage = businessConversation[visibleMessages]
  return <article className="mobile-demo business-chat-demo" aria-label="Narrial Instagram business chat">
    <div className="mobile-demo-shell business-chat-shell" data-conversation-autoplay="true" data-realtime-writing="true">
      <header className="business-chat-header">
        <ArrowLeft className="business-chat-back" />
        <NarrialMark className="business-chat-avatar" />
        <span className="business-chat-identity"><strong>narrialai</strong><small>Business chat</small></span>
        <span className="business-chat-actions" aria-hidden="true"><Phone /><Video /><Tag /></span>
      </header>

      <div className="business-chat-thread" ref={threadRef} role="log" aria-live="polite">
        <time dateTime="13:44">FRI, 1:44 PM</time>
        {businessConversation.map((message, index) => <div
          className={`business-chat-message business-chat-message--${message.sender}${index < visibleMessages ? ' is-visible' : ''}`}
          aria-hidden={index >= visibleMessages}
          key={`${message.sender}-${index}`}
        >
          {message.media === 'product' && <img src="/products/womens-sandal-tan.png" alt="Tan women’s sandal shared by the customer" />}
          {message.media === 'variant-gallery' && <div className="business-chat-gallery" data-chat-media="variant-gallery" aria-label="Four available product variants">
            {sandalVariants.map(variant => <img className="business-chat-variant" src={variant.image} alt={variant.name} key={variant.name} />)}
          </div>}
          {message.media === 'reshared-product' && <div className="business-chat-reshare" data-chat-media="reshared-product"><small>Shared from narrialai</small><img src="/products/womens-sandal-black.png" alt="Black ankle-strap sandal reshared by the customer" /></div>}
          <p>{message.link
            ? <a href={message.link}>{index === visibleMessages - 1 && currentOwnerIsWriting ? getVisibleReply(message.text, typedCharacters) : message.text}</a>
            : index === visibleMessages - 1 && currentOwnerIsWriting ? getVisibleReply(message.text, typedCharacters) : message.text}
          </p>
        </div>)}
        {nextMessage?.sender === 'owner' && <span className="business-chat-typing" aria-label="Narrial is typing"><i /><i /><i /></span>}
      </div>

      <div className="business-chat-composer" aria-label="Message composer">
        <span className="business-chat-camera"><Camera /></span>
        <span className="business-chat-placeholder">Message...</span>
        <Mic /><ImageIcon /><Smile /><CirclePlus />
      </div>
    </div>
  </article>
}

function CoreHrScreen() {
  return <section id="top" className="screen core-screen" aria-labelledby="core-title">
    <span id="product" className="section-anchor" aria-hidden="true" />
    <div className="core-portraits" aria-label="Social accounts connected to Narrial AI">
      <svg className="core-connection-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M50 37 C36 37 24 29 4 29" />
        <path d="M50 37 C38 38 29 41 19 41" />
        <path d="M50 37 C37 48 30 59 20 67" />
        <path d="M50 37 C62 38 70 41 81 41" />
        <path d="M50 37 C63 48 70 59 81 67" />
        <path d="M50 37 C68 49 82 67 94 81" />
      </svg>
      {coreAccounts.map(([avatar, platform, alt], index) => <motion.div className={`core-person core-account core-person--${index + 1}`} key={`${platform}-${index}`}
        initial={{ opacity: 0, scale: .9, y: 28 }} whileInView={{ opacity: 1, scale: 1, y: 0 }} viewport={{ once: false, amount: .25 }}
        transition={{ duration: .55, delay: index * .07 }}>
        <img className="core-account-avatar" src={avatar} alt={alt} />
        <span className="core-account-platform" aria-hidden="true"><img src={platform} alt="" /></span>
        <i className="core-account-status" aria-hidden="true" />
      </motion.div>)}
    </div>
    <div className="core-copy">
      <motion.div initial={{ opacity: 0, y: 32, filter: 'blur(9px)' }} whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }} viewport={{ once: false, amount: .5 }} transition={{ duration: .7 }}>
        <div className="core-icon core-narrial-icon"><img src="/narrial-logo.png" alt="Narrial AI" /></div>
        <h2 id="core-title">Connect every<br />conversation</h2>
        <p>Bring Instagram and WhatsApp together so every customer gets a fast, accurate response.</p>
        <a className="learn-more" href="#features">Learn more</a>
      </motion.div>
    </div>
  </section>
}

function IntegrationsScreen() {
  const [active, setActive] = useState(1)
  useEffect(() => {
    const timer = window.setInterval(() => setActive(value => (value + 1) % integrations.length), 2600)
    return () => window.clearInterval(timer)
  }, [])
  return <section id="features" className="screen integrations-screen" aria-labelledby="integrations-title">
    <motion.div className="integrations-heading" initial={{ opacity: 0, y: 35, filter: 'blur(9px)' }} whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }} viewport={{ once: false, amount: .65 }} transition={{ duration: .7 }}>
      <div className="integration-icon" aria-hidden="true"><Settings /><Settings /></div>
      <h2 id="integrations-title">Meet customers wherever<br />they start talking</h2>
    </motion.div>
    <div className="integration-fan" role="group" aria-label="Available integrations">
      {integrations.map((item, index) => {
        let position = (index - active + integrations.length) % integrations.length
        if (position > integrations.length / 2) position -= integrations.length
        return <motion.button type="button" className="integration-card" key={item.name}
          aria-pressed={active === index} aria-label={`Show ${item.name}`} onClick={() => setActive(index)}
          initial={{ opacity: 0, scale: .75, y: 55 }} whileInView={{ opacity: 1 }} viewport={{ once: false, amount: .3 }}
          animate={{ x: position * 140, y: Math.abs(position) * 28, rotate: position * 11, scale: active === index ? 1.06 : .94 }}
          transition={{ duration: .65, type: 'spring', stiffness: 105, damping: 17 }}>
          <img src={item.icon} alt="" />
        </motion.button>
      })}
    </div>
    <motion.div className="integration-caption" key={active} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .3 }} aria-live="polite">
      <strong>{integrations[active].name}</strong><span>{integrations[active].detail}</span>
    </motion.div>
    <div className="edge-integration edge-integration--left"><UsersRound /></div><div className="edge-integration edge-integration--right"><UsersRound /></div>
  </section>
}

function PerformanceVisual() {
  return <div className="attendance-widget"><div className="widget-head"><strong>Conversation performance</strong><span>Last 30 days</span></div><div className="bars">
    {[44, 72, 58, 84, 51].map((height, index) => <motion.i key={height} style={{ height: `${height}%` }} initial={{ scaleY: 0 }} whileInView={{ scaleY: 1 }} viewport={{ once: false }} transition={{ delay: index * .07, duration: .45 }} />)}
  </div></div>
}

function VariationsVisual() {
  return <div className="decision-stack"><div/><div/><div className="decision-front"><span><WandSparkles /></span><strong>Draft an accurate reply</strong></div></div>
}

function PublishingVisual() {
  return <div className="legal-visual"><div className="paper"><i/><i/><i/></div><div className="paper"><i/><i/><i/></div><span><Send /></span></div>
}

function ChannelVisual() {
  return <div className="employee-visual"><div className="employee-list"><div className="widget-head"><strong>Ready to reply</strong><span>See all</span></div>{integrations.slice(0,3).map((platform, index) => <div className="employee-row" key={platform.name}><img src={platform.icon} alt=""/><span><b>{platform.name}</b><small>{['New question','High-intent DM','Product enquiry'][index]}</small></span><Check /></div>)}</div><div className="training-chart"><div className="widget-head"><strong>Response rate</strong><span>Live</span></div><div className="training-bars">{[72,48,62,38,82].map((height,index)=><motion.i key={index} className={index===4?'active':''} style={{height:`${height}%`}} initial={{scaleY:0}} whileInView={{scaleY:1}} viewport={{once:false}} transition={{delay:index*.07}}/>)}</div></div></div>
}

function TeamOrbit() {
  return <div className="team-orbit"><span><UsersRound /></span>{coreTeam.map(([src, alt], index)=><motion.img key={alt} src={src} alt="" style={{'--person':index} as React.CSSProperties} whileInView={{scale:[.8,1.08,1]}} viewport={{once:false}} transition={{delay:index*.08,duration:.55}}/>)}</div>
}

function AudienceScreen() {
  const cards = [
    { className:'audience-card--hr', title:'Reply instantly to every comment', copy:'Give customers useful answers the moment they ask, even when your team is offline or your post is taking off.', visual:<PerformanceVisual/> },
    { className:'audience-card--leaders', title:'Move high-intent customers into DMs', copy:'Recognise buying signals and continue the conversation privately with the right product, price, or next step.', visual:<VariationsVisual/> },
    { className:'audience-card--legal', title:'Answer with real business knowledge', copy:'Use your catalogue, policies, availability, and approved responses to keep every answer accurate and on-brand.', visual:<PublishingVisual/> },
    { className:'audience-card--employees', title:'Manage every channel from one place', copy:'Bring social comments, direct messages, and WhatsApp enquiries into one workflow without losing conversation context.', visual:<ChannelVisual/> },
    { className:'audience-card--teams', title:'Turn more conversations into revenue', copy:'Help customers discover products, choose variants, and reach the purchase link with less waiting and fewer drop-offs.', visual:<TeamOrbit/> },
  ]
  return <section id="resources" className="audience-screen" aria-label="Ways to use Narrial AI">
    <div className="audience-grid">{cards.map((card,index)=><motion.article className={`audience-card ${card.className}`} key={card.title}
      initial={{opacity:0,y:45,scale:.97,filter:'blur(7px)'}} whileInView={{opacity:1,y:0,scale:1,filter:'blur(0px)'}} viewport={{once:false,amount:.2}} transition={{duration:.58,delay:(index%3)*.08}}>
      <div className="audience-visual">{card.visual}</div><div className="audience-copy"><h2>{card.title}</h2><p>{card.copy}</p></div>
    </motion.article>)}</div>
  </section>
}

function Footer() {
  return <motion.footer id="pricing" className="site-footer" initial={{opacity:0,y:45}} whileInView={{opacity:1,y:0}} viewport={{once:false,amount:.2}} transition={{duration:.7}}>
    <div className="footer-content">
      <p className="footer-statement">Narrial answers every customer,<br/>continues every valuable conversation,<br/>and helps more interest become revenue.</p>
      <div className="footer-column"><strong>Product</strong><a href="#product">Unified inbox</a><a href="#features">Integrations</a><a href="#resources">AI conversations</a></div>
      <div className="footer-column"><strong>Use cases</strong><a href="#resources">Comment automation</a><a href="#resources">DM conversion</a><a href="#resources">WhatsApp leads</a></div>
      <div className="footer-column"><strong>Company</strong><a href="mailto:hello@narrial.com">Contact</a><a href="/?legal=privacy">Privacy</a><a href="/?legal=terms">Terms</a></div>
      <div className="footer-column"><strong>Get started</strong><a href={requestDemoHref}>Request a demo</a></div>
      <div className="footer-social"><strong>Connect</strong><div><a href="https://instagram.com" aria-label="Narrial on Instagram"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg></a><a href="https://www.whatsapp.com" aria-label="Narrial on WhatsApp"><img src="/whatsapp-logo.svg" alt="" /></a></div></div>
    </div>
    <motion.div className="footer-wordmark" aria-hidden="true" initial={{y:70,opacity:0}} whileInView={{y:0,opacity:1}} viewport={{once:false,amount:.2}} transition={{duration:.85,type:'spring',stiffness:65}}>Narrial</motion.div>
  </motion.footer>
}

export function App() {
  const location = typeof window === 'undefined' ? { pathname: '/', search: '', hash: '' } : window.location
  const legalPage = getLegalRoute(location.pathname, location.search, location.hash)
  if (legalPage) return <LegalPage type={legalPage} />

  return <MotionConfig reducedMotion="user">
    <Show when="signed-in"><SignedInProductHome /></Show>
    <Show when="signed-out"><>
      <Header />
      <main>
        <CoreHrScreen />
        <LandingHero />
        <IntegrationsScreen />
        <AudienceScreen />
      </main>
      <Footer />
    </></Show>
  </MotionConfig>
}
