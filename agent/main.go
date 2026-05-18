package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/docker/docker/api/types"
	"github.com/docker/docker/api/types/container"
	"github.com/docker/docker/client"
	"github.com/gorilla/websocket"
	"github.com/joho/godotenv"
)

type Agent struct {
	client     *client.Client
	apiURL     string
	token      string
	nodeID     string
	wsConn     *websocket.Conn
}

type ServerConfig struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Version   string `json:"version"`
	Type      string `json:"type"`
	Memory    int    `json:"memory"`
	Port      int    `json:"port"`
	DataPath  string `json:"dataPath"`
}

func NewAgent() (*Agent, error) {
	cli, err := client.NewClientWithOpts(client.FromEnv, client.WithAPIVersionNegotiation())
	if err != nil {
		return nil, fmt.Errorf("failed to create Docker client: %w", err)
	}

	return &Agent{
		client: cli,
		apiURL: os.Getenv("API_URL"),
		token:  os.Getenv("AGENT_TOKEN"),
		nodeID: os.Getenv("NODE_ID"),
	}, nil
}

func (a *Agent) Start() error {
	// Test Docker connection
	ctx := context.Background()
	if _, err := a.client.Ping(ctx); err != nil {
		return fmt.Errorf("failed to connect to Docker: %w", err)
	}

	log.Println("✅ Connected to Docker")

	// Connect to API via WebSocket
	if err := a.connectWebSocket(); err != nil {
		return fmt.Errorf("failed to connect to API: %w", err)
	}

	log.Println("✅ Connected to API WebSocket")

	// Start heartbeat
	go a.heartbeat()

	// Handle graceful shutdown
	sigChan := make(chan os.Signal, 1)
	signal.Notify(sigChan, syscall.SIGINT, syscall.SIGTERM)

	<-sigChan
	log.Println("👋 Shutting down agent...")
	
	if a.wsConn != nil {
		a.wsConn.Close()
	}

	return a.client.Close()
}

func (a *Agent) connectWebSocket() error {
	wsURL := fmt.Sprintf("%s/ws/agent/%s", a.apiURL, a.nodeID)
	wsURL = strings.Replace(wsURL, "http://", "ws://", 1)
	wsURL = strings.Replace(wsURL, "https://", "wss://", 1)

	headers := http.Header{}
	headers.Set("Authorization", fmt.Sprintf("Bearer %s", a.token))

	conn, _, err := websocket.DefaultDialer.Dial(wsURL, headers)
	if err != nil {
		return err
	}

	a.wsConn = conn

	// Handle incoming messages
	go a.handleMessages()

	return nil
}

func (a *Agent) handleMessages() {
	for {
		_, message, err := a.wsConn.ReadMessage()
		if err != nil {
			log.Printf("WebSocket error: %v", err)
			return
		}

		var msg map[string]interface{}
		if err := json.Unmarshal(message, &msg); err != nil {
			log.Printf("Failed to parse message: %v", err)
			continue
		}

		a.handleCommand(msg)
	}
}

func (a *Agent) handleCommand(msg map[string]interface{}) {
	command := msg["command"].(string)
	
	switch command {
	case "install":
		config := msg["config"].(map[string]interface{})
		go a.installServer(config)
	case "start":
		serverID := msg["serverId"].(string)
		go a.startServer(serverID)
	case "stop":
		serverID := msg["serverId"].(string)
		go a.stopServer(serverID)
	case "restart":
		serverID := msg["serverId"].(string)
		go a.restartServer(serverID)
	case "command":
		serverID := msg["serverId"].(string)
		cmd := msg["cmd"].(string)
		go a.sendCommand(serverID, cmd)
	default:
		log.Printf("Unknown command: %s", command)
	}
}

func (a *Agent) installServer(config map[string]interface{}) {
	log.Printf("Installing server: %s", config["name"])
	// TODO: Implement server installation
	a.sendStatus(config["id"].(string), "installed")
}

func (a *Agent) startServer(serverID string) {
	ctx := context.Background()
	
	// TODO: Get container name from serverID
	containerName := fmt.Sprintf("amethyst-server-%s", serverID)
	
	if err := a.client.ContainerStart(ctx, containerName, types.ContainerStartOptions{}); err != nil {
		log.Printf("Failed to start container: %v", err)
		a.sendStatus(serverID, "error")
		return
	}

	a.sendStatus(serverID, "running")
}

func (a *Agent) stopServer(serverID string) {
	ctx := context.Background()
	
	containerName := fmt.Sprintf("amethyst-server-%s", serverID)
	timeout := 30
	
	if err := a.client.ContainerStop(ctx, containerName, container.StopOptions{Timeout: &timeout}); err != nil {
		log.Printf("Failed to stop container: %v", err)
		a.sendStatus(serverID, "error")
		return
	}

	a.sendStatus(serverID, "offline")
}

func (a *Agent) restartServer(serverID string) {
	a.stopServer(serverID)
	time.Sleep(2 * time.Second)
	a.startServer(serverID)
}

func (a *Agent) sendCommand(serverID string, cmd string) {
	// TODO: Implement command sending via container exec
	log.Printf("Sending command to %s: %s", serverID, cmd)
}

func (a *Agent) sendStatus(serverID string, status string) {
	msg := map[string]interface{}{
		"type":     "status",
		"serverId": serverID,
		"status":   status,
		"timestamp": time.Now().Unix(),
	}

	if err := a.wsConn.WriteJSON(msg); err != nil {
		log.Printf("Failed to send status: %v", err)
	}
}

func (a *Agent) heartbeat() {
	ticker := time.NewTicker(30 * time.Second)
	defer ticker.Stop()

	for range ticker.C {
		// Collect system stats
		stats := a.collectStats()
		
		msg := map[string]interface{}{
			"type":      "heartbeat",
			"nodeId":    a.nodeID,
			"timestamp": time.Now().Unix(),
			"stats":     stats,
		}

		if err := a.wsConn.WriteJSON(msg); err != nil {
			log.Printf("Failed to send heartbeat: %v", err)
		}
	}
}

func (a *Agent) collectStats() map[string]interface{} {
	// TODO: Collect actual system stats
	return map[string]interface{}{
		"memory":    0,
		"memoryUsed": 0,
		"disk":      0,
		"diskUsed":  0,
		"cpu":       0,
		"cpuUsed":   0,
	}
}

func main() {
	// Load .env file
	if err := godotenv.Load(); err != nil {
		log.Println("No .env file found, using environment variables")
	}

	agent, err := NewAgent()
	if err != nil {
		log.Fatalf("Failed to create agent: %v", err)
	}

	log.Println("🚀 Starting Amethyst Agent...")
	
	if err := agent.Start(); err != nil {
		log.Fatalf("Agent error: %v", err)
	}
}
