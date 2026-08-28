import { BarChart3, Check, Eye, Lightbulb, Mail, Menu, Music2, Scale, Settings, ShieldCheck, UserRound, UsersRound, X } from 'lucide-react'
import { motion, MotionConfig } from 'framer-motion'
import { useEffect, useState } from 'react'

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
  { name: 'Gmail', detail: 'Connected email and communication', icon: 'https://www.gstatic.com/images/branding/product/2x/hh_gmail_48dp.png' },
  { name: 'Loom', detail: 'Video feedback & communication', icon: 'https://cdn.simpleicons.org/loom/625DF5' },
  { name: 'Google Meet', detail: 'Fast, flexible video meetings', icon: 'https://www.gstatic.com/images/branding/product/2x/hh_meet_48dp.png' },
  { name: 'Outlook', detail: 'Email and calendar in one place', icon: 'https://cdn.simpleicons.org/microsoftoutlook/0078D4' },
] as const

function Brand() {
  return <a className="brand" href="#top" aria-label="Narrial home"><span className="brand-logo"><img src="/narrial-logo.png" alt="" /></span>Narrial</a>
}

function Header() {
  return <motion.header className="site-header" initial={{ opacity: 0, y: -18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .55 }}>
    <Brand />
    <nav aria-label="Primary navigation">
      <a href="#product">Product</a><a href="#features">Features</a>
      <a href="#pricing">Pricing</a><a href="#resources">Resources</a>
    </nav>
    <div className="header-actions">
      <a className="sign-in" href="#signin">Sign in</a>
      <a className="demo demo--dark" href="#demo">Request a Demo</a>
    </div>
    <button className="menu-button" aria-label="Open navigation"><Menu /></button>
  </motion.header>
}

function Network() {
  return <div className="network" aria-hidden="true"><svg viewBox="0 0 1120 210" preserveAspectRatio="none">
    <motion.path d="M70 109H294L250 43H177M294 109l-62 68H151M294 109H526M594 109h232l54-80h118M826 109l63 87h111M826 109h226" initial={{pathLength:0,opacity:0}} whileInView={{pathLength:1,opacity:1}} viewport={{once:false}} transition={{duration:1.15,ease:'easeInOut'}} />
    <circle cx="177" cy="43" r="4"/><circle cx="232" cy="177" r="4"/><circle cx="880" cy="29" r="4"/><circle cx="889" cy="196" r="4"/>
  </svg></div>
}

function HeroArt() {
  return <motion.div className="hero-art" initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: false, amount: .2 }} transition={{ duration: .8, delay: .1 }}>
    <Network />
    <motion.div className="visual portrait portrait--left" initial={{opacity:0,scale:.72,x:-28}} whileInView={{opacity:1,scale:1,x:0}} viewport={{once:false}} transition={{delay:.12,type:'spring'}}><img src={team.left} alt="Narrial team member" /></motion.div>
    <motion.div className="visual tile tile--idea" initial={{opacity:0,scale:.4,rotate:-18}} whileInView={{opacity:1,scale:1,rotate:0}} viewport={{once:false}} transition={{delay:.25,type:'spring'}}><Lightbulb /></motion.div>
    <motion.div className="visual tile tile--people" initial={{opacity:0,scale:.4,rotate:15}} whileInView={{opacity:1,scale:1,rotate:0}} viewport={{once:false}} transition={{delay:.42,type:'spring'}}><UsersRound /></motion.div>
    <motion.div className="visual tile tile--check" initial={{opacity:0,scale:.55}} whileInView={{opacity:1,scale:1}} viewport={{once:false}} transition={{delay:.18,type:'spring',stiffness:95}}><span><Check strokeWidth={2.6} /></span></motion.div>
    <motion.div className="visual tile tile--shield" initial={{opacity:0,scale:.4,rotate:18}} whileInView={{opacity:1,scale:1,rotate:0}} viewport={{once:false}} transition={{delay:.32,type:'spring'}}><ShieldCheck /></motion.div>
    <motion.div className="visual portrait portrait--right" initial={{opacity:0,scale:.72,x:25}} whileInView={{opacity:1,scale:1,x:0}} viewport={{once:false}} transition={{delay:.5,type:'spring'}}><img src={team.right} alt="Narrial team member" /></motion.div>
    <motion.div className="visual tile tile--eyes" initial={{opacity:0,scale:.45}} whileInView={{opacity:1,scale:1}} viewport={{once:false}} transition={{delay:.58,type:'spring'}}><Eye /><Eye /></motion.div>
  </motion.div>
}

