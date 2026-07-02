using System.Text.Json.Nodes;
using Windows.Media.Control;
using Windows.Storage.Streams;

namespace JarvisBridge.Services;

/// <summary>
/// Now-playing via GlobalSystemMediaTransportControlsSessionManager (works
/// unpackaged; covers Spotify desktop, browsers, most players). Pushes
/// "media:changed" events whenever the session, its properties, or playback
/// state change; snapshots are also available on demand.
/// </summary>
public sealed class MediaService
{
    private readonly Action<string, object?> _emit;
    private GlobalSystemMediaTransportControlsSessionManager? _manager;
    private GlobalSystemMediaTransportControlsSession? _session;
    private readonly SemaphoreSlim _gate = new(1, 1);

    public MediaService(Action<string, object?> emit) => _emit = emit;

    public async Task InitAsync()
    {
        _manager = await GlobalSystemMediaTransportControlsSessionManager.RequestAsync();
        _manager.CurrentSessionChanged += (_, _) => _ = OnSessionChangedAsync();
        await AttachAsync(_manager.GetCurrentSession());
    }

    private async Task OnSessionChangedAsync()
    {
        await AttachAsync(_manager?.GetCurrentSession());
        await PushSnapshotAsync();
    }

    private Task AttachAsync(GlobalSystemMediaTransportControlsSession? session)
    {
        _session = session;
        if (session is not null)
        {
            session.MediaPropertiesChanged += (_, _) => _ = PushSnapshotAsync();
            session.PlaybackInfoChanged += (_, _) => _ = PushSnapshotAsync();
        }
        return Task.CompletedTask;
    }

    private async Task PushSnapshotAsync()
    {
        try
        {
            _emit("media:changed", await SnapshotAsync());
        }
        catch
        {
            // session raced away between event and read — a later event will win
        }
    }

    public async Task<object?> SnapshotAsync()
    {
        await _gate.WaitAsync();
        try
        {
            var session = _session ?? _manager?.GetCurrentSession();
            if (session is null) return null;

            var props = await session.TryGetMediaPropertiesAsync();
            var playback = session.GetPlaybackInfo();
            var timeline = session.GetTimelineProperties();

            string? thumbnailBase64 = null;
            if (props.Thumbnail is not null)
            {
                try
                {
                    using var stream = await props.Thumbnail.OpenReadAsync();
                    var reader = new DataReader(stream.GetInputStreamAt(0));
                    var size = (uint)Math.Min(stream.Size, 512 * 1024);
                    await reader.LoadAsync(size);
                    var bytes = new byte[size];
                    reader.ReadBytes(bytes);
                    thumbnailBase64 = Convert.ToBase64String(bytes);
                }
                catch
                {
                    // no artwork is fine
                }
            }

            return new
            {
                title = props.Title,
                artist = props.Artist,
                album = props.AlbumTitle,
                appId = session.SourceAppUserModelId,
                status = playback.PlaybackStatus.ToString().ToLowerInvariant(),
                positionMs = (long)timeline.Position.TotalMilliseconds,
                durationMs = (long)(timeline.EndTime - timeline.StartTime).TotalMilliseconds,
                thumbnailBase64
            };
        }
        finally
        {
            _gate.Release();
        }
    }

    public async Task<object?> ControlAsync(JsonNode? @params)
    {
        var action = @params?["action"]?.GetValue<string>()
            ?? throw new ArgumentException("action required");
        var session = _session ?? _manager?.GetCurrentSession()
            ?? throw new InvalidOperationException("no active media session");

        var ok = action switch
        {
            "play" => await session.TryPlayAsync(),
            "pause" => await session.TryPauseAsync(),
            "toggle" => await session.TryTogglePlayPauseAsync(),
            "next" => await session.TrySkipNextAsync(),
            "previous" => await session.TrySkipPreviousAsync(),
            _ => throw new ArgumentException($"unknown action '{action}'")
        };
        return new { ok };
    }
}
