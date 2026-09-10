export default function Icon({ name, className = '', filled = false, size = 24 }) {
  return (
    <span
      className={`material-symbols-outlined ${className}`}
      style={{
        fontVariationSettings: filled ? "'FILL' 1" : "'FILL' 0",
        fontSize: size,
        lineHeight: 1,
      }}
    >
      {name}
    </span>
  )
}