function CoreHrScreen() {
  return <section id="product" className="screen core-screen" aria-labelledby="core-title">
    <div className="core-portraits" aria-label="Narrial team">
      {coreTeam.map(([src, alt], index) => <motion.img className={`core-person core-person--${index + 1}`} key={src} src={src} alt={alt}
        initial={{ opacity: 0, scale: .9, y: 28 }} whileInView={{ opacity: 1, scale: 1, y: 0 }} viewport={{ once: false, amount: .25 }}
        transition={{ duration: .55, delay: index * .07 }} />)}
    </div>
    <div className="core-copy">
      <motion.div initial={{ opacity: 0, y: 32, filter: 'blur(9px)' }} whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }} viewport={{ once: false, amount: .5 }} transition={{ duration: .7 }}>
        <div className="core-icon" aria-hidden="true"><UserRound /></div>
        <h2 id="core-title">Core HR<br />solutions</h2>
        <p>Streamline HR processes in one centralized<br className="wide-only" /> platform, enhancing team transparency.</p>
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
          animate={{ x: position * 168, y: Math.abs(position) * 28, rotate: position * 11, scale: active === index ? 1.06 : .94 }}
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

function AttendanceVisual() {
  return <div className="attendance-widget"><div className="widget-head"><strong>Attendance Report</strong><span>MonthlyâŒ„</span></div><div className="bars">
    {[44, 72, 58, 84, 51].map((height, index) => <motion.i key={height} style={{ height: `${height}%` }} initial={{ scaleY: 0 }} whileInView={{ scaleY: 1 }} viewport={{ once: false }} transition={{ delay: index * .07, duration: .45 }} />)}
  </div></div>
}

function DecisionsVisual() {
  return <div className="decision-stack"><div/><div/><div className="decision-front"><span><BarChart3 /></span><strong>Make Data-Driven Decisions</strong></div></div>
}

function LegalVisual() {
  return <div className="legal-visual"><div className="paper"><i/><i/><i/></div><div className="paper"><i/><i/><i/></div><span><Scale /></span></div>
}

function EmployeeVisual() {
  return <div className="employee-visual"><div className="employee-list"><div className="widget-head"><strong>Employees</strong><span>See all</span></div>{coreTeam.slice(0,3).map(([src, alt], index) => <div className="employee-row" key={alt}><img src={src} alt=""/><span><b>{['William Gray','Dimitri Ryabell','Olivia Klyver'][index]}</b><small>{['Visual Director','PM/BA','PM/BA'][index]}</small></span><Mail /></div>)}</div><div className="training-chart"><div className="widget-head"><strong>Training Participation</strong><span>Daily</span></div><div className="training-bars">{[72,48,62,38,82].map((height,index)=><motion.i key={index} className={index===4?'active':''} style={{height:`${height}%`}} initial={{scaleY:0}} whileInView={{scaleY:1}} viewport={{once:false}} transition={{delay:index*.07}}/>)}</div></div></div>
}

function TeamOrbit() {
  return <div className="team-orbit"><span><UsersRound /></span>{coreTeam.map(([src, alt], index)=><motion.img key={alt} src={src} alt="" style={{'--person':index} as React.CSSProperties} whileInView={{scale:[.8,1.08,1]}} viewport={{once:false}} transition={{delay:index*.08,duration:.55}}/>)}</div>
}

