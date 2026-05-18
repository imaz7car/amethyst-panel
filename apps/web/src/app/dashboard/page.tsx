"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Plus, Server, Activity, Users, HardDrive } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import api from "@/lib/api"
import { Server as ServerType } from "@/types"

const statusColors = {
  INSTALLING: "bg-yellow-500",
  OFFLINE: "bg-gray-500",
  STARTING: "bg-blue-500",
  RUNNING: "bg-green-500",
  STOPPING: "bg-orange-500",
  ERROR: "bg-red-500",
  MAINTENANCE: "bg-purple-500",
}

export default function DashboardPage() {
  const [servers, setServers] = useState<ServerType[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [stats, setStats] = useState({
    total: 0,
    running: 0,
    offline: 0,
    memory: 0,
  })

  useEffect(() => {
    loadServers()
  }, [])

  const loadServers = async () => {
    try {
      const response = await api.get("/api/servers")
      const serversData = response.data.servers
      setServers(serversData)
      
      // Calculate stats
      setStats({
        total: serversData.length,
        running: serversData.filter((s: ServerType) => s.status === "RUNNING").length,
        offline: serversData.filter((s: ServerType) => s.status === "OFFLINE").length,
        memory: serversData.reduce((acc: number, s: ServerType) => acc + s.memory, 0),
      })
    } catch (error) {
      console.error("Failed to load servers:", error)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-muted-foreground">
            Manage your Minecraft servers
          </p>
        </div>
        <Link href="/dashboard/servers/new">
          <Button>
            <Plus className="mr-2 h-4 w-4" />
            Create Server
          </Button>
        </Link>
      </div>

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Servers</CardTitle>
            <Server className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.total}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Running</CardTitle>
            <Activity className="h-4 w-4 text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-500">{stats.running}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Offline</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.offline}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Memory</CardTitle>
            <HardDrive className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{Math.round(stats.memory / 1024)} GB</div>
          </CardContent>
        </Card>
      </div>

      {/* Servers Grid */}
      <div>
        <h2 className="text-xl font-semibold mb-4">Your Servers</h2>
        {isLoading ? (
          <div className="text-center py-12 text-muted-foreground">
            Loading servers...
          </div>
        ) : servers.length === 0 ? (
          <Card className="p-12 text-center">
            <Server className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
            <CardTitle className="mb-2">No servers yet</CardTitle>
            <CardDescription className="mb-4">
              Create your first Minecraft server to get started
            </CardDescription>
            <Link href="/dashboard/servers/new">
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                Create Server
              </Button>
            </Link>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {servers.map((server) => (
              <Link key={server.id} href={`/dashboard/servers/${server.id}`}>
                <Card className="hover:border-amethyst-500 transition-colors cursor-pointer">
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-lg">{server.name}</CardTitle>
                      <Badge variant="secondary">{server.type}</Badge>
                    </div>
                    <CardDescription>{server.version}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className={`w-2 h-2 rounded-full ${statusColors[server.status]}`} />
                        <span className="text-sm text-muted-foreground">{server.status}</span>
                      </div>
                      <div className="text-sm text-muted-foreground">
                        {server.memory} MB RAM
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
