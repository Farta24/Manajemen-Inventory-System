@echo off
cd D:\Project\Inventory-web\backup
for /f "tokens=1-3 delims=/ " %%a in ('date /t') do set DATESTAMP=%%c%%b%%a
set FILENAME=ikea_backup_%DATESTAMP%.sql
"C:\xampp\mysql\bin\mysqldump" -u root --password= inventory_db > %FILENAME%
exit