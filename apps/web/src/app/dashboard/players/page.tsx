"use client"

import { useEffect, useState } from "react"
import { useSearchParams } from "next/navigation"
import { Users, Shield, ShieldOff, UserPlus, UserMinus, Ban, CheckCircle, Crown, ShieldCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import api from "@/lib/api"

interface Player {
  name: string
  isOp: boolean
  isWhitelisted: boolean
}

interface BannedPlayer {
  name: string
  reason?: string
  expires?: string
}

export default function PlayersPage() {
  const searchParams = useSearchParams()
  const serverId = searchParams.get('serverId')
  
  const [onlinePlayers, setOnlinePlayers] = useState<Player[]>([])
  const [bannedPlayers, setBannedPlayers] = useState<BannedPlayer[]>([])
  const [whitelistedPlayers, setWhitelistedPlayers] = useState<string[]>([])
  const [playerCount, setPlayerCount] = useState(0)
  const [maxPlayers, setMaxPlayers] = useState(20)
  const [isLoading, setIsLoading] = useState(false)
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const [newPlayerName, setNewPlayerName] = useState("")
  const [banReason, setBanReason] = useState("")

  useEffect(() => {
    if (serverId) {
      loadPlayers()
      // Refresh every 10 seconds
      const interval = setInterval(loadPlayers, 10000)
      return () => clearInterval(interval)
    }
  }, [serverId])

  const loadPlayers = async () => {
    if (!serverId) return
    
    try {
      const response = await api.get(`/api/servers/${serverId}/players`)
      setOnlinePlayers(response.data.online)
      setBannedPlayers(response.data.banned)
      setWhitelistedPlayers(response.data.whitelisted)
      setPlayerCount(response.data.count)
      setMaxPlayers(response.data.max)
    } catch (error) {
      console.error("Failed to load players:", error)
    }
  }

  const handleAction = async (action: string, playerName: string, extraData?: any) => {
    if (!serverId) return
    
    setActionLoading(`${action}-${playerName}`)
    try {
      await api.post(`/api/servers/${serverId}/players/${playerName}/${action}`, extraData)
      await loadPlayers()
    } catch (error) {
      console.error(`Failed to ${action} player:`, error)
    } finally {
      setActionLoading(null)
    }
  }

  const addToWhitelist = async () => {
    if (!serverId || !newPlayerName.trim()) return
    
    setIsLoading(true)
    try {
      await api.post(`/api/servers/${serverId}/players/${newPlayerName}/whitelist`)
      setNewPlayerName("")
      await loadPlayers()
    } catch (error) {
      console.error("Failed to whitelist player:", error)
    } finally {
      setIsLoading(false)
    }
  }

  if (!serverId) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Players</h1>
          <p className="text-muted-foreground">Manage players on your server</p>
        </div>
        <Card>
          <CardContent className="p-12 text-center">
            <Users className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
            <p className="text-muted-foreground">Select a server to manage players</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Players</h1>
          <p className="text-muted-foreground">
            {playerCount} / {maxPlayers} players online
          </p>
        </div>
      </div>

      <Tabs defaultValue="online" className="space-y-4">
        <TabsList>
          <TabsTrigger value="online">
            <Users className="h-4 w-4 mr-2" />
            Online ({onlinePlayers.length})
          </TabsTrigger>
          <TabsTrigger value="banned">
            <Ban className="h-4 w-4 mr-2" />
            Banned ({bannedPlayers.length})
          </TabsTrigger>
          <TabsTrigger value="whitelist">
            <ShieldCheck className="h-4 w-4 mr-2" />
            Whitelist ({whitelistedPlayers.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="online" className="space-y-4">
          {onlinePlayers.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-muted-foreground">
                No players online
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {onlinePlayers.map((player) => (
                <Card key={player.name}>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-lg flex items-center gap-2">
                        {player.name}
                        {player.isOp && <Crown className="h-4 w-4 text-yellow-500" />}
                        {player.isWhitelisted && <ShieldCheck className="h-4 w-4 text-green-500" />}
                      </CardTitle>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    <div className="flex flex-wrap gap-2">
                      {player.isOp ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleAction('deop', player.name)}
                          disabled={actionLoading === `deop-${player.name}`}
                        >
                          <ShieldOff className="h-4 w-4 mr-1" />
                          Deop
                        </Button>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleAction('op', player.name)}
                          disabled={actionLoading === `op-${player.name}`}
                        >
                          <Shield className="h-4 w-4 mr-1" />
                          Op
                        </Button>
                      )}
                      
                      <Dialog>
                        <DialogTrigger asChild>
                          <Button variant="outline" size="sm">
                            <Ban className="h-4 w-4 mr-1" />
                            Ban
                          </Button>
                        </DialogTrigger>
                        <DialogContent>
                          <DialogHeader>
                            <DialogTitle>Ban {player.name}</DialogTitle>
                            <DialogDescription>
                              This will ban the player from the server.
                            </DialogDescription>
                          </DialogHeader>
                          <Input
                            placeholder="Reason (optional)"
                            value={banReason}
                            onChange={(e) => setBanReason(e.target.value)}
                          />
                          <DialogFooter>
                            <Button onClick={() => {
                              handleAction('ban', player.name, { reason: banReason })
                              setBanReason("")
                            }}>
                              Ban Player
                            </Button>
                          </DialogFooter>
                        </DialogContent>
                      </Dialog>

                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleAction('kick', player.name, { reason: 'Kicked by admin' })}
                        disabled={actionLoading === `kick-${player.name}`}
                      >
                        <UserMinus className="h-4 w-4 mr-1" />
                        Kick
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="banned" className="space-y-4">
          {bannedPlayers.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-muted-foreground">
                No banned players
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-2">
              {bannedPlayers.map((player) => (
                <Card key={player.name}>
                  <CardContent className="p-4 flex items-center justify-between">
                    <div>
                      <div className="font-semibold">{player.name}</div>
                      {player.reason && (
                        <div className="text-sm text-muted-foreground">
                          Reason: {player.reason}
                        </div>
                      )}
                    </div>
                    <Button
                      variant="outline"
                      onClick={() => handleAction('pardon', player.name)}
                      disabled={actionLoading === `pardon-${player.name}`}
                    >
                      <CheckCircle className="h-4 w-4 mr-1" />
                      Pardon
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="whitelist" className="space-y-4">
          <Card>
            <CardContent className="p-4 flex items-center gap-2">
              <Input
                placeholder="Player name"
                value={newPlayerName}
                onChange={(e) => setNewPlayerName(e.target.value)}
              />
              <Button onClick={addToWhitelist} disabled={isLoading || !newPlayerName.trim()}>
                <UserPlus className="h-4 w-4 mr-1" />
                Add
              </Button>
            </CardContent>
          </Card>

          {whitelistedPlayers.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-muted-foreground">
                No whitelisted players
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-2">
              {whitelistedPlayers.map((playerName) => (
                <Card key={playerName}>
                  <CardContent className="p-4 flex items-center justify-between">
                    <div className="font-semibold">{playerName}</div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleAction('whitelist', player.name)}
                      disabled={actionLoading === `whitelist-${playerName}`}
                    >
                      <UserMinus className="h-4 w-4 mr-1" />
                      Remove
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
