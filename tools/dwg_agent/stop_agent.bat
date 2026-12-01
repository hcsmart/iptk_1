@echo off
chcp 65001 >nul
rem ===== IPTK MES 도면변환 프로그램 끄기 (v379) =====
rem  창 없이 뒤에서 돌고 있는 변환 프로그램을 끕니다. 다시 켜려면 run_hidden.vbs (또는 시작 메뉴의 「IPTK 도면변환 켜기」), 윈도우를 다시 켜도 자동으로 켜집니다.
powershell -NoProfile -ExecutionPolicy Bypass -Command "$d='%~dp0'.TrimEnd('\'); $n=0; Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and ($_.CommandLine -like ('*'+$d+'\run_agent.bat*') -or $_.CommandLine -like ('*'+$d+'\dwg_agent.py*')) } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue; $n++ }; if($n){'도면변환 프로그램을 껐습니다.'}else{'켜져 있는 도면변환 프로그램이 없습니다.'}"
echo (웹 [도면변환] 화면은 1~2분 뒤 '변환 PC 꺼짐' 으로 바뀝니다)
timeout /t 5 >nul
