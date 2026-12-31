#!/usr/bin/env bash
# Instala el APK en el emulador, espera la medición y guarda capturas y resultados en salida/
set -uo pipefail
mkdir -p salida; APK=android/app/build/outputs/apk/release/app-release.apk
adb install -r "$APK" || exit 1
adb logcat -c; adb shell am start -W -n pe.personal.boletas/.MainActivity
sleep 6; adb exec-out screencap -p > salida/1-inicio.png
for _ in $(seq 1 120); do adb logcat -d -s BOLETAS_PRUEBA:I | grep -q "BOLETAS_PRUEBA: FIN" && break; adb shell pidof pe.personal.boletas > /dev/null || { echo "La app se cerró"; break; }; sleep 5; done
sleep 2; adb exec-out screencap -p > salida/2-boleta.png
adb logcat -d -s BOLETAS_PRUEBA:I > salida/resultados.txt; adb logcat -d -b crash > salida/cierres.txt; adb logcat -d | tail -3000 > salida/registro.txt
{ echo '### ML Kit en el emulador'; echo '```'; grep -E "RESUMEN|GUARDADO|EJEMPLO|ERROR|FIN" salida/resultados.txt | sed 's/.*BOLETAS_PRUEBA: //'; echo '```'; } | tee -a "${GITHUB_STEP_SUMMARY:-/dev/null}"
grep -q "GUARDADO OK" salida/resultados.txt && grep -q "EJEMPLO OK" salida/resultados.txt
