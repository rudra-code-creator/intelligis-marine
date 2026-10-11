import Image from 'next/image'
import { Building2, Gauge, Ship, Tornado } from 'lucide-react'
import regionTyphoon from '@/assets/screens/region-typhoon.webp'

const CALLOUTS = [
  { icon: Ship, t: 'Vessel traffic', d: '~1,100 vessels · 16 flag states', pos: 'left-[-3%] top-[18%]', delay: '0s' },
  { icon: Tornado, t: 'Typhoon 2618', d: 'Track, cone & port winds', pos: 'right-[-3%] top-[30%]', delay: '-2.2s' },
  { icon: Building2, t: '48 ports · 23 MPAs', d: '31 buoys & tide gauges', pos: 'left-[2%] bottom-[14%]', delay: '-4.1s' },
  { icon: Gauge, t: 'Answers in seconds', d: 'Lineage on every result', pos: 'right-[1%] bottom-[8%]', delay: '-1.3s' },
]

export function ProductReveal() {
  return (
    <section className="relative mx-auto max-w-7xl px-6 pb-24">
      <div className="mx-auto mb-10 max-w-2xl text-center">
        <div className="mb-3 flex items-center justify-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.2em] text-aqua">
          <span className="h-1.5 w-1.5 animate-blink rounded-full bg-aqua" /> The console, live
        </div>
        <h2 className="font-display text-[34px] font-semibold leading-tight tracking-tight text-white sm:text-[40px]">The whole South China Sea, in one view.</h2>
        <p className="mt-3 text-[15.5px] text-slate-400">From Fuzhou and the Taiwan Strait to the Philippines, Vietnam, Malaysia, Singapore and the Malacca Strait — shipping, a live typhoon picture and every port, sensor and protected area on a single 4D twin.</p>
      </div>

      <div className="relative mx-auto max-w-6xl">
        <div className="pointer-events-none absolute -inset-x-10 top-16 h-3/4 rounded-full bg-aqua/20 blur-[120px]" />
        <div className="tilt-in relative overflow-hidden rounded-[22px] p-px">
          <div className="spin-border absolute inset-0" />
          <div className="absolute inset-0 rounded-[22px] bg-white/10" />
          <div className="screen-frame relative overflow-hidden rounded-[21px] bg-deep">
            <div className="flex items-center gap-3 border-b border-white/10 bg-navy/90 px-4 py-2.5">
              <div className="flex gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-300/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
              </div>
              <div className="mx-auto flex items-center gap-2 rounded-md bg-abyss/70 px-3 py-1 font-mono text-[11px] text-slate-400 ring-1 ring-white/10">
                <span className="h-1.5 w-1.5 animate-blink rounded-full bg-rose-400" /> intelligis.marine/console
              </div>
              <span className="hidden rounded bg-teal-400/15 px-1.5 py-0.5 text-[9.5px] font-bold tracking-wider text-teal-300 sm:block">LIVE AIS</span>
            </div>
            <div className="group relative overflow-hidden">
              <Image
                src={regionTyphoon}
                alt="IntelliGIS Marine console showing the Northern South China Sea with live vessels, regional ports and the Typhoon 2618 forecast cone"
                placeholder="blur"
                loading="eager"
                sizes="(min-width: 1200px) 1150px, 100vw"
                className="h-auto w-full transition duration-[1.6s] ease-out group-hover:scale-[1.03]"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-abyss/40 via-transparent to-transparent" />
              <div className="pointer-events-none absolute inset-x-0 top-0 h-24 animate-scan bg-gradient-to-b from-transparent via-aqua/[0.07] to-transparent" />
            </div>
          </div>
        </div>

        {CALLOUTS.map((c) => (
          <div key={c.t} className={`glass absolute hidden animate-float items-center gap-2.5 rounded-2xl px-3.5 py-2.5 lg:flex ${c.pos}`} style={{ animationDelay: c.delay }}>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-aqua/15 text-aqua ring-1 ring-aqua/30">
              <c.icon size={15} />
            </span>
            <div>
              <div className="font-display text-[13px] font-semibold text-white">{c.t}</div>
              <div className="text-[11px] text-slate-400">{c.d}</div>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
