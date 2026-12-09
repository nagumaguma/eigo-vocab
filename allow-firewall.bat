@echo off
echo Windows Firewall: allowing TCP port 3456 for EIGO VOCAB...
netsh advfirewall firewall delete rule name="EIGO VOCAB 3456" >nul 2>&1
netsh advfirewall firewall add rule name="EIGO VOCAB 3456" dir=in action=allow protocol=TCP localport=3456
if %errorlevel%==0 (
  echo Done. You can now access port 3456 from your phone.
) else (
  echo Please right-click this file and select "Run as administrator".
)
pause
