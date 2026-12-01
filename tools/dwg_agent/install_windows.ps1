# IPTK MES 도면변환 — 이 PC 를 변환 PC 로 만들기 (v362)
# 웹 [도면변환] 화면의 [이 PC 를 변환 PC 로] 버튼이 내려 준 설치 파일이 이 스크립트를 받아 실행한다.
#   1) 변환 프로그램 파일을 %LOCALAPPDATA%\IPTK\dwg_agent 에 받기
#   2) MES 아이디/비밀번호 확인 후 config.ini 만들기 (비밀번호는 이 PC 에만 저장)
#   3) setup_windows.bat 실행 — 파이썬·ezdxf·CadQuery 등을 %LOCALAPPDATA%\IPTK\dwg_tools 에 설치 (v378: 임시 폴더 → 지워지지 않는 폴더)
#   4) 윈도우 시작 때 자동 실행 등록 + 지금 바로 실행
param([string]$User = "")
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$ProgressPreference = 'SilentlyContinue'
$Base = 'https://hcsmart.github.io/iptk_1/tools/dwg_agent'
$Url  = 'https://ipggvrzxfcryzryileuv.supabase.co'
$Key  = 'sb_publishable_CHO-dAOU00HNwno52255mg_H3C1_vew'
$App  = Join-Path $env:LOCALAPPDATA 'IPTK\dwg_agent'

function Step($n, $t) { Write-Host ""; Write-Host "[$n/4] $t" -ForegroundColor Cyan }

