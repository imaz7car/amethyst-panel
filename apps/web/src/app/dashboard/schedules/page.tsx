"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Calendar } from "lucide-react"

export default function SchedulesPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Schedules</h1>
        <p className="text-muted-foreground">
          Automate server tasks with scheduled actions
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calendar className="h-5 w-5" />
            Task Scheduler
          </CardTitle>
          <CardDescription>
            Schedule automatic restarts, backups, and commands
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            Schedule automation features coming soon...
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
