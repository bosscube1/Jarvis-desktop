using System.Text.Json.Nodes;
using JarvisBridge;
using Xunit;

namespace JarvisBridge.Tests;

public class RouterTests
{
    [Fact]
    public async Task RoutesRequestToHandlerAndEchoesId()
    {
        var router = new Router();
        router.Register("echo", p => Task.FromResult<object?>(new { value = p?["value"]?.GetValue<string>() }));

        var response = await router.HandleAsync("""{"id": 7, "method": "echo", "params": {"value": "hi"}}""");
        var node = JsonNode.Parse(response)!;

        Assert.Equal(7, node["id"]!.GetValue<long>());
        Assert.Equal("hi", node["result"]!["value"]!.GetValue<string>());
        Assert.Null(node["error"]);
    }

    [Fact]
    public async Task UnknownMethodReturnsError()
    {
        var router = new Router();
        var response = await router.HandleAsync("""{"id": 1, "method": "nope"}""");
        var node = JsonNode.Parse(response)!;

        Assert.Equal(1, node["id"]!.GetValue<long>());
        Assert.Contains("unknown method", node["error"]!.GetValue<string>());
    }

    [Fact]
    public async Task HandlerExceptionBecomesErrorResponse()
    {
        var router = new Router();
        router.Register("boom", _ => throw new InvalidOperationException("kaput"));

        var response = await router.HandleAsync("""{"id": 2, "method": "boom"}""");
        var node = JsonNode.Parse(response)!;

        Assert.Equal(2, node["id"]!.GetValue<long>());
        Assert.Equal("kaput", node["error"]!.GetValue<string>());
    }

    [Fact]
    public async Task MalformedJsonReturnsErrorWithSentinelId()
    {
        var router = new Router();
        var response = await router.HandleAsync("not json at all");
        var node = JsonNode.Parse(response)!;

        Assert.Equal(-1, node["id"]!.GetValue<long>());
        Assert.NotNull(node["error"]);
    }

    [Fact]
    public void EventSerializationShape()
    {
        var line = Router.SerializeEvent("media:changed", new { title = "Song" });
        var node = JsonNode.Parse(line)!;

        Assert.Equal("media:changed", node["event"]!.GetValue<string>());
        Assert.Equal("Song", node["payload"]!["title"]!.GetValue<string>());
    }
}
