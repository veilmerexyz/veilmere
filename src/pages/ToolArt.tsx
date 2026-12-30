/* Tool photograph. The picture speaks for itself: nothing is written over it. */
export default function ToolArt({ name, className }: { name: string; className: string }) {
  return (
    <span className={`art art-${name} ${className}`} aria-hidden="true">
      <img src={`/art/${name}.webp`} alt="" width="1024" height="576" loading="lazy" />
    </span>
  )
}
