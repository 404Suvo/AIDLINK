# PoultryCare Hardware Testing & Verification Guide

This guide describes bench testing, calibration, and automated verification procedures for the ESP32 monitoring unit before shed deployment.

---

## 1. Bench Testing Setup

Before installing the hardware inside a poultry shed, perform complete bench verification on a clean workbench:
- Powered via standard 5V USB connection to a 5V/2A power supply or laptop port.
- Multimeter available to verify 3.3V and 5V power rails.
- Ensure flyback diode (1N4007) and transistor base resistor (1kΩ) are correctly oriented.

---

## 2. Sensor-by-Sensor Bench Verification

### A. DHT22 / AM2302 (Temperature & Humidity)
1. **Initial Check**: On boot, LCD Page 1 and Serial Monitor should show ambient temperature (~22–30°C) and relative humidity (~40–70%).
2. **Dynamic Test**: Gently exhale warm breath near the plastic slotted grille of the DHT22.
3. **Expected Result**: Humidity should spike upwards to >85% and temperature should increase by 1–2°C within two sampling cycles (20 seconds).
4. **Troubleshooting**: If reading shows `NaN` or `-999.0`, check the 10kΩ pull-up resistor between pin 2 (DATA) and 3.3V, and ensure data pin connects to `GPIO4`.

### B. Capacitive Soil Moisture Sensor v1.2
1. **Dry Air Baseline**: Hold the capacitive probe in dry ambient air. The raw ADC reading on `GPIO34` should measure between **3000 and 3400**, yielding **0%** moisture.
2. **Moisture Verification**: Dip the coated sensor blade into a cup of tap water (do not submerge past the white limit line!).
3. **Expected Result**: The raw ADC will drop sharply to **1200–1600**, yielding **95–100%** moisture on the LCD and dashboard.
4. **Calibration Adjustment**: If values differ due to sensor manufacturing batch tolerances, adjust `SOIL_DRY_ADC` (e.g. 3200) and `SOIL_WET_ADC` (e.g. 1400) in `firmware/PoultryCareESP32/config.h`.

### C. MQ-2 Gas & Smoke Sensor
1. **Heater Burn-in**: The internal nichrome heater requires an initial warm-up period. The firmware enforces a 60-second warmup status indicator.
2. **Response Test**: Bring an unlit butane lighter near the wire mesh dome and depress the valve for 1–2 seconds to release butane gas (or place an isopropyl alcohol swab 5 cm away).
3. **Expected Result**: The raw ADC reading on `GPIO35` will climb rapidly from baseline (<500) to >1800. The dashboard gauge will shift from green (nominal) to yellow/red (elevated air hazard).

### D. BH1750 Ambient Light Sensor (GY-302)
1. **Room Ambient**: In typical office lighting, lux should report 150–400 lux.
2. **Darkness Test**: Cover the clear sensor dome with an opaque object or fingertip. The lux value will drop to 0–5 lux.
3. **Brightness Test**: Shine a smartphone flashlight directly at the sensor. The reading will rise to >2000 lux.

### E. LM393 Flame Detection Sensor & Buzzer Interlock
1. **Safety Distance**: Keep a cigarette lighter at least 30–50 cm away from the photodiode receiver.
2. **Trigger**: Flick the lighter.
3. **Expected Result**:
   - The LM393 digital output LED will illuminate.
   - **Immediate Local Buzzer Alarm**: The buzzer will sound an emergency rapid beep cadence within 100 milliseconds without requiring cloud confirmation.
   - **Local Display**: The 16x2 LCD immediately displays `** FIRE ALERT **`.
   - **Cloud Alert**: The MQTT packet will set `"flame_detected": true`, and the backend will trigger a `CRITICAL` alert broadcast to all active dashboard users.

---

## 3. Remote Hardware Control Verification

Verify two-way command execution from the PoultryCare web dashboard:

1. Open `http://localhost:3000/devices` and locate your active ESP32 device.
2. Click **Control Device**.
3. **Buzzer Beep Test**:
   - Select **Buzzer Beep (Pattern)** &rarr; click **Dispatch Command**.
   - ESP32 buzzer will emit three crisp 100ms diagnostic beeps.
   - Command status on the modal log table transitions to `EXECUTED`.
4. **Custom LCD Text**:
   - Select **LCD Custom Message**.
   - Line 1: `FARM SECTION A`
   - Line 2: `VET INSPECTION`
   - Click **Dispatch Command**. The physical LCD updates immediately for the configured duration (default 10s).
5. **Adjust Telemetry Rate**:
   - Select **Set Telemetry Interval** &rarr; Enter `5` (seconds).
   - ESP32 updates its publish timer; web telemetry gauges now refresh every 5 seconds.

---

## 4. Software Emulation & Automated Pytest Suite

If physical hardware is unavailable or in transit, use the built-in testing suite:

### Run Automated Integration Tests:
```bash
& "services\api\.venv\Scripts\pytest" services\api\tests\test_iot_hardware_integration.py -v
```
Validates:
- End-to-end multi-sensor MQTT parsing and database storage
- Flame emergency instant threshold escalation
- LWT disconnection presence logging
- Two-way command dispatch and acknowledgment handling

### Run Local MQTT Test Publisher:
Simulate an ESP32 sending real MQTT packets to your broker:
```bash
python scripts/test_mqtt_publisher.py --device esp32-shed1-sec1 --broker 127.0.0.1 --continuous --interval 5
```
Simulate flame emergency condition:
```bash
python scripts/test_mqtt_publisher.py --device esp32-shed1-sec1 --flame
```
