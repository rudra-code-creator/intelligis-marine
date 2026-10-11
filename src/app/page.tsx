import Link from 'next/link'
import {
  Anchor,
  ArrowRight,
  Bot,
  Boxes,
  CheckCircle2,
  Clock,
  Code2,
  Database,
  FileCheck2,
  Fish,
  Layers,
  Map as MapIcon,
  PlayCircle,
  Radar,
  Ship,
  Waves,
  Wind,
} from 'lucide-react'
import { Logo } from '@/components/Logo'
import { HeroVisual } from '@/components/landing/HeroVisual'
import { ProductReveal } from '@/components/landing/ProductReveal'
import { ScreenShowcase } from '@/components/landing/ScreenShowcase'
import { Filmstrip } from '@/components/landing/Filmstrip'
import { ThemeToggle } from '@/components/ThemeToggle'
import { CONNECTORS } from '@/lib/fabric/connectors'

const q = (s: string) => `/console?q=${encodeURIComponent(s)}`

const STATS = [
  { v: '¥540.9B', l: 'Shenzhen marine GDP, 2024', s: '14.7% of city GDP' },
  { v: '¥106.1B', l: 'Marine information services', s: 'growing 10.1% — our direct segment' },
  { v: '2,030 km²', l: 'Shenzhen sea area', s: '260.7 km coastline · 51 islands' },
  { v: 'Top 4', l: 'Shenzhen Port, global rank', s: '275 international liner routes' },
  { v: 'Weeks → s', l: 'Time to a marine answer', s: 'consultancy study vs. one question' },
]

const STAGES = [
  { n: '01', t: 'Semantic parse', d: 'Extract spatial predicates, marine entities, temporal scope and target geometry from free text — English or 中文.' },
  { n: '02', t: 'Plan synthesis', d: 'Compose a directed acyclic graph of typed geoprocessing operators and resolve the data layers it needs.' },
  { n: '03', t: 'Static validation', d: 'Type-check units, CRS and vertical datum. Missing reprojection or datum steps are inserted before anything runs.' },
  { n: '04', t: 'Execution', d: 'A deterministic engine runs the DAG on the 4D data fabric. Geometry is computed, never generated.' },
  { n: '05', t: 'Uncertainty & lineage', d: 'Propagate error bounds, attach provenance, emit confidence and the full replayable pipeline.' },
]

const APPS = [
  {
    icon: Waves,
    tag: '01 · Coastal & storm-surge risk',
    title: 'Which assets flood in a 1-in-100-year surge?',
    body: 'Real terrain, Gumbel extreme-value surge, +0.5 m sea-level rise, connected inundation and Monte-Carlo flood probability for every berth, substation, hospital and metro station.',
    buyer: 'Municipal planning · emergency management · coastal insurers',
    query: 'Which berths and coastal assets are exposed to a 1-in-100-year storm surge under +0.5 m sea level rise?',
  },
  {
    icon: Wind,
    tag: '03 · Marine spatial planning',
    title: 'Where should the next offshore wind farm go?',
    body: 'H3-gridded multi-criteria siting across bathymetry, wind resource, live shipping density and ecological constraint — re-weighted live, ranked with Monte-Carlo stability.',
    buyer: 'Marine authorities · energy developers · aquaculture operators',
    query: 'Rank candidate offshore wind sites by wind resource, water depth, shipping density and ecological constraint.',
  },
  {
    icon: Fish,
    tag: 'Compliance · protected areas',
    title: 'Who loitered inside the marine reserve?',
    body: '30 days of AIS, stop/move trajectory segmentation and point-in-polygon dwell inside four Shenzhen MPAs, with every vessel ranked by risk.',
    buyer: 'Marine enforcement · conservation agencies',
    query: 'Show me every vessel that loitered inside the marine protected area for more than two hours last month.',
  },
  {
    icon: Anchor,
    tag: '02 · Port & maritime operations',
    title: 'How congested was Yantian last week?',
    body: 'Berth utilisation, port calls and anchorage waiting time reconstructed purely from AIS trajectories — no terminal system integration required.',
    buyer: 'Port groups · terminal operators · logistics authorities',
    query: 'What was berth utilisation and anchorage waiting time at Yantian last week?',
  },
]