try {
  Write-Host "==== IPTK MES 도면변환 PC 설치 ====" -ForegroundColor Green
  Write-Host "설치 위치: $App"

  Step 1 "변환 프로그램 받는 중..."
  New-Item -ItemType Directory -Force -Path $App | Out-Null
  foreach ($f in @('dwg_agent.py', 'requirements.txt', 'setup_windows.bat', 'run_agent.bat', 'run_hidden.vbs', 'stop_agent.bat', 'config.sample.ini', '사용안내.txt')) {
    $u = "$Base/" + [uri]::EscapeDataString($f) + "?t=" + [DateTime]::Now.Ticks
    Invoke-WebRequest -UseBasicParsing -Uri $u -OutFile (Join-Path $App $f)
  }

  Step 2 "MES 로그인 확인"
  $cfg = Join-Path $App 'config.ini'
  $ok = $false
  for ($i = 1; $i -le 3 -and -not $ok; $i++) {
    if (-not $User) { $User = Read-Host "MES 아이디(이름 또는 이메일)" }
    $sec = Read-Host "비밀번호 ($User)" -AsSecureString
    $pw = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
    try {
      $email = $User
      if ($email -notmatch '@') {
        $email = Invoke-RestMethod -Method Post -Uri "$Url/rest/v1/rpc/login_email" -Headers @{ apikey = $Key } -ContentType 'application/json' -Body (@{ p_name = $User } | ConvertTo-Json)
      }
      if (-not $email) { throw "등록되지 않은 사용자" }
      $null = Invoke-RestMethod -Method Post -Uri "$Url/auth/v1/token?grant_type=password" -Headers @{ apikey = $Key } -ContentType 'application/json' -Body (@{ email = "$email"; password = $pw } | ConvertTo-Json)
      $ok = $true
    } catch {
      Write-Host "  로그인 실패 — 아이디/비밀번호를 다시 입력하세요. ($i/3)" -ForegroundColor Yellow
      $User = ""
    }
  }
  if (-not $ok) { throw "로그인 확인 실패 — 설치를 멈춥니다." }
  $ini = "[server]`r`nurl = $Url`r`nkey = $Key`r`nuser = $User`r`npassword = $pw`r`nbase = $Base`r`n"   # base = 자동 업데이트 받을 곳
  [IO.File]::WriteAllText($cfg, $ini, (New-Object Text.UTF8Encoding $false))
  Write-Host "  로그인 확인 완료 — 설정 저장 (이 PC 에만)"

  Step 3 "변환 도구 설치 (파이썬·ezdxf·CadQuery 등, 처음엔 5~10분)"
  $p = Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', "`"$App\setup_windows.bat`"" -WorkingDirectory $App -NoNewWindow -Wait -PassThru
  if ($p.ExitCode -ne 0) { throw "변환 도구 설치 실패 — 인터넷 연결을 확인하고 다시 실행하세요." }

  Step 4 "윈도우 시작 때 자동 실행 등록 · 지금 실행"
  $W = New-Object -ComObject WScript.Shell
  $lnk = $W.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Startup')) 'IPTK 도면변환.lnk'))
  # v379: 검은 창 없이 뒤에서 실행 (wscript 가 run_hidden.vbs → run_agent.bat 을 숨김 창으로)
  $ws = Join-Path $env:WINDIR 'System32\wscript.exe'
  $lnk.TargetPath = $ws
  $lnk.Arguments = '"' + (Join-Path $App 'run_hidden.vbs') + '"'
  $lnk.WorkingDirectory = $App
  $lnk.Description = 'IPTK MES 도면변환 프로그램 (창 없이 실행)'
  $lnk.Save()
  # 시작 메뉴에 켜기 / 끄기 바로가기
  $sm = Join-Path ([Environment]::GetFolderPath('Programs')) 'IPTK 도면변환'
  New-Item -ItemType Directory -Force -Path $sm | Out-Null
  $l2 = $W.CreateShortcut((Join-Path $sm 'IPTK 도면변환 켜기.lnk')); $l2.TargetPath = $ws; $l2.Arguments = $lnk.Arguments; $l2.WorkingDirectory = $App; $l2.Save()
  $l3 = $W.CreateShortcut((Join-Path $sm 'IPTK 도면변환 끄기.lnk')); $l3.TargetPath = Join-Path $App 'stop_agent.bat'; $l3.WorkingDirectory = $App; $l3.Save()
  # 절전 모드면 프로그램도 멈춰 '변환 PC 꺼짐' 이 된다 → 전원 연결 시 절전 안 함 (물어보고)
  $ans = Read-Host "이 PC 가 절전 모드로 들어가면 변환이 멈춥니다. 전원 연결 시 절전 모드를 끌까요? (Y/n)"
  if ($ans -notmatch '^[nN]') {
    powercfg /change standby-timeout-ac 0 | Out-Null
    powercfg /change hibernate-timeout-ac 0 | Out-Null
    Write-Host "  절전 모드 끔 (전원 연결 시). 화면 꺼짐은 그대로입니다."
  }
  # 이전에 켜 둔 변환 프로그램(창 + 파이썬)이 있으면 끄고 새로 켠다 — 두 개가 같이 돌지 않게
  Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -and ($_.CommandLine -like "*$App\run_agent.bat*" -or $_.CommandLine -like "*$App\dwg_agent.py*") } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Start-Process -FilePath $ws -ArgumentList ('"' + (Join-Path $App 'run_hidden.vbs') + '"') -WorkingDirectory $App

  Write-Host ""
  Write-Host "==== 설치 완료 ====" -ForegroundColor Green
  Write-Host "이 PC 가 변환 PC 가 되었습니다. 웹 [도면변환] 화면 오른쪽 위가 '변환 PC 연결됨' 으로 바뀝니다 (30초 안)."
  Write-Host "변환 프로그램은 이제 창 없이 뒤에서 돌아갑니다. (윈도우를 켜면 자동으로 실행되고, 새 버전은 자동으로 받습니다)"
  Write-Host "끄려면: 시작 메뉴 > 'IPTK 도면변환 끄기'   다시 켜려면: 'IPTK 도면변환 켜기'"
} catch {
  Write-Host ""
  Write-Host "설치 중 문제: $($_.Exception.Message)" -ForegroundColor Red
}
Write-Host ""
Read-Host "Enter 를 누르면 이 창이 닫힙니다"
