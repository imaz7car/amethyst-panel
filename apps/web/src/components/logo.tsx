import Image from "next/image"
import { cn } from "@/lib/utils"

interface LogoProps {
  className?: string
  size?: "sm" | "md" | "lg" | "xl"
  showText?: boolean
}

const sizes = {
  sm: { width: 32, height: 32, textSize: "text-lg" },
  md: { width: 48, height: 48, textSize: "text-xl" },
  lg: { width: 64, height: 64, textSize: "text-2xl" },
  xl: { width: 96, height: 96, textSize: "text-3xl" },
}

export function Logo({ className, size = "md", showText = true }: LogoProps) {
  const { width, height, textSize } = sizes[size]

  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div className="relative">
        <Image
          src="/logo.png"
          alt="Amethyst Panel"
          width={width}
          height={height}
          className="rounded-lg"
          priority
        />
      </div>
      {showText && (
        <span className={cn("font-bold tracking-tight", textSize)}>
          Amethyst Panel
        </span>
      )}
    </div>
  )
}