function AudienceScreen() {
  const cards = [
    { className:'audience-card--hr', title:'For HR professionals', copy:'Use a single cloud system for your employees, candidates and HR process information.', visual:<AttendanceVisual/> },
    { className:'audience-card--leaders', title:'For managers & leaders', copy:'Get always up-to-date data and monitor company performance.', visual:<DecisionsVisual/> },
    { className:'audience-card--legal', title:'For legal teams', copy:'Narrial helps legal teams streamline compliance, contracts and policies.', visual:<LegalVisual/> },
    { className:'audience-card--employees', title:'All employee data at once', copy:'Contact and personal information, leave balances, career history, projects and more.', visual:<EmployeeVisual/> },
    { className:'audience-card--teams', title:'For teams & employees', copy:'Know who is out of office and stay aware of upcoming events.', visual:<TeamOrbit/> },
  ]
  return <section id="resources" className="audience-screen" aria-label="Narrial for every team">
    <div className="audience-grid">{cards.map((card,index)=><motion.article className={`audience-card ${card.className}`} key={card.title}
      initial={{opacity:0,y:45,scale:.97,filter:'blur(7px)'}} whileInView={{opacity:1,y:0,scale:1,filter:'blur(0px)'}} viewport={{once:false,amount:.2}} transition={{duration:.58,delay:(index%3)*.08}}>
      <div className="audience-visual">{card.visual}</div><div className="audience-copy"><h2>{card.title}</h2><p>{card.copy}</p></div>
    </motion.article>)}</div>
  </section>
}

function Footer() {
  return <motion.footer id="pricing" className="site-footer" initial={{opacity:0,y:45}} whileInView={{opacity:1,y:0}} viewport={{once:false,amount:.2}} transition={{duration:.7}}>
    <div className="footer-content">
      <p className="footer-statement">Narrial is the HRM platform<br/>that builds a thriving workplace<br/>cultureâ€”all in one place.</p>
      <div className="footer-column"><strong>Product</strong><a href="#product">CoreHR</a><a href="#product">Recruit</a><a href="#product">Perform</a><a href="#product">Pulse</a></div>
      <div className="footer-column"><strong>Features</strong><a href="#features">Desk</a><a href="#features">Time</a><a href="#features">Analytics</a></div>
      <div className="footer-column"><strong>Pricing</strong></div>
      <div className="footer-column"><strong>Resources</strong></div>
      <div className="footer-social"><strong>Follow us</strong><div><a href="https://instagram.com" aria-label="Narrial on Instagram"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none"/></svg></a><a href="https://x.com" aria-label="Narrial on X"><X/></a><a href="https://tiktok.com" aria-label="Narrial on TikTok"><Music2/></a></div></div>
    </div>
    <motion.div className="footer-wordmark" aria-hidden="true" initial={{y:70,opacity:0}} whileInView={{y:0,opacity:1}} viewport={{once:false,amount:.2}} transition={{duration:.85,type:'spring',stiffness:65}}>Narrial</motion.div>
  </motion.footer>
}

export function App() {
  return <MotionConfig reducedMotion="user"><>
    <Header />
    <main>
      <section id="top" className="screen page-shell">
      <div className="hero" aria-labelledby="hero-title">
        <HeroArt />
        <motion.div className="hero-copy" initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: false, amount: .45 }} transition={{ duration: .75, delay: .15 }}>
          <h1 id="hero-title">All-in-one HR<br />platform</h1>
          <p>Narrial is a modern, all-in-one HR platform<br className="wide-only" /> designed to perfectly fit your business needs</p>
          <a id="demo" className="demo demo--coral" href="mailto:hello@narrial.com?subject=Narrial%20demo">Request a Demo</a>
        </motion.div>
      </div>
      </section>
      <CoreHrScreen />
      <IntegrationsScreen />
      <AudienceScreen />
    </main>
    <Footer />
  </></MotionConfig>
}
