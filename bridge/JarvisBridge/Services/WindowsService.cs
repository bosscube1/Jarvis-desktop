using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json.Nodes;

namespace JarvisBridge.Services;

/// <summary>
/// Top-level window enumeration and manipulation (user32/dwmapi P/Invoke).
/// Filters to visible, titled, non-cloaked, non-toolwindow windows — the set
/// a user thinks of as "my open windows".
/// </summary>
public static partial class WindowsService
{
    private const int GWL_EXSTYLE = -20;
    private const long WS_EX_TOOLWINDOW = 0x00000080;
    private const int DWMWA_CLOAKED = 14;
    private const int SW_RESTORE = 9;
    private const int SW_MINIMIZE = 6;
    private const uint SWP_NOZORDER = 0x0004;

    [LibraryImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static partial bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);
    private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [LibraryImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static partial bool IsWindowVisible(IntPtr hWnd);

    [LibraryImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static partial bool IsIconic(IntPtr hWnd);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

    [LibraryImport("user32.dll")]
    private static partial int GetWindowTextLengthW(IntPtr hWnd);

    [LibraryImport("user32.dll")]
    private static partial long GetWindowLongPtrW(IntPtr hWnd, int nIndex);

    [LibraryImport("user32.dll")]
    private static partial uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    [LibraryImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static partial bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

    [LibraryImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static partial bool SetForegroundWindow(IntPtr hWnd);

    [LibraryImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static partial bool ShowWindow(IntPtr hWnd, int nCmdShow);

    [LibraryImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static partial bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int x, int y, int cx, int cy, uint uFlags);

    [LibraryImport("dwmapi.dll")]
    private static partial int DwmGetWindowAttribute(IntPtr hwnd, int attr, out int value, int size);

    [StructLayout(LayoutKind.Sequential)]
    private struct RECT { public int Left, Top, Right, Bottom; }

    public static Task<object?> ListAsync(JsonNode? _)
    {
        var windows = new List<object>();
        EnumWindows((hWnd, _) =>
        {
            if (!IsWindowVisible(hWnd)) return true;
            var length = GetWindowTextLengthW(hWnd);
            if (length == 0) return true;
            if ((GetWindowLongPtrW(hWnd, GWL_EXSTYLE) & WS_EX_TOOLWINDOW) != 0) return true;
            if (DwmGetWindowAttribute(hWnd, DWMWA_CLOAKED, out var cloaked, sizeof(int)) == 0 && cloaked != 0) return true;

            var title = new StringBuilder(length + 1);
            GetWindowText(hWnd, title, title.Capacity);

            GetWindowThreadProcessId(hWnd, out var pid);
            string processName;
            try { processName = Process.GetProcessById((int)pid).ProcessName; }
            catch { processName = ""; }

            GetWindowRect(hWnd, out var rect);
            windows.Add(new
            {
                hwnd = hWnd.ToInt64(),
                title = title.ToString(),
                processName,
                x = rect.Left,
                y = rect.Top,
                w = rect.Right - rect.Left,
                h = rect.Bottom - rect.Top,
                minimized = IsIconic(hWnd)
            });
            return true;
        }, IntPtr.Zero);

        return Task.FromResult<object?>(windows);
    }

    public static Task<object?> ActivateAsync(JsonNode? @params)
    {
        var hwnd = new IntPtr(RequireHwnd(@params));
        if (IsIconic(hwnd)) ShowWindow(hwnd, SW_RESTORE);
        var ok = SetForegroundWindow(hwnd);
        return Task.FromResult<object?>(new { ok });
    }

    public static Task<object?> MinimizeAsync(JsonNode? @params)
    {
        var ok = ShowWindow(new IntPtr(RequireHwnd(@params)), SW_MINIMIZE);
        return Task.FromResult<object?>(new { ok });
    }

    public static Task<object?> SetBoundsAsync(JsonNode? @params)
    {
        var hwnd = new IntPtr(RequireHwnd(@params));
        var x = @params!["x"]!.GetValue<int>();
        var y = @params["y"]!.GetValue<int>();
        var w = @params["w"]!.GetValue<int>();
        var h = @params["h"]!.GetValue<int>();
        if (IsIconic(hwnd)) ShowWindow(hwnd, SW_RESTORE);
        var ok = SetWindowPos(hwnd, IntPtr.Zero, x, y, w, h, SWP_NOZORDER);
        return Task.FromResult<object?>(new { ok });
    }

    private static long RequireHwnd(JsonNode? @params)
        => @params?["hwnd"]?.GetValue<long>() ?? throw new ArgumentException("hwnd required");
}
