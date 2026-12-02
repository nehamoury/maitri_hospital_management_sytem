package websocket

import (
	"encoding/json"
	"log"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/gorilla/websocket"
)

const (
	writeWait      = 10 * time.Second
	pongWait       = 60 * time.Second
	pingPeriod     = (pongWait * 9) / 10
	maxMessageSize = 512
)

// wsProtocolPrefix prefixes the JWT carried in the Sec-WebSocket-Protocol
// subprotocol header. Keeping the token out of the URL means it never
// reaches access logs.
const wsProtocolPrefix = "ahms."

// backlogWindow is how far back a reconnecting client is caught up.
const backlogWindow = 30 * time.Minute

// backlogLimit caps the buffer so memory stays bounded on busy days.
const backlogLimit = 200

// TokenFromRequest extracts the bearer token from the negotiated
// Sec-WebSocket-Protocol subprotocol (e.g. "ahms.<jwt>") rather than from a
// query parameter, so the JWT is not written to server/access logs.
func TokenFromRequest(r *http.Request) string {
	for _, p := range strings.Split(r.Header.Get("Sec-WebSocket-Protocol"), ",") {
		p = strings.TrimSpace(p)
		if strings.HasPrefix(p, wsProtocolPrefix) {
			return strings.TrimPrefix(p, wsProtocolPrefix)
		}
	}
	return ""
}

var upgrader = websocket.Upgrader{
	ReadBufferSize:  1024,
	WriteBufferSize: 1024,
	CheckOrigin: func(r *http.Request) bool {
		return true // Allow all origins for now (handled by CORS middleware in Gin)
	},
}

type Client struct {
	hub    *Hub
	conn   *websocket.Conn
	send   chan []byte
	userID uuid.UUID

	// canReceive, when non-nil, is the exact set of event types this session
	// may receive. nil means the full stream (admin roles).
	canReceive map[string]bool
}

// allows reports whether an event type may be delivered to this session.
func (c *Client) allows(eventType string) bool {
	if c.canReceive == nil {
		return true
	}
	return c.canReceive[eventType]
}

// allowsMessage checks event permission plus optional target_user_ids scoping
// so targeted alerts (like referrals) are never pushed to unrelated sessions.
func (c *Client) allowsMessage(msg []byte) bool {
	var envelope struct {
		Type          string   `json:"type"`
		TargetUserIDs []string `json:"target_user_ids"`
	}
	if err := json.Unmarshal(msg, &envelope); err != nil {
		return c.allows(messageType(msg))
	}
	if !c.allows(envelope.Type) {
		return false
	}
	if len(envelope.TargetUserIDs) == 0 {
		return true
	}
	if c.userID == uuid.Nil {
		return false
	}
	uid := c.userID.String()
	for _, target := range envelope.TargetUserIDs {
		if target == uid {
			return true
		}
	}
	return false
}

// backlogEntry is one buffered realtime event.
type backlogEntry struct {
	at  time.Time
	msg []byte
}

type Hub struct {
	clients    map[*Client]bool
	broadcast  chan []byte
	register   chan *Client
	unregister chan *Client
	mu         sync.Mutex

	// recent keeps a short rolling window of already-decorated events so a
	// client that briefly disconnects (laptop sleep, proxy restart, flaky
	// Wi-Fi) can catch up on the events it missed instead of losing them.
	// Only the hub goroutine touches recent.
	recent []backlogEntry
}

func NewHub() *Hub {
	return &Hub{
		broadcast:  make(chan []byte),
		register:   make(chan *Client),
		unregister: make(chan *Client),
		clients:    make(map[*Client]bool),
	}
}

// decorate stamps a stable event_id and sent_at onto every payload so the
// same event always maps to the same client-side notification. Without a
// stable id a replayed backlog would show duplicate toasts.
func decorate(message []byte) []byte {
	var payload map[string]interface{}
	if err := json.Unmarshal(message, &payload); err != nil {
		return message
	}
	if _, ok := payload["event_id"]; !ok {
		payload["event_id"] = uuid.NewString()
	}
	if _, ok := payload["sent_at"]; !ok {
		payload["sent_at"] = time.Now().UTC().Format(time.RFC3339Nano)
	}
	b, err := json.Marshal(payload)
	if err != nil {
		return message
	}
	return b
}

// replaying sends the buffered events to a freshly registered client,
// oldest first, without blocking the hub goroutine.
//
// Every replayed frame is stamped with "replay": true. The client still
// stores it (so the bell backfills what was missed) but must not pop a toast
// for it: a 30-minute backlog replayed on each connect is what made old
// alerts look like they "arrived again" on every page load.
func (h *Hub) replaying(client *Client) {
	for _, entry := range h.recent {
		if !client.allowsMessage(entry.msg) {
			continue
		}
		msg := entry.msg
		var payload map[string]interface{}
		if err := json.Unmarshal(msg, &payload); err == nil {
			payload["replay"] = true
			if b, err := json.Marshal(payload); err == nil {
				msg = b
			}
		}
		select {
		case client.send <- msg:
		default:
			return
		}
	}
}

