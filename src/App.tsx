import { ArrowRight, Check, ImageIcon, Menu, Music2, Play, RotateCcw, Send, Settings, UsersRound, WandSparkles, X } from 'lucide-react'
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from 'framer-motion'
import { Show, SignInButton, SignUpButton, UserButton } from '@clerk/react'
import { useEffect, useState } from 'react'
import reelTile from './assets/reel-tile.png'
import reelAd from './assets/instagram-reel-ad.png'
import generatedInstagram from './assets/generated-instagram-reel.png'
import generatedShort from './assets/generated-youtube-short.png'
import generatedFacebook from './assets/generated-facebook-reel.png'
import { LegalPage } from './LegalPage'
import { getLegalRoute } from './legal-route'
import { isOutboundWorkflowStage, nextWorkflowStage, stageDuration, workflowAnnouncement, workflowStatus, type WorkflowStage } from './workflow'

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
  { name: 'YouTube Shorts', detail: 'Publish short-form videos to YouTube', icon: '/youtube-shorts-icon.png' },
  { name: 'Instagram', detail: 'Create and share engaging Reels', icon: '/instagram-logo.png' },
  { name: 'Facebook', detail: 'Reach your audience with social video', icon: '/facebook-logo.png' },
  { name: 'TikTok', detail: 'Share vertical videos with TikTok audiences', icon: '/tiktok-logo.svg' },
] as const

const coreAccounts = [
  [coreTeam[0][0], '/youtube-shorts-icon.png', 'YouTube Shorts account'],
  [coreTeam[1][0], '/instagram-logo.png', 'Instagram account'],
  [coreTeam[2][0], '/facebook-logo.png', 'Facebook account'],
  [coreTeam[3][0], '/tiktok-logo.svg', 'TikTok account'],
  [coreTeam[4][0], '/instagram-logo.png', 'Instagram account'],
  [coreTeam[5][0], '/youtube-shorts-icon.png', 'YouTube Shorts account'],
] as const

const requestDemoHref = 'mailto:contect@narial.in?subject=Yes%2C%20I%20want%20Narrial%20AI&body=Notify%20me%20when%20Narrial%20AI%20is%20ready.'

function Brand() {
  return <a className="brand" href="#top" aria-label="Narrial home"><span className="brand-logo"><img src="/narrial-logo.png" alt="" /></span>Narrial</a>
}

export function Header() {
  return <motion.header className="site-header" initial={{ opacity: 0, y: -18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .55 }}>
    <Brand />
    <div className="header-actions">
      <Show when="signed-out">
        <SignInButton mode="modal"><button className="sign-in" type="button">Log in</button></SignInButton>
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
          <SignInButton mode="modal"><button className="mobile-auth-action" type="button">Log in</button></SignInButton>
        </Show>
        <a className="mobile-request-demo" href={requestDemoHref}>Request a Demo</a>
      </nav>
    </details>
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

function SocialIcon({ name }: { name: 'shorts' | 'instagram' | 'facebook' }) {
  if (name === 'instagram') return <svg viewBox="0 0 48 48" aria-hidden="true"><rect x="8" y="8" width="32" height="32" rx="10"/><circle cx="24" cy="24" r="8"/><circle className="social-icon-dot" cx="34" cy="14" r="2.5"/></svg>
  if (name === 'facebook') return <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M28.5 42V26.2h5.3l.8-6.2h-6.1v-4c0-1.8.5-3 3.1-3h3.3V7.5c-.6-.1-2.6-.3-4.9-.3-4.9 0-8.2 3-8.2 8.4V20h-5.5v6.2h5.5V42z"/></svg>
  return <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M30.8 5.5c3.5-2 7.9-.8 9.9 2.7s.8 7.9-2.7 9.9l-4.5 2.6a7.3 7.3 0 0 1 0 12.6L17.2 42.5c-3.5 2-7.9.8-9.9-2.7s-.8-7.9 2.7-9.9l4.5-2.6a7.3 7.3 0 0 1 0-12.6z"/><path className="social-icon-play" d="m21 19 10 5-10 5z"/></svg>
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
    {name:'facebook',image:generatedFacebook,left:'42%',top:'23%',delay:1.25},
    {name:'shorts',image:generatedShort,left:'14%',top:'51%',delay:2.2},
  ] as const
  return <AnimatePresence>{visible&&<motion.section className="cursor-publisher" aria-label="Cursor posting the improved Reel to Instagram, Facebook, and YouTube Shorts" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}>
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
    <div className="visual tile shorts-reference-tile portrait--left secondary-source"><img src="/youtube-shorts-icon.png" alt="YouTube Shorts"/></div>
    <motion.div className="visual tile facebook-reference-tile tile--idea secondary-source" initial={{opacity:0,scale:.4}} whileInView={{opacity:1,scale:1}}><img src="/facebook-logo.png" alt="Facebook"/></motion.div>
    <motion.button type="button" className="visual tile instagram-reference-tile tile--people instagram-trigger" aria-label="Open Instagram Reel and send it to Narrial AI for analysis" onClick={start}
      animate={{scale:stage==='instagram-hover'?1.04:stage==='instagram-click'?.96:1}} transition={{type:'spring',stiffness:260,damping:17}}><img src="/instagram-logo.png" alt=""/>{stage==='instagram-click'&&<i className="click-ripple"/>}</motion.button>
    <NarrialAnalyzer stage={stage}/><InstagramReelPreview stage={stage} close={()=>setStage('resetting')}/><TransferVisual stage={stage}/><CustomCursor stage={stage}/>
    <PlatformPublisher stage={stage}/>
    <button className="workflow-replay" onClick={start} aria-label="Replay Instagram to Narrial workflow"><RotateCcw/> Replay</button>
    <span className="sr-only" aria-live="polite">{workflowAnnouncement(stage)}</span>
  </motion.div>
}