const PROOF = [
  { icon: MapIcon, t: 'Live marine digital twin', d: 'The whole South China Sea — Fuzhou and Taiwan to Singapore and the Malacca Strait — in 2D / 3D: real bathymetry and terrain, ~1,100 vessels, 48 ports, 30+ buoys and tide gauges, 23 MPAs and the main fairways.' },
  { icon: Bot, t: 'Conversational analyst', d: 'Plain-language questions in English and Chinese, planned by an LLM, executed deterministically.' },
  { icon: Layers, t: 'Visible reasoning engine', d: 'Every stage animates: parsed predicates, the typed DAG, validator fixes, per-operator execution timings.' },
  { icon: FileCheck2, t: 'Verifiable answers', d: 'Confidence gauge, uncertainty bounds, data lineage and an exportable, replayable pipeline on every result.' },
  { icon: Radar, t: 'Autonomous agents', d: 'Five monitors watch for MPA intrusion, AIS dark vessels, surge residuals, sea state and congestion — unprompted.' },
  { icon: Code2, t: 'Embeddable API', d: 'POST a question to /api/v1/plan and receive a typed, validated geoprocessing DAG.' },
]

const FABRIC = [
  ['Vertical datum conflict', 'Chart datum, MSL and EGM96 harmonised to NHD85 before computation — the validator inserts the step automatically.'],
  ['Horizontal CRS', 'WGS84 sources reprojected to CGCS2000, China’s national frame, natively.'],
  ['Trajectory data at scale', 'AIS compressed into stop/move segments and H3-indexed density surfaces.'],
  ['Temporal misalignment', 'Epoch-aware joins across a 2021 survey, today’s AIS stream and hourly buoy series.'],
  ['Sparse sampling', 'Point sensors reported with explicit, propagated uncertainty — never silent gap-filling.'],
]

const TEAM = [
  { n: 'Rudra Keshwani', r: 'Founder & CEO', b: 'QUT · Business (Entrepreneurship) & IT (Artificial Intelligence)', f: 'Product vision, technical architecture, AI/ML systems, Shenzhen localisation' },
  { n: 'Harrison Hughes', r: 'Co-Founder, Engineering', b: 'UQ · Bachelor & Master of Mechanical Engineering', f: 'Systems engineering, computational & hydrodynamic modelling, technical validation' },
  { n: 'Sukhman Kaur', r: 'Co-Founder, Technology', b: 'QUT · Information Technology (Dean’s Scholar)', f: 'Full-stack platform, data pipelines, UI/UX, developer experience & API' },
]

