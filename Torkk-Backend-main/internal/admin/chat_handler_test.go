package admin

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/DATA-DOG/go-sqlmock"
)

const (
	chatTestToken = "chat-service-test-token"
	chatTestID    = "7f9b6a21-31d8-46a8-b32e-fb2938dd9d61"
)

func newChatTestMux(t *testing.T) (*sql.DB, sqlmock.Sqlmock, *http.ServeMux) {
	t.Helper()
	db, mock, err := sqlmock.New()
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = db.Close() })
	mux := http.NewServeMux()
	RegisterInternalRoutes(mux, db, chatTestToken, "test")
	return db, mock, mux
}

func chatRequest(mux *http.ServeMux, method, path string, body string, adminID string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.Header.Set("Authorization", "Bearer "+chatTestToken)
	req.Header.Set("X-Service-Name", "admin-backend")
	req.Header.Set("X-Admin-ID", adminID)
	req.Header.Set("X-Admin-Role", "support_executive")
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, req)
	return rec
}

func chatTestConversationRows(status string, assigned any) *sqlmock.Rows {
	return sqlmock.NewRows([]string{"id", "user_id", "user_type", "user_name", "user_phone", "status", "assigned_agent_id", "escalation_reason", "created_at", "updated_at"}).
		AddRow(chatTestID, 14, "customer", "Test Customer", "9000000014", status, assigned, "Needs a human agent", time.Now(), time.Now())
}