export function ShowcaseHero() {
  const reduced = useReducedMotion()
  const reveal = reduced ? {} : {
    initial: { opacity: 0, y: 28, filter: 'blur(10px)' },
    animate: { opacity: 1, y: 0, filter: 'blur(0px)' },
  }

  return <section id="top" className="hero-showcase" aria-labelledby="hero-title">
    <div className="showcase-meta" aria-hidden="true">
      <span>AI content studio</span><span>Narrial / 2026</span>
    </div>
    <div className="showcase-panel">
      <i className="showcase-orbit showcase-orbit--one" aria-hidden="true" />
      <i className="showcase-orbit showcase-orbit--two" aria-hidden="true" />
      <motion.div className="showcase-copy" {...reveal} transition={{ duration: .72, delay: .15, ease: [.22, 1, .36, 1] }}>
        <p className="showcase-kicker"><WandSparkles /> Your AI creative team</p>
        <h1 id="hero-title">Turn one winning video into your next <em>big idea.</em></h1>
        <p className="showcase-description">Narrial learns the hook, pacing, and story behind content that performs—then creates original videos ready for every channel.</p>
        <div className="showcase-actions">
          <a className="showcase-primary" href={requestDemoHref}>Start creating <ArrowRight /></a>
          <a className="showcase-secondary" href="#product"><span><Play /></span> See how it works</a>
        </div>
      </motion.div>

      <motion.div className="hero-phone" initial={reduced ? false : { opacity: 0, y: 90, rotate: 4 }} animate={{ opacity: 1, y: 0, rotate: -2 }} transition={{ duration: .85, delay: .45, ease: [.22, 1, .36, 1] }} aria-label="Narrial generating a new short-form video">
        <div className="hero-phone-bar"><i /><span>9:41</span><b /></div>
        <div className="hero-phone-screen">
          <span className="phone-pill"><WandSparkles /> Creating</span>
          <img src={generatedInstagram} alt="Generated Instagram Reel preview" />
          <div className="phone-caption"><small>NEW VARIATION</small><strong>Hook rebuilt. Story ready.</strong></div>
        </div>
      </motion.div>

      <motion.img className="showcase-mascot" src="/narrial-mascot.png" alt="Narrial's friendly orange snake mascot" initial={reduced ? false : { opacity: 0, x: 100, y: 40, scale: .82 }} animate={{ opacity: 1, x: 0, y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 85, damping: 15, delay: .55 }} />
      <motion.div className="showcase-float-card" initial={reduced ? false : { opacity: 0, x: -35, rotate: -10 }} animate={{ opacity: 1, x: 0, rotate: -5 }} transition={{ duration: .7, delay: .8 }} aria-hidden="true">
        <span><img src="/instagram-logo.png" alt="" /></span><div><b>3 fresh Reels</b><small>ready to publish</small></div><Check />
      </motion.div>
      <span className="showcase-shape showcase-shape--left" aria-hidden="true" /><span className="showcase-shape showcase-shape--right" aria-hidden="true" />
    </div>
  </section>
}

function CoreHrScreen() {
  return <section id="product" className="screen core-screen" aria-labelledby="core-title">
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
        <div className="core-icon core-narrial-icon"><img src="/narrial-ai-logo.svg" alt="Narrial AI" /></div>
        <h2 id="core-title">Connect every<br />account</h2>
        <p>Link your social channels to Narrial once,<br className="wide-only" /> then create, publish, and learn in one place.</p>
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
      <h2 id="integrations-title">Integrate with your existing<br />tools in seconds</h2>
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
  return <div className="attendance-widget"><div className="widget-head"><strong>Content performance</strong><span>Last 30 days</span></div><div className="bars">
    {[44, 72, 58, 84, 51].map((height, index) => <motion.i key={height} style={{ height: `${height}%` }} initial={{ scaleY: 0 }} whileInView={{ scaleY: 1 }} viewport={{ once: false }} transition={{ delay: index * .07, duration: .45 }} />)}
  </div></div>
}

