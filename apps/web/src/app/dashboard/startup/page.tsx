"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Power } from "lucide-react"

export default function StartupPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Startup</h1>
        <p className="text-muted-foreground">
          Configure server startup parameters
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Power className="h-5 w-5" />
            Startup Configuration
          </CardTitle>
          <CardDescription>
            Manage startup commands and environment variables
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            Select a server to configure its startup settings...
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
