using System.Speech.Synthesis;
using System.Text.Json.Nodes;

namespace JarvisBridge.Services;

/// <summary>
/// SAPI text-to-speech fallback tier (zero dependencies, offline). Primary
/// TTS (neural) lives on the Node side; this is the always-works path.
/// </summary>
public sealed class TtsService : IDisposable
{
    private readonly SpeechSynthesizer _synth = new();

    public TtsService()
    {
        _synth.SetOutputToDefaultAudioDevice();
    }

    public Task<object?> SpeakAsync(JsonNode? @params)
    {
        var text = @params?["text"]?.GetValue<string>()
            ?? throw new ArgumentException("text required");
        var rate = @params?["rate"]?.GetValue<int>() ?? 0; // -10..10
        _synth.SpeakAsyncCancelAll();
        _synth.Rate = Math.Clamp(rate, -10, 10);
        _synth.SpeakAsync(text);
        return Task.FromResult<object?>(new { ok = true });
    }

    public Task<object?> StopAsync(JsonNode? _)
    {
        _synth.SpeakAsyncCancelAll();
        return Task.FromResult<object?>(new { ok = true });
    }

    public Task<object?> VoicesAsync(JsonNode? _)
    {
        var voices = _synth.GetInstalledVoices()
            .Where(v => v.Enabled)
            .Select(v => v.VoiceInfo.Name)
            .ToArray();
        return Task.FromResult<object?>(voices);
    }

    public void Dispose() => _synth.Dispose();
}