function VariationsVisual() {
  return <div className="decision-stack"><div/><div/><div className="decision-front"><span><WandSparkles /></span><strong>Generate New Variations</strong></div></div>
}

function PublishingVisual() {
  return <div className="legal-visual"><div className="paper"><i/><i/><i/></div><div className="paper"><i/><i/><i/></div><span><Send /></span></div>
}

function ChannelVisual() {
  return <div className="employee-visual"><div className="employee-list"><div className="widget-head"><strong>Ready to publish</strong><span>See all</span></div>{integrations.slice(0,3).map((platform, index) => <div className="employee-row" key={platform.name}><img src={platform.icon} alt=""/><span><b>{platform.name}</b><small>{['Vertical video','Reel','Social video'][index]}</small></span><Check /></div>)}</div><div className="training-chart"><div className="widget-head"><strong>Audience reach</strong><span>Live</span></div><div className="training-bars">{[72,48,62,38,82].map((height,index)=><motion.i key={index} className={index===4?'active':''} style={{height:`${height}%`}} initial={{scaleY:0}} whileInView={{scaleY:1}} viewport={{once:false}} transition={{delay:index*.07}}/>)}</div></div></div>
}

function TeamOrbit() {
  return <div className="team-orbit"><span><UsersRound /></span>{coreTeam.map(([src, alt], index)=><motion.img key={alt} src={src} alt="" style={{'--person':index} as React.CSSProperties} whileInView={{scale:[.8,1.08,1]}} viewport={{once:false}} transition={{delay:index*.08,duration:.55}}/>)}</div>
}

function AudienceScreen() {
  const cards = [
    { className:'audience-card--hr', title:'Turn a winning Reel into a blueprint', copy:'Drop in a top-performing Reel. Narrial identifies the hook, pacing, visuals and story structure that made it work.', visual:<PerformanceVisual/> },
    { className:'audience-card--leaders', title:'Generate fresh videos in your style', copy:'Create original, on-brand variations from the creative patterns Narrial learns—not from a blank prompt.', visual:<VariationsVisual/> },
    { className:'audience-card--legal', title:'Publish across every channel', copy:'Review once, then send each finished video to Instagram, Facebook, TikTok and YouTube Shorts.', visual:<PublishingVisual/> },
    { className:'audience-card--employees', title:'Repurpose one idea for every platform', copy:'Automatically adapt the format, framing and delivery for each channel while keeping the story consistent.', visual:<ChannelVisual/> },
    { className:'audience-card--teams', title:'Improve with every post', copy:'Bring performance signals back into Narrial so each new creative direction starts from what your audience responds to.', visual:<TeamOrbit/> },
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
      <p className="footer-statement">Narrial learns what makes your content work,<br/>then helps you create and publish<br/>the next winning post.</p>
      <div className="footer-column"><strong>Product</strong><a href="#product">Connect accounts</a><a href="#features">Integrations</a><a href="#resources">AI workflow</a></div>
      <div className="footer-column"><strong>Use cases</strong><a href="#resources">Analyze Reels</a><a href="#resources">Create variations</a><a href="#resources">Publish everywhere</a></div>
      <div className="footer-column"><strong>Company</strong><a href="mailto:hello@narrial.com">Contact</a><a href="/?legal=privacy">Privacy</a><a href="/?legal=terms">Terms</a></div>
      <div className="footer-column"><strong>Get started</strong><a href={requestDemoHref}>Request a demo</a></div>
      <div className="footer-social"><strong>Follow us</strong><div><a href="https://instagram.com" aria-label="Narrial on Instagram"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg></a><a href="https://x.com" aria-label="Narrial on X"><X/></a><a href="https://tiktok.com" aria-label="Narrial on TikTok"><Music2/></a></div></div>
    </div>
    <motion.div className="footer-wordmark" aria-hidden="true" initial={{y:70,opacity:0}} whileInView={{y:0,opacity:1}} viewport={{once:false,amount:.2}} transition={{duration:.85,type:'spring',stiffness:65}}>Narrial</motion.div>
  </motion.footer>
}

export function App() {
  const legalPage = getLegalRoute(window.location.pathname, window.location.search, window.location.hash)
  if (legalPage) return <LegalPage type={legalPage} />

  return <MotionConfig reducedMotion="user"><>
    <Header />
    <main>
      <ShowcaseHero />
      <CoreHrScreen />
      <IntegrationsScreen />
      <AudienceScreen />
    </main>
    <Footer />
  </></MotionConfig>
}
