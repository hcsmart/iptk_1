@echo off
chcp 65001 >nul
setlocal
rem ===== IPTK MES 도면변환 프로그램 실행 =====
rem  창을 켜 두면 웹 [도면변환] 화면에서 올린 DWG 를 가져와 변환합니다. 끝내려면 창을 닫으세요.
rem  v379: 평소에는 run_hidden.vbs 가 이 파일을 창 없이 실행합니다 (끄기 = stop_agent.bat). 이 파일을 직접 더블클릭하면 창이 보입니다.
rem  v378: 변환 도구 위치 = %LOCALAPPDATA%\IPTK\dwg_tools (임시 폴더는 윈도우가 정리해 파이썬이 깨지곤 했음)
set "H=%LOCALAPPDATA%\IPTK\dwg_tools"
set "IPTK_DWG_HOME=%H%"
set "PYTHONIOENCODING=utf-8"
set "PYTHONHOME="
set "PYTHONPATH="
set "PY=%H%\venv\Scripts\python.exe"
title IPTK 도면변환
if not exist "%~dp0config.ini" (
  echo config.ini 가 없습니다. config.sample.ini 를 복사해 config.ini 로 이름을 바꾸고 아이디/비밀번호를 적으세요.
  if not defined IPTK_HIDDEN pause
  exit /b 1
)
set /a BAD=0
:check
rem 도구가 없거나(처음·폴더 이사) 파이썬이 깨졌으면 다시 받는다
if not exist "%PY%" goto setup
if not exist "%H%\libredwg\dwg2dxf.exe" goto setup
"%PY%" -c "import encodings, ezdxf, requests" >nul 2>&1
if errorlevel 1 goto setup
goto loop
:setup
set /a BAD+=1
if %BAD% GTR 2 (
  echo 변환 도구를 준비하지 못했습니다. 인터넷 연결을 확인한 뒤 이 창을 닫고 다시 실행하세요.
  if not defined IPTK_HIDDEN pause
  if not defined IPTK_HIDDEN exit /b 1
  rem 창 없이 도는 중이면 10분 뒤 다시 시도 (인터넷이 잠깐 끊긴 경우)
  timeout /t 600 >nul
  set /a BAD=0
  goto check
)
call "%~dp0setup_windows.bat"
goto check
:loop
"%PY%" "%~dp0dwg_agent.py" %*
echo.
echo 프로그램이 멈췄습니다. 10초 뒤 다시 시작합니다. (끝내려면 창을 닫으세요)
timeout /t 10 >nul
set /a BAD=0
goto check
