using System.Text.Json.Nodes;
using Windows.Graphics.Imaging;
using Windows.Media.Ocr;
using Windows.Storage.Streams;

namespace JarvisBridge.Services;

/// <summary>
/// OCR via Windows.Media.Ocr — works unpackaged, uses the languages the
/// user has installed. Input: base64 PNG; output: full text + word boxes.
/// Images wider/taller than OcrEngine.MaxImageDimension are rejected by the
/// engine, so callers should pre-scale (Electron captures already do).
/// </summary>
public static class OcrService
{
    public static async Task<object?> RecognizeAsync(JsonNode? @params)
    {
        var pngBase64 = @params?["pngBase64"]?.GetValue<string>()
            ?? throw new ArgumentException("pngBase64 required");
        var bytes = Convert.FromBase64String(pngBase64);

        using var stream = new InMemoryRandomAccessStream();
        using (var writer = new DataWriter(stream.GetOutputStreamAt(0)))
        {
            writer.WriteBytes(bytes);
            await writer.StoreAsync();
        }

        var decoder = await BitmapDecoder.CreateAsync(stream);
        using var bitmap = await decoder.GetSoftwareBitmapAsync();

        var engine = OcrEngine.TryCreateFromUserProfileLanguages()
            ?? throw new InvalidOperationException("no OCR language pack installed");

        var result = await engine.RecognizeAsync(bitmap);

        return new
        {
            text = result.Text,
            lines = result.Lines.Select(line => new
            {
                text = line.Text,
                words = line.Words.Select(w => new
                {
                    text = w.Text,
                    x = w.BoundingRect.X,
                    y = w.BoundingRect.Y,
                    w = w.BoundingRect.Width,
                    h = w.BoundingRect.Height
                })
            })
        };
    }
}
