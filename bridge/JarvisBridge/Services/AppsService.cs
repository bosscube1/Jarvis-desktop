using System.Text.Json.Nodes;

namespace JarvisBridge.Services;

/// <summary>
/// Launchable-application enumeration via the shell:AppsFolder virtual
/// folder (same data as Get-StartApps, without spawning PowerShell).
/// Item Name = display name; Path = AppUserModelID usable with
/// "explorer.exe shell:AppsFolder\{AUMID}".
/// </summary>
public static class AppsService
{
    public static Task<object?> ListAsync(JsonNode? _)
    {
        var shellType = Type.GetTypeFromProgID("Shell.Application")
            ?? throw new InvalidOperationException("Shell.Application unavailable");
        dynamic shell = Activator.CreateInstance(shellType)!;
        dynamic folder = shell.NameSpace("shell:AppsFolder");
        var apps = new List<object>();
        foreach (dynamic item in folder.Items())
        {
            string name = item.Name;
            string appId = item.Path;
            if (!string.IsNullOrWhiteSpace(name) && !string.IsNullOrWhiteSpace(appId))
            {
                apps.Add(new { name, appId });
            }
        }
        return Task.FromResult<object?>(apps);
    }
}
