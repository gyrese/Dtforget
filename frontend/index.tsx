import { createRoot, type Root } from "react-dom/client"
import PlaceCard, { type PlaceCardProps } from "@/components/ui/card-23"

const roots = new WeakMap<Element, Root>()
export function render(element: Element, props: PlaceCardProps) {
  let root = roots.get(element)
  if (!root) {
    root = createRoot(element)
    roots.set(element, root)
  }
  root.render(<PlaceCard {...props} embedded />)
}
export function dispose(element: Element) {
  roots.get(element)?.unmount()
  roots.delete(element)
}
