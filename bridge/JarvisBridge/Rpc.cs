using System.Text.Json;
using System.Text.Json.Nodes;

namespace JarvisBridge;

/// <summary>
/// Line-delimited JSON-RPC over stdio.
///
/// Requests   (in):  {"id": 1, "method": "ocr.image", "params": {...}}
/// Responses  (out): {"id": 1, "result": {...}} | {"id": 1, "error": "..."}
/// Events     (out): {"event": "media:changed", "payload": {...}}
///
/// The router is pure (no I/O) so it is unit-testable; Program.cs owns the
/// stdio pump and the output lock.
/// </summary>
public sealed class Router
{
    private readonly Dictionary<string, Func<JsonNode?, Task<object?>>> _methods = new();

    public static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        DefaultIgnoreCondition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull
    };

    public void Register(string method, Func<JsonNode?, Task<object?>> handler)
        => _methods[method] = handler;

    /// <summary>Handle one raw request line; always returns a response line.</summary>
    public async Task<string> HandleAsync(string line)
    {
        long id = -1;
        try
        {
            var node = JsonNode.Parse(line) ?? throw new InvalidOperationException("empty request");
            id = node["id"]?.GetValue<long>() ?? throw new InvalidOperationException("missing id");
            var method = node["method"]?.GetValue<string>() ?? throw new InvalidOperationException("missing method");

            if (!_methods.TryGetValue(method, out var handler))
                throw new InvalidOperationException($"unknown method '{method}'");

            var result = await handler(node["params"]).ConfigureAwait(false);
            return JsonSerializer.Serialize(new { id, result }, JsonOptions);
        }
        catch (Exception ex)
        {
            var message = ex.InnerException?.Message ?? ex.Message;
            return JsonSerializer.Serialize(new { id, error = message }, JsonOptions);
        }
    }

    public static string SerializeEvent(string eventName, object? payload)
        => JsonSerializer.Serialize(new { @event = eventName, payload }, JsonOptions);
}