// remember appends one event to the backlog and prunes old/excess entries.
func (h *Hub) remember(message []byte) {
	h.recent = append(h.recent, backlogEntry{at: time.Now(), msg: message})
	cutoff := time.Now().Add(-backlogWindow)
	first := 0
	for first < len(h.recent) && h.recent[first].at.Before(cutoff) {
		first++
	}
	if over := len(h.recent) - first - backlogLimit; over > 0 {
		first += over
	}
	if first > 0 {
		h.recent = append([]backlogEntry(nil), h.recent[first:]...)
	}
}

func (h *Hub) Run() {
	for {
		select {
		case client := <-h.register:
			h.mu.Lock()
			h.clients[client] = true
			h.mu.Unlock()
			// Catch the client up on anything it missed while disconnected.
			h.replaying(client)
		case client := <-h.unregister:
			h.mu.Lock()
			if _, ok := h.clients[client]; ok {
				delete(h.clients, client)
				close(client.send)
			}
			h.mu.Unlock()
		case message := <-h.broadcast:
			message = decorate(message)
			h.remember(message)
			h.mu.Lock()
			for client := range h.clients {
				if !client.allowsMessage(message) {
					continue
				}
				select {
				case client.send <- message:
				default:
					close(client.send)
					delete(h.clients, client)
				}
			}
			h.mu.Unlock()
		}
	}
}

func (h *Hub) Broadcast(message []byte) {
	h.broadcast <- message
}

func (c *Client) readPump() {
	defer func() {
		c.hub.unregister <- c
		c.conn.Close()
	}()
	c.conn.SetReadLimit(maxMessageSize)
	c.conn.SetReadDeadline(time.Now().Add(pongWait))
	c.conn.SetPongHandler(func(string) error { c.conn.SetReadDeadline(time.Now().Add(pongWait)); return nil })
	for {
		_, _, err := c.conn.ReadMessage()
		if err != nil {
			if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseAbnormalClosure) {
				log.Printf("error: %v", err)
			}
			break
		}
	}
}

func (c *Client) writePump() {
	ticker := time.NewTicker(pingPeriod)
	defer func() {
		ticker.Stop()
		c.conn.Close()
	}()
	for {
		select {
		case message, ok := <-c.send:
			c.conn.SetWriteDeadline(time.Now().Add(writeWait))
			if !ok {
				c.conn.WriteMessage(websocket.CloseMessage, []byte{})
				return
			}
			// One event per frame. Batching several payloads into a single
			// frame (newline separated) breaks JSON parsing on the client and
			// silently drops events, which is exactly what must not happen
			// with live notifications.
			if err := c.conn.WriteMessage(websocket.TextMessage, message); err != nil {
				return
			}
		case <-ticker.C:
			c.conn.SetWriteDeadline(time.Now().Add(writeWait))
			if err := c.conn.WriteMessage(websocket.PingMessage, nil); err != nil {
				return
			}
		}
	}
}

func ServeWs(hub *Hub, w http.ResponseWriter, r *http.Request, allowed map[string]bool) {
	ServeWsWithUser(hub, w, r, allowed, uuid.Nil)
}

func ServeWsWithUser(hub *Hub, w http.ResponseWriter, r *http.Request, allowed map[string]bool, userID uuid.UUID) {
	// Negotiate the client-proposed subprotocol. RFC-6455 / WHATWG require
	// the server to echo the selected Sec-WebSocket-Protocol in its 101
	// response; if it omits one while the client offered protocols, the
	// browser fails the handshake ("Sent non-empty 'Sec-WebSocket-Protocol'
	// header but no response was received"). The token rides in
	// "ahms.<jwt>" and auth was validated before ServeWs, so echoing the
	// matched protocol is all that's needed to complete the upgrade.
	selected := ""
	for _, p := range websocket.Subprotocols(r) {
		if strings.HasPrefix(p, wsProtocolPrefix) {
			selected = p
			break
		}
	}

	u := upgrader
	if selected != "" {
		u.Subprotocols = []string{selected}
	}

	conn, err := u.Upgrade(w, r, nil)
	if err != nil {
		log.Println("websocket upgrade error:", err)
		return
	}
	client := &Client{hub: hub, conn: conn, send: make(chan []byte, 256), userID: userID, canReceive: allowed}
	client.hub.register <- client

	go client.writePump()
	go client.readPump()
}
