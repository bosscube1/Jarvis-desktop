using JarvisBridge;
using JarvisBridge.Services;

/// <summary>
/// JarvisBridge — the WinRT/Win32 sidecar for JARVIS Desktop.
/// Line-delimited JSON-RPC on stdin/stdout; events are pushed as
/// {"event": ..., "payload": ...} lines. Exits when stdin closes.
/// </summary>

var stdout = Console.Out;
var writeLock = new object();

void Emit(string line)
{
    lock (writeLock)
    {
        stdout.WriteLine(line);
        stdout.Flush();
    }
}

var router = new Router();
var tts = new TtsService();
var stt = new SttService();
var media = new MediaService((eventName, payload) => Emit(Router.SerializeEvent(eventName, payload)));

router.Register("ping", _ => Task.FromResult<object?>(new
{
    version = typeof(Router).Assembly.GetName().Version?.ToString() ?? "0.0.0",
    pid = Environment.ProcessId
}));
router.Register("ocr.image", OcrService.RecognizeAsync);
router.Register("media.get", _ => media.SnapshotAsync());
router.Register("media.control", media.ControlAsync);
router.Register("windows.list", WindowsService.ListAsync);
router.Register("windows.activate", WindowsService.ActivateAsync);
router.Register("windows.minimize", WindowsService.MinimizeAsync);
router.Register("windows.setBounds", WindowsService.SetBoundsAsync);
router.Register("tts.speak", tts.SpeakAsync);
router.Register("tts.stop", tts.StopAsync);
router.Register("tts.voices", tts.VoicesAsync);
router.Register("stt.recognizeOnce", stt.RecognizeOnceAsync);
router.Register("apps.list", AppsService.ListAsync);

try
{
    await media.InitAsync();
}
catch (Exception ex)
{
    Emit(Router.SerializeEvent("bridge:warning", new { message = $"media init failed: {ex.Message}" }));
}

Emit(Router.SerializeEvent("bridge:ready", new { pid = Environment.ProcessId }));

var inFlight = new System.Collections.Concurrent.ConcurrentDictionary<Task, byte>();

string? line;
while ((line = Console.ReadLine()) is not null)
{
    if (string.IsNullOrWhiteSpace(line)) continue;
    // tolerate a UTF-8 BOM on the first line (some shells prepend one)
    var request = line.TrimStart('\uFEFF');
    var task = Task.Run(async () =>
    {
        var response = await router.HandleAsync(request).ConfigureAwait(false);
        Emit(response);
    });
    inFlight.TryAdd(task, 0);
    _ = task.ContinueWith(t => inFlight.TryRemove(t, out _), TaskScheduler.Default);
}

// stdin closed: drain pending responses before exiting so short-lived
// (piped) invocations still get their answers.
Task.WaitAll(inFlight.Keys.ToArray(), TimeSpan.FromSeconds(15));
stt.Dispose();
tts.Dispose();
