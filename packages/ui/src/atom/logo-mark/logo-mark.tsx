import { NAME } from "../../name.ts";

/**
 * The mark alone — for places too narrow for the wordmark (`Logo`). Like the
 * wordmark it takes the colour of the text around it, which the caller chooses
 * (`text-primary` in the sidebar); the caller also owns the size (`size-*`).
 *
 * Its three parts carry the wordmark's animation hooks (`logo-mark-front`,
 * `-back`, `-dot`): with `logo-animated` on it they beat as the wordmark's do
 * (styles/pages/layout.css), without it they stand still.
 */
export function LogoMark({
  label = NAME,
  className = "",
}: {
  /** Accessible name announced for the svg (`role="img"`). */
  label?: string;
  className?: string;
}) {
  return (
    <span className={`block ${className}`}>
      {/* overflow-visible: a beat scales a path past the viewBox's edge, where
          the default overflow would cut it flat. */}
      <svg
        className="size-full overflow-visible"
        role="img"
        aria-label={label}
        viewBox="0 0 593 591"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          className="logo-mark logo-mark-front"
          d="M390.409 293.143C393.23 273.402 398.384 249.935 387.92 233.288L387.93 233.282L387.885 233.215C376.449 217.235 352.757 213.102 333.419 208.272C268.503 195.307 197.414 179.908 130.764 169.219C113.263 167.053 95.2276 167.274 80.7324 174.43C51.3272 188.165 48.2671 223.746 72.3636 245.654C115.835 289.26 225.906 273.435 260.797 318.624C289.447 368.109 233.151 463.791 257.074 520.659C268.253 551.312 302.312 561.831 326.171 539.859C338.28 529.18 345.322 512.53 349.918 495.515C365.223 429.78 377.867 358.133 390.409 293.143Z"
          fill="currentColor"
        />
        <path
          className="logo-mark logo-mark-back"
          d="M571.958 107.387C582.218 123.598 576.895 146.669 574.12 165.923C561.441 231.481 548.285 304.389 533.266 370.94C528.977 387.314 522.725 403.385 511.349 413.951C488.209 436.336 451.753 427.055 440.017 396.631C415.602 339.956 473.001 244.416 445.567 192.983C409.796 147.612 302.246 164.849 259.443 121.201C235.95 99.2876 240.156 62.7019 268.968 49.2547C282.956 42.3705 300.192 42.3555 317.017 44.4718C383.156 55.2421 454.044 70.5354 518.503 83.3445C537.357 88.0299 560.675 91.8836 571.913 107.321L571.958 107.387Z"
          strokeWidth="30"
          stroke="currentColor"
        />
        <path
          className="logo-mark logo-mark-dot"
          d="M219.891 346.16C226.483 356.426 224.001 370.151 222.261 381.867C220.263 393.343 217.356 407.471 212.912 416.609C206.559 430.72 194.041 433.395 179.451 431.834C167.138 430.571 152.355 427.675 140.78 423.957C123.168 418.493 116.274 408.25 117.887 389.873C118.822 377.759 121.734 362.972 125.222 351.096C129.302 337.008 136.496 326.429 151.972 325.879C162.112 325.221 176.29 327.874 187.669 330.365C199.173 333.185 212.817 336.08 219.827 346.065L219.891 346.16Z"
          fill="currentColor"
        />
      </svg>
    </span>
  );
}
