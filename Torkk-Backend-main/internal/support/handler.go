package support

import (
	"database/sql"
	"encoding/json"
	"net/http"
)

type FlowNode struct {
	ID              string          `json:"id"`
	Category        string          `json:"category"`
	Title           string          `json:"title"`
	MessageText     string          `json:"messageText"`
	IsRoot          bool            `json:"isRoot"`
	TriggerKeywords json.RawMessage `json:"triggerKeywords"`
	ActionType      string          `json:"actionType"`
	ActionCategory  *string         `json:"actionCategory"`
	DefaultPriority *string         `json:"defaultPriority"`
	Options         json.RawMessage `json:"options"`
}

func PublishedFlows(db *sql.DB) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			w.Header().Set("Allow", http.MethodGet)
			writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"success": false, "message": "Method not allowed"})
			return
		}

		rows, err := db.QueryContext(r.Context(), `
			SELECT id, category, title, message_text, is_root,
			       trigger_keywords, action_type, action_category,
			       default_priority, options
			FROM support_flow_nodes
			WHERE is_active = TRUE AND is_published = TRUE
			ORDER BY category, title
		`)
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "message": "Unable to load support flows"})
			return
		}
		defer rows.Close()

		nodes := make([]FlowNode, 0)
		for rows.Next() {
			var node FlowNode
			if err := rows.Scan(&node.ID, &node.Category, &node.Title, &node.MessageText, &node.IsRoot,
				&node.TriggerKeywords, &node.ActionType, &node.ActionCategory, &node.DefaultPriority, &node.Options); err != nil {
				writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "message": "Unable to load support flows"})
				return
			}
			if len(node.TriggerKeywords) == 0 {
				node.TriggerKeywords = json.RawMessage("[]")
			}
			if len(node.Options) == 0 {
				node.Options = json.RawMessage("[]")
			}
			nodes = append(nodes, node)
		}
		if err := rows.Err(); err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"success": false, "message": "Unable to load support flows"})
			return
		}

		writeJSON(w, http.StatusOK, map[string]any{"success": true, "data": nodes})
	}
}

func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}
