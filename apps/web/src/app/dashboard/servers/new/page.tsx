"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Loader2, ArrowLeft, RefreshCw } from "lucide-react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import api from "@/lib/api"

const serverTypes = [
  { value: "PAPER", label: "Paper", description: "High-performance fork of Spigot with plugin support" },
  { value: "PURPUR", label: "Purpur", description: "Fork of Paper with additional features" },
  { value: "VANILLA", label: "Vanilla", description: "Official Minecraft server" },
  { value: "FABRIC", label: "Fabric", description: "Lightweight modding platform" },
  { value: "FORGE", label: "Forge", description: "Popular modding platform" },
  { value: "SPIGOT", label: "Spigot", description: "Performance optimized Bukkit" },
  { value: "BUKKIT", label: "Bukkit", description: "Classic plugin platform" },
]

interface VersionsData {
  versions: Record<string, string[]>
  lastUpdated: string
}

export default function CreateServerPage() {
  const router = useRouter()
  const [isLoading, setIsLoading] = useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [versionsData, setVersionsData] = useState<VersionsData | null>(null)
  const [error, setError] = useState("")
  const [nodes, setNodes] = useState<Array<{ id: string; name: string }>>([])
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    nodeId: "",
    version: "",
    type: "PAPER",
    memory: 2048,
    cpu: 100,
    disk: 10240,
  })

  // Fetch versions and nodes on mount
  useEffect(() => {
    loadVersions()
    loadNodes()
  }, [])

  const loadVersions = async () => {
    try {
      const response = await api.get("/api/versions/minecraft")
      setVersionsData(response.data)
      // Set default version if available
      if (response.data.versions?.PAPER?.length > 0 && !formData.version) {
        setFormData(prev => ({ ...prev, version: response.data.versions.PAPER[0] }))
      }
    } catch (error) {
      console.error("Failed to load versions:", error)
      setError("Failed to load Minecraft versions")
    }
  }

  const loadNodes = async () => {
    try {
      const response = await api.get("/api/nodes")
      setNodes(response.data.nodes)
      // Set default node
      if (response.data.nodes.length > 0 && !formData.nodeId) {
        setFormData(prev => ({ ...prev, nodeId: response.data.nodes[0].id }))
      }
    } catch (error) {
      console.error("Failed to load nodes:", error)
      setError("Failed to load nodes")
    }
  }

  const refreshVersions = async () => {
    setIsRefreshing(true)
    try {
      await api.post("/api/versions/minecraft/refresh")
      await loadVersions()
    } catch (error) {
      console.error("Failed to refresh versions:", error)
    } finally {
      setIsRefreshing(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.nodeId) {
      setError("Please select a node")
      return
    }
    if (!formData.version) {
      setError("Please select a version")
      return
    }

    setIsLoading(true)
    setError("")

    try {
      await api.post("/api/servers", formData)
      router.push("/dashboard")
    } catch (err: any) {
      setError(err.response?.data?.error || "Failed to create server")
    } finally {
      setIsLoading(false)
    }
  }

  // Get available versions for selected type
  const availableVersions = versionsData?.versions?.[formData.type] || []

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/dashboard">
          <Button variant="ghost" size="icon">
            <ArrowLeft className="h-4 w-4" />
          </Button>
        </Link>
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Create Server</h1>
          <p className="text-muted-foreground">Set up a new Minecraft server</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Server Details</CardTitle>
          <CardDescription>
            Configure your new Minecraft server
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleSubmit}>
          <CardContent className="space-y-4">
            {error && (
              <div className="p-3 text-sm text-red-500 bg-red-50 dark:bg-red-950/50 rounded-md">
                {error}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="name">Server Name *</Label>
              <Input
                id="name"
                placeholder="My Awesome Server"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Description (optional)</Label>
              <Input
                id="description"
                placeholder="A brief description of your server"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="node">Node *</Label>
              <select
                id="node"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={formData.nodeId}
                onChange={(e) => setFormData({ ...formData, nodeId: e.target.value })}
                required
              >
                <option value="">Select a node</option>
                {nodes.map((node) => (
                  <option key={node.id} value={node.id}>
                    {node.name}
                  </option>
                ))}
              </select>
              {nodes.length === 0 && (
                <p className="text-xs text-red-500">No nodes available. Please contact an administrator.</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="type">Server Type *</Label>
                <select
                  id="type"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={formData.type}
                  onChange={(e) => {
                    const newType = e.target.value
                    setFormData({ 
                      ...formData, 
                      type: newType,
                      version: versionsData?.versions?.[newType]?.[0] || ""
                    })
                  }}
                  required
                >
                  {serverTypes.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-muted-foreground">
                  {serverTypes.find(t => t.value === formData.type)?.description}
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="version">Version *</Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 px-2"
                    onClick={refreshVersions}
                    disabled={isRefreshing}
                  >
                    <RefreshCw className={`h-3 w-3 mr-1 ${isRefreshing ? 'animate-spin' : ''}`} />
                    Refresh
                  </Button>
                </div>
                <select
                  id="version"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={formData.version}
                  onChange={(e) => setFormData({ ...formData, version: e.target.value })}
                  required
                >
                  <option value="">Select version</option>
                  {availableVersions.map((v: string) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
                {versionsData?.lastUpdated && (
                  <p className="text-xs text-muted-foreground">
                    Last updated: {new Date(versionsData.lastUpdated).toLocaleString()}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="memory">Memory (MB) *</Label>
              <Input
                id="memory"
                type="number"
                value={formData.memory}
                onChange={(e) => setFormData({ ...formData, memory: parseInt(e.target.value) })}
                min={512}
                max={65536}
                required
              />
              <p className="text-xs text-muted-foreground">
                Recommended: 2048 MB (2 GB) for vanilla, 4096 MB (4 GB) for modded
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="cpu">CPU Limit (%)</Label>
                <Input
                  id="cpu"
                  type="number"
                  value={formData.cpu}
                  onChange={(e) => setFormData({ ...formData, cpu: parseInt(e.target.value) })}
                  min={50}
                  max={400}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="disk">Disk Space (MB)</Label>
                <Input
                  id="disk"
                  type="number"
                  value={formData.disk}
                  onChange={(e) => setFormData({ ...formData, disk: parseInt(e.target.value) })}
                  min={1024}
                  max={1000000}
                />
              </div>
            </div>

            <div className="pt-4">
              <Button 
                type="submit" 
                className="w-full" 
                disabled={isLoading || !formData.nodeId || !formData.version}
              >
                {isLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Creating...
                  </>
                ) : (
                  "Create Server"
                )}
              </Button>
            </div>
          </CardContent>
        </form>
      </Card>
    </div>
  )
}
