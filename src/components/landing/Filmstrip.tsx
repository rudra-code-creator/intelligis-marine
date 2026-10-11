import Image from 'next/image'
import mapLive from '@/assets/screens/map-live.webp'
import mapTyphoon from '@/assets/screens/map-typhoon.webp'
import mapDensity from '@/assets/screens/map-density.webp'
import mapRegion from '@/assets/screens/map-region.webp'

const FRAMES = [
  { img: mapLive, label: 'Live AIS · Pearl River Delta' },
  { img: mapTyphoon, label: 'Typhoon 2618 · forecast cone' },
  { img: mapDensity, label: 'H3 shipping density' },
  { img: mapRegion, label: 'Regional picture · 4 provinces' },
]

export function Filmstrip() {
  const loop = [...FRAMES, ...FRAMES]
  return (
    <div className="group relative mt-14 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
      <div className="flex w-max animate-marquee gap-4 group-hover:[animation-play-state:paused]">
        {loop.map((f, i) => (
          <figure key={i} className="relative h-[220px] w-[300px] shrink-0 overflow-hidden rounded-2xl ring-1 ring-white/10" aria-hidden={i >= FRAMES.length}>
            <Image src={f.img} alt={i < FRAMES.length ? f.label : ''} placeholder="blur" fill sizes="300px" className="object-cover transition duration-700 hover:scale-110" />
            <figcaption className="keep-dark pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-abyss/90 to-transparent px-3.5 pb-3 pt-10 text-[12px] font-medium text-white">{f.label}</figcaption>
          </figure>
        ))}
      </div>
    </div>
  )
}
