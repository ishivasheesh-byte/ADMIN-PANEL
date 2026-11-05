package admin

import (
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"regexp"
	"strings"

	"backend/internal/middleware"
)

var chatUUIDPattern = regexp.MustCompile(`(?i)^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`)

type chatConversation struct {
	ID               string         `json:"id"`
	UserID           int            `json:"user_id"`
	UserType         string         `json:"user_type"`
	UserName         string         `json:"user_name,omitempty"`
	UserPhone        string         `json:"user_phone,omitempty"`
	Status           string         `json:"status"`
	AssignedAgent    sql.NullString `json:"-"`
	AssignedAgentID  string         `json:"assigned_agent_id,omitempty"`
	EscalationReason string         `json:"escalation_reason,omitempty"`
	CreatedAt        any            `json:"created_at"`
	UpdatedAt        any            `json:"updated_at"`
}

func validateChatID(w http.ResponseWriter, r *http.Request) bool {
	if !chatUUIDPattern.MatchString(r.PathValue("id")) {
		Error(w, r, http.StatusBadRequest, "INVALID_CONVERSATION_ID", "Conversation ID must be a UUID.")
		return false
	}
	return true
}

func chatAdminID(w http.ResponseWriter, r *http.Request) (string, bool) {
	id := strings.TrimSpace(middleware.GetAdminID(r.Context()))
	if id == "" {
		Error(w, r, http.StatusUnauthorized, "ADMIN_CONTEXT_REQUIRED", "Signed-in admin context is required.")
		return "", false
	}
	return id, true
}

func scanChatConversation(row interface{ Scan(...any) error }) (chatConversation, error) {
	var conversation chatConversation
	var assigned, reason sql.NullString
	err := row.Scan(
		&conversation.ID, &conversation.UserID, &conversation.UserType,
		&conversation.UserName, &conversation.UserPhone, &conversation.Status,
		&assigned, &reason, &conversation.CreatedAt, &conversation.UpdatedAt,
	)
	if assigned.Valid {
		conversation.AssignedAgentID = assigned.String
	}
	if reason.Valid {
		conversation.EscalationReason = reason.String
	}
	return conversation, err
}

const chatConversationSelect = `
	SELECT c.id::text, c.user_id, c.user_type,
	       COALESCE(u.full_name, d.full_name, ''),
	       COALESCE(u.phone, d.phone, ''), c.status, c.assigned_agent_id,
	       c.escalation_reason, c.created_at, c.updated_at
	FROM chat_conversations c
	LEFT JOIN users u ON c.user_type = 'customer' AND u.id = c.user_id
	LEFT JOIN drivers d ON c.user_type = 'driver' AND d.id = c.user_id
`

func ChatConversationsHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed.")
			return
		}
		rows, err := db.QueryContext(r.Context(), chatConversationSelect+`
			WHERE c.status IN ('pending_support', 'agent_active')
			ORDER BY CASE c.status WHEN 'pending_support' THEN 0 ELSE 1 END, c.updated_at DESC
			LIMIT 200
		`)
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "CHAT_CONVERSATIONS_FAILED", "Could not load support conversations.")
			return
		}
		defer rows.Close()
		conversations := make([]chatConversation, 0)
		for rows.Next() {
			conversation, scanErr := scanChatConversation(rows)
			if scanErr != nil {
				Error(w, r, http.StatusInternalServerError, "CHAT_CONVERSATIONS_FAILED", "Could not load support conversations.")
				return
			}
			conversations = append(conversations, conversation)
		}
		if err := rows.Err(); err != nil {
			Error(w, r, http.StatusInternalServerError, "CHAT_CONVERSATIONS_FAILED", "Could not load support conversations.")
			return
		}
		JSON(w, r, http.StatusOK, map[string]any{"conversations": conversations}, "Support conversations retrieved.")
	}
}

func ChatHistoryHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed.")
			return
		}
		if !validateChatID(w, r) {
			return
		}
		conversation, err := scanChatConversation(db.QueryRowContext(r.Context(), chatConversationSelect+` WHERE c.id = $1::uuid`, r.PathValue("id")))
		if errors.Is(err, sql.ErrNoRows) {
			Error(w, r, http.StatusNotFound, "CHAT_NOT_FOUND", "Conversation not found.")
			return
		}
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "CHAT_HISTORY_FAILED", "Could not load conversation history.")
			return
		}
		rows, err := db.QueryContext(r.Context(), `
			SELECT id::text, conversation_id::text, sender_type, sender_id, message, created_at
			FROM chat_messages WHERE conversation_id = $1::uuid ORDER BY created_at ASC, id ASC
		`, conversation.ID)
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "CHAT_HISTORY_FAILED", "Could not load conversation history.")
			return
		}
		defer rows.Close()
		messages := make([]map[string]any, 0)
		for rows.Next() {
			var id, conversationID, senderType, message string
			var senderID sql.NullString
			var createdAt any
			if err := rows.Scan(&id, &conversationID, &senderType, &senderID, &message, &createdAt); err != nil {
				Error(w, r, http.StatusInternalServerError, "CHAT_HISTORY_FAILED", "Could not load conversation history.")
				return
			}
			messages = append(messages, map[string]any{"id": id, "conversation_id": conversationID, "sender_type": senderType, "sender_id": senderID.String, "message": message, "created_at": createdAt})
		}
		if err := rows.Err(); err != nil {
			Error(w, r, http.StatusInternalServerError, "CHAT_HISTORY_FAILED", "Could not load conversation history.")
			return
		}
		JSON(w, r, http.StatusOK, map[string]any{"conversation": conversation, "messages": messages}, "Conversation history retrieved.")
	}
}

func AssignChatHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed.")
			return
		}
		if !validateChatID(w, r) {
			return
		}
		agentID, ok := chatAdminID(w, r)
		if !ok {
			return
		}
		tx, err := db.BeginTx(r.Context(), nil)
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "CHAT_ASSIGN_FAILED", "Could not assign conversation.")
			return
		}
		defer tx.Rollback()
		var status string
		var assigned sql.NullString
		err = tx.QueryRowContext(r.Context(), `SELECT status, assigned_agent_id FROM chat_conversations WHERE id = $1::uuid FOR UPDATE`, r.PathValue("id")).Scan(&status, &assigned)
		if errors.Is(err, sql.ErrNoRows) {
			Error(w, r, http.StatusNotFound, "CHAT_NOT_FOUND", "Conversation not found.")
			return
		}
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "CHAT_ASSIGN_FAILED", "Could not assign conversation.")
			return
		}
		if status == "agent_active" && assigned.String == agentID {
			if err := tx.Commit(); err != nil {
				Error(w, r, http.StatusInternalServerError, "CHAT_ASSIGN_FAILED", "Could not assign conversation.")
				return
			}
			JSON(w, r, http.StatusOK, map[string]any{"id": r.PathValue("id"), "status": status, "assigned_agent_id": agentID}, "Conversation already assigned to you.")
			return
		}
		if status != "pending_support" {
			Error(w, r, http.StatusConflict, "CHAT_ALREADY_ASSIGNED", "Conversation is no longer available to assign.")
			return
		}
		if _, err := tx.ExecContext(r.Context(), `UPDATE chat_conversations SET status = 'agent_active', assigned_agent_id = $2, updated_at = NOW() WHERE id = $1::uuid`, r.PathValue("id"), agentID); err != nil {
			Error(w, r, http.StatusInternalServerError, "CHAT_ASSIGN_FAILED", "Could not assign conversation.")
			return
		}
		if _, err := tx.ExecContext(r.Context(), `INSERT INTO chat_messages (conversation_id, sender_type, sender_id, message) VALUES ($1::uuid, 'system', $2, $3)`, r.PathValue("id"), agentID, "A support agent joined the conversation."); err != nil {
			Error(w, r, http.StatusInternalServerError, "CHAT_ASSIGN_FAILED", "Could not assign conversation.")
			return
		}
		if err := tx.Commit(); err != nil {
			Error(w, r, http.StatusInternalServerError, "CHAT_ASSIGN_FAILED", "Could not assign conversation.")
			return
		}
		JSON(w, r, http.StatusOK, map[string]any{"id": r.PathValue("id"), "status": "agent_active", "assigned_agent_id": agentID}, "Conversation assigned to you.")
	}
}

func SendChatMessageHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed.")
			return
		}
		if !validateChatID(w, r) {
			return
		}
		agentID, ok := chatAdminID(w, r)
		if !ok {
			return
		}
		var request struct {
			Message string `json:"message"`
		}
		decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16*1024))
		decoder.DisallowUnknownFields()
		if err := decoder.Decode(&request); err != nil || strings.TrimSpace(request.Message) == "" {
			Error(w, r, http.StatusBadRequest, "INVALID_CHAT_MESSAGE", "Message is required.")
			return
		}
		request.Message = strings.TrimSpace(request.Message)
		tx, err := db.BeginTx(r.Context(), nil)
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "CHAT_MESSAGE_FAILED", "Could not send message.")
			return
		}
		defer tx.Rollback()
		var status string
		var assigned sql.NullString
		err = tx.QueryRowContext(r.Context(), `SELECT status, assigned_agent_id FROM chat_conversations WHERE id = $1::uuid FOR UPDATE`, r.PathValue("id")).Scan(&status, &assigned)
		if errors.Is(err, sql.ErrNoRows) {
			Error(w, r, http.StatusNotFound, "CHAT_NOT_FOUND", "Conversation not found.")
			return
		}
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "CHAT_MESSAGE_FAILED", "Could not send message.")
			return
		}
		if status != "agent_active" || assigned.String != agentID {
			Error(w, r, http.StatusConflict, "CHAT_NOT_ASSIGNED_TO_AGENT", "Assign this active conversation to yourself before replying.")
			return
		}
		var messageID string
		var createdAt any
		err = tx.QueryRowContext(r.Context(), `INSERT INTO chat_messages (conversation_id, sender_type, sender_id, message) VALUES ($1::uuid, 'agent', $2, $3) RETURNING id::text, created_at`, r.PathValue("id"), agentID, request.Message).Scan(&messageID, &createdAt)
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "CHAT_MESSAGE_FAILED", "Could not send message.")
			return
		}
		if _, err = tx.ExecContext(r.Context(), `UPDATE chat_conversations SET updated_at = NOW() WHERE id = $1::uuid`, r.PathValue("id")); err != nil {
			Error(w, r, http.StatusInternalServerError, "CHAT_MESSAGE_FAILED", "Could not send message.")
			return
		}
		if err := tx.Commit(); err != nil {
			Error(w, r, http.StatusInternalServerError, "CHAT_MESSAGE_FAILED", "Could not send message.")
			return
		}
		JSON(w, r, http.StatusCreated, map[string]any{"id": messageID, "conversation_id": r.PathValue("id"), "sender_type": "agent", "sender_id": agentID, "message": request.Message, "created_at": createdAt}, "Reply sent.")
	}
}

func CloseChatHandler(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			Error(w, r, http.StatusMethodNotAllowed, "METHOD_NOT_ALLOWED", "Method not allowed.")
			return
		}
		if !validateChatID(w, r) {
			return
		}
		agentID, ok := chatAdminID(w, r)
		if !ok {
			return
		}
		tx, err := db.BeginTx(r.Context(), nil)
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "CHAT_CLOSE_FAILED", "Could not close conversation.")
			return
		}
		defer tx.Rollback()
		var status string
		var assigned sql.NullString
		err = tx.QueryRowContext(r.Context(), `SELECT status, assigned_agent_id FROM chat_conversations WHERE id = $1::uuid FOR UPDATE`, r.PathValue("id")).Scan(&status, &assigned)
		if errors.Is(err, sql.ErrNoRows) {
			Error(w, r, http.StatusNotFound, "CHAT_NOT_FOUND", "Conversation not found.")
			return
		}
		if err != nil {
			Error(w, r, http.StatusInternalServerError, "CHAT_CLOSE_FAILED", "Could not close conversation.")
			return
		}
		if status == "closed" {
			if err := tx.Commit(); err != nil {
				Error(w, r, http.StatusInternalServerError, "CHAT_CLOSE_FAILED", "Could not close conversation.")
				return
			}
			JSON(w, r, http.StatusOK, map[string]any{"id": r.PathValue("id"), "status": "closed"}, "Conversation already closed.")
			return
		}
		if status != "agent_active" || assigned.String != agentID {
			Error(w, r, http.StatusConflict, "CHAT_NOT_ASSIGNED_TO_AGENT", "Only the assigned support agent can close this conversation.")
			return
		}
		if _, err := tx.ExecContext(r.Context(), `UPDATE chat_conversations SET status = 'closed', updated_at = NOW() WHERE id = $1::uuid`, r.PathValue("id")); err != nil {
			Error(w, r, http.StatusInternalServerError, "CHAT_CLOSE_FAILED", "Could not close conversation.")
			return
		}
		if _, err := tx.ExecContext(r.Context(), `INSERT INTO chat_messages (conversation_id, sender_type, sender_id, message) VALUES ($1::uuid, 'system', $2, $3)`, r.PathValue("id"), agentID, "This conversation was closed by support."); err != nil {
			Error(w, r, http.StatusInternalServerError, "CHAT_CLOSE_FAILED", "Could not close conversation.")
			return
		}
		if err := tx.Commit(); err != nil {
			Error(w, r, http.StatusInternalServerError, "CHAT_CLOSE_FAILED", "Could not close conversation.")
			return
		}
		JSON(w, r, http.StatusOK, map[string]any{"id": r.PathValue("id"), "status": "closed"}, "Conversation closed.")
	}
}
