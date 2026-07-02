using System.Text.Json.Nodes;
using Windows.Media.SpeechRecognition;

namespace JarvisBridge.Services;

/// <summary>
/// Speech-to-text via WinRT Windows.Media.SpeechRecognition (works from
/// unpackaged desktop apps). One-shot dictation: starts listening on the
/// default microphone and returns when the speaker pauses.
///
/// Known gotcha: dictation requires the Windows "Online speech recognition"
/// privacy toggle; when it's off the API throws 0x80045509 — surfaced as a
/// friendly error so the UI can tell the user what to enable.
/// </summary>
public sealed class SttService : IDisposable
{
    private SpeechRecognizer? _recognizer;
    private readonly SemaphoreSlim _gate = new(1, 1);

    private async Task<SpeechRecognizer> GetRecognizerAsync()
    {
        if (_recognizer is not null) return _recognizer;
        var recognizer = new SpeechRecognizer();
        // default constraint set = dictation grammar
        var compilation = await recognizer.CompileConstraintsAsync();
        if (compilation.Status != SpeechRecognitionResultStatus.Success)
        {
            recognizer.Dispose();
            throw new InvalidOperationException($"speech constraints failed: {compilation.Status}");
        }
        // command-friendly endpointing: finalize quickly after a pause
        recognizer.Timeouts.InitialSilenceTimeout = TimeSpan.FromSeconds(6);
        recognizer.Timeouts.EndSilenceTimeout = TimeSpan.FromSeconds(0.8);
        _recognizer = recognizer;
        return recognizer;
    }

    public async Task<object?> RecognizeOnceAsync(JsonNode? _)
    {
        await _gate.WaitAsync();
        try
        {
            var recognizer = await GetRecognizerAsync();
            var result = await recognizer.RecognizeAsync();
            return new
            {
                text = result.Text,
                status = result.Status.ToString(),
                confidence = result.Confidence.ToString().ToLowerInvariant()
            };
        }
        catch (Exception ex) when ((uint)ex.HResult == 0x80045509)
        {
            throw new InvalidOperationException(
                "Speech recognition is disabled. Enable Settings → Privacy & security → Speech → Online speech recognition.");
        }
        finally
        {
            _gate.Release();
        }
    }

    public void Dispose() => _recognizer?.Dispose();
}
