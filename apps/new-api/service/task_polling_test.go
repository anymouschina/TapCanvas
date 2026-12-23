package service

import (
	"context"
	"io"
	"net/http"
	"strings"
	"testing"

	"github.com/QuantumNous/new-api/model"
	relaycommon "github.com/QuantumNous/new-api/relay/common"
	"github.com/stretchr/testify/require"
)

// errorBodyAdaptor answers every poll with one HTTP status and, like most task
// adaptors, reads any upstream error body as a failed task.
type errorBodyAdaptor struct {
	mockAdaptor
	statusCode int
}

func (a *errorBodyAdaptor) FetchTask(string, string, map[string]any, string) (*http.Response, error) {
	return &http.Response{
		StatusCode: a.statusCode,
		Body:       io.NopCloser(strings.NewReader(`{"error":{"code":"upstream_error","message":"try again later"}}`)),
	}, nil
}

func (a *errorBodyAdaptor) ParseTaskResult([]byte) (*relaycommon.TaskInfo, error) {
	return relaycommon.FailTaskInfo("try again later"), nil
}

func TestUpdateVideoSingleTaskHTTPStatus(t *testing.T) {
	const userID, channelID = 60, 60
	const initQuota, preConsumed = 10000, 4000

	testCases := []struct {
		name       string
		statusCode int
		wantStatus string
		wantQuota  int
	}{
		{"rate limited poll keeps the task", http.StatusTooManyRequests, model.TaskStatusInProgress, initQuota},
		{"unavailable upstream keeps the task", http.StatusServiceUnavailable, model.TaskStatusInProgress, initQuota},
		{"missing task fails and refunds", http.StatusNotFound, model.TaskStatusFailure, initQuota + preConsumed},
		{"failed task fails and refunds", http.StatusOK, model.TaskStatusFailure, initQuota + preConsumed},
	}

	for _, tc := range testCases {
		t.Run(tc.name, func(t *testing.T) {
			truncate(t)
			seedUser(t, userID, initQuota)
			seedChannel(t, channelID)
			task := makeTask(userID, channelID, preConsumed, 0, BillingSourceWallet, 0)
			require.NoError(t, model.DB.Create(task).Error)

			err := updateVideoSingleTask(context.Background(), &errorBodyAdaptor{statusCode: tc.statusCode},
				&model.Channel{Id: channelID}, task.TaskID, map[string]*model.Task{task.TaskID: task})
			require.Equal(t, tc.wantStatus == model.TaskStatusInProgress, err != nil, "err: %v", err)

			var reloaded model.Task
			require.NoError(t, model.DB.First(&reloaded, task.ID).Error)
			require.EqualValues(t, tc.wantStatus, reloaded.Status)
			require.Equal(t, tc.wantQuota, getUserQuota(t, userID))
		})
	}
}