func TestChatConversationListAndHistory(t *testing.T) {
	_, mock, mux := newChatTestMux(t)
	mock.ExpectQuery(`FROM chat_conversations c[\s\S]+c\.updated_at DESC`).
		WillReturnRows(chatTestConversationRows("pending_support", nil))
	rec := chatRequest(mux, http.MethodGet, "/admin/chat/conversations", "", "agent-1")
	if rec.Code != http.StatusOK {
		t.Fatalf("list status %d: %s", rec.Code, rec.Body.String())
	}
	var list SuccessResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &list); err != nil {
		t.Fatal(err)
	}
	listData := list.Data.(map[string]any)
	if len(listData["conversations"].([]any)) != 1 {
		t.Fatalf("expected one escalated conversation, got %s", rec.Body.String())
	}

	mock.ExpectQuery(`FROM chat_conversations c[\s\S]+WHERE c\.id = \$1::uuid`).
		WithArgs(chatTestID).WillReturnRows(chatTestConversationRows("agent_active", "agent-1"))
	mock.ExpectQuery(`SELECT id::text, conversation_id::text, sender_type, sender_id, message, created_at[\s\S]+ORDER BY created_at ASC`).
		WithArgs(chatTestID).
		WillReturnRows(sqlmock.NewRows([]string{"id", "conversation_id", "sender_type", "sender_id", "message", "created_at"}).
			AddRow("msg-1", chatTestID, "user", nil, "I need help", time.Now()))
	rec = chatRequest(mux, http.MethodGet, "/admin/chat/"+chatTestID+"/history", "", "agent-1")
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "I need help") {
		t.Fatalf("history status %d: %s", rec.Code, rec.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestChatAssignReplyAndClose(t *testing.T) {
	_, mock, mux := newChatTestMux(t)
	path := "/admin/chat/" + chatTestID

	mock.ExpectBegin()
	mock.ExpectQuery(`SELECT status, assigned_agent_id FROM chat_conversations WHERE id = \$1::uuid FOR UPDATE`).
		WithArgs(chatTestID).WillReturnRows(sqlmock.NewRows([]string{"status", "assigned_agent_id"}).AddRow("pending_support", nil))
	mock.ExpectExec(`UPDATE chat_conversations SET status = 'agent_active', assigned_agent_id = \$2, updated_at = NOW\(\) WHERE id = \$1::uuid`).
		WithArgs(chatTestID, "agent-1").WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectExec(`INSERT INTO chat_messages \(conversation_id, sender_type, sender_id, message\) VALUES \(\$1::uuid, 'system', \$2, \$3\)`).
		WithArgs(chatTestID, "agent-1", "A support agent joined the conversation.").WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectCommit()
	rec := chatRequest(mux, http.MethodPost, path+"/assign", `{}`, "agent-1")
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "agent_active") {
		t.Fatalf("assign status %d: %s", rec.Code, rec.Body.String())
	}

	mock.ExpectBegin()
	mock.ExpectQuery(`SELECT status, assigned_agent_id FROM chat_conversations WHERE id = \$1::uuid FOR UPDATE`).
		WithArgs(chatTestID).WillReturnRows(sqlmock.NewRows([]string{"status", "assigned_agent_id"}).AddRow("agent_active", "agent-1"))
	mock.ExpectQuery(`INSERT INTO chat_messages \(conversation_id, sender_type, sender_id, message\) VALUES \(\$1::uuid, 'agent', \$2, \$3\) RETURNING id::text, created_at`).
		WithArgs(chatTestID, "agent-1", "We are checking this for you.").
		WillReturnRows(sqlmock.NewRows([]string{"id", "created_at"}).AddRow("msg-2", time.Now()))
	mock.ExpectExec(`UPDATE chat_conversations SET updated_at = NOW\(\) WHERE id = \$1::uuid`).
		WithArgs(chatTestID).WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectCommit()
	rec = chatRequest(mux, http.MethodPost, path+"/message", `{"message":" We are checking this for you. "}`, "agent-1")
	if rec.Code != http.StatusCreated || !strings.Contains(rec.Body.String(), "We are checking this for you.") {
		t.Fatalf("send status %d: %s", rec.Code, rec.Body.String())
	}

	mock.ExpectBegin()
	mock.ExpectQuery(`SELECT status, assigned_agent_id FROM chat_conversations WHERE id = \$1::uuid FOR UPDATE`).
		WithArgs(chatTestID).WillReturnRows(sqlmock.NewRows([]string{"status", "assigned_agent_id"}).AddRow("agent_active", "agent-1"))
	mock.ExpectExec(`UPDATE chat_conversations SET status = 'closed', updated_at = NOW\(\) WHERE id = \$1::uuid`).
		WithArgs(chatTestID).WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectExec(`INSERT INTO chat_messages \(conversation_id, sender_type, sender_id, message\) VALUES \(\$1::uuid, 'system', \$2, \$3\)`).
		WithArgs(chatTestID, "agent-1", "This conversation was closed by support.").WillReturnResult(sqlmock.NewResult(0, 1))
	mock.ExpectCommit()
	rec = chatRequest(mux, http.MethodPost, path+"/close", `{}`, "agent-1")
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"status":"closed"`) {
		t.Fatalf("close status %d: %s", rec.Code, rec.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}

func TestChatActionsRequireAdminContextAndAssignmentOwnership(t *testing.T) {
	_, mock, mux := newChatTestMux(t)
	req := httptest.NewRequest(http.MethodGet, "/admin/chat/conversations", nil)
	unauthorized := httptest.NewRecorder()
	mux.ServeHTTP(unauthorized, req)
	if unauthorized.Code != http.StatusForbidden {
		t.Fatalf("missing service auth returned %d", unauthorized.Code)
	}

	mock.ExpectBegin()
	mock.ExpectQuery(`SELECT status, assigned_agent_id FROM chat_conversations WHERE id = \$1::uuid FOR UPDATE`).
		WithArgs(chatTestID).WillReturnRows(sqlmock.NewRows([]string{"status", "assigned_agent_id"}).AddRow("agent_active", "agent-2"))
	mock.ExpectRollback()
	rec := chatRequest(mux, http.MethodPost, "/admin/chat/"+chatTestID+"/message", `{"message":"reply"}`, "agent-1")
	if rec.Code != http.StatusConflict {
		t.Fatalf("non-owner reply returned %d: %s", rec.Code, rec.Body.String())
	}
	if err := mock.ExpectationsWereMet(); err != nil {
		t.Fatal(err)
	}
}
