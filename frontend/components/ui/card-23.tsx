import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { useState } from "react"

export interface PlaceCardProps {
  title?: string
  description?: string
  image?: string
  href?: string
  grayscale?: boolean
  embedded?: boolean
  fallback?: string
  memberships?: string
}

export default function PlaceCard({
  title = "Whispering Grasslands",
  description = "Open plains and quiet trails, best explored at golden hour.",
  image = "https://cdn.21st.dev/assets/localized/9c63a565817f73c372e52a92c50bfa44a631f64ad8fde1e9fd398f5ff073dd5e.webp",
  href = "#", embedded, fallback, memberships, grayscale = false,
}: PlaceCardProps) {
  const [failed, setFailed] = useState("")
  const card = (
    <Card className="dt-jacket group relative h-90 w-80 gap-0 overflow-hidden rounded-2xl border-border p-0">
      <img src={failed === image ? fallback : image} alt={embedded ? "" : title}
        onError={() => setFailed(image)} loading="lazy"
        className={cn("absolute inset-0 h-full w-full object-cover transition-all duration-300 ease-out group-hover:scale-106", grayscale && "grayscale group-hover:grayscale-0")} />
      <div className="pointer-events-none absolute inset-0 bg-linear-to-t from-black/85 via-black/10 to-transparent" />
      <CardContent className="absolute inset-x-0 bottom-0 p-5">
        <p className="text-lg font-medium text-white">{title}</p>
        <p className="max-w-60 text-sm text-white/60">{description}</p>
        {memberships && <small className="dt-memberships" title={memberships}>{memberships}</small>}
      </CardContent>
    </Card>
  )
  return embedded ? card : <div className="p-6"><a href={href} className="block">{card}</a></div>
}
