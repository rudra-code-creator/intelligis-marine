'use client'

import Image from 'next/image'
import type { StaticImageData } from 'next/image'
import Link from 'next/link'
import { useState } from 'react'
import { ArrowRight, Hexagon, Radio, Tornado } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import liveGba from '@/assets/screens/live-gba.webp'
import typhoonCone from '@/assets/screens/typhoon-cone.webp'
import density from '@/assets/screens/density.webp'

const SLIDE_MS = 6500

interface Slide {
  id: string
  icon: LucideIcon
  title: string
  body: string
  stats: [string, string][]
  img: StaticImageData
  alt: string
}

const SLIDES: Slide[] = [
  {
    id: 'live',
    icon: Radio,
    title: 'Every shipping lane, Fuzhou to Malacca',
    body: 'Container ships, tankers, LNG carriers, ferries and fishing fleets move along the real fairways of the South China Sea. Live AISStream positions can be switched on as an experimental feed.',
    stats: [['~1,100', 'vessels'], ['48', 'ports'], ['16', 'flag states']],
    img: liveGba,
    alt: 'Console showing live AIS vessels around Hong Kong, Shenzhen and the Pearl River Delta on Esri imagery',
  },
  {
    id: 'typhoon',
    icon: Tornado,
    title: 'Typhoon intelligence',
    body: 'Track, forecast cone and gale / storm / typhoon wind radii for Typhoon 2618, with sustained winds at every major port updating as the storm moves.',
    stats: [['52 m/s', 'peak wind'], ['936 hPa', 'central pressure'], ['8', 'ports monitored']],
    img: typhoonCone,
    alt: 'Console showing the Typhoon 2618 forecast cone and wind field approaching the Guangdong coast',
  },
  {
    id: 'density',
    icon: Hexagon,
    title: 'H3 traffic density',
    body: 'AIS trajectories aggregated into H3 hexagons expose the real shipping lanes, anchorages and fishing grounds — the base layer for siting, risk and congestion analysis.',
    stats: [['H3 r5–r8', 'resolutions'], ['30 d', 'archive'], ['1,593', 'msgs/s ingest']],
    img: density,
    alt: 'Console showing H3 hexagon shipping density across the Pearl River Delta approaches',
  },
]

export function ScreenShowcase() {
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)
  const slide = SLIDES[active]

  return (
    <div className="grid items-center gap-10 lg:grid-cols-[0.82fr_1.18fr]" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="space-y-2.5">
        {SLIDES.map((s, i) => {
          const on = i === active
          return (
            <button
              key={s.id}
              onClick={() => setActive(i)}
              className={`group relative block w-full overflow-hidden rounded-2xl border p-5 text-left transition duration-300 ${on ? 'border-aqua/40 bg-aqua/[0.06] shadow-xl shadow-teal-900/20' : 'border-white/8 bg-white/[0.02] hover:border-white/15 hover:bg-white/[0.04]'}`}
            >
              <div className="flex items-center gap-3">
                <span className={`flex h-10 w-10 items-center justify-center rounded-xl ring-1 transition ${on ? 'bg-aqua/20 text-aqua ring-aqua/40' : 'bg-white/5 text-slate-400 ring-white/10 group-hover:text-slate-200'}`}>
                  <s.icon size={18} />
                </span>
                <span className={`font-display text-[17px] font-semibold transition ${on ? 'text-white' : 'text-slate-300'}`}>{s.title}</span>
              </div>
              <div className={`grid transition-all duration-500 ${on ? 'mt-3 grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                <div className="overflow-hidden">
                  <p className="text-[13.5px] leading-relaxed text-slate-400">{s.body}</p>
                  <div className="mt-4 grid grid-cols-3 gap-2">
                    {s.stats.map(([v, l]) => (
                      <div key={l} className="rounded-xl bg-white/[0.04] px-2.5 py-2 ring-1 ring-white/5">
                        <div className="font-display text-[16px] font-semibold text-white">{v}</div>
                        <div className="text-[10.5px] text-slate-500">{l}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              {on && (
                <span
                  key={`${s.id}-${active}`}
                  className="progress-bar absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-brand to-aqua"
                  style={{ animationDuration: `${SLIDE_MS}ms`, animationPlayState: paused ? 'paused' : 'running' }}
                  onAnimationEnd={() => setActive((a) => (a + 1) % SLIDES.length)}
                />
              )}
            </button>
          )
        })}
        <Link href="/console" className="group mt-3 inline-flex items-center gap-1.5 pl-1 text-[13.5px] font-semibold text-aqua">
          Open the console and explore it yourself <ArrowRight size={15} className="transition group-hover:translate-x-1" />
        </Link>
      </div>

      <div className="relative">
        <div className="pointer-events-none absolute -inset-6 rounded-[40px] bg-gradient-to-br from-aqua/20 via-brand/10 to-sky-500/20 blur-3xl" />
        <div className="screen-frame relative overflow-hidden rounded-2xl bg-deep">
          <div className="flex items-center gap-1.5 border-b border-white/10 bg-navy/90 px-3.5 py-2">
            <span className="h-2 w-2 rounded-full bg-rose-400/80" />
            <span className="h-2 w-2 rounded-full bg-amber-300/80" />
            <span className="h-2 w-2 rounded-full bg-emerald-400/80" />
            <span className="ml-3 font-mono text-[10.5px] text-slate-500">console · {slide.title.toLowerCase()}</span>
          </div>
          <div className="relative aspect-[910/589] overflow-hidden">
            {SLIDES.map((s, i) => (
              <div key={s.id} className={`absolute inset-0 transition-opacity duration-700 ${i === active ? 'opacity-100' : 'opacity-0'}`} aria-hidden={i !== active}>
                <Image
                  key={i === active ? `${s.id}-on` : s.id}
                  src={s.img}
                  alt={s.alt}
                  placeholder="blur"
                  fill
                  sizes="(min-width: 1024px) 720px, 100vw"
                  className={`object-cover object-left-top ${i === active ? 'ken-burns' : ''}`}
                />
              </div>
            ))}
            <div className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/5" />
          </div>
        </div>
        <div className="mt-4 flex justify-center gap-2">
          {SLIDES.map((s, i) => (
            <button key={s.id} onClick={() => setActive(i)} aria-label={s.title} className={`h-1.5 rounded-full transition-all duration-500 ${i === active ? 'w-8 bg-aqua' : 'w-1.5 bg-white/20 hover:bg-white/40'}`} />
          ))}
        </div>
      </div>
    </div>
  )
}
