@echo off
title IKEA Inventory Database Restore Tool
color 0C

echo ========================================
echo    IKEA INVENTORY - RESTORE DATABASE
echo ========================================
echo.

set BACKUP_DIR=D:\Project\Inventory-web\backup

:: Tampilkan daftar file backup
echo 📂 Daftar file backup yang tersedia:
echo.
dir "%BACKUP_DIR%\*.sql" /b
echo.

:: Minta input nama file
set /p FILENAME="Masukkan nama file backup (contoh: ikea_backup_20240115_143022.sql): "

:: Konfirmasi
echo.
echo ⚠️ PERINGATAN: Restore akan MENIMPA data saat ini!
set /p CONFIRM="Apakah yakin? (y/n): "

if /i "%CONFIRM%"=="y" (
    echo.
    echo 🔄 Sedang merestore database...
    mysql -u root -p inventory_db < "%BACKUP_DIR%\%FILENAME%"
    
    if %errorlevel% equ 0 (
        echo.
        echo ========================================
        echo    ✅ RESTORE BERHASIL!
        echo ========================================
    ) else (
        echo.
        echo ========================================
        echo    ❌ RESTORE GAGAL!
        echo ========================================
    )
) else (
    echo.
    echo Restore dibatalkan.
)

echo.
echo Tekan tombol apa saja untuk keluar...
pause > nul