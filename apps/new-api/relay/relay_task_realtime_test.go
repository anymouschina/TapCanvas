package relay

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/relay/channel/task/taskcommon"
	"github.com/QuantumNous/new-api/service"
	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

func TestTryRealtimeFetchKeepsTaskWhenUpstreamIsRateLimited(t *testing.T) {
	db, err := gorm.Open(sqlite.Open("file:"+t.Name()+"?mode=memory&cache=shared"), &gorm.Config{})
	require.NoError(t, err)
	require.NoError(t, db.AutoMigrate(&model.Task{}, &model.Channel{}))
	previousDB := model.DB
	model.DB = db
	t.Cleanup(func() { model.DB = previousDB })
	service.InitHttpClient()

	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusTooManyRequests)
		_, _ = w.Write([]byte(`{"error":{"code":429,"message":"Resource has been exhausted","status":"RESOURCE_EXHAUSTED"}}`))
	}))
	defer server.Close()

	require.NoError(t, db.Create(&model.Channel{Id: 1, Type: constant.ChannelTypeGemini, Key: "sk-test", BaseURL: &server.URL}).Error)
	task := &model.Task{
		TaskID:    "task_public",
		ChannelId: 1,
		Platform:  constant.TaskPlatformGemini,
		Status:    model.TaskStatusInProgress,
		PrivateData: model.TaskPrivateData{
			UpstreamTaskID: taskcommon.EncodeLocalTaskID("models/veo/operations/op-1"),
		},
	}
	require.NoError(t, db.Create(task).Error)

	require.Nil(t, tryRealtimeFetch(task, false))

	var reloaded model.Task
	require.NoError(t, db.First(&reloaded, task.ID).Error)
	require.EqualValues(t, model.TaskStatusInProgress, reloaded.Status)
}
