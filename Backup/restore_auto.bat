@echo off
title IKEA Inventory - Auto Backup
color 0A

set BACKUP_DIR=D:\Project\Inventory-web\backup
set DATESTAMP=%DATE:~10,4%%DATE:~4,2%%DATE:~7,2%
set FILENAME=ikea_auto_backup_%DATESTAMP%.sql

echo [%DATE% %TIME%] - Memulai backup... >> "%BACKUP_DIR%\backup_log.txt"

:: Backup tanpa password (ubah "root" sesuai password Anda)
mysqldump -u root --password= inventory_db > "%BACKUP_DIR%\%FILENAME%" 2>> "%BACKUP_DIR%\backup_log.txt"

if %errorlevel% equ 0 (
    echo [%DATE% %TIME%] - ✅ Backup berhasil: %FILENAME% >> "%BACKUP_DIR%\backup_log.txt"
    
    :: Hapus backup yang lebih dari 30 hari
    forfiles /p "%BACKUP_DIR%" /m "ikea_auto_backup_*.sql" /d -30 /c "cmd /c del @file" 2>nul
) else (
    echo [%DATE% %TIME%] - ❌ Backup GAGAL! >> "%BACKUP_DIR%\backup_log.txt"
)

echo. >> "%BACKUP_DIR%\backup_log.txt"