"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  LayoutDashboard,
  Terminal,
  FolderOpen,
  Database,
  Calendar,
  Users,
  Archive,
  Network,
  Power,
  Settings,
  Activity,
  LogOut,
} from "lucide-react"
import { Logo } from "@/components/logo"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { ModeToggle } from "@/components/mode-toggle"
import { useAuthStore } from "@/stores/auth"
import { cn } from "@/lib/utils"

const sidebarItems = [
  { icon: LayoutDashboard, label: "Servers", href: "/dashboard" },
  { icon: Terminal, label: "Console", href: "/dashboard/console" },
  { icon: Users, label: "Players", href: "/dashboard/players" },
  { icon: FolderOpen, label: "Files", href: "/dashboard/files" },
  { icon: Database, label: "Databases", href: "/dashboard/databases" },
  { icon: Calendar, label: "Schedules", href: "/dashboard/schedules" },
  { icon: Users, label: "Users", href: "/dashboard/users" },
  { icon: Archive, label: "Backups", href: "/dashboard/backups" },
  { icon: Network, label: "Network", href: "/dashboard/network" },
  { icon: Power, label: "Startup", href: "/dashboard/startup" },
  { icon: Settings, label: "Settings", href: "/dashboard/settings" },
  { icon: Activity, label: "Activity", href: "/dashboard/activity" },
]

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const router = useRouter()
  const pathname = usePathname()
  const { isAuthenticated, logout, user } = useAuthStore()

  useEffect(() => {
    if (!isAuthenticated) {
      router.push("/login")
    }
  }, [isAuthenticated, router])

  if (!isAuthenticated) {
    return null
  }

  return (
    <div className="min-h-screen flex">
      {/* Sidebar */}
      <aside className="w-64 border-r bg-card flex flex-col">
        <div className="p-6">
          <Link href="/dashboard">
            <Logo size="sm" />
          </Link>
        </div>

        <Separator />

        <nav className="flex-1 p-4 space-y-1">
          {sidebarItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors",
                pathname === item.href
                  ? "bg-amethyst-100 text-amethyst-900 dark:bg-amethyst-900/50 dark:text-amethyst-100"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              )}
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </Link>
          ))}
        </nav>

        <Separator />

        <div className="p-4 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">{user?.username}</span>
            <ModeToggle />
          </div>
          <Button
            variant="outline"
            className="w-full"
            onClick={() => {
              logout()
              router.push("/login")
            }}
          >
            <LogOut className="mr-2 h-4 w-4" />
            Logout
          </Button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-auto">
        <div className="p-8">{children}</div>
      </main>
    </div>
  )
}