export default function Landing() {
  const live = CONNECTORS.filter((c) => c.mode === 'live').length
  const sim = CONNECTORS.filter((c) => c.mode === 'simulated').length

  return (
    <div className="relative overflow-x-hidden bg-abyss text-slate-200">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[1100px] grid-bg opacity-60 [mask-image:linear-gradient(to_bottom,black,transparent)]" />
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[700px] w-[1100px] -translate-x-1/2 rounded-full bg-brand/25 blur-[140px]" />
      <svg className="pointer-events-none absolute inset-x-0 top-[520px] h-[420px] w-full opacity-40" viewBox="0 0 1440 420" preserveAspectRatio="none">
        {Array.from({ length: 9 }, (_, i) => (
          <path
            key={i}
            d={`M0 ${120 + i * 30} C 240 ${80 + i * 30}, 480 ${170 + i * 30}, 720 ${120 + i * 30} S 1200 ${70 + i * 30}, 1440 ${130 + i * 30}`}
            stroke="#2dd4bf"
            strokeOpacity={0.5 - i * 0.05}
            strokeWidth="1"
            fill="none"
            className="animate-float"
            style={{ animationDelay: `${i * -0.8}s` }}
          />
        ))}
      </svg>

      <header className="sticky top-0 z-40 border-b border-white/5 bg-abyss/70 backdrop-blur-xl">
        <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <Logo size={30} />
            <span className="font-display text-[17px] font-semibold tracking-tight text-white">
              IntelliGIS <span className="text-aqua">Marine</span>
            </span>
          </Link>
          <div className="hidden items-center gap-7 text-[13.5px] text-slate-400 md:flex">
            <a href="#product" className="transition hover:text-white">Product</a>
            <a href="#engine" className="transition hover:text-white">Engine</a>
            <a href="#applications" className="transition hover:text-white">Applications</a>
            <a href="#fabric" className="transition hover:text-white">Data fabric</a>
            <a href="#shenzhen" className="transition hover:text-white">Shenzhen</a>
            <a href="#team" className="transition hover:text-white">Team</a>
            <Link href="/developers" className="transition hover:text-white">Developers</Link>
          </div>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link href="/console" className="group flex items-center gap-1.5 rounded-full bg-gradient-to-r from-brand to-aqua px-4 py-2 text-[13px] font-semibold text-abyss shadow-lg shadow-teal-500/25 transition hover:shadow-teal-400/40">
              Launch console <ArrowRight size={14} className="transition group-hover:translate-x-0.5" />
            </Link>
          </div>
        </nav>
      </header>

      <section className="relative mx-auto grid max-w-7xl items-center gap-14 px-6 pb-20 pt-16 lg:grid-cols-[1.05fr_1fr] lg:pt-24">
        <div className="animate-fade-up">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-aqua/25 bg-aqua/10 px-3 py-1 text-[11.5px] font-medium text-aqua-200">
            <span className="h-1.5 w-1.5 animate-blink rounded-full bg-aqua" />
            10th China (Shenzhen) I&amp;E International Competition · Marine Economy track
          </div>
          <h1 className="font-display text-[48px] font-semibold leading-[1.02] tracking-tight text-white sm:text-[64px]">
            Ask the ocean
            <br />a question in
            <br />
            <span className="bg-gradient-to-r from-aqua via-teal-200 to-sky-300 bg-clip-text text-transparent">plain language.</span>
          </h1>
          <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-slate-300">
            A purpose-built spatial reasoning engine fuses satellite, AIS, buoy and oceanographic data into <span className="text-white">verifiable marine analysis in seconds rather than weeks</span>.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <Link href="/console?demo=1" className="group flex items-center gap-2 rounded-full bg-gradient-to-r from-brand to-aqua px-6 py-3.5 text-[14.5px] font-semibold text-abyss shadow-xl shadow-teal-500/30 transition hover:scale-[1.02]">
              <PlayCircle size={18} /> Watch the 60-second guided demo
            </Link>
            <Link href="/console" className="flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-6 py-3.5 text-[14.5px] font-medium text-white transition hover:bg-white/10">
              Open the live console <ArrowRight size={16} />
            </Link>
          </div>
          <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-[12.5px] text-slate-400">
            {['LLM plans, engine computes', 'CGCS2000 + vertical datums', 'English & 中文', 'Lineage on every answer'].map((x) => (
              <span key={x} className="flex items-center gap-1.5">
                <CheckCircle2 size={14} className="text-aqua" /> {x}
              </span>
            ))}
          </div>
        </div>
        <HeroVisual />
      </section>

      <ProductReveal />

      <section className="relative mx-auto max-w-7xl px-6">
        <div className="glass grid grid-cols-2 gap-px overflow-hidden rounded-3xl md:grid-cols-5">
          {STATS.map((s, i) => (
            <div key={s.l} className="animate-fade-up bg-abyss/40 p-6" style={{ animationDelay: `${i * 80}ms` }}>
              <div className="font-display text-[30px] font-semibold tracking-tight text-white">{s.v}</div>
              <div className="mt-1 text-[12.5px] font-medium text-slate-300">{s.l}</div>
              <div className="text-[11.5px] text-slate-500">{s.s}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="relative mx-auto max-w-7xl px-6 py-28">
        <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <Eyebrow>The problem</Eyebrow>
            <h2 className="font-display text-[40px] font-semibold leading-tight tracking-tight text-white">The ocean is measured, not understood.</h2>
            <p className="mt-5 text-[16px] leading-relaxed text-slate-400">
              The ocean is now the most heavily instrumented environment on Earth. Yet a marine question still takes weeks of specialist analysis. Storm-surge exposure goes unmapped, port expansions are sited on intuition, offshore leases are awarded on stale surveys.
            </p>
            <p className="mt-4 text-[16px] font-medium text-white">The data exists. Nobody can interrogate it.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              ['Supply of skill', 'Marine spatial analysis needs GIS + oceanography + remote sensing. Very few people hold all three.'],
              ['Fragmentation', 'Every dataset arrives in a different projection, resolution, vertical datum and epoch. Fusing them is the whole job.'],
              ['Time cost', 'A coastal-risk or site-suitability study takes a consultancy weeks to months, at consultancy rates.'],
              ['General LLMs fail', 'They predict tokens, not geometry — and a 1.5 m datum error inverts a flooding answer entirely.'],
            ].map(([t, d]) => (
              <div key={t} className="rounded-2xl border border-white/8 bg-white/[0.025] p-5 transition hover:border-aqua/30 hover:bg-white/[0.04]">
                <div className="mb-2 font-display text-[16px] font-semibold text-white">{t}</div>
                <div className="text-[13.5px] leading-relaxed text-slate-400">{d}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="product" className="relative mx-auto max-w-7xl px-6 pb-28">
        <div className="mb-12 max-w-2xl">
          <Eyebrow>See it in action</Eyebrow>
          <h2 className="font-display text-[40px] font-semibold leading-tight tracking-tight text-white">Real ships. Real storms. Real answers.</h2>
          <p className="mt-4 text-[16px] text-slate-400">Every frame below is the running MVP — captured straight from the console, not a design mock-up.</p>
        </div>
        <ScreenShowcase />
      </section>

      <section id="engine" className="relative border-y border-white/5 bg-deep/60 py-28">
        <div className="mx-auto max-w-7xl px-6">
          <div className="mx-auto max-w-3xl text-center">
            <Eyebrow center>Core technology I · Spatial reasoning engine</Eyebrow>
            <h2 className="font-display text-[40px] font-semibold leading-tight tracking-tight text-white">The LLM plans. A deterministic engine computes.</h2>
            <p className="mt-4 text-[16px] text-slate-400">Geometry is never hallucinated. Every question becomes a typed, validated, replayable geoprocessing pipeline — and you can watch each stage happen in the console.</p>
          </div>
          <div className="relative mt-16 grid gap-4 md:grid-cols-5">
            <div className="absolute left-[8%] right-[8%] top-7 hidden h-px bg-gradient-to-r from-transparent via-aqua/50 to-transparent md:block" />
            {STAGES.map((s, i) => (
              <div key={s.n} className="relative animate-fade-up" style={{ animationDelay: `${i * 100}ms` }}>
                <div className="relative z-10 mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-aqua/30 bg-navy font-display text-[17px] font-semibold text-aqua shadow-lg shadow-teal-900/40">{s.n}</div>
                <div className="text-center font-display text-[16px] font-semibold text-white">{s.t}</div>
                <div className="mt-2 text-center text-[13px] leading-relaxed text-slate-400">{s.d}</div>
              </div>
            ))}
          </div>

          <div className="glass mt-16 overflow-hidden rounded-3xl">
            <div className="grid gap-px md:grid-cols-[1.1fr_1fr]">
              <div className="space-y-4 p-7 font-mono text-[12.5px]">
                <Row k="Question" v="“Which coastal assets in this bay are exposed to a 1-in-100-year storm surge under a 0.5 m sea-level-rise scenario?”" plain />
                <Row k="Predicates" v="INTERSECTS(surge_extent) ∧ ELEVATION(< surge_height + slr) ∧ CLASS(asset)" />
                <Row k="Plan" v="load(DEM, assets, tide) → harmonize(vertical_datum) → surge_model(rp=100) → add(slr=0.5 m) → inundate → intersect → rank(exposure)" />
                <Row k="Validation" v="Heights unified to MSL / NHD85 · horizontal CRS → CGCS2000 · surge in metres ✓" />
              </div>
              <div className="flex flex-col justify-between gap-6 bg-gradient-to-br from-brand/20 to-transparent p-7">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-aqua">Worked example — run it live</div>
                  <p className="mt-2 text-[15px] text-slate-300">This is not a mock-up. The console computes this from real terrain tiles, a fitted extreme-value surge model and a 1,400-asset registry, then ranks each asset by flood probability.</p>
                </div>
                <Link href={q(APPS[0].query)} className="group inline-flex w-fit items-center gap-2 rounded-full bg-white px-5 py-2.5 text-[13.5px] font-semibold text-abyss transition hover:bg-aqua-200">
                  Run the surge analysis <ArrowRight size={15} className="transition group-hover:translate-x-0.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="applications" className="mx-auto max-w-7xl px-6 py-28">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <Eyebrow>Lead marine applications</Eyebrow>
            <h2 className="font-display text-[40px] font-semibold leading-tight tracking-tight text-white">One engine. Every question below runs live.</h2>
          </div>
          <p className="max-w-md text-[14.5px] text-slate-400">Each card deep-links into the console with the question pre-loaded. Three verticals is a go-to-market choice, not three products to build.</p>
        </div>
        <div className="mt-12 grid gap-5 md:grid-cols-2">
          {APPS.map((a) => (
            <Link key={a.title} href={q(a.query)} className="group relative overflow-hidden rounded-3xl border border-white/8 bg-gradient-to-br from-navy/80 to-abyss p-7 transition duration-300 hover:-translate-y-1 hover:border-aqua/40 hover:shadow-2xl hover:shadow-teal-900/30">
              <div className="absolute -right-16 -top-16 h-48 w-48 rounded-full bg-aqua/10 blur-3xl transition group-hover:bg-aqua/20" />
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-aqua/15 text-aqua ring-1 ring-aqua/30">
                  <a.icon size={20} />
                </span>
                <span className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-slate-400">{a.tag}</span>
              </div>
              <h3 className="mt-5 font-display text-[23px] font-semibold text-white">{a.title}</h3>
              <p className="mt-2.5 text-[14px] leading-relaxed text-slate-400">{a.body}</p>
              <div className="mt-5 rounded-xl bg-white/[0.04] px-3.5 py-2.5 font-mono text-[11.5px] text-aqua-200 ring-1 ring-white/5">“{a.query}”</div>
              <div className="mt-5 flex items-center justify-between">
                <span className="text-[12px] text-slate-500">{a.buyer}</span>
                <span className="flex items-center gap-1 text-[13px] font-semibold text-aqua">
                  Run live <ArrowRight size={14} className="transition group-hover:translate-x-1" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="border-y border-white/5 bg-deep/60 py-28">
        <div className="mx-auto max-w-7xl px-6">
          <div className="max-w-2xl">
            <Eyebrow>Built, not slideware</Eyebrow>
            <h2 className="font-display text-[40px] font-semibold leading-tight tracking-tight text-white">What the R1 MVP already does</h2>
          </div>
          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {PROOF.map((p) => (
              <div key={p.t} className="rounded-2xl border border-white/8 bg-abyss/50 p-6 transition hover:border-aqua/30">
                <p.icon size={22} className="text-aqua" />
                <div className="mt-4 font-display text-[17px] font-semibold text-white">{p.t}</div>
                <div className="mt-1.5 text-[13.5px] leading-relaxed text-slate-400">{p.d}</div>
              </div>
            ))}
          </div>
        </div>
        <Filmstrip />
      </section>

      <section id="fabric" className="mx-auto max-w-7xl px-6 py-28">
        <div className="grid gap-14 lg:grid-cols-2">
          <div>
            <Eyebrow>Core technology II · Marine data fabric</Eyebrow>
            <h2 className="font-display text-[40px] font-semibold leading-tight tracking-tight text-white">Latitude, longitude, depth and time — one reference frame.</h2>
            <p className="mt-5 text-[16px] text-slate-400">Fusing marine sources across space, depth and time is where most geospatial AI fails. That frame is what makes a marine digital twin possible, and a conversational answer trustworthy enough to act on.</p>
            <div className="mt-8 grid grid-cols-3 gap-3">
              <Mini v={String(CONNECTORS.length)} l="named connectors" />
              <Mini v="12" l="R1 operators" />
              <Mini v="4D" l="lat · lon · depth · t" />
            </div>
            <p className="mt-4 text-[12px] text-slate-500">
              In this MVP: {live} connectors stream live public data, {sim} are high-fidelity simulations, the rest are catalogued for R1.
            </p>
          </div>
          <div className="space-y-3">
            {FABRIC.map(([t, d]) => (
              <div key={t} className="flex gap-4 rounded-2xl border border-white/8 bg-white/[0.02] p-5">
                <Database size={18} className="mt-0.5 shrink-0 text-aqua" />
                <div>
                  <div className="font-display text-[15.5px] font-semibold text-white">{t}</div>
                  <div className="mt-1 text-[13.5px] text-slate-400">{d}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="shenzhen" className="relative overflow-hidden border-y border-white/5 bg-gradient-to-b from-navy/70 to-abyss py-28">
        <div className="mx-auto max-w-7xl px-6">
          <div className="grid gap-14 lg:grid-cols-[1fr_1fr]">
            <div>
              <Eyebrow>Why Shenzhen</Eyebrow>
              <h2 className="font-display text-[40px] font-semibold leading-tight tracking-tight text-white">Built for the Global Ocean Centre City.</h2>
              <ul className="mt-7 space-y-4 text-[15px] text-slate-300">
                {[
                  'Coastal Zone & Marine Spatial Plan 2025–2035: 2,030 km² of sea, 51 islands, three bays and one estuary to plan and manage.',
                  'Native CGCS2000, Chinese chart datum and a bilingual interface — not a translation layer.',
                  'Software, not hardware: capital-light entry into a capital-heavy industry. We fund no vessels and no terminals.',
                  'A staged plan to incorporate in Shenzhen as our permanent APAC marine headquarters.',
                ].map((x) => (
                  <li key={x} className="flex gap-3">
                    <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-aqua" /> {x}
                  </li>
                ))}
              </ul>
            </div>
            <div className="grid content-start gap-4 sm:grid-cols-2">
              <Card icon={Boxes} t="Business model" d="Free → ¥720/user/mo Professional → ¥3,200/mo Team → port, agency & energy licences from ¥180K/yr." />
              <Card icon={Clock} t="Roadmap" d="R1 engine MVP · R2 4D fabric & H3 trajectories · R3 predictive layer · R4 live twins & autonomous agents." />
              <Card icon={Ship} t="Go-to-market" d="Land in research institutes, prove in marine agencies, scale through ports, energy and channel partners." />
              <div className="keep-dark rounded-2xl bg-gradient-to-br from-brand to-teal-700 p-6 shadow-xl shadow-teal-900/40">
                <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-teal-100">The ask</div>
                <div className="mt-2 font-display text-[34px] font-semibold text-white">¥8M seed</div>
                <div className="mt-1 text-[13px] text-teal-50/90">18-month runway to marine-agency revenue and a Shenzhen entity.</div>
              </div>
            </div>
          </div>
          <p className="mt-12 text-center text-[13px] text-slate-500">Pre-revenue and honest about it. We would rather state our stage precisely than inflate it.</p>
        </div>
      </section>

      <section id="team" className="mx-auto max-w-7xl px-6 py-28">
        <div className="text-center">
          <Eyebrow center>Founding team</Eyebrow>
          <h2 className="font-display text-[40px] font-semibold tracking-tight text-white">Three complementary founders</h2>
        </div>
        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {TEAM.map((m) => (
            <div key={m.n} className="rounded-3xl border border-white/8 bg-gradient-to-b from-navy/60 to-abyss p-7 text-center transition hover:border-aqua/30">
              <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-brand to-aqua font-display text-[24px] font-semibold text-abyss shadow-lg shadow-teal-900/50">
                {m.n.split(' ').map((p) => p[0]).join('')}
              </div>
              <div className="mt-5 font-display text-[19px] font-semibold text-white">{m.n}</div>
              <div className="text-[13px] font-medium text-aqua">{m.r}</div>
              <div className="mt-3 text-[12.5px] text-slate-400">{m.b}</div>
              <div className="mt-3 text-[12.5px] text-slate-500">{m.f}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 pb-28">
        <div className="relative overflow-hidden rounded-[32px] border border-aqua/20 bg-gradient-to-br from-navy via-deep to-abyss p-12 text-center md:p-16">
          <div className="pointer-events-none absolute inset-0 grid-bg opacity-50" />
          <div className="pointer-events-none absolute left-1/2 top-0 h-72 w-[700px] -translate-x-1/2 rounded-full bg-aqua/20 blur-[100px]" />
          <div className="relative">
            <p className="font-display text-[20px] text-slate-300">Seventy percent of the planet is water.</p>
            <h2 className="mt-2 font-display text-[44px] font-semibold leading-tight tracking-tight text-white">Almost none of it can be asked a question.</h2>
            <div className="mt-9 flex flex-wrap justify-center gap-3">
              <Link href="/console?demo=1" className="flex items-center gap-2 rounded-full bg-gradient-to-r from-brand to-aqua px-7 py-3.5 text-[15px] font-semibold text-abyss shadow-xl shadow-teal-500/30 transition hover:scale-[1.02]">
                <PlayCircle size={18} /> Start the guided demo
              </Link>
              <Link href="/developers" className="flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-7 py-3.5 text-[15px] font-medium text-white transition hover:bg-white/10">
                <Code2 size={17} /> Explore the API
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-white/5 py-10">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 text-[12.5px] text-slate-500">
          <div className="flex items-center gap-2.5">
            <Logo size={22} />
            <span>IntelliGIS Marine · Brisbane ⇄ Shenzhen · Rudra Keshwani, Founder &amp; CEO</span>
          </div>
          <span>Terrain © AWS Terrain Tiles (Mapzen) · basemaps © Esri, GEBCO, NOAA · live AIS © aisstream.io · sensor and typhoon feeds simulated for demonstration</span>
        </div>
      </footer>
    </div>
  )
}

function Eyebrow({ children, center }: { children: React.ReactNode; center?: boolean }) {
  return <div className={`mb-4 flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.2em] text-aqua ${center ? 'justify-center' : ''}`}>{children}</div>
}

function Row({ k, v, plain }: { k: string; v: string; plain?: boolean }) {
  return (
    <div className="grid grid-cols-[96px_1fr] gap-3">
      <span className="text-[10.5px] uppercase tracking-wider text-slate-500">{k}</span>
      <span className={plain ? 'font-sans text-[14px] text-white' : 'text-aqua-200'}>{v}</span>
    </div>
  )
}

function Mini({ v, l }: { v: string; l: string }) {
  return (
    <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
      <div className="font-display text-[28px] font-semibold text-white">{v}</div>
      <div className="text-[11.5px] text-slate-400">{l}</div>
    </div>
  )
}

function Card({ icon: Icon, t, d }: { icon: typeof Boxes; t: string; d: string }) {
  return (
    <div className="rounded-2xl border border-white/8 bg-abyss/50 p-6">
      <Icon size={20} className="text-aqua" />
      <div className="mt-3 font-display text-[16px] font-semibold text-white">{t}</div>
      <div className="mt-1.5 text-[13px] leading-relaxed text-slate-400">{d}</div>
    </div>
  )
}
