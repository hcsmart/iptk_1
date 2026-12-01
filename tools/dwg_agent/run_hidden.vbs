' IPTK MES - run the drawing-convert agent with no window (v379)
' Started by the Startup shortcut. Quits if the agent is already running.
Set fso = CreateObject("Scripting.FileSystemObject")
d = fso.GetParentFolderName(WScript.ScriptFullName)
On Error Resume Next
Set w = GetObject("winmgmts:\\.\root\cimv2")
For Each p In w.ExecQuery("Select CommandLine from Win32_Process Where Name='python.exe' Or Name='cmd.exe'")
  c = LCase(p.CommandLine & "")
  If InStr(c, LCase(d & "\dwg_agent.py")) > 0 Or InStr(c, LCase(d & "\run_agent.bat")) > 0 Then WScript.Quit
Next
On Error GoTo 0
Set sh = CreateObject("WScript.Shell")
sh.CurrentDirectory = d
sh.Environment("PROCESS")("IPTK_HIDDEN") = "1"
sh.Run "cmd /c """ & d & "\run_agent.bat""", 0, False
