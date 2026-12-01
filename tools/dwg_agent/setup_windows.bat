@echo off
chcp 65001 >nul
setlocal
rem ===== IPTK MES 도면변환 프로그램 설치 (v378) =====
rem  변환 도구는 %LOCALAPPDATA%\IPTK\dwg_tools 에만 받습니다. (PC 에 이미 있는 파이썬 등은 건드리지 않음)
rem  v378: 예전에는 임시 폴더(%TEMP%\iptk_dwg)에 받았는데, 윈도우가 임시 폴더를 정리하면서 파이썬 파일 일부가 지워져
rem        "No module named 'encodings'" 로 실행이 안 되는 일이 있었음 → 지워지지 않는 폴더로 옮기고, 깨졌으면 자동으로 다시 받음
rem  - uv        : 파이썬을 이 폴더 안에만 받아 주는 오픈소스 도구 (Astral, MIT/Apache)
rem  - Python 3.12, ezdxf, matplotlib, shapely, CadQuery(OpenCascade), requests
rem  - LibreDWG 0.13.3 : DWG 읽기 (GNU, GPL)
set "H=%LOCALAPPDATA%\IPTK\dwg_tools"
set "UV_PYTHON_INSTALL_DIR=%H%\uvpy"
set "UV_CACHE_DIR=%H%\uvcache"
set "PYTHONHOME="
set "PYTHONPATH="
if not exist "%H%" mkdir "%H%"
set "PY=%H%\venv\Scripts\python.exe"

echo.
echo [1/4] uv 받는 중...
if exist "%H%\uv\uv.exe" goto uvok
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ProgressPreference='SilentlyContinue'; Invoke-WebRequest -UseBasicParsing 'https://github.com/astral-sh/uv/releases/download/0.6.14/uv-x86_64-pc-windows-msvc.zip' -OutFile '%H%\uv.zip'; Expand-Archive -Force '%H%\uv.zip' '%H%\uv'"
:uvok
if not exist "%H%\uv\uv.exe" goto fail

echo [2/4] 파이썬 3.12 준비 중...
if not exist "%PY%" goto mkvenv
rem 파이썬이 실제로 켜지는지 확인 — 파일이 일부 지워졌으면 지우고 다시 받는다
"%PY%" -c "import encodings, json, ssl" >nul 2>&1
if not errorlevel 1 goto venvok
echo   파이썬 파일이 손상되어 다시 받습니다...
rmdir /s /q "%H%\venv" >nul 2>&1
rmdir /s /q "%H%\uvpy" >nul 2>&1
:mkvenv
"%H%\uv\uv.exe" venv --python 3.12 "%H%\venv"
:venvok
if not exist "%PY%" goto fail
"%PY%" -c "import encodings" >nul 2>&1
if errorlevel 1 goto fail

echo [3/4] 변환 부품(ezdxf, CadQuery 등) 설치 중... (처음엔 몇 분 걸립니다)
"%H%\uv\uv.exe" pip install --python "%PY%" -r "%~dp0requirements.txt"
if errorlevel 1 goto fail
"%PY%" -c "import ezdxf, shapely, matplotlib, requests, cadquery" >nul 2>&1
if not errorlevel 1 goto libsok
echo   변환 부품이 손상되어 다시 설치합니다...
"%H%\uv\uv.exe" pip install --python "%PY%" --reinstall -r "%~dp0requirements.txt"
if errorlevel 1 goto fail
:libsok

echo [4/4] LibreDWG(DWG 읽기) 받는 중...
if exist "%H%\libredwg\dwg2dxf.exe" goto dwgok
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ProgressPreference='SilentlyContinue'; Invoke-WebRequest -UseBasicParsing 'https://github.com/LibreDWG/libredwg/releases/download/0.13.3/libredwg-0.13.3-win64.zip' -OutFile '%H%\libredwg.zip'; Expand-Archive -Force '%H%\libredwg.zip' '%H%\libredwg'"
:dwgok
if not exist "%H%\libredwg\dwg2dxf.exe" goto fail

rem 예전 임시 폴더 설치본은 이제 쓰지 않으므로 지운다 (디스크 정리)
if exist "%TEMP%\iptk_dwg\venv" rmdir /s /q "%TEMP%\iptk_dwg" >nul 2>&1

echo.
echo 설치 완료 : %H%
echo 이제 run_agent.bat 을 실행하세요.
endlocal
exit /b 0

:fail
echo.
echo 설치 중 문제가 생겼습니다. 인터넷 연결을 확인하고 다시 실행하세요.
echo (회사 방화벽이 github.com / pypi.org 를 막으면 IT 담당자에게 허용을 요청하세요)
echo 계속 안 되면 폴더 %H% 를 지운 뒤 다시 실행해 보세요.
if not defined IPTK_HIDDEN pause
endlocal
exit /b 1
